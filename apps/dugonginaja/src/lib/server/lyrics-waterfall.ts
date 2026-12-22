import type { LyricLine, LyricsMatchConfidence, LyricsResult, LyricsSource, StudioTrack } from '../karaoke-contracts';
import { parseLrcLyrics } from '../lyrics/lrc-parser';
import { hasSyncedLrcTimestamps } from '../lyrics/sanitize-title';
import { foldText, matchSong, parseSongQuery, type SongMatch, type SongQuery } from '../lyrics/track-match';
import { cleanAuthorName } from '../lyrics/youtube-title';
import { ipv4Http, readJson, type HttpClient } from './http-ipv4';
import { fetchKugouLrc, searchKugou } from './kugou-lyrics';
import { fetchNetEaseLrc, searchNetEase, type CatalogueSong } from './netease-lyrics';
import { fetchStudioTrack } from './studio-metadata';
import { TtlCache } from './ttl-cache';
import {
  extractLyricsFromDescription,
  fetchCaptionTrackAsLrc,
  fetchYouTubePlayerPayload,
  guessSongLanguages,
  type CaptionCue,
  type YouTubePlayerPayload,
} from './youtube-captions';

const LRCLIB_TIMEOUT_MS = 3500;
const LRCLIB_RETRY_MS = 400;
/** Upper limit for every other provider; one slow service must not eat the whole budget. */
const PROVIDER_TIMEOUT_MS = 3000;
const TOTAL_BUDGET_MS = 9500;

/** Same recording. */
const SAME_LENGTH_SEC = 3;
/** Beyond this the timestamps belong to another cut: only the words are still useful. */
const MAX_TIMING_DIFF_SEC = 20;

const LRCLIB_HEADERS = {
  'User-Agent': 'DugonginAja/1.0.0 (https://dugonginaja.vercel.app)',
  Accept: 'application/json',
};

export interface LyricsRequest {
  title?: string;
  artist?: string;
  query?: string;
  /** Length of the video or track being played. */
  durationSec?: number;
  videoId?: string;
  /** Language the song is sung in ("ja"), when the caller knows it. */
  language?: string;
}

export type LyricsOrigin =
  | 'lrclib'
  | 'youtube-manual'
  | 'youtube-asr'
  | 'youtube-description'
  | 'netease'
  | 'kugou'
  | 'lyrics-ovh';

/** Lyrics that passed the "is this really the song" check. */
export interface LyricsHit {
  origin: LyricsOrigin;
  /** Id at the provider, e.g. LRCLIB's record number. */
  id: string;
  trackName: string;
  artistName: string;
  albumName: string | null;
  durationSec: number | null;
  /** LRC text with timestamps, or `null` when only the words are usable. */
  synced: string | null;
  /** Timestamps of a much longer or shorter cut: only usable once an offset has been measured. */
  otherCut?: string;
  plain: string | null;
  confidence: LyricsMatchConfidence;
  /** Seconds between this recording and the one being played, when both are known. */
  diffSec: number | null;
  titleSimilarity: number;
  offsetHintMs?: number;
}

export interface LyricsOutcome {
  song: SongQuery;
  best: LyricsHit | null;
  /** Other versions the user may switch to, best first. */
  others: LyricsHit[];
  degraded: boolean;
}

const CONFIDENCE_ORDER: LyricsMatchConfidence[] = ['exact', 'duration_matched', 'approximate', 'plain'];

const compareHits = (a: LyricsHit, b: LyricsHit): number =>
  CONFIDENCE_ORDER.indexOf(a.confidence) - CONFIDENCE_ORDER.indexOf(b.confidence) ||
  (a.diffSec ?? 99) - (b.diffSec ?? 99) ||
  b.titleSimilarity - a.titleSimilarity;

const NATIVE_SCRIPTS: Array<[languages: string[], script: RegExp]> = [
  [['ja'], /[\u3040-\u30ff]/g],
  [['ko'], /[\uac00-\ud7af]/g],
  [['th'], /[\u0e00-\u0e7f]/g],
  [['zh', 'yue'], /[\u3400-\u9fff]/g],
];
const ENGLISH_WORDS = /\b(?:the|you|and|my|it|is|your|that|for|with|this|what|don't|i'm|it's|we|of)\b/gi;

/** Languages of the script these lyrics are written in, or `latin` / `english`. */
function writingOf(hit: LyricsHit): string[] {
  const text = (hit.synced ?? hit.plain ?? '').replace(/[[<][^\]>]*[\]>]/g, ' ');
  // K-pop and J-pop mix in a lot of English, so a tenth of the letters is enough.
  const enough = Math.max(8, (text.match(/\p{L}/gu)?.length ?? 0) / 10);
  const native = NATIVE_SCRIPTS.find(([, script]) => (text.match(script)?.length ?? 0) >= enough);
  if (native) return native[0];
  const words = text.match(/[\p{L}']+/gu)?.length ?? 0;
  return [(text.match(ENGLISH_WORDS)?.length ?? 0) > words * 0.08 ? 'english' : 'latin'];
}

/** Rejects other songs, then rates how far the timestamps can be trusted. */
function rate(
  song: SongQuery,
  entry: Omit<LyricsHit, 'confidence' | 'diffSec' | 'titleSimilarity'>,
  playedSec: number | null,
  strictArtist: boolean
): LyricsHit | null {
  const match: SongMatch = matchSong(song, { title: entry.trackName, artist: entry.artistName });
  const diffSec =
    playedSec && entry.durationSec ? Math.round(Math.abs(entry.durationSec - playedSec) * 10) / 10 : null;
  const sameLength = diffSec !== null && diffSec <= SAME_LENGTH_SEC;

  if (match.title < 0.85) return null;
  if (match.artist !== 'match') {
    if (strictArtist) return null;
    // The "artist" of a fan upload is only its channel name. A distinctive title with the same length to
    // the second is still the song; a short title ("Rindu", "Hello") is not proof enough.
    const distinctive = foldText(song.looseTitle).replace(/ /g, '').length >= 8;
    const unknownArtist = match.artist === 'unknown' && match.title >= 0.95;
    if (!(unknownArtist || (distinctive && match.title >= 0.95 && diffSec !== null && diffSec <= 2))) return null;
  }

  const synced = hasSyncedLrcTimestamps(entry.synced) ? entry.synced : null;
  const usable = synced && (diffSec === null || diffSec <= MAX_TIMING_DIFF_SEC) ? synced : null;
  const plain = entry.plain || (synced && !usable ? toLines(synced, null).map((l) => l.text).join('\n') : null);
  if (!usable && !plain?.trim()) return null;
  return {
    ...entry,
    synced: usable,
    ...(synced && !usable ? { otherCut: synced } : {}),
    plain,
    diffSec,
    titleSimilarity: Number(match.title.toFixed(3)),
    confidence: !usable
      ? 'plain'
      : sameLength
        ? match.artist === 'match'
          ? 'exact'
          : 'duration_matched'
        : 'approximate',
  };
}

function toLines(raw: string, durationSec: number | null): LyricLine[] {
  const { lines, isSynced } = parseLrcLyrics(raw, durationSec);
  return lines.map((line, id) => ({
    id,
    startMs: isSynced ? Math.round(line.timeSec * 1000) : null,
    text: line.originalLine,
    ...(isSynced && line.wordTimings
      ? {
          words: line.wordTimings.map((w) => ({
            startMs: Math.round(w.startSec * 1000),
            endMs: Math.round(w.endSec * 1000),
          })),
        }
      : {}),
  }));
}

/**
 * How far the video runs from the lyrics, measured with the words YouTube heard. Every place where the
 * first words of a line were heard votes for "heard − written"; repeated choruses scatter their wrong
 * votes, the true offset collects one from nearly every line.
 */
export function measureOffsetMs(lines: LyricLine[], cues: CaptionCue[]): number | null {
  const heard = cues.flatMap((cue) =>
    foldText(cue.text).split(' ').filter(Boolean).map((word) => ({ word, ms: cue.timeSec * 1000 }))
  );
  const votes: Array<{ line: number; delta: number }> = [];
  for (const line of lines) {
    const words = foldText(line.text).split(' ').filter(Boolean).slice(0, 3);
    if (line.startMs === null || words.length < 2) continue;
    for (let i = 0; i + words.length <= heard.length; i++) {
      if (words.every((w, k) => heard[i + k].word === w)) {
        votes.push({ line: line.id, delta: heard[i].ms - line.startMs });
      }
    }
  }

  const heardLines = new Set(votes.map((v) => v.line)).size;
  let winner: number[] = [];
  let support = 0;
  for (const { delta } of votes) {
    const near = votes.filter((v) => Math.abs(v.delta - delta) <= 700);
    const lineCount = new Set(near.map((v) => v.line)).size;
    if (lineCount > support) {
      support = lineCount;
      winner = near.map((v) => v.delta).sort((a, b) => a - b);
    }
  }
  // Two half-songs with different shifts (a break in the middle of the video) have no single offset.
  if (support < 4 || support < heardLines / 2) return null;
  // Lyrics must wait when the video starts later, and waiting is a negative offset.
  return -Math.round(winner[Math.floor(winner.length / 2)] / 100) * 100;
}

/** Typical distance between the same lines in two transcripts, or `null` when they share too few. */
function timingGapMs(a: LyricLine[], b: LyricLine[]): number | null {
  const starts = new Map<string, number>();
  for (const line of a) {
    const text = foldText(line.text);
    if (line.startMs !== null && text && !starts.has(text)) starts.set(text, line.startMs);
  }
  const gaps: number[] = [];
  for (const line of b) {
    const text = foldText(line.text);
    const start = starts.get(text);
    if (line.startMs === null || start === undefined) continue;
    starts.delete(text);
    gaps.push(Math.abs(line.startMs - start));
  }
  return gaps.length >= 3 ? gaps.sort((x, y) => x - y)[Math.floor(gaps.length / 2)] : null;
}

interface LrclibRecord {
  id: number;
  trackName?: string;
  name?: string;
  artistName?: string;
  albumName?: string | null;
  duration?: number | null;
  instrumental?: boolean;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

/** Runs the layers for one song and remembers whether any provider let us down. */
class Waterfall {
  degraded = false;
  private readonly deadline: number;
  private player: Promise<YouTubePlayerPayload> | null = null;

  constructor(
    private readonly request: LyricsRequest,
    private readonly http: HttpClient,
    budgetMs: number
  ) {
    this.deadline = Date.now() + budgetMs;
  }

  private budget(maxMs: number): number {
    return Math.min(maxMs, this.deadline - Date.now());
  }

  /** A provider that is down, slow or rate-limited counts as "found nothing" and is noted. */
  private async attempt<T>(maxMs: number, call: (timeoutMs: number) => Promise<T>): Promise<T | null> {
    const timeoutMs = this.budget(maxMs);
    if (timeoutMs < 200) {
      this.degraded = true;
      return null;
    }
    try {
      return await call(timeoutMs);
    } catch {
      this.degraded = true;
      return null;
    }
  }

  private playerPayload(): Promise<YouTubePlayerPayload> | null {
    if (!this.request.videoId) return null;
    this.player ??= fetchYouTubePlayerPayload(
      this.request.videoId,
      Math.max(0, this.budget(PROVIDER_TIMEOUT_MS)),
      this.http
    ).then((payload) => {
      if (!payload.title) this.degraded = true;
      return payload;
    });
    return this.player;
  }

  async run(): Promise<LyricsOutcome> {
    let song = parseSongQuery(this.request);
    let played = this.request.durationSec && this.request.durationSec > 0 ? this.request.durationSec : null;
    if (!played || !song.title) {
      const payload = await this.playerPayload();
      played ??= payload?.durationSec ?? null;
      if (!song.title && payload?.title) {
        song = parseSongQuery({ title: payload.title, artist: cleanAuthorName(payload.author ?? '') });
      }
    }
    if (!song.title) return this.finish(song, []);

    let studio: StudioTrack | null = null;
    if (!played || !song.artist) {
      studio = await fetchStudioTrack(song, this.http, Math.max(0, this.budget(2500)));
      if (studio && !song.artist) {
        song = { ...parseSongQuery({ title: studio.title, artist: studio.artist }), raw: song.raw };
      }
      played ??= studio?.durationSec ?? null;
    }

    const catalogue = await this.inSungLanguage(await this.lrclib(song, played));
    if (catalogue[0]?.confidence === 'exact' && !this.isInWrongWriting(catalogue[0])) {
      return this.finish(song, await this.settleTiming(catalogue));
    }

    const others = this.asianCatalogues(song, played);
    const captions = await this.captions(song, played, studio);
    if (captions) return this.finish(song, [captions, ...catalogue]);

    const found = await this.inSungLanguage([...catalogue, ...(await others)].sort(compareHits));
    if (found[0]) {
      found[0] = await this.withOffsetHint(found[0]);
      return this.finish(song, found);
    }

    const plain = (await this.plainText(song, played)) ?? (await this.autoCaptions(song, played));
    return this.finish(song, plain ? [plain] : []);
  }

  private finish(song: SongQuery, hits: LyricsHit[]): LyricsOutcome {
    return { song, best: hits[0] ?? null, others: hits.slice(1), degraded: this.degraded };
  }

  /** Layer 1: exact lookup and three searches at once, then the best fit instead of the first answer. */
  private async lrclib(song: SongQuery, played: number | null): Promise<LyricsHit[]> {
    const url = (path: string, params: Record<string, string>) =>
      `https://lrclib.net/api/${path}?${new URLSearchParams(params)}`;
    const urls = new Set<string>();
    for (const { title, looseTitle, artist } of song.readings.slice(0, 2)) {
      if (artist) {
        const exact = { artist_name: artist, track_name: title };
        urls.add(url('get', played ? { ...exact, duration: String(Math.round(played)) } : exact));
        urls.add(url('search', { track_name: looseTitle, artist_name: artist }));
      }
      urls.add(url('search', { q: [artist, looseTitle].filter(Boolean).join(' ') }));
    }

    const answers = await Promise.all(
      [...urls].map((u) =>
        this.attempt(LRCLIB_TIMEOUT_MS, async (timeoutMs) => {
          const started = Date.now();
          let { status, body } = await this.http.getText(u, { timeoutMs, headers: LRCLIB_HEADERS });
          const left = timeoutMs - (Date.now() - started) - LRCLIB_RETRY_MS;
          if ((status === 429 || status >= 500) && left > 500) {
            // It turns requests away for a moment when it is busy. Everything after it is worse, so ask twice.
            await new Promise((resolve) => setTimeout(resolve, LRCLIB_RETRY_MS));
            ({ status, body } = await this.http.getText(u, { timeoutMs: left, headers: LRCLIB_HEADERS }));
          }
          if (status === 404) return [];
          if (status !== 200) throw new Error(`LRCLIB HTTP ${status}`);
          const parsed: unknown = JSON.parse(body);
          const records = (Array.isArray(parsed) ? parsed : [parsed]) as Array<LrclibRecord | null>;
          if (!Array.isArray(parsed) && !records[0]?.id) throw new Error('LRCLIB: unreadable answer');
          return records.filter((r): r is LrclibRecord => Boolean(r?.id));
        })
      )
    );

    const records = new Map(answers.flatMap((list) => list ?? []).map((r) => [r.id, r]));
    return [...records.values()]
      .filter((r) => !r.instrumental)
      .flatMap((r) => {
        const hit = rate(
          song,
          {
            origin: 'lrclib',
            id: String(r.id),
            trackName: r.trackName || r.name || '',
            artistName: r.artistName || '',
            albumName: r.albumName ?? null,
            durationSec: r.duration || null,
            synced: r.syncedLyrics ?? null,
            plain: r.plainLyrics ?? null,
          },
          played,
          false
        );
        return hit ? [hit] : [];
      })
      .sort(compareHits);
  }

  private hitFromVideo(
    song: SongQuery,
    origin: LyricsOrigin,
    played: number | null,
    text: { synced?: string; plain?: string },
    confidence: LyricsMatchConfidence
  ): LyricsHit {
    return {
      origin,
      id: this.request.videoId ?? '',
      trackName: song.title,
      artistName: song.artist || 'YouTube',
      albumName: null,
      durationSec: played,
      synced: text.synced ?? null,
      plain: text.plain ?? null,
      confidence,
      diffSec: null,
      titleSimilarity: 1,
    };
  }

  /** Layer 2: the captions the artist uploaded with this very video, in the language of the song. */
  private async captions(song: SongQuery, played: number | null, studio: StudioTrack | null): Promise<LyricsHit | null> {
    const payload = await this.playerPayload();
    if (!payload?.tracks.some((t) => t.kind !== 'asr')) return null;
    const texts = [`${song.title} ${song.artist} ${song.raw}`, payload.title, payload.author, payload.shortDescription];
    let languages = this.request.language ? [this.request.language] : guessSongLanguages(texts, studio?.genre);
    // A name in Han characters may be Japanese. Then a Chinese track next to other languages is a translation.
    const written = new Set(payload.tracks.filter((t) => t.kind !== 'asr').map((t) => t.languageCode?.split('-')[0]));
    if (languages.includes('zh') && languages.includes('ja') && written.size > 1) languages = ['ja'];
    if (languages.length === 0 && !payload.tracks.some((t) => t.kind === 'asr') && payload.tracks.length > 1) {
      const genre = studio?.genre ?? (await fetchStudioTrack(song, this.http, Math.max(0, this.budget(1500))))?.genre;
      languages = guessSongLanguages([], genre);
    }
    const track = await fetchCaptionTrackAsLrc(
      payload,
      'manual',
      Math.max(0, this.budget(PROVIDER_TIMEOUT_MS)),
      this.http,
      languages
    );
    return track ? this.hitFromVideo(song, 'youtube-manual', played, { synced: track.lrc }, 'exact') : null;
  }

  /** Layer 3: NetEase and Kugou, quick with new Asian releases. Title and artist both have to fit. */
  private async asianCatalogues(song: SongQuery, played: number | null): Promise<LyricsHit[]> {
    const { artist, looseTitle } = song;
    if (!artist) return [];
    const load = async (
      origin: LyricsOrigin,
      search: (timeoutMs: number) => Promise<CatalogueSong[]>,
      download: (entry: CatalogueSong, timeoutMs: number) => Promise<string | null>
    ): Promise<LyricsHit[]> => {
      const started = Date.now();
      const songs = (await this.attempt(PROVIDER_TIMEOUT_MS, search)) ?? [];
      const fitting = songs
        .map((entry) => ({
          entry,
          // Rated before the download with stand-in text, so wrong songs cost no request.
          rated: rate(song, { ...describe(origin, entry), synced: '[00:00.00] -', plain: null }, played, true),
        }))
        .filter(({ rated }) => rated !== null)
        .sort((a, b) => compareHits(a.rated!, b.rated!))
        .slice(0, 2);
      for (const { entry } of fitting) {
        const left = PROVIDER_TIMEOUT_MS - (Date.now() - started);
        const text = await this.attempt(left, (timeoutMs) => download(entry, timeoutMs));
        if (!text) continue;
        const timed = hasSyncedLrcTimestamps(text);
        const hit = rate(
          song,
          { ...describe(origin, entry), synced: timed ? text : null, plain: timed ? null : text },
          played,
          true
        );
        if (hit) return [hit];
      }
      return [];
    };
    const describe = (origin: LyricsOrigin, entry: CatalogueSong) => ({
      origin,
      id: entry.id,
      trackName: entry.title,
      artistName: entry.artist,
      albumName: entry.album,
      durationSec: entry.durationSec,
    });

    const lists = await Promise.all([
      load(
        'netease',
        (timeoutMs) => searchNetEase(`${artist} ${looseTitle}`, this.http, timeoutMs),
        (entry, timeoutMs) => fetchNetEaseLrc(entry.id, this.http, timeoutMs)
      ),
      load(
        'kugou',
        (timeoutMs) => searchKugou(artist, looseTitle, played ?? 0, this.http, timeoutMs),
        (entry, timeoutMs) => fetchKugouLrc(entry, this.http, timeoutMs)
      ),
    ]);
    return lists.flat();
  }

  /** Words with their times as YouTube heard them in this video. */
  private async heardWords(): Promise<CaptionCue[]> {
    const payload = await this.playerPayload();
    if (!payload) return [];
    const track = await fetchCaptionTrackAsLrc(payload, 'asr', Math.max(0, this.budget(1500)), this.http);
    return track?.cues ?? [];
  }

  /** Romanised or translated lyrics of a song that is known to be, say, Japanese: worth asking the others. */
  private isInWrongWriting(hit: LyricsHit): boolean {
    const { language } = this.request;
    const hasOwnScript = NATIVE_SCRIPTS.some(([languages]) => languages.includes(language ?? ''));
    return hasOwnScript && !writingOf(hit).includes(language!);
  }

  /**
   * Catalogues file romanised lyrics and English versions under the same title and length. Romanised ones
   * are no use here, because the reading is made from the original writing. Between the original and an
   * English version the caller or the speech YouTube heard decides; without either the order stays.
   */
  private async inSungLanguage(hits: LyricsHit[]): Promise<LyricsHit[]> {
    const top = hits.filter((hit) => hit.confidence === hits[0].confidence);
    const writings = new Map(top.map((hit) => [hit, writingOf(hit)]));
    const isLatin = (hit: LyricsHit) => ['latin', 'english'].includes(writings.get(hit)![0]);
    const original = top.find((hit) => !isLatin(hit));
    if (!original || !top.some(isLatin)) return hits;

    const languages = writings.get(original)!;
    let sung = this.request.language;
    if (!sung && top.some((hit) => writings.get(hit)![0] === 'english')) {
      const heard = (await this.playerPayload())?.tracks.find((t) => t.kind === 'asr');
      sung = heard?.languageCode?.toLowerCase().split('-')[0];
    }
    const known = sung === 'en' || (sung && languages.includes(sung)) || this.request.language ? sung : undefined;
    // One Japanese record next to twenty Spanish ones is a translation of a Spanish song.
    const translated = !known && top.filter((hit) => !isLatin(hit)).length * 4 < top.length;
    if (translated) return hits;
    const rank = (hit: LyricsHit) => {
      const writing = writings.get(hit)![0];
      if (!known) return writing === 'latin' ? 2 : 1;
      if (languages.includes(known)) return isLatin(hit) ? 2 : 1;
      if (!isLatin(hit)) return 2;
      return known === 'en' && writing === 'latin' ? 1 : 0;
    };
    return [...top.sort((a, b) => rank(a) - rank(b)), ...hits.filter((hit) => !writings.has(hit))];
  }

  /**
   * Catalogue records of the right length still carry the timing of another cut now and then (studio
   * lyrics filed under the music video, or the reverse). When records disagree, the video itself
   * decides; without captions the timing most records agree on wins.
   */
  private async settleTiming(hits: LyricsHit[]): Promise<LyricsHit[]> {
    const timed = hits
      .filter((hit) => hit.confidence === 'exact' && hit.synced)
      .slice(0, 12)
      // Only versions in the same writing can be compared line by line.
      .filter((hit, _, all) => writingOf(hit)[0] === writingOf(all[0])[0])
      .map((hit) => ({ hit, lines: toLines(hit.synced ?? '', hit.durationSec) }));
    const agrees = (a: LyricLine[], b: LyricLine[]) => (timingGapMs(a, b) ?? 0) <= 1000;
    const rated = timed.map(({ hit, lines }) => ({
      hit,
      lines,
      support: timed.filter((other) => agrees(lines, other.lines)).length,
    }));
    if (rated.every(({ support }) => support === timed.length)) return hits;

    rated.sort((a, b) => b.support - a.support);
    const heard = await this.heardWords();
    const fitting = rated.find(({ lines }) => {
      const offset = heard.length > 0 ? measureOffsetMs(lines, heard) : null;
      return offset !== null && Math.abs(offset) <= 1000;
    });
    const best = (fitting ?? rated[0]).hit;
    return [best, ...hits.filter((hit) => hit !== best)];
  }

  /** Lines the lyrics up with a video of another length, e.g. a music video with a long intro. */
  private async withOffsetHint(hit: LyricsHit): Promise<LyricsHit> {
    const timed = hit.synced ?? hit.otherCut;
    if (!timed || (hit.confidence !== 'approximate' && hit.confidence !== 'plain')) return hit;
    const heard = await this.heardWords();
    const offsetHintMs = heard.length > 0 ? measureOffsetMs(toLines(timed, hit.durationSec), heard) : null;
    return offsetHintMs === null ? hit : { ...hit, synced: timed, confidence: 'approximate', offsetHintMs };
  }

  /** Layer 4: words without timestamps, for auto-scroll and tap-to-sync. */
  private async plainText(song: SongQuery, played: number | null): Promise<LyricsHit | null> {
    const fromDescription = async () => {
      const text = extractLyricsFromDescription((await this.playerPayload())?.shortDescription);
      return text ? this.hitFromVideo(song, 'youtube-description', played, { plain: text }, 'plain') : null;
    };
    const fromOvh = async () => {
      if (!song.artist) return null;
      const path = `${encodeURIComponent(song.artist)}/${encodeURIComponent(song.looseTitle)}`;
      const timeoutMs = this.budget(2500);
      if (timeoutMs < 200) return null;
      // It hangs instead of answering "not found", so a timeout here is no sign of an outage.
      const answer = await readJson<{ lyrics?: string }>(
        this.http.getText(`https://api.lyrics.ovh/v1/${path}`, { timeoutMs })
      ).catch(() => null);
      const text = (answer?.lyrics ?? '').replace(/^Paroles de la chanson .*\n?/i, '').trim();
      if (text.split('\n').filter((line) => line.trim()).length < 4) return null;
      const hit = this.hitFromVideo(song, 'lyrics-ovh', null, { plain: text }, 'plain');
      return { ...hit, id: path };
    };
    const [ovh, description] = await Promise.all([fromOvh(), fromDescription()]);
    return ovh ?? description;
  }

  /** Last resort: what YouTube's speech recognition heard. */
  private async autoCaptions(song: SongQuery, played: number | null): Promise<LyricsHit | null> {
    const payload = await this.playerPayload();
    if (!payload) return null;
    const track = await fetchCaptionTrackAsLrc(payload, 'asr', Math.max(0, this.budget(PROVIDER_TIMEOUT_MS)), this.http);
    return track ? this.hitFromVideo(song, 'youtube-asr', played, { synced: track.lrc }, 'approximate') : null;
  }
}

const cache = new TtlCache<LyricsOutcome>(500);

/** Finds lyrics layer by layer. Never throws: a provider that fails only sets `degraded`. */
export async function resolveLyrics(
  request: LyricsRequest,
  deps: { http?: HttpClient; budgetMs?: number } = {}
): Promise<LyricsOutcome> {
  const key = JSON.stringify([
    foldText(request.title ?? ''),
    foldText(request.artist ?? ''),
    foldText(request.query ?? ''),
    Math.round(request.durationSec ?? 0),
    request.videoId ?? '',
    request.language ?? '',
  ]);
  const load = () =>
    new Waterfall(request, deps.http ?? ipv4Http, deps.budgetMs ?? TOTAL_BUDGET_MS).run().catch((err): LyricsOutcome => {
      console.error('[lyrics] Lookup failed:', err);
      return { song: parseSongQuery(request), best: null, others: [], degraded: true };
    });
  return cache.remember(key, load, (outcome) => {
    if (outcome.degraded) return outcome.best?.synced ? 10 * 60_000 : 0;
    if (!outcome.best) return 5 * 60_000;
    // New songs get better lyrics within days, so weak results are looked up again sooner.
    return outcome.best.confidence === 'exact' ? 24 * 3600_000 : 3600_000;
  });
}

const PUBLIC_SOURCE: Record<LyricsOrigin, LyricsSource> = {
  lrclib: 'lrclib',
  'youtube-manual': 'youtube_cc',
  'youtube-asr': 'youtube_cc',
  'youtube-description': 'plain_fallback',
  netease: 'netease',
  kugou: 'kugou',
  'lyrics-ovh': 'plain_fallback',
};

export function toLyricsResult(hit: LyricsHit): LyricsResult {
  const lines = toLines(hit.synced ?? hit.plain ?? '', hit.durationSec);
  return {
    source: PUBLIC_SOURCE[hit.origin],
    synced: hit.synced !== null,
    ...(hit.durationSec ? { durationSec: hit.durationSec } : {}),
    lines,
    ...(hit.synced ? {} : { plainText: hit.plain ?? '' }),
    matchConfidence: hit.confidence,
    ...(hit.offsetHintMs !== undefined ? { offsetHintMs: hit.offsetHintMs } : {}),
    trackName: hit.trackName,
    artistName: hit.artistName,
    ...(hit.origin === 'youtube-asr' ? { autoGenerated: true } : {}),
  };
}
