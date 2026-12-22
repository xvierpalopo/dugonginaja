import { isMobileClient, lyricWaitMs } from '../mobile';
import { describeNetworkError } from '../network-errors';
import type { LrclibTrack } from '../types';
import { extractYouTubeVideoId } from './lrc-parser';

export interface SearchOutcome {
  /** Best first. */
  tracks: LrclibTrack[];
  error: string | null;
}

/** The song being looked up. `studioSec` is only set when a store (Spotify, Apple Music) told us its length. */
export interface SongInfo {
  title: string;
  artist: string;
  studioSec: number;
  /** Language it is sung in, when known: a Japanese song also has romanised and English lyrics. */
  lang?: string;
}

export function detectSmartYouTubeId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
    const looksLikeId =
      /[0-9_-]/.test(trimmed) || (/[a-z]/.test(trimmed) && /[A-Z]/.test(trimmed));
    return looksLikeId ? trimmed : null;
  }

  return extractYouTubeVideoId(trimmed);
}

function normalizeMatchField(raw: string): string {
  return raw
    .toLowerCase()
    .replace(
      /[\(\[\{][^)\]}]*(official|lyric|lyrics|video|audio|ver\.?|version|mv|live)[^)\]}]*[\)\]\}]/gi,
      ' '
    )
    .replace(/[^a-z0-9\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Order for raw LRCLIB answers. Lists from our own server come ranked already: do not sort those again. */
export function scoreTrackMatch(
  track: LrclibTrack,
  targetTitle: string,
  targetArtist: string,
  targetDurationSec?: number
): number {
  let score = 0;
  const hasRealSync = Boolean(
    track.syncedLyrics && /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(track.syncedLyrics)
  );
  if (hasRealSync) score += 1000;
  else if (track.plainLyrics) score += 0;
  if (track.instrumental) score -= 2000;

  const tLower = normalizeMatchField(track.trackName);
  const aLower = normalizeMatchField(track.artistName);
  const qTitle = normalizeMatchField(targetTitle);
  const qArtist = normalizeMatchField(targetArtist);

  let normalMatch = 0;
  if (qTitle && tLower) {
    if (tLower === qTitle) normalMatch += 45;
    else if (tLower.includes(qTitle) || qTitle.includes(tLower)) normalMatch += 28;
  }
  if (qArtist && aLower) {
    if (aLower === qArtist) normalMatch += 35;
    else if (aLower.includes(qArtist) || qArtist.includes(aLower)) normalMatch += 22;
  }

  let swappedMatch = 0;
  if (qTitle && aLower && qArtist && tLower) {
    const titleMatchesArtist =
      aLower === qTitle || aLower.includes(qTitle) || qTitle.includes(aLower);
    const artistMatchesTitle =
      tLower === qArtist || tLower.includes(qArtist) || qArtist.includes(tLower);
    if (titleMatchesArtist && artistMatchesTitle) {
      swappedMatch += 60;
    }
  }

  const combinedQuery = `${qArtist} ${qTitle}`.trim();
  if (normalMatch === 0 && swappedMatch === 0 && combinedQuery) {
    if (tLower && combinedQuery.includes(tLower)) normalMatch += 20;
    if (aLower && combinedQuery.includes(aLower)) normalMatch += 20;
  }

  if (track.trackName.includes(' - ')) {
    score -= 12;
  }

  score += Math.max(normalMatch, swappedMatch);

  if (targetDurationSec && targetDurationSec > 0) {
    const dur = track.duration;
    if (typeof dur === 'number' && dur > 0) {
      if (dur < 20 || dur > Math.max(900, targetDurationSec * 2.5)) {
        score -= 120;
      } else {
        const diff = Math.abs(dur - targetDurationSec);
        if (diff <= 5) score += 80;
        else if (diff <= 10) score += 55;
        else if (diff <= 20) score += 25;
        else if (diff <= 35) score += 5;
        else score -= 50;
      }
    } else {
      score -= 15;
    }
  }
  return score;
}

export async function fetchLyricsResilient(
  query: string,
  opts?: {
    signal?: AbortSignal;
    artistGuess?: string;
    titleGuess?: string;
    durationSec?: number;
    videoId?: string;
    lang?: string;
  }
): Promise<SearchOutcome> {
  const trimmed = query.trim();
  const validVideoId = opts?.videoId && /^[A-Za-z0-9_-]{11}$/.test(opts.videoId)
    ? opts.videoId
    : '';
  if (!trimmed && !validVideoId) return { tracks: [], error: null };

  let serverErrorMsg: string | null = null;
  const mobile = isMobileClient();
  const timeoutCtrl = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    timeoutCtrl.abort();
  }, lyricWaitMs());

  const forwardCallerAbort = () => timeoutCtrl.abort();
  opts?.signal?.addEventListener('abort', forwardCallerAbort, { once: true });

  try {
    const params = new URLSearchParams();
    if (trimmed) params.set('q', trimmed);
    if (opts?.titleGuess?.trim()) params.set('title', opts.titleGuess.trim());
    if (opts?.artistGuess?.trim()) params.set('artist', opts.artistGuess.trim());
    if (opts?.durationSec && opts.durationSec > 0) {
      params.set('duration', String(Math.round(opts.durationSec)));
    }
    if (validVideoId) params.set('videoId', validVideoId);
    if (opts?.lang) params.set('lang', opts.lang);
    if (mobile) params.set('mobile', '1');

    const res = await fetch(`/api/lyrics/resolve?${params.toString()}`, {
      signal: timeoutCtrl.signal,
    });
    const data = (await res.json()) as { tracks?: LrclibTrack[]; error?: string };

    if (res.ok) {
      return { tracks: (data.tracks ?? []).filter((t) => t.syncedLyrics || t.plainLyrics), error: null };
    }
    serverErrorMsg = data.error ?? `Status ${res.status}`;
  } catch (err) {
    if (opts?.signal?.aborted) throw err;
    // "Took too long" is not "does not exist": say so, and offer another try. Phones ask LRCLIB directly first.
    if (timedOut && !mobile) {
      return { tracks: [], error: 'Pencarian liriknya terlalu lama. Coba lagi sebentar.' };
    }
    serverErrorMsg = timedOut
      ? 'Koneksi lambat'
      : describeNetworkError(err, 'Koneksi terputus');
  } finally {
    clearTimeout(timeoutId);
    opts?.signal?.removeEventListener('abort', forwardCallerAbort);
  }

  // Browser direct LRCLIB fallback if proxy failed fast (or, on mobile, also when it timed out)
  if (serverErrorMsg && trimmed && (!timedOut || mobile)) {
    const directCtrl = new AbortController();
    const directTimer = setTimeout(() => directCtrl.abort(), mobile ? 4000 : 1200);
    opts?.signal?.addEventListener('abort', () => directCtrl.abort(), { once: true });
    try {
      const directRes = await fetch(
        `https://lrclib.net/api/search?q=${encodeURIComponent(trimmed)}`,
        {
          headers: {
            'X-User-Agent': 'DugonginAja/1.0.0 (https://dugonginaja.vercel.app)',
            Accept: 'application/json',
          },
          signal: directCtrl.signal,
        }
      );
      if (directRes.ok) {
        const raw = (await directRes.json()) as LrclibTrack[];
        const rank = (t: LrclibTrack) =>
          scoreTrackMatch(t, opts?.titleGuess || trimmed, opts?.artistGuess ?? '', opts?.durationSec);
        const tracks = (Array.isArray(raw) ? raw : [])
          .filter((t) => t.syncedLyrics || t.plainLyrics)
          .sort((a, b) => rank(b) - rank(a));
        if (tracks.length > 0) return { tracks, error: null };
        serverErrorMsg = null;
      }
    } catch (err) {
      if (opts?.signal?.aborted) throw err;
    } finally {
      clearTimeout(directTimer);
    }
  }

  return {
    tracks: [],
    error: serverErrorMsg
      ? 'Liriknya belum bisa dimuat. Coba lagi, atau tempel lirikmu sendiri.'
      : null,
  };
}

/** Tries each search text until one has lyrics. Throws only when `signal` was aborted. */
export async function findLyrics(
  song: SongInfo,
  request: { videoId?: string; durationSec?: number; queries: string[] },
  signal: AbortSignal
): Promise<SearchOutcome> {
  const queries = request.queries
    .map((q) => q.trim())
    .filter((q, i, all) => q && all.findIndex((other) => other.toLowerCase() === q.toLowerCase()) === i);
  let outcome: SearchOutcome = { tracks: [], error: null };
  for (const query of queries.length > 0 ? queries : ['']) {
    outcome = await fetchLyricsResilient(query, {
      signal,
      artistGuess: song.artist,
      titleGuess: song.title,
      durationSec: request.durationSec || song.studioSec || undefined,
      videoId: request.videoId,
      lang: song.lang,
    });
    if (outcome.tracks.length > 0 || outcome.error) return outcome;
  }
  return outcome;
}
