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
import { fetchNetEaseLyrics } from '@/lib/server/netease-lyrics';
import {
  extractLyricsFromDescription,
  fetchCaptionTrackAsLrc,
  fetchYouTubePlayerPayload,
  type YouTubePlayerPayload,
} from '@/lib/server/youtube-captions';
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

const TIER_TIMEOUT_MS = 3500;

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
    source: 'lrclib',
    sourceLabel: 'LRCLIB',
  };
}

function hashVideoIdToNegativeId(videoId: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < videoId.length; i++) {
    h ^= videoId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return -Math.max(1000, Math.abs(h | 0));
}

async function fetchLrclibJson(
  url: string,
  timeoutMs = TIER_TIMEOUT_MS
): Promise<RawLrclibRecord[] | RawLrclibRecord | null> {
  if (timeoutMs < 200) return null;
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

  const fallbackSplit = rawQuery
    ? extractCleanArtistAndTitle(rawQuery, rawArtistParam)
    : { cleanArtist: '', cleanTitle: '' };
  const titleSplit = rawTitleParam
    ? extractCleanArtistAndTitle(rawTitleParam, rawArtistParam)
    : null;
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

  const isMobile =
    searchParams.get('mobile') === '1' ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(request.headers.get('user-agent') ?? '');
  const deadlineMs = Date.now() + (isMobile ? 13000 : 10500);
  const remainingMs = () => Math.max(0, deadlineMs - Date.now());
  const plainBackups: LrclibTrack[] = [];

  // TIER 1A: Strict LRCLIB Lookup (sanitized artist + title, synced LRC)
  if (cleanedArtist && cleanedTitle && remainingMs() >= 300) {
    const t1Budget = Math.min(TIER_TIMEOUT_MS, remainingMs());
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
        source: 'lrclib' as const,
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
        source: 'lrclib',
        sourceLabel: 'LRCLIB',
        cleanedTitle,
        cleanedArtist,
        tracks: tier1Synced,
      });
    }

    plainBackups.push(...tier1Tracks);
  }

  // TIER 1B: LRCLIB Fuzzy Title-Dominant Search (clean title, synced LRC)
  if (cleanedTitle && remainingMs() >= 300) {
    const fuzzyBudget = Math.min(3000, remainingMs());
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

    const batchResults = await Promise.all(fuzzyUrls.map((u) => fetchLrclibJson(u, fuzzyBudget)));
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
      if (a.artistMatched !== b.artistMatched) return a.artistMatched ? -1 : 1;
      if (Math.abs(b.titleSim - a.titleSim) > 0.03) return b.titleSim - a.titleSim;
      if (a.durDiff !== null && b.durDiff !== null) return a.durDiff - b.durDiff;
      return b.titleSim - a.titleSim;
    });

    const fuzzyTracks: LrclibTrack[] = candidates.map(({ track, titleSim }) => ({
      ...track,
      source: 'lrclib',
      sourceLabel: 'LRCLIB',
      sourceTier: 1,
      titleSimilarity: Number(titleSim.toFixed(3)),
    }));

    const fuzzySynced = fuzzyTracks.filter((t) => hasSyncedLrcTimestamps(t.syncedLyrics));
    if (fuzzySynced.length > 0) {
      return NextResponse.json({
        tier: 1,
        source: 'lrclib',
        sourceLabel: 'LRCLIB',
        cleanedTitle,
        cleanedArtist,
        tracks: fuzzySynced,
      });
    }

    plainBackups.push(...fuzzyTracks);
  }

  // Fetch InnerTube player payload once so Tiers 2, 4, and 5 share a single upstream call
  let playerPayload: YouTubePlayerPayload | null = null;
  const ensurePlayerPayload = async (): Promise<YouTubePlayerPayload | null> => {
    if (!validVideoId) return null;
    if (playerPayload) return playerPayload;
    if (remainingMs() < 350) return null;
    playerPayload = await fetchYouTubePlayerPayload(
      validVideoId,
      Math.min(TIER_TIMEOUT_MS, remainingMs())
    );
    return playerPayload;
  };

  // TIER 2: YouTube Manual Captions (non-ASR strictly; converts cues to synced LRC)
  if (validVideoId && remainingMs() >= 400) {
    const payload = await ensurePlayerPayload();
    if (payload && remainingMs() >= 300) {
      const manualCaption = await fetchCaptionTrackAsLrc(
        payload,
        'manual',
        Math.min(3000, remainingMs())
      );
      if (manualCaption?.lrc) {
        const captionTitle =
          cleanedTitle ||
          sanitizeMusicTitle(manualCaption.title ?? '') ||
          manualCaption.title ||
          'Lirik Video';
        const captionArtist =
          cleanedArtist || cleanAuthorName(manualCaption.author ?? '') || 'YouTube Captions';
        const track: LrclibTrack = {
          id: hashVideoIdToNegativeId(validVideoId, 2),
          trackName: captionTitle,
          artistName: captionArtist,
          albumName: 'Subtitles',
          duration: targetDuration > 0 ? targetDuration : null,
          instrumental: false,
          syncedLyrics: manualCaption.lrc,
          plainLyrics: null,
          source: 'youtube-manual',
          sourceLabel: 'YouTube Captions',
          sourceTier: 2,
          titleSimilarity: 1,
        };
        return NextResponse.json({
          tier: 2,
          source: 'youtube-manual',
          sourceLabel: 'YouTube Captions',
          cleanedTitle: captionTitle,
          tracks: [track, ...dedupeTracks(plainBackups)],
        });
      }
    }
  }

  // TIER 3: NetEase Cloud Music (synced LRC, strong coverage for Asian / K-Pop / J-Pop / anime tracks)
  if (cleanedTitle && remainingMs() >= 450) {
    const netease = await fetchNetEaseLyrics(
      cleanedTitle,
      cleanedArtist,
      targetDuration,
      Math.min(TIER_TIMEOUT_MS, remainingMs())
    );
    if (netease?.isSynced) {
      return NextResponse.json({
        tier: 3,
        source: 'netease',
        sourceLabel: 'NetEase Cloud Music',
        cleanedTitle,
        cleanedArtist,
        tracks: [netease.track, ...dedupeTracks(plainBackups)],
      });
    }
    if (netease?.track) {
      plainBackups.push(netease.track);
    }
  }

  // TIER 4A: Curated plain backups from LRCLIB / NetEase (preferred over scraped descriptions)
  const dedupedPlain = dedupeTracks(plainBackups);
  if (dedupedPlain.length > 0) {
    const top = dedupedPlain[0];
    return NextResponse.json({
      tier: top.source === 'netease' ? 3 : 1,
      source: top.source ?? 'lrclib',
      sourceLabel: top.sourceLabel ?? 'LRCLIB',
      cleanedTitle,
      tracks: dedupedPlain,
    });
  }

  // TIER 4B: YouTube Video Description heuristic (unsynced plain lyrics from reused player payload)
  if (validVideoId) {
    const payload = await ensurePlayerPayload();
    const descLyrics = extractLyricsFromDescription(payload?.shortDescription);
    if (descLyrics) {
      const descTitle =
        cleanedTitle || sanitizeMusicTitle(payload?.title ?? '') || payload?.title || 'Lirik Video';
      const descArtist =
        cleanedArtist || cleanAuthorName(payload?.author ?? '') || 'Deskripsi YouTube';
      const descTrack: LrclibTrack = {
        id: hashVideoIdToNegativeId(validVideoId, 4),
        trackName: descTitle,
        artistName: descArtist,
        albumName: 'Deskripsi Video',
        duration: targetDuration > 0 ? targetDuration : null,
        instrumental: false,
        syncedLyrics: null,
        plainLyrics: descLyrics,
        source: 'youtube-description',
        sourceLabel: 'Deskripsi YouTube',
        sourceTier: 4,
        titleSimilarity: 1,
      };
      return NextResponse.json({
        tier: 4,
        source: 'youtube-description',
        sourceLabel: 'Deskripsi YouTube',
        cleanedTitle: descTitle,
        tracks: [descTrack],
      });
    }
  }

  // TIER 5: YouTube Auto-Captions (ASR) as last safety net with explicit low-accuracy flag
  if (validVideoId && remainingMs() >= 350) {
    const payload = await ensurePlayerPayload();
    if (payload) {
      const asrCaption = await fetchCaptionTrackAsLrc(
        payload,
        'asr',
        Math.min(3000, remainingMs())
      );
      if (asrCaption?.lrc) {
        const captionTitle =
          cleanedTitle ||
          sanitizeMusicTitle(asrCaption.title ?? '') ||
          asrCaption.title ||
          'Lirik Video';
        const captionArtist =
          cleanedArtist || cleanAuthorName(asrCaption.author ?? '') || 'YouTube Auto-Captions';
        const asrTrack: LrclibTrack = {
          id: hashVideoIdToNegativeId(validVideoId, 5),
          trackName: captionTitle,
          artistName: captionArtist,
          albumName: 'Auto Subtitles',
          duration: targetDuration > 0 ? targetDuration : null,
          instrumental: false,
          syncedLyrics: asrCaption.lrc,
          plainLyrics: null,
          source: 'youtube-asr',
          sourceLabel: 'YouTube Auto-Captions',
          sourceTier: 5,
          titleSimilarity: 1,
        };
        return NextResponse.json({
          tier: 5,
          source: 'youtube-asr',
          sourceLabel: 'YouTube Auto-Captions',
          isAutoGenerated: true,
          cleanedTitle: captionTitle,
          tracks: [asrTrack],
        });
      }
    }
  }

  // Emergency plain lyrics fallback (lyrics.ovh)
  if (cleanedArtist && cleanedTitle && remainingMs() >= 300) {
    const ovhUrl = `https://api.lyrics.ovh/v1/${encodeURIComponent(
      cleanedArtist
    )}/${encodeURIComponent(cleanedTitle)}`;
    try {
      const { status, body } = await getTextIpv4(ovhUrl, {
        timeoutMs: Math.min(1200, remainingMs()),
      });
      if (status >= 200 && status < 300) {
        const parsed = JSON.parse(body) as { lyrics?: string };
        const plain = (parsed.lyrics ?? '').trim();
        if (plain) {
          return NextResponse.json({
            tier: 4,
            source: 'lyrics-ovh',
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
                source: 'lyrics-ovh',
                sourceLabel: 'Lyrics.ovh',
                sourceTier: 4,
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
