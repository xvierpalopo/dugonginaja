import type { LyricLine, LyricsMatchConfidence, LyricsResult, LyricsSource, StudioTrack } from '../karaoke-contracts';
import type { VideoHit } from '../karaoke-video-score';
import { ROUGH_TIMING_TAG, parseLrcLyrics } from '../lyrics/lrc-parser';
import { hasSyncedLrcTimestamps } from '../lyrics/sanitize-title';
import {
  containsPhrase,
  differInScript,
  foldText,
  isSameLength,
  matchSong,
  parseSongQuery,
  type SongMatch,
  type SongQuery,
} from '../lyrics/track-match';
import { cleanAuthorName } from '../lyrics/youtube-title';
import type { CatalogueSong } from './catalogue-song';
import { CircuitBreaker } from './circuit-breaker';
import { fetchGeniusLyrics, searchGenius } from './genius-lyrics';
import { HttpStatusError, ipv4Http, readJson, type HttpClient } from './http-ipv4';
import { fetchKugouLrc, searchKugou } from './kugou-lyrics';
import { fetchNetEaseLrc, searchNetEase } from './netease-lyrics';
import { fetchQQLrc, searchQQ } from './qq-lyrics';
import { fetchStudioTrack } from './studio-metadata';
import { fitTiming, measureOffsetMs, stretchLrc } from './timing-fit';
import { TtlCache } from './ttl-cache';
import {
  extractLyricsFromDescription,
  fetchCaptionTrackAsLrc,
  fetchYouTubePlayerPayload,
  guessSongLanguages,
  type CaptionCue,
  type YouTubePlayerPayload,
} from './youtube-captions';
import { fetchMusicLyrics, fetchMusicTrack, type MusicLyrics, type MusicTrack } from './youtube-music-lyrics';
import { searchMusic } from './youtube-search';

const LRCLIB_TIMEOUT_MS = 3500;
const LRCLIB_RETRY_MS = 400;
/** Upper limit for every other provider; one slow service must not eat the whole budget. */
const PROVIDER_TIMEOUT_MS = 3000;
const TOTAL_BUDGET_MS = 9500;

/** YouTube Music answers in a fraction of this; only when it does not, the slower catalogues are asked as well. */
const MUSIC_HEAD_START_MS = 900;
/** Timestamps of another cut that is at most this much longer or shorter are still the best first guess. */
const MAX_ROUGH_DIFF_SEC = 20;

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
  | 'youtube-music'
  | 'netease'
  | 'qq'
  | 'kugou'
  | 'genius'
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
  /** Timestamps of a longer or shorter cut: no proof for this video until they have been measured against it. */
  otherCut?: string;
  plain: string | null;
  confidence: LyricsMatchConfidence;
  /** Seconds between this recording and the one being played, when both are known. */
  diffSec: number | null;
  titleSimilarity: number;
  offsetHintMs?: number;
  /** Measured speed of the video against the studio recording (1.04 = 4 % slower); `synced` already follows it. */
  tempoRatio?: number;
}

export interface LyricsOutcome {
  song: SongQuery;
  best: LyricsHit | null;
  /** Other versions the user may switch to, best first. */
  others: LyricsHit[];
  degraded: boolean;
}

const CONFIDENCE_ORDER: LyricsMatchConfidence[] = ['exact', 'duration_matched', 'approximate', 'plain'];

/** Times of a slightly different cut, good enough to scroll by until the user taps. */
const roughTiming = (hit: LyricsHit): string | null =>
  !hit.synced && hit.otherCut && hit.diffSec !== null && hit.diffSec <= MAX_ROUGH_DIFF_SEC ? hit.otherCut : null;

const compareHits = (a: LyricsHit, b: LyricsHit): number =>
  CONFIDENCE_ORDER.indexOf(a.confidence) - CONFIDENCE_ORDER.indexOf(b.confidence) ||
  Number(roughTiming(b) !== null) - Number(roughTiming(a) !== null) ||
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
  const sameLength = Boolean(playedSec && entry.durationSec && isSameLength(entry.durationSec, playedSec));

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
  const usable = diffSec === null || sameLength ? synced : null;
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

const describe = (origin: LyricsOrigin, entry: CatalogueSong) => ({
  origin,
  id: entry.id,
  trackName: entry.title,
  artistName: entry.artist,
  albumName: entry.album,
  durationSec: entry.durationSec,
});

const describeUpload = (upload: VideoHit) => ({
  origin: 'youtube-music' as const,
  id: upload.videoId,
  trackName: upload.title,
  artistName: upload.channelName.replace(/ - Topic$/, ''),
  albumName: null,
  durationSec: upload.durationSec || null,
});

function toLines(raw: string, durationSec: number | null): LyricLine[] {
  const { lines, isSynced, isRough } = parseLrcLyrics(raw, durationSec);
  return lines.map((line, id) => ({
    id,
    startMs: isSynced || isRough ? Math.round(line.timeSec * 1000) : null,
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

/** YouTube throttles searches long before it stops handing out pages, so the two are counted apart. */
type Provider = 'youtube-music' | 'youtube-music-search' | 'netease' | 'qq' | 'kugou' | 'genius' | 'lyrics-ovh';

/** One set per network client, so it lives as long as the server instance and tests start fresh. */
const breakers = new WeakMap<HttpClient, CircuitBreaker>();
function breakerFor(http: HttpClient): CircuitBreaker {
  const breaker = breakers.get(http) ?? new CircuitBreaker();
  breakers.set(http, breaker);
  return breaker;
}

const sleep = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

/** Runs the layers for one song and remembers whether any provider let us down. */
class Waterfall {
  degraded = false;
  private readonly deadline: number;
  private player: Promise<YouTubePlayerPayload> | null = null;
  private ownMusic: Promise<(MusicTrack & { lyrics: MusicLyrics | null }) | null> | null = null;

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

  /**
   * `attempt` for the providers after LRCLIB: one that keeps failing is skipped for a while. Skipping it does
   * not mark the answer as degraded, because asking again in a minute would not change anything.
   */
  private async ask<T>(provider: Provider, maxMs: number, call: (timeoutMs: number) => Promise<T>): Promise<T | null> {
    const breaker = breakerFor(this.http);
    if (breaker.isOpen(provider)) return null;
    return this.attempt(maxMs, async (timeoutMs) => {
      try {
        const answer = await call(timeoutMs);
        breaker.succeeded(provider);
        return answer;
      } catch (err) {
        breaker.failed(provider, err instanceof HttpStatusError ? err.status : undefined);
        throw err;
      }
    });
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

    // The licensed lyrics of YouTube Music fit the video best and are there on the day of release.
    const music = this.musicLyrics(song, played);
    const timed = (hits: LyricsHit[] | null) => hits?.find((hit) => hit.confidence === 'exact' && !this.isInWrongWriting(hit));
    let own = timed(await Promise.race([music, sleep(MUSIC_HEAD_START_MS)]));
    const others = own ? null : this.asianCatalogues(song, played);
    const captions = own ? null : await this.captions(song, played, studio);
    own ??= timed(await music);
    const licensed = await music;
    if (own) return this.finish(song, [own, ...licensed.filter((hit) => hit !== own), ...catalogue]);
    if (captions) return this.finish(song, [captions, ...[...catalogue, ...licensed].sort(compareHits)]);

    const found = await this.inSungLanguage([...catalogue, ...licensed, ...((await others) ?? [])].sort(compareHits));
    if (found[0]) {
      found[0] = await this.withMeasuredTiming(found[0]);
      return this.finish(song, found);
    }

    const plain = (await this.plainText(song, played)) ?? (await this.autoCaptions(song, played));
    return this.finish(song, plain ? [plain] : []);
  }

  private finish(song: SongQuery, hits: LyricsHit[]): LyricsOutcome {
    const best = hits[0] ?? null;
    // With lyrics that fit, it does not matter who else was down: another try could not find better ones.
    return { song, best, others: hits.slice(1), degraded: this.degraded && best?.confidence !== 'exact' };
  }

  /** Layer 1: exact lookup and three searches at once, then the best fit instead of the first answer. */
  async lrclib(song: SongQuery, played: number | null): Promise<LyricsHit[]> {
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

  /** The page of the video being played on YouTube Music, with its lyrics. */
  private ownMusicPage(): Promise<(MusicTrack & { lyrics: MusicLyrics | null }) | null> {
    const { videoId } = this.request;
    if (!videoId) return Promise.resolve(null);
    this.ownMusic ??= this.ask('youtube-music', PROVIDER_TIMEOUT_MS, (timeoutMs) => this.musicPage(videoId, timeoutMs));
    return this.ownMusic;
  }

  private async musicPage(videoId: string, timeoutMs: number) {
    const started = Date.now();
    const track = await fetchMusicTrack(videoId, this.http, timeoutMs);
    if (!track) return null;
    const left = timeoutMs - (Date.now() - started);
    return { ...track, lyrics: track.lyricsId ? await fetchMusicLyrics(track.lyricsId, this.http, left) : null };
  }

  /**
   * Layer 2: the licensed lyrics of YouTube Music. Those of the video being played are timed for exactly this
   * audio. A music video only has the words; then the label's own audio of the song is looked up as well.
   */
  private async musicLyrics(song: SongQuery, played: number | null): Promise<LyricsHit[]> {
    const hits: LyricsHit[] = [];
    const own = await this.ownMusicPage();
    if (own?.lyrics) {
      const match = matchSong(song, own);
      // What is heard decides, but a video of quite another song is a mix-up and not an answer.
      if (match.title >= 0.85 || match.artist === 'match') {
        const { synced, plain } = own.lyrics;
        const hit = this.hitFromVideo(song, 'youtube-music', own.durationSec ?? played, { synced: synced ?? undefined, plain }, synced ? 'exact' : 'plain');
        if (synced) return [hit];
        hits.push(hit);
      }
    }
    if (!song.artist) return hits;

    const found = await this.ask('youtube-music-search', PROVIDER_TIMEOUT_MS, async (timeoutMs) => {
      const started = Date.now();
      const uploads = await searchMusic(`${song.artist} ${song.looseTitle}`, this.http, timeoutMs);
      const fitting = uploads
        .filter((upload) => upload.videoId !== this.request.videoId)
        .map((upload) => {
          const entry = describeUpload(upload);
          // "식케이" is "Sik-K" here. The first answer with the length of what is playing is trusted to know that.
          const isAlias =
            upload.isTopMusicResult &&
            played !== null &&
            isSameLength(upload.durationSec, played) &&
            differInScript(song.artist, entry.artistName);
          return isAlias ? { ...entry, artistName: song.artist } : entry;
        })
        .map((entry) => ({ entry, rated: rate(song, { ...entry, synced: '[00:00.00] -', plain: null }, played, true) }))
        .filter(({ rated }) => rated !== null)
        .sort((a, b) => compareHits(a.rated!, b.rated!))[0];
      if (!fitting) return null;
      const page = await this.musicPage(fitting.entry.id, timeoutMs - (Date.now() - started));
      return page?.lyrics
        ? rate(song, { ...fitting.entry, synced: page.lyrics.synced, plain: page.lyrics.plain }, played, true)
        : null;
    });
    return found ? [found, ...hits] : hits;
  }

  /** Layer 3: the captions the artist uploaded with this very video, in the language of the song. */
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

  /** Layer 4: NetEase, QQ Music and Kugou, quick with new releases. Title and artist both have to fit. */
  private async asianCatalogues(song: SongQuery, played: number | null): Promise<LyricsHit[]> {
    const { artist, looseTitle } = song;
    if (!artist) return [];
    const load = async (
      origin: 'netease' | 'qq' | 'kugou',
      search: (timeoutMs: number) => Promise<CatalogueSong[]>,
      download: (entry: CatalogueSong, timeoutMs: number) => Promise<string | null>
    ): Promise<LyricsHit[]> => {
      const started = Date.now();
      const songs = (await this.ask(origin, PROVIDER_TIMEOUT_MS, search)) ?? [];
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
        const text = await this.ask(origin, left, (timeoutMs) => download(entry, timeoutMs));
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
    const lists = await Promise.all([
      load(
        'netease',
        (timeoutMs) => searchNetEase(`${artist} ${looseTitle}`, this.http, timeoutMs),
        (entry, timeoutMs) => fetchNetEaseLrc(entry.id, this.http, timeoutMs)
      ),
      load(
        'qq',
        (timeoutMs) => searchQQ(`${artist} ${looseTitle}`, this.http, timeoutMs),
        (entry, timeoutMs) => fetchQQLrc(entry, this.http, timeoutMs)
      ),
      load(
        'kugou',
        (timeoutMs) => searchKugou(artist, looseTitle, played ?? 0, this.http, timeoutMs),
        (entry, timeoutMs) => fetchKugouLrc(entry, this.http, timeoutMs)
      ),
    ]);
    return lists.flat();
  }

  /**
   * What is sung in this video and when: as YouTube heard it, or, because YouTube does not hand its captions
   * to every server, from the timed lyrics of this very upload.
   */
  private async heardWords(): Promise<CaptionCue[]> {
    const payload = await this.playerPayload();
    const track = payload && (await fetchCaptionTrackAsLrc(payload, 'asr', Math.max(0, this.budget(1500)), this.http));
    if (track) return track.cues;
    const synced = (await this.ownMusicPage())?.lyrics?.synced;
    return synced ? toLines(synced, null).map((line) => ({ timeSec: line.startMs! / 1000, text: line.text })) : [];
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

  /** Lines the lyrics up with a video of another length (a long intro) or another speed. */
  private async withMeasuredTiming(hit: LyricsHit): Promise<LyricsHit> {
    const timed = hit.synced ?? hit.otherCut;
    if (!timed || (hit.confidence !== 'approximate' && hit.confidence !== 'plain')) return hit;
    const heard = await this.heardWords();
    const fit = heard.length > 0 ? fitTiming(toLines(timed, hit.durationSec), heard) : null;
    if (!fit) return hit;
    return {
      ...hit,
      synced: fit.tempoRatio === 1 ? timed : stretchLrc(timed, fit.tempoRatio),
      confidence: 'approximate',
      offsetHintMs: fit.offsetMs,
      ...(fit.tempoRatio === 1 ? {} : { tempoRatio: fit.tempoRatio }),
    };
  }

  /** Layer 5: words without timestamps, for auto-scroll and tap-to-sync. */
  private async plainText(song: SongQuery, played: number | null): Promise<LyricsHit | null> {
    // Costs nothing: the description came along with the captions. It has to be the one of this song, though.
    const payload = await this.playerPayload();
    const videoTitle = foldText(payload?.title ?? '');
    const isThisSong = song.readings.some((r) => containsPhrase(videoTitle, foldText(r.looseTitle)));
    const described = isThisSong ? extractLyricsFromDescription(payload?.shortDescription) : null;
    if (described) return this.hitFromVideo(song, 'youtube-description', played, { plain: described }, 'plain');
    if (!song.artist) return null;
    const [genius, ovh] = await Promise.all([this.genius(song), this.lyricsOvh(song)]);
    return genius ?? ovh;
  }

  /** Being turned away here is normal and not a sign that a second try would find more. */
  private async quietly<T>(provider: Provider, call: (timeoutMs: number) => Promise<T>): Promise<T | null> {
    const before = this.degraded;
    const answer = await this.ask(provider, 2500, call);
    this.degraded = before;
    return answer;
  }

  private genius(song: SongQuery): Promise<LyricsHit | null> {
    return this.quietly('genius', async (timeoutMs) => {
      const started = Date.now();
      const songs = await searchGenius(`${song.artist} ${song.looseTitle}`, this.http, timeoutMs);
      const entry = songs.find((s) => rate(song, { ...describe('genius', s), synced: null, plain: '-' }, null, true));
      if (!entry) return null;
      const plain = await fetchGeniusLyrics(entry, this.http, timeoutMs - (Date.now() - started));
      return plain ? rate(song, { ...describe('genius', entry), synced: null, plain }, null, true) : null;
    });
  }

  private async lyricsOvh(song: SongQuery): Promise<LyricsHit | null> {
    const path = `${encodeURIComponent(song.artist)}/${encodeURIComponent(song.looseTitle)}`;
    // It hangs instead of answering "not found", so a timeout here is no sign of an outage.
    const answer = await this.quietly('lyrics-ovh', async (timeoutMs) => {
      const { status, body } = await this.http.getText(`https://api.lyrics.ovh/v1/${path}`, { timeoutMs });
      return status === 404 ? null : readJson<{ lyrics?: string }>(Promise.resolve({ status, body }));
    });
    const text = (answer?.lyrics ?? '').replace(/^Paroles de la chanson .*\n?/i, '').trim();
    if (text.split('\n').filter((line) => line.trim()).length < 4) return null;
    return { ...this.hitFromVideo(song, 'lyrics-ovh', null, { plain: text }, 'plain'), id: path };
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
  'youtube-music': 'youtube_music',
  netease: 'netease',
  qq: 'qq',
  kugou: 'kugou',
  genius: 'genius',
  'lyrics-ovh': 'plain_fallback',
};

/** Lyrics that are not proven to fit the video. Times of another cut come along, marked as such. */
export function unsyncedTextOf(hit: LyricsHit): string | null {
  const rough = roughTiming(hit);
  return rough ? `${ROUGH_TIMING_TAG}\n${rough}` : hit.plain;
}

export function toLyricsResult(hit: LyricsHit): LyricsResult {
  const lines = toLines(hit.synced ?? unsyncedTextOf(hit) ?? '', hit.durationSec);
  return {
    source: PUBLIC_SOURCE[hit.origin],
    synced: hit.synced !== null,
    ...(hit.durationSec ? { durationSec: hit.durationSec } : {}),
    lines,
    ...(hit.synced ? {} : { plainText: lines.map((line) => line.text).join('\n') }),
    matchConfidence: hit.confidence,
    ...(hit.offsetHintMs !== undefined ? { offsetHintMs: hit.offsetHintMs } : {}),
    ...(hit.tempoRatio !== undefined ? { tempoRatio: hit.tempoRatio } : {}),
    trackName: hit.trackName,
    artistName: hit.artistName,
    ...(hit.origin === 'youtube-asr' ? { autoGenerated: true } : {}),
  };
}

/** Timed lines of the studio recording, for comparing videos with it. `null` when LRCLIB has none of this length. */
export async function fetchStudioLines(
  song: SongQuery,
  studioSec: number,
  http: HttpClient,
  timeoutMs: number
): Promise<LyricLine[] | null> {
  const hits = await new Waterfall({ durationSec: studioSec }, http, timeoutMs).lrclib(song, studioSec);
  const best = hits.find((hit) => hit.confidence === 'exact' && hit.synced);
  return best ? toLines(best.synced!, best.durationSec) : null;
}
