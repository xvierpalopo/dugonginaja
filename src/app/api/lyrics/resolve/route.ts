import { NextResponse } from 'next/server';
import {
  computeTitleSimilarity,
  extractCleanArtistAndTitle,
  hasSyncedLrcTimestamps,
  isLabelChannelName,
  normalizeComparableText,
  sanitizeArtistPrimary,
  sanitizeMusicTitle,
} from '@/lib/lyrics/sanitize-title';
import { cleanAuthorName } from '@/lib/lyrics/youtube-title';
import { getTextIpv4 } from '@/lib/server/http-ipv4';
import { fetchYouTubeCaptionsAsLrc } from '@/lib/server/youtube-captions';
import type { LrclibTrack } from '@/lib/types';

interface RawLrclibRecord {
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

const LRCLIB_HEADERS = {
  'User-Agent': 'DugonginAja/1.0.0 (https://dugonginaja.vercel.app)',
  Accept: 'application/json',
};

function mapRawLrclib(item: RawLrclibRecord): LrclibTrack {
  return {
    id: Number(item.id),
    trackName: item.trackName || item.name || 'Tanpa Judul',
    artistName: item.artistName || 'Artis Tidak Diketahui',
    albumName: item.albumName ?? null,
    duration: typeof item.duration === 'number' ? item.duration : null,
    instrumental: Boolean(item.instrumental),
    syncedLyrics: item.syncedLyrics ?? null,
    plainLyrics: item.plainLyrics ?? null,
  };
}

function hashVideoIdToNegativeId(videoId: string): number {
  let h = 2166136261;
  for (let i = 0; i < videoId.length; i++) {
    h ^= videoId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return -Math.max(1000, Math.abs(h | 0));
}

async function fetchLrclibJson(
  url: string,
  timeoutMs = 1100
): Promise<RawLrclibRecord[] | RawLrclibRecord | null> {
  if (timeoutMs < 150) return null;
  try {
    const { status, body } = await getTextIpv4(url, {
      timeoutMs,
      headers: LRCLIB_HEADERS,
    });
    if (status < 200 || status >= 300) return null;
    return JSON.parse(body) as RawLrclibRecord[] | RawLrclibRecord;
  } catch {
    return null;
  }
}

function dedupeTracks(tracks: LrclibTrack[]): LrclibTrack[] {
  const seen = new Set<number>();
  const out: LrclibTrack[] = [];
  for (const t of tracks) {
    if (seen.has(t.id)) continue;
    if (!t.syncedLyrics && !t.plainLyrics) continue;
    if (t.instrumental) continue;
    seen.add(t.id);
    out.push(t);
  }
  return out;
}

function computeCombinedOrTitleSimilarity(
  cleanedTitle: string,
  hasExplicitArtist: boolean,
  candidateTrackName: string,
  candidateArtistName: string
): number {
  const direct = computeTitleSimilarity(cleanedTitle, candidateTrackName);
  if (direct >= 0.8 || hasExplicitArtist) {
    return direct;
  }

  // If the caller passed an unsplit string (e.g. "Why Don't We 8 Letters"),
  // strip a matching candidate artist token before scoring title similarity.
  const normQuery = normalizeComparableText(cleanedTitle);
  const normArtist = normalizeComparableText(cleanAuthorName(candidateArtistName));
  if (normArtist && normQuery.includes(normArtist)) {
    const stripped = normQuery.replace(normArtist, ' ').replace(/\s+/g, ' ').trim();
    if (stripped) {
      return Math.max(direct, computeTitleSimilarity(stripped, candidateTrackName));
    }
  }
  return direct;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawQuery = (searchParams.get('q') ?? '').trim();
  const rawTitleParam = (searchParams.get('title') ?? '').trim();
  const rawArtistParam = (searchParams.get('artist') ?? '').trim();
  const rawVideoId = (searchParams.get('videoId') ?? '').trim();
  const targetDurationRaw = Number(searchParams.get('duration') ?? 0);
  const targetDuration = Number.isFinite(targetDurationRaw) && targetDurationRaw > 0
    ? targetDurationRaw
    : 0;

  const fallbackSplit = rawQuery ? extractCleanArtistAndTitle(rawQuery, rawArtistParam) : { cleanArtist: '', cleanTitle: '' };
  const titleSplit = rawTitleParam ? extractCleanArtistAndTitle(rawTitleParam, rawArtistParam) : null;
  const cleanedTitle =
    titleSplit?.cleanTitle ||
    sanitizeMusicTitle(rawTitleParam) ||
    fallbackSplit.cleanTitle ||
    sanitizeMusicTitle(rawQuery) ||
    rawQuery;
  const primaryParamArtist =
    sanitizeArtistPrimary(rawArtistParam) || cleanAuthorName(rawArtistParam);
  const extractedArtist = titleSplit?.cleanArtist || fallbackSplit.cleanArtist;
  const cleanedArtist =
    extractedArtist && (!primaryParamArtist || isLabelChannelName(primaryParamArtist))
      ? extractedArtist
      : primaryParamArtist || extractedArtist;
  const hasExplicitArtist = Boolean(cleanedArtist);
  const validVideoId = /^[A-Za-z0-9_-]{11}$/.test(rawVideoId) ? rawVideoId : '';

  if (!cleanedTitle && !validVideoId) {
    return NextResponse.json(
      { error: 'Judul lagu atau videoId wajib diisi.', tracks: [] },
      { status: 400 }
    );
  }

  // Phones get a longer budget (client waits longer too, see lyricWaitMs); desktop stays at 2.45s total
  const isMobile =
    searchParams.get('mobile') === '1' ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(request.headers.get('user-agent') ?? '');
  const deadlineMs = Date.now() + (isMobile ? 6200 : 2450);
  const remainingMs = () => Math.max(0, deadlineMs - Date.now());
  const plainBackups: LrclibTrack[] = [];

  // TIER 1: Strict LRCLIB Lookup (sanitized artist + sanitized title, max 1200ms; 3500ms on mobile)
  if (cleanedArtist && cleanedTitle && remainingMs() >= 250) {
    const t1Budget = Math.min(isMobile ? 3500 : 1200, remainingMs());
    const strictGetUrl = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(
      cleanedArtist
    )}&track_name=${encodeURIComponent(cleanedTitle)}`;
    const strictSearchUrl = `https://lrclib.net/api/search?track_name=${encodeURIComponent(
      cleanedTitle
    )}&artist_name=${encodeURIComponent(cleanedArtist)}`;

    const [getRes, searchRes] = await Promise.all([
      fetchLrclibJson(strictGetUrl, t1Budget),
      fetchLrclibJson(strictSearchUrl, t1Budget),
    ]);

    const tier1Raw: RawLrclibRecord[] = [];
    if (getRes && !Array.isArray(getRes)) tier1Raw.push(getRes);
    if (Array.isArray(searchRes)) tier1Raw.push(...searchRes);

    const tier1Tracks = dedupeTracks(tier1Raw.map(mapRawLrclib))
      .filter((t) => {
        if (targetDuration > 0 && typeof t.duration === 'number' && t.duration > 0) {
          return Math.abs(t.duration - targetDuration) <= 18;
        }
        return true;
      })
      .map((t) => ({
        ...t,
        sourceLabel: 'LRCLIB',
        sourceTier: 1 as const,
        titleSimilarity: computeTitleSimilarity(cleanedTitle, t.trackName),
      }));

    const tier1Synced = tier1Tracks.filter((t) => hasSyncedLrcTimestamps(t.syncedLyrics));
    if (tier1Synced.length > 0) {
      tier1Synced.sort((a, b) => {
        if (targetDuration > 0 && a.duration && b.duration) {
          return Math.abs(a.duration - targetDuration) - Math.abs(b.duration - targetDuration);
        }
        return (b.titleSimilarity ?? 0) - (a.titleSimilarity ?? 0);
      });
      return NextResponse.json({
        tier: 1,
        sourceLabel: 'LRCLIB',
        cleanedTitle,
        cleanedArtist,
        tracks: tier1Synced,
      });
    }

    plainBackups.push(...tier1Tracks);
  }

  // TIER 2: Title-Dominant Fuzzy Search (Ignore Artist Lock, max 1000ms)
  if (cleanedTitle && remainingMs() >= 200) {
    const t2Budget = Math.min(1000, remainingMs());
    const fuzzyUrls = [`https://lrclib.net/api/search?q=${encodeURIComponent(cleanedTitle)}`];
    const combinedArtistTitle = cleanedArtist ? `${cleanedArtist} ${cleanedTitle}`.trim() : '';
    if (combinedArtistTitle && combinedArtistTitle.toLowerCase() !== cleanedTitle.toLowerCase()) {
      fuzzyUrls.push(`https://lrclib.net/api/search?q=${encodeURIComponent(combinedArtistTitle)}`);
    }
    if (rawQuery) {
      const sanRaw = sanitizeMusicTitle(rawQuery) || rawQuery;
      if (
        sanRaw.toLowerCase() !== cleanedTitle.toLowerCase() &&
        sanRaw.toLowerCase() !== combinedArtistTitle.toLowerCase()
      ) {
        fuzzyUrls.push(`https://lrclib.net/api/search?q=${encodeURIComponent(sanRaw)}`);
      }
    }

    const batchResults = await Promise.all(fuzzyUrls.map((u) => fetchLrclibJson(u, t2Budget)));
    const combinedRaw: RawLrclibRecord[] = [];
    for (const res of batchResults) {
      if (Array.isArray(res)) combinedRaw.push(...res);
    }

    const normCleanArtist = cleanedArtist ? normalizeComparableText(cleanedArtist) : '';
    const candidates = dedupeTracks(combinedRaw.map(mapRawLrclib))
      .map((track) => {
        const titleSim = computeCombinedOrTitleSimilarity(
          cleanedTitle,
          hasExplicitArtist,
          track.trackName,
          track.artistName
        );
        const normTrackArtist = normalizeComparableText(cleanAuthorName(track.artistName));
        const artistMatched = Boolean(
          normCleanArtist &&
            normTrackArtist &&
            (normTrackArtist === normCleanArtist ||
              normTrackArtist.includes(normCleanArtist) ||
              normCleanArtist.includes(normTrackArtist))
        );
        const durDiff =
          targetDuration > 0 && typeof track.duration === 'number' && track.duration > 0
            ? Math.abs(track.duration - targetDuration)
            : null;
        return { track, titleSim, artistMatched, durDiff };
      })
      .filter(({ titleSim, durDiff }) => {
        if (titleSim < 0.8) return false;
        if (durDiff !== null && durDiff > 18) return false;
        return true;
      });

    candidates.sort((a, b) => {
      const aSynced = hasSyncedLrcTimestamps(a.track.syncedLyrics) ? 1 : 0;
      const bSynced = hasSyncedLrcTimestamps(b.track.syncedLyrics) ? 1 : 0;
      if (aSynced !== bSynced) return bSynced - aSynced;

      if (a.artistMatched !== b.artistMatched) {
        return a.artistMatched ? -1 : 1;
      }

      if (Math.abs(b.titleSim - a.titleSim) > 0.03) {
        return b.titleSim - a.titleSim;
      }
      if (a.durDiff !== null && b.durDiff !== null) {
        return a.durDiff - b.durDiff;
      }
      return b.titleSim - a.titleSim;
    });

    const tier2Tracks: LrclibTrack[] = candidates.map(({ track, titleSim }) => ({
      ...track,
      sourceLabel: 'LRCLIB',
      sourceTier: 2,
      titleSimilarity: Number(titleSim.toFixed(3)),
    }));

    const tier2Synced = tier2Tracks.filter((t) => hasSyncedLrcTimestamps(t.syncedLyrics));
    if (tier2Synced.length > 0) {
      return NextResponse.json({
        tier: 2,
        sourceLabel: 'LRCLIB',
        cleanedTitle,
        cleanedArtist,
        tracks: tier2Synced,
      });
    }

    plainBackups.push(...tier2Tracks);
  }

  // TIER 3: YouTube Auto-Subtitle / TimedText Extractor (Universal Fallback)
  if (validVideoId && remainingMs() >= 250) {
    const caption = await fetchYouTubeCaptionsAsLrc(validVideoId, remainingMs());
    if (caption && caption.lrc) {
      const captionTitle =
        cleanedTitle || sanitizeMusicTitle(caption.title ?? '') || caption.title || 'Lirik Video';
      const captionArtist =
        cleanedArtist || cleanAuthorName(caption.author ?? '') || 'YouTube Captions';
      const captionTrack: LrclibTrack = {
        id: hashVideoIdToNegativeId(validVideoId),
        trackName: captionTitle,
        artistName: captionArtist,
        albumName: caption.isAutoGenerated ? 'Auto Subtitles' : 'Subtitles',
        duration: targetDuration > 0 ? targetDuration : null,
        instrumental: false,
        syncedLyrics: caption.lrc,
        plainLyrics: null,
        sourceLabel: 'YouTube Captions',
        sourceTier: 3,
        titleSimilarity: 1,
      };

      const dedupedBackups = dedupeTracks(plainBackups);
      return NextResponse.json({
        tier: 3,
        sourceLabel: 'YouTube Captions',
        cleanedTitle: captionTitle,
        tracks: [captionTrack, ...dedupedBackups],
      });
    }
  }

  // Plain Lyrics Emergency Fallback (LRCLIB plain -> lyrics.ovh)
  const dedupedPlain = dedupeTracks(plainBackups);
  if (dedupedPlain.length > 0) {
    return NextResponse.json({
      tier: 2,
      sourceLabel: 'LRCLIB',
      cleanedTitle,
      tracks: dedupedPlain,
    });
  }

  if (cleanedArtist && cleanedTitle && remainingMs() >= 250) {
    const ovhUrl = `https://api.lyrics.ovh/v1/${encodeURIComponent(
      cleanedArtist
    )}/${encodeURIComponent(cleanedTitle)}`;
    try {
      const { status, body } = await getTextIpv4(ovhUrl, {
        timeoutMs: Math.min(600, remainingMs()),
      });
      if (status >= 200 && status < 300) {
        const parsed = JSON.parse(body) as { lyrics?: string };
        const plain = (parsed.lyrics ?? '').trim();
        if (plain) {
          return NextResponse.json({
            tier: 2,
            sourceLabel: 'Lyrics.ovh',
            cleanedTitle,
            tracks: [
              {
                id: Date.now(),
                trackName: cleanedTitle,
                artistName: cleanedArtist,
                albumName: null,
                duration: targetDuration > 0 ? targetDuration : null,
                instrumental: false,
                syncedLyrics: null,
                plainLyrics: plain,
                sourceLabel: 'Lyrics.ovh',
                sourceTier: 2,
              } satisfies LrclibTrack,
            ],
          });
        }
      }
    } catch {
      // Ignore lyrics.ovh timeout
    }
  }

  return NextResponse.json({
    tier: 0,
    sourceLabel: 'Tidak Ditemukan',
    cleanedTitle,
    tracks: [],
  });
}
