import type { YoutubeResolveResponse } from '../karaoke-contracts';
import {
  rankVideos,
  toCandidate,
  withTempo,
  type ScoredVideo,
  type VideoHit,
  type VideoTarget,
} from '../karaoke-video-score';
import {
  containsPhrase,
  differInScript,
  foldText,
  isSameLength,
  matchArtist,
  matchSong,
  parseSongQuery,
  type SongQuery,
} from '../lyrics/track-match';
import { ipv4Http, type HttpClient } from './http-ipv4';
import { fetchStudioLines } from './lyrics-waterfall';
import { fetchStudioTrack } from './studio-metadata';
import { fitTiming } from './timing-fit';
import { TtlCache } from './ttl-cache';
import { fetchCaptionTrackAsLrc, fetchYouTubePlayerPayload } from './youtube-captions';
import { checkEmbeddable, searchBackup, searchMusic, searchWeb } from './youtube-search';

const SEARCH_TIMEOUT_MS = 4000;
const EMBED_TIMEOUT_MS = 1500;
/** The tempo check runs next to the embed check and must not hold the song up. */
const TEMPO_TIMEOUT_MS = 1800;
const MAX_TEMPO_CHECKS = 4;
const DEFAULT_LIMIT = 3;
const MAX_LIMIT = 6;

export interface YoutubeResolverDeps {
  http?: HttpClient;
  backupSearch?: (query: string, timeoutMs: number) => Promise<VideoHit[]>;
}

export interface VideoSearchOutcome {
  hits: VideoHit[];
  /** Set only when every search failed, as opposed to finding nothing. */
  error: Error | null;
  /** One of the searches failed: better videos may exist than the ones found. */
  partial: boolean;
}

/** Runs all searches side by side; one failing source never hides what the others found. */
export async function searchVideos(
  queries: string[],
  musicQuery: string,
  deps: YoutubeResolverDeps = {}
): Promise<VideoSearchOutcome> {
  const http = deps.http ?? ipv4Http;
  const settled = await Promise.allSettled([
    searchMusic(musicQuery, http, SEARCH_TIMEOUT_MS),
    ...queries.map((q) => searchWeb(q, http, SEARCH_TIMEOUT_MS)),
  ]);
  const found = settled.flatMap((s) => (s.status === 'fulfilled' ? s.value : []));
  const partial = settled.some((s) => s.status === 'rejected');
  if (found.length > 0) return { hits: found, error: null, partial };

  try {
    return { hits: await (deps.backupSearch ?? searchBackup)(queries[0], SEARCH_TIMEOUT_MS), error: null, partial };
  } catch (err) {
    const failed = settled.every((s) => s.status === 'rejected');
    return { hits: [], error: failed ? (err instanceof Error ? err : new Error(String(err))) : null, partial };
  }
}

/**
 * Length of the matching studio uploads on YouTube Music, for songs Apple does not carry yet. A sped-up copy
 * can sit among them, so a name that is spelled right counts first, and then the length most of them have.
 */
export function studioLengthFrom(hits: VideoHit[], song: SongQuery): number | null {
  const owner = (hit: VideoHit) => hit.channelName.replace(/ - Topic$/, '');
  const uploads = hits.filter((hit) => {
    if (!hit.isStudioAudio || !hit.durationSec) return false;
    const match = matchSong(song, { title: hit.title, artist: owner(hit) });
    return match.title >= 0.9 && match.artist === 'match';
  });
  if (uploads.length === 0) return lengthUnderOtherName(hits, song);
  const exact = uploads.filter((hit) => song.readings.some((r) => matchArtist(r.artist, owner(hit), false) === 'match'));
  const lengths = (exact.length > 0 ? exact : uploads).map((hit) => hit.durationSec);
  const support = (length: number) => lengths.filter((other) => isSameLength(length, other)).length;
  return lengths.sort((a, b) => support(b) - support(a))[0] ?? null;
}

/**
 * "식케이" is "Sik-K" on YouTube Music. Its first answer counts when the title is the same and somebody who
 * does write the name we know uploaded the song with the same length.
 */
function lengthUnderOtherName(hits: VideoHit[], song: SongQuery): number | null {
  const top = hits.find((hit) => hit.isTopMusicResult);
  if (!top?.durationSec || !song.artist || !differInScript(song.artist, top.channelName)) return null;
  if (matchSong(song, { title: top.title, artist: '' }).title < 0.95) return null;
  const isConfirmed = hits.some(
    (hit) =>
      !hit.isStudioAudio &&
      isSameLength(hit.durationSec, top.durationSec) &&
      containsPhrase(foldText(hit.title), foldText(song.artist)) &&
      containsPhrase(foldText(hit.title), foldText(song.looseTitle))
  );
  return isConfirmed ? top.durationSec : null;
}

/**
 * Linear drift check of the first few videos: what YouTube heard in each against the timed studio lyrics.
 * Videos without captions, or not measured in time, are simply missing from the answer.
 */
async function measureTempo(
  videos: ScoredVideo[],
  target: VideoTarget,
  http: HttpClient
): Promise<Map<string, number>> {
  const ratios = new Map<string, number>();
  if (videos.length === 0 || !target.durationSec) return ratios;
  const deadline = Date.now() + TEMPO_TIMEOUT_MS;
  const left = () => Math.max(0, deadline - Date.now());
  const studio = fetchStudioLines(target.song, target.durationSec, http, TEMPO_TIMEOUT_MS);
  await Promise.all(
    videos.map(async ({ hit }) => {
      const payload = await fetchYouTubePlayerPayload(hit.videoId, left(), http);
      const captions =
        (await fetchCaptionTrackAsLrc(payload, 'asr', left(), http)) ??
        (await fetchCaptionTrackAsLrc(payload, 'manual', left(), http));
      const lines = captions && (await studio);
      const fit = lines && fitTiming(lines, captions.cues);
      if (fit) ratios.set(hit.videoId, fit.tempoRatio);
    })
  );
  return ratios;
}

/** Asks YouTube about the first `count` videos and drops the ones other sites may not play. */
export async function verifyEmbeds(
  videos: ScoredVideo[],
  count: number,
  http: HttpClient,
  timeoutMs = EMBED_TIMEOUT_MS
): Promise<Array<{ video: ScoredVideo; embeddable: boolean | null }>> {
  const checked = await Promise.all(
    videos.slice(0, count).map(async (video) => ({
      video,
      embeddable: await checkEmbeddable(video.hit.videoId, http, timeoutMs),
    }))
  );
  return checked.filter(({ embeddable }) => embeddable !== false);
}

export interface YoutubeResolveRequest {
  title?: string;
  artist?: string;
  query?: string;
  /** Studio length when the caller knows it (Spotify, Apple Music). */
  durationSec?: number;
  limit?: number;
}

const cache = new TtlCache<YoutubeResolveResponse>(300);
const HOUR = 3600_000;

/**
 * Best videos to sing along to, best first: studio audio with the album cover, then the official lyric
 * video, then the official music video. Throws only when YouTube could not be reached at all.
 */
export async function resolveYoutubeCandidates(
  request: YoutubeResolveRequest,
  deps: YoutubeResolverDeps = {}
): Promise<YoutubeResolveResponse> {
  const http = deps.http ?? ipv4Http;
  const limit = Math.max(1, Math.min(MAX_LIMIT, Math.floor(request.limit ?? DEFAULT_LIMIT)));
  const song = parseSongQuery(request);
  if (!song.title) return { candidates: [], anchorDurationSec: null, studio: null, partial: false };

  const load = async (): Promise<YoutubeResolveResponse> => {
    const text = [song.artist, song.title].filter(Boolean).join(' ');
    const known = request.durationSec && request.durationSec > 0 ? request.durationSec : null;
    const [studio, search] = await Promise.all([
      known && song.artist ? null : fetchStudioTrack(song, http),
      searchVideos([`${text} official audio`, `${text} official lyric video`], text, deps),
    ]);
    if (search.error) throw search.error;

    // Free text becomes a real title and artist once Apple recognises the song.
    const target: VideoTarget = {
      song:
        studio && !song.artist
          ? { ...parseSongQuery({ title: studio.title, artist: studio.artist }), raw: song.raw }
          : song,
      durationSec: known ?? studio?.durationSec ?? studioLengthFrom(search.hits, song),
    };
    const playable = rankVideos(search.hits, target).filter((v) => v.rejected === null);
    // The label's own audio at the studio length is the recording itself; with it in front there is nothing to check.
    const isStudio = ({ category, hit }: ScoredVideo) =>
      category === 'official_audio' && target.durationSec !== null && isSameLength(hit.durationSec, target.durationSec);
    const doubtful = playable[0] && isStudio(playable[0]) ? [] : playable.slice(0, MAX_TEMPO_CHECKS);
    const [verified, tempo] = await Promise.all([
      verifyEmbeds(playable, limit + 3, http),
      measureTempo(doubtful, target, http),
    ]);
    const ranked = verified
      .map(({ video, embeddable }) => ({ embeddable, video: withTempo(video, tempo.get(video.hit.videoId) ?? 1) }))
      .sort((a, b) => b.video.score - a.video.score);
    return {
      candidates: ranked.slice(0, limit).map(({ video, embeddable }) => toCandidate(video, embeddable)),
      anchorDurationSec: target.durationSec,
      studio,
      partial: search.partial,
    };
  };

  const key = JSON.stringify([song.raw, request.artist ?? '', Math.round(request.durationSec ?? 0), limit]).toLowerCase();
  return cache.remember(key, load, ({ candidates, partial }) => {
    if (candidates.length === 0) return 0;
    // An answer without YouTube Music in it often misses the studio audio: ask again soon.
    if (partial) return HOUR / 60;
    return candidates.every((c) => c.embeddable) ? 6 * HOUR : HOUR / 12;
  });
}
