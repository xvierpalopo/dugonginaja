import {
  computeTitleSimilarity,
  hasSyncedLrcTimestamps,
  normalizeComparableText,
} from '@/lib/lyrics/sanitize-title';
import type { LrclibTrack } from '@/lib/types';
import { getTextIpv4 } from './http-ipv4';

interface NetEaseSong {
  id?: number;
  name?: string;
  duration?: number;
  artists?: Array<{ name?: string }>;
  ar?: Array<{ name?: string }>;
  album?: { name?: string };
  al?: { name?: string };
}

interface NetEaseSearchResponse {
  result?: {
    songs?: NetEaseSong[];
  };
}

interface NetEaseLyricResponse {
  lrc?: { lyric?: string };
  nolyric?: boolean;
  uncollected?: boolean;
}

const NETEASE_HEADERS = {
  Referer: 'https://music.163.com/',
  Accept: 'application/json',
};

const NETEASE_CREDIT_LINE_RE =
  /^(?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]\s*)?(?:作词|作曲|编曲|制作人|监制|混音|母带|录音|出品|发行|策划|统筹|OP|SP)\s*[:：]/i;

/**
 * Strips NetEase JSON metadata rows and leading CJK credit tags from raw LRC text.
 */
export function cleanNetEaseLyrics(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const cleaned: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) continue;
    if (NETEASE_CREDIT_LINE_RE.test(trimmed)) continue;
    cleaned.push(trimmed);
  }

  return cleaned.join('\n').trim();
}

function hashNetEaseId(songId: number): number {
  return 900_000_000 + Math.abs(Math.floor(songId) % 99_999_999);
}

export async function fetchNetEaseLyrics(
  cleanedTitle: string,
  cleanedArtist: string,
  targetDurationSec: number,
  budgetMs = 3500
): Promise<{ track: LrclibTrack; isSynced: boolean } | null> {
  if (!cleanedTitle.trim() || budgetMs < 400) return null;

  const deadlineMs = Date.now() + budgetMs;
  const searchQuery = cleanedArtist ? `${cleanedArtist} ${cleanedTitle}` : cleanedTitle;
  const searchUrl = `https://music.163.com/api/search/get/web?csrf_token=&hlpretag=&hlposttag=&s=${encodeURIComponent(
    searchQuery
  )}&type=1&offset=0&total=true&limit=8`;

  let songs: NetEaseSong[] = [];
  try {
    const { status, body } = await getTextIpv4(searchUrl, {
      timeoutMs: Math.min(2000, Math.max(350, deadlineMs - Date.now())),
      headers: NETEASE_HEADERS,
    });
    if (status < 200 || status >= 300) return null;
    const parsed = JSON.parse(body) as NetEaseSearchResponse;
    songs = Array.isArray(parsed?.result?.songs) ? parsed.result.songs : [];
  } catch {
    return null;
  }

  if (songs.length === 0) return null;

  const normArtist = cleanedArtist ? normalizeComparableText(cleanedArtist) : '';
  const scored = songs
    .map((song) => {
      const id = Number(song.id ?? 0);
      const name = String(song.name ?? '').trim();
      const artistList = song.artists ?? song.ar ?? [];
      const artistName = artistList
        .map((a) => String(a.name ?? '').trim())
        .filter(Boolean)
        .join(', ');
      const durationSec =
        typeof song.duration === 'number' && song.duration > 0
          ? Math.round(song.duration / 1000)
          : null;
      const albumName = song.album?.name ?? song.al?.name ?? null;

      const titleSim = computeTitleSimilarity(cleanedTitle, name);
      const normCandidateArtist = normalizeComparableText(artistName);
      const artistMatched = Boolean(
        normArtist &&
          normCandidateArtist &&
          (normCandidateArtist === normArtist ||
            normCandidateArtist.includes(normArtist) ||
            normArtist.includes(normCandidateArtist))
      );
      const durDiff =
        targetDurationSec > 0 && durationSec !== null
          ? Math.abs(durationSec - targetDurationSec)
          : null;

      let score = titleSim * 100;
      if (artistMatched) score += 30;
      if (durDiff !== null) {
        if (durDiff <= 5) score += 20;
        else if (durDiff <= 15) score += 10;
        else if (durDiff > 25) score -= 40;
      }

      return { id, name, artistName, albumName, durationSec, titleSim, durDiff, score };
    })
    .filter((c) => c.id > 0 && c.name && c.titleSim >= 0.65 && (c.durDiff === null || c.durDiff <= 30))
    .sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (!best) return null;

  const rem = deadlineMs - Date.now();
  if (rem < 300) return null;

  try {
    const lyricUrl = `https://music.163.com/api/song/lyric?id=${encodeURIComponent(
      String(best.id)
    )}&lv=1&kv=1&tv=-1`;
    const { status, body } = await getTextIpv4(lyricUrl, {
      timeoutMs: Math.min(1800, rem),
      headers: NETEASE_HEADERS,
    });
    if (status < 200 || status >= 300) return null;

    const parsed = JSON.parse(body) as NetEaseLyricResponse;
    if (parsed.nolyric || parsed.uncollected || !parsed.lrc?.lyric) return null;

    const cleaned = cleanNetEaseLyrics(parsed.lrc.lyric);
    if (!cleaned || cleaned.split('\n').length < 3) return null;

    const isSynced = hasSyncedLrcTimestamps(cleaned);
    return {
      isSynced,
      track: {
        id: hashNetEaseId(best.id),
        trackName: best.name,
        artistName: best.artistName || cleanedArtist || 'Artis Tidak Diketahui',
        albumName: best.albumName,
        duration: best.durationSec,
        instrumental: false,
        syncedLyrics: isSynced ? cleaned : null,
        plainLyrics: isSynced ? null : cleaned,
        source: 'netease',
        sourceLabel: 'NetEase Cloud Music',
        sourceTier: 3,
        titleSimilarity: Number(best.titleSim.toFixed(3)),
      },
    };
  } catch {
    return null;
  }
}
