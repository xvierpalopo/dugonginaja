'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { YouTubePlayerHandle } from '@/components/YouTubeMiniPlayer';
import {
  findClosestYouTubeTrack,
  useSmartAudioPlayer,
} from '@/hooks/useSmartAudioPlayer';
import { useEngineEpoch } from '@/hooks/useEngineState';
import { applyCustomDictToTokens, type CustomDictMap } from '@/lib/custom-dict';
import {
  buildFavoriteTrackKey,
  isTrackFavorited,
  loadFavoriteTracks,
  toggleFavoriteTrack,
  type FavoriteTrackRecord,
} from '@/lib/favorites';
import type { HistoryItem } from '@/lib/history';
import {
  processLyricsInBatches,
  type BatchCancelToken,
} from '@/lib/lyrics/batch-phonetics';
import {
  extractYouTubeVideoId,
  findActiveLineIndex,
  parseLrcLyrics,
} from '@/lib/lyrics/lrc-parser';
import { detectMusicPlatformUrl } from '@/lib/lyrics/music-url';
import {
  DEFAULT_KARAOKE_TRACK,
  type DemoLrcTrack,
} from '@/lib/lyrics/samples';
import { cleanYouTubeTitle } from '@/lib/lyrics/youtube-title';
import { isMobileClient, lyricWaitMs } from '@/lib/mobile';
import { describeNetworkError } from '@/lib/network-errors';
import type {
  KaraokeSyncSource,
  LrclibTrack,
  LyricSourceId,
  ParsedLyricLine,
  ProcessedLyricLine,
  QueueTrackItem,
  ReadingStyle,
  ResolvedMusicTrack,
  SourceLanguageSelection,
  SpotifyCurrentlyPlaying,
  SpotifyTrackItem,
  TargetScript,
  YouTubeSearchResult,
} from '@/lib/types';

const KARAOKE_VOLUME_KEY = 'dugongin-karaoke-volume';
const KARAOKE_MUTED_KEY = 'dugongin-karaoke-muted';

export interface SearchOutcome {
  tracks: LrclibTrack[];
  error: string | null;
  sourceLabel?: string;
  tier?: number;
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
    if (mobile) params.set('mobile', '1');

    const res = await fetch(`/api/lyrics/resolve?${params.toString()}`, {
      signal: timeoutCtrl.signal,
    });
    const data = (await res.json()) as {
      tracks?: LrclibTrack[];
      error?: string;
      sourceLabel?: string;
      tier?: number;
    };

    if (res.ok) {
      const tracks = (data.tracks ?? []).filter((t) =>
        Boolean(t.syncedLyrics || t.plainLyrics)
      );
      if (tracks.length > 0) {
        return {
          tracks,
          error: null,
          sourceLabel: data.sourceLabel,
          tier: data.tier,
        };
      }
      return { tracks: [], error: null, sourceLabel: data.sourceLabel, tier: 0 };
    }
    serverErrorMsg = data.error ?? `Status ${res.status}`;
  } catch (err) {
    if (opts?.signal?.aborted) throw err;
    // Desktop gives up quietly; mobile still tries LRCLIB directly below before giving up.
    if (timedOut && !mobile) {
      return { tracks: [], error: null };
    }
    serverErrorMsg = timedOut
      ? 'Koneksi lambat'
      : describeNetworkError(err, 'Koneksi ke proksi server gagal');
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
        const tracks = (Array.isArray(raw) ? raw : []).filter((t) =>
          Boolean(t.syncedLyrics || t.plainLyrics)
        );
        if (tracks.length > 0) {
          return { tracks, error: null, sourceLabel: 'LRCLIB', tier: 2 };
        }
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
      ? `Gagal memuat lirik (${serverErrorMsg}). Anda tetap dapat menempel lirik manual di Pengaturan.`
      : null,
  };
}

interface UsePersistentKaraokePlayerOptions {
  selectedLang: SourceLanguageSelection;
  onSelectLang: (lang: SourceLanguageSelection) => void;
  readingStyle: ReadingStyle;
  targetScript?: TargetScript;
  protectEntities: boolean;
  convertEnglishInMixed: boolean;
  customDict: CustomDictMap;
  isSpotifyConnected: boolean;
  isSpotifyPremium: boolean;
  spotifyCurrentlyPlaying: SpotifyCurrentlyPlaying | null;
  onRefreshSpotifyPlaying: () => Promise<SpotifyCurrentlyPlaying | null>;
  onSpotifySdkFailed?: () => void;
  followSpotifyNonce: number;
  restoredHistory: HistoryItem | null;
  onRecordHistory?: (entry: {
    title: string;
    sourceText: string;
    youtubeUrl?: string;
    syncOffsetSec: number;
  }) => void;
  onRequestKaraokeStage?: () => void;
  /**
   * True on /karaoke and /karaoke/*. The bundled demo song is only run through the phonetic engine once Karaoke
   * has been opened (or the user picked a track): its Japanese lyrics would otherwise download the 17 MB
   * Kuromoji dictionary on every other page.
   */
  isKaraokeRoute: boolean;
}

/** Embed-blocked videos skipped automatically before asking the user (best + 4 alternatives). */
const YT_MAX_AUTO_FALLBACKS = 4;

export function usePersistentKaraokePlayer({
  selectedLang,
  onSelectLang,
  readingStyle,
  targetScript = 'id',
  protectEntities,
  convertEnglishInMixed,
  customDict,
  isSpotifyConnected,
  isSpotifyPremium,
  spotifyCurrentlyPlaying,
  onRefreshSpotifyPlaying,
  onSpotifySdkFailed,
  followSpotifyNonce,
  restoredHistory,
  onRecordHistory,
  onRequestKaraokeStage,
  isKaraokeRoute,
}: UsePersistentKaraokePlayerOptions) {
  const initialDemo = DEFAULT_KARAOKE_TRACK;

  const [stageBackground, setStageBackground] = useState<'video_blur' | 'ambient' | 'plain'>('video_blur');
  const [stageOverlayOpen, setStageOverlayOpen] = useState(false);
  const [showOriginalAbove, setShowOriginalAbove] = useState(true);

  const [rawLyricsText, setRawLyricsText] = useState<string>(initialDemo.lrc);
  const [trackMeta, setTrackMeta] = useState<{
    id: number | null;
    title: string;
    artist: string;
    isSynced: boolean;
    durationSec: number;
    lrcDurationSec: number | null;
    source?: LyricSourceId | null;
    sourceLabel: string | null;
    artworkUrl: string | null;
    spotifyUri: string | null;
  }>({
    id: initialDemo.lrclibId ?? null,
    title: initialDemo.title,
    artist: initialDemo.artist,
    isSynced: true,
    durationSec: initialDemo.durationSec,
    lrcDurationSec: initialDemo.lrcDurationSec ?? initialDemo.durationSec,
    source: 'demo',
    sourceLabel: initialDemo.youtubeVideoId ? 'LRCLIB · YouTube Audio' : 'Demo',
    artworkUrl: initialDemo.artworkUrl ?? null,
    spotifyUri: null,
  });

  const [versionMatches, setVersionMatches] = useState<LrclibTrack[]>([]);
  const [parsedLines, setParsedLines] = useState<ParsedLyricLine[]>(() =>
    parseLrcLyrics(initialDemo.lrc, initialDemo.durationSec).lines
  );
  // The untouched demo lines of the first render: while `parsedLines` is still this exact array, nobody picked a track.
  const [initialDemoLines] = useState(parsedLines);
  // Latched: once Karaoke was opened, background processing keeps running when navigating elsewhere.
  const [karaokeOpened, setKaraokeOpened] = useState(false);
  useEffect(() => {
    if (isKaraokeRoute) setKaraokeOpened(true);
  }, [isKaraokeRoute]);
  const shouldProcessLyrics = isKaraokeRoute || karaokeOpened || parsedLines !== initialDemoLines;
  const [processedLines, setProcessedLines] = useState<ProcessedLyricLine[]>([]);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(
    null
  );

  const [syncSource, setSyncSource] = useState<KaraokeSyncSource>(
    initialDemo.youtubeVideoId ? 'youtube' : 'timer'
  );
  const [playbackTime, setPlaybackTime] = useState(0);
  // Read inside callbacks so their identity does not change on every playback tick (~10x/s).
  const playbackTimeRef = useRef(0);
  playbackTimeRef.current = playbackTime;
  const [durationSec, setDurationSec] = useState(initialDemo.durationSec);
  const [isPlaying, setIsPlaying] = useState(false);
  const [offsetSec, setOffsetSec] = useState(0);
  const [autoTempoScale, setAutoTempoScale] = useState(false);
  const [activeVideoTitle, setActiveVideoTitle] = useState(
    initialDemo.youtubeVideoId ? `${initialDemo.artist} - ${initialDemo.title}` : ''
  );

  const [volume, setVolume] = useState<number>(85);
  const [muted, setMuted] = useState<boolean>(false);

  const [queue, setQueue] = useState<QueueTrackItem[]>(() =>
    initialDemo.youtubeVideoId
      ? [
          {
            key: buildFavoriteTrackKey({
              youtubeVideoId: initialDemo.youtubeVideoId,
              title: initialDemo.title,
              artist: initialDemo.artist,
            }),
            title: initialDemo.title,
            artist: initialDemo.artist,
            durationSeconds: initialDemo.durationSec,
            artworkUrl: initialDemo.artworkUrl ?? null,
            youtubeVideoId: initialDemo.youtubeVideoId,
            lang: initialDemo.lang,
          },
        ]
      : []
  );
  const [queueIndex, setQueueIndex] = useState<number>(initialDemo.youtubeVideoId ? 0 : -1);
  const [favorites, setFavorites] = useState<FavoriteTrackRecord[]>([]);

  const timerStartRef = useRef<number>(0);
  const timerBaseSecRef = useRef<number>(0);
  const timerRafRef = useRef<number | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState<string | null>(null);

  const ytPlayerRef = useRef<YouTubePlayerHandle | null>(null);
  const [ytSourceUrl, setYtSourceUrl] = useState(
    initialDemo.youtubeVideoId
      ? `https://www.youtube.com/watch?v=${initialDemo.youtubeVideoId}`
      : ''
  );
  const [ytVideoId, setYtVideoId] = useState(initialDemo.youtubeVideoId ?? '');
  const [ytVisible, setYtVisible] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [ytStatus, setYtStatus] = useState<string | null>(null);
  // Embed-fallback queue: ranked alternatives for the active video, tried in order when
  // YouTube refuses to embed it (player errors 100/101/150).
  const ytCandidatesRef = useRef<YouTubeSearchResult[]>([]);
  const ytFailedIdsRef = useRef<Set<string>>(new Set());
  const ytAutoFallbackCountRef = useRef(0);
  const ytLazySearchAllowedRef = useRef(true);
  const ytFallbackSeqRef = useRef(0);
  const ytVideoIdRef = useRef(ytVideoId);
  ytVideoIdRef.current = ytVideoId;
  const trackMetaRef = useRef(trackMeta);
  trackMetaRef.current = trackMeta;
  const [ytSourceFailed, setYtSourceFailed] = useState(false);
  const [ytFallbackNotice, setYtFallbackNotice] = useState<string | null>(null);
  const [resolvingLink, setResolvingLink] = useState(false);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsSelectError, setLyricsSelectError] = useState<string | null>(null);
  /** Set when a lyrics lookup failed because of the network; `run` repeats just that lookup (no playback reset). */
  const [lyricsRetry, setLyricsRetry] = useState<{ message: string; run: () => void } | null>(null);

  const ytDurationRef = useRef<number>(initialDemo.durationSec);
  const resolveSeqRef = useRef<number>(0);
  const activeResolvedRef = useRef<{
    title: string;
    artist: string;
    durationSeconds: number;
    artworkUrl: string | null;
    spotifyUri: string | null;
  } | null>(null);
  const companionTrackIdRef = useRef<string | null>(null);
  const lastFollowNonceRef = useRef<number>(0);
  const restoredSeqRef = useRef<string | null>(null);

  // Restore saved volume, mute, and favorites on mount
  useEffect(() => {
    setFavorites(loadFavoriteTracks());
    try {
      const savedVol = window.localStorage.getItem(KARAOKE_VOLUME_KEY);
      const savedMuted = window.localStorage.getItem(KARAOKE_MUTED_KEY);
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
          setVolume(parsed);
        }
      }
      if (savedMuted === 'true') {
        setMuted(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Persist volume & sync HTML5 audio element
  useEffect(() => {
    try {
      window.localStorage.setItem(KARAOKE_VOLUME_KEY, String(volume));
      window.localStorage.setItem(KARAOKE_MUTED_KEY, String(muted));
    } catch {
      // Ignore storage error
    }
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volume / 100));
      audioRef.current.muted = muted || volume === 0;
    }
  }, [volume, muted, audioUrl]);

  useEffect(() => {
    return () => {
      if (timerRafRef.current !== null) cancelAnimationFrame(timerRafRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  // Bumps when the user resets a failed phonetic engine: lyrics that could not be processed run again.
  const engineEpoch = useEngineEpoch();

  // Process phonetic batches
  useEffect(() => {
    const cancelToken: BatchCancelToken = { cancelled: false };

    // Demo song on a non-Karaoke page: stay idle (no engine work, no /dict/* download).
    if (!shouldProcessLyrics) return;

    if (parsedLines.length === 0) {
      setProcessedLines([]);
      setBatchProgress(null);
      return;
    }

    setBatchProgress({ done: 0, total: parsedLines.length });

    processLyricsInBatches(
      parsedLines,
      selectedLang,
      (done, total) => {
        if (!cancelToken.cancelled) {
          setBatchProgress({ done, total });
        }
      },
      cancelToken,
      protectEntities,
      readingStyle,
      convertEnglishInMixed,
      targetScript
    )
      .then((res) => {
        if (cancelToken.cancelled) return;
        setProcessedLines(res);
        setBatchProgress(null);
      })
      .catch(() => {
        if (!cancelToken.cancelled) {
          setBatchProgress(null);
        }
      });

    return () => {
      cancelToken.cancelled = true;
    };
  }, [
    parsedLines,
    shouldProcessLyrics,
    selectedLang,
    protectEntities,
    readingStyle,
    convertEnglishInMixed,
    targetScript,
    engineEpoch,
  ]);

  // Timer RAF loop
  useEffect(() => {
    if (syncSource !== 'timer' || !isPlaying) {
      if (timerRafRef.current !== null) cancelAnimationFrame(timerRafRef.current);
      return;
    }

    timerStartRef.current = performance.now();

    const tick = (now: number) => {
      const elapsed = (now - timerStartRef.current) / 1000;
      const next = timerBaseSecRef.current + elapsed;
      if (next >= durationSec) {
        setPlaybackTime(durationSec);
        timerBaseSecRef.current = durationSec;
        setIsPlaying(false);
        return;
      }
      setPlaybackTime(next);
      timerRafRef.current = requestAnimationFrame(tick);
    };

    timerRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (timerRafRef.current !== null) cancelAnimationFrame(timerRafRef.current);
    };
  }, [syncSource, isPlaying, durationSec]);

  // HTML5 audio time sync
  useEffect(() => {
    if (syncSource !== 'audio' || !isPlaying) return;
    const interval = setInterval(() => {
      if (audioRef.current) {
        setPlaybackTime(audioRef.current.currentTime);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [syncSource, isPlaying]);

  const resetYtFallback = useCallback(
    (candidates: YouTubeSearchResult[] = [], allowLazySearch = true) => {
      ytFallbackSeqRef.current += 1;
      ytCandidatesRef.current = candidates;
      ytFailedIdsRef.current = new Set();
      ytAutoFallbackCountRef.current = 0;
      ytLazySearchAllowedRef.current = allowLazySearch;
      setYtSourceFailed(false);
      setYtFallbackNotice(null);
    },
    []
  );

  // Fade the lightweight fallback notice once playback resumes (or after a few seconds).
  useEffect(() => {
    if (!ytFallbackNotice) return;
    const timer = setTimeout(() => setYtFallbackNotice(null), isPlaying ? 1500 : 6000);
    return () => clearTimeout(timer);
  }, [ytFallbackNotice, isPlaying]);

  /** Swaps the iframe to the next untried candidate. 'stale' = user moved to another track meanwhile. */
  const advanceYtCandidate = useCallback(
    async (message: string, resumePlayback: boolean): Promise<'applied' | 'none' | 'stale'> => {
      const seq = ytFallbackSeqRef.current;
      const pickNext = () =>
        ytCandidatesRef.current.find(
          (c) => !ytFailedIdsRef.current.has(c.videoId) && c.videoId !== ytVideoIdRef.current
        );

      let next = pickNext();
      if (!next && ytLazySearchAllowedRef.current) {
        // Queue exhausted (or never filled, e.g. popular cards): search once more by track metadata.
        ytLazySearchAllowedRef.current = false;
        const info = activeResolvedRef.current;
        const meta = trackMetaRef.current;
        const title = info?.title || meta.title;
        if (title) {
          setYtFallbackNotice('Mencari sumber audio lain...');
          const match = await findClosestYouTubeTrack(
            info?.artist || meta.artist,
            title,
            info?.durationSeconds || meta.lrcDurationSec || 0
          );
          if (seq !== ytFallbackSeqRef.current) return 'stale';
          if (match) {
            const known = new Set(ytCandidatesRef.current.map((c) => c.videoId));
            ytCandidatesRef.current = [
              ...ytCandidatesRef.current,
              ...match.candidates.filter((c) => !known.has(c.videoId)),
            ];
          }
          next = pickNext();
        }
      }
      if (!next) return 'none';

      setYtError(null);
      setYtSourceFailed(false);
      setYtFallbackNotice(message);
      // Keep playing if the user was; if the browser blocks autoplay the video just stays cued.
      if (resumePlayback) ytPlayerRef.current?.armAutoplay();
      setSyncSource('youtube');
      const prevYtId = ytVideoIdRef.current;
      setYtVideoId(next.videoId);
      setYtSourceUrl(`https://www.youtube.com/watch?v=${next.videoId}`);
      setActiveVideoTitle(next.title);
      setTrackMeta((prev) => {
        const isYtArt = !prev.artworkUrl || (prevYtId && prev.artworkUrl.includes(`/vi/${prevYtId}/`));
        return isYtArt && !prev.spotifyUri
          ? {
              ...prev,
              artworkUrl:
                next.hqThumbnail ||
                next.thumbnail ||
                `https://i.ytimg.com/vi/${next.videoId}/hqdefault.jpg`,
            }
          : prev;
      });
      setPlaybackTime(0);
      timerBaseSecRef.current = 0;
      ytDurationRef.current = next.durationSeconds;
      if (next.durationSeconds > 0) setDurationSec(next.durationSeconds);
      return 'applied';
    },
    []
  );

  const failYtSource = useCallback((message: string) => {
    setYtFallbackNotice(null);
    setYtSourceFailed(true);
    setYtError(message);
  }, []);

  /** Called by the iframe host with the raw YT.PlayerError code. */
  const handleYtPlayerError = useCallback(
    (code: number, wasPlaying = false) => {
      const failedId = ytVideoIdRef.current;
      if (!failedId || ytFailedIdsRef.current.has(failedId)) return;
      ytFailedIdsRef.current.add(failedId);
      setIsPlaying(false);

      const embedBlocked = code === 100 || code === 101 || code === 150;
      if (embedBlocked) {
        if (ytAutoFallbackCountRef.current < YT_MAX_AUTO_FALLBACKS) {
          ytAutoFallbackCountRef.current += 1;
          void advanceYtCandidate(
            'Video diblokir embed, mencoba sumber audio lain...',
            wasPlaying
          ).then((outcome) => {
            if (outcome === 'none') {
              failYtSource('Semua sumber audio yang dicoba tidak bisa disematkan.');
            }
          });
        } else {
          failYtSource('Beberapa sumber audio tidak bisa disematkan.');
        }
        return;
      }

      failYtSource(
        code === 2
          ? 'Tautan video YouTube tidak valid.'
          : code === 5
            ? 'Pemutar YouTube mengalami gangguan. Coba sumber lain.'
            : 'Video YouTube tidak dapat diputar.'
      );
    },
    [advanceYtCandidate, failYtSource]
  );

  /** "Coba Sumber Lain": manual retry with the next untried candidate. */
  const handleTryOtherYtSource = useCallback(async () => {
    ytAutoFallbackCountRef.current = 0;
    // Triggered by a button press (user gesture), so autoplay is expected to be allowed.
    const outcome = await advanceYtCandidate('Mencoba sumber audio lain...', true);
    if (outcome === 'none') {
      failYtSource('Tidak ada sumber audio lain. Coba cari manual.');
    }
  }, [advanceYtCandidate, failYtSource]);

  const handleSmartFallbackToYouTube = useCallback(async () => {
    const info = activeResolvedRef.current;
    if (!info) return;
    setYtStatus('Mencari video musik terdekat...');
    const match = await findClosestYouTubeTrack(
      info.artist,
      info.title,
      info.durationSeconds
    );
    if (match) {
      const { best } = match;
      resetYtFallback(match.candidates);
      setSyncSource('youtube');
      setYtVideoId(best.videoId);
      setYtSourceUrl(`https://www.youtube.com/watch?v=${best.videoId}`);
      setYtVisible(false);
      ytDurationRef.current = best.durationSeconds;
      if (!info.durationSeconds && best.durationSeconds > 0) {
        setDurationSec(best.durationSeconds);
      }
      setYtStatus(null);
    } else {
      setSyncSource('timer');
      setYtStatus('Audio otomatis belum ditemukan. Anda tetap bisa bernyanyi dengan timer.');
    }
  }, [resetYtFallback]);

  const smartPlayer = useSmartAudioPlayer({
    isSpotifyConnected,
    isPremium: isSpotifyPremium,
    active: syncSource === 'spotify',
    volume,
    muted,
    onTimeUpdate: setPlaybackTime,
    onPlayingChange: setIsPlaying,
    onDurationChange: (dur) => {
      if (dur > 0) setDurationSec(dur);
    },
    onSilentFallbackToYouTube: handleSmartFallbackToYouTube,
    onSdkFailed: onSpotifySdkFailed,
  });

  const stopAllPlayback = useCallback(() => {
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
    }
    ytPlayerRef.current?.pause();
    smartPlayer.pause();
  }, [smartPlayer]);

  const loadRawLyrics = useCallback(
    (
      raw: string,
      title: string,
      artist: string,
      fallbackDuration?: number | null,
      trackId: number | null = null,
      preserveExternalPlayback = false,
      extraMeta?: {
        artworkUrl?: string | null;
        spotifyUri?: string | null;
        lrcDurationSec?: number | null;
        source?: LyricSourceId | null;
        sourceLabel?: string | null;
      }
    ) => {
      if (!preserveExternalPlayback) {
        stopAllPlayback();
        setPlaybackTime(0);
        timerBaseSecRef.current = 0;
        setOffsetSec(0);
        setAutoTempoScale(false);
        setActiveVideoTitle('');
      }
      const parsed = parseLrcLyrics(raw, fallbackDuration);
      setRawLyricsText(raw);
      setParsedLines(parsed.lines);
      setTrackMeta((prev) => ({
        id: trackId,
        title,
        artist,
        isSynced: parsed.isSynced,
        durationSec: parsed.estimatedDurationSec,
        lrcDurationSec:
          extraMeta?.lrcDurationSec !== undefined
            ? extraMeta.lrcDurationSec
            : fallbackDuration && fallbackDuration > 0
              ? fallbackDuration
              : null,
        source: extraMeta?.source ?? null,
        sourceLabel: extraMeta?.sourceLabel ?? null,
        artworkUrl:
          extraMeta?.artworkUrl !== undefined
            ? extraMeta.artworkUrl
            : preserveExternalPlayback
              ? prev.artworkUrl
              : null,
        spotifyUri:
          extraMeta?.spotifyUri !== undefined
            ? extraMeta.spotifyUri
            : preserveExternalPlayback
              ? prev.spotifyUri
              : null,
      }));
      if (!preserveExternalPlayback || durationSec <= 0) {
        setDurationSec(parsed.estimatedDurationSec);
      }
    },
    [stopAllPlayback, durationSec]
  );

  const handleSelectLrclibTrack = useCallback(
    (track: LrclibTrack, allVersions?: LrclibTrack[], preservePlayback = false) => {
      onRequestKaraokeStage?.();
      setLyricsSelectError(null);
      const raw = track.syncedLyrics || track.plainLyrics || '';
      if (!raw.trim()) {
        setLyricsSelectError(
          track.instrumental
            ? 'Lagu ini ditandai sebagai instrumental dan tidak memiliki lirik.'
            : 'Lagu ini belum memiliki data lirik.'
        );
        return;
      }
      if (!preservePlayback) {
        setYtVideoId('');
        setYtSourceUrl('');
        setYtStatus(null);
        setYtError(null);
        if (audioUrl) {
          URL.revokeObjectURL(audioUrl);
          setAudioUrl(null);
        }
        setAudioFileName(null);
        setSyncSource('timer');
      }
      if (allVersions) {
        setVersionMatches(allVersions);
      }
      loadRawLyrics(
        raw,
        track.trackName,
        track.artistName,
        track.duration,
        track.id,
        preservePlayback,
        {
          lrcDurationSec:
            track.source === 'youtube-manual' ||
            track.source === 'youtube-asr' ||
            track.source === 'youtube-description' ||
            track.sourceLabel === 'YouTube Captions' ||
            track.sourceLabel === 'YouTube Auto-Captions'
              ? null
              : track.duration && track.duration > 0
                ? track.duration
                : null,
          source:
            track.source ??
            (track.sourceLabel === 'YouTube Auto-Captions'
              ? 'youtube-asr'
              : track.sourceLabel === 'YouTube Captions'
                ? 'youtube-manual'
                : track.sourceLabel === 'NetEase Cloud Music'
                  ? 'netease'
                  : 'lrclib'),
          sourceLabel:
            track.sourceLabel ??
            (track.syncedLyrics ? 'LRCLIB' : 'LRCLIB (Teks Polos)'),
        }
      );
    },
    [loadRawLyrics, audioUrl, onRequestKaraokeStage]
  );

  const handleSelectYouTubeResult = useCallback(
    async (
      item: YouTubeSearchResult,
      opts?: {
        openStage?: boolean;
        queueItems?: QueueTrackItem[];
        rawSearchQuery?: string;
        lang?: SourceLanguageSelection;
        /** Other ranked results (e.g. the search list); used as fallback if this video can't be embedded. */
        candidates?: YouTubeSearchResult[];
      }
    ) => {
      stopAllPlayback();
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      }
      setAudioFileName(null);
      if (opts?.lang) {
        onSelectLang(opts.lang);
      }
      if (opts?.openStage !== false) {
        onRequestKaraokeStage?.();
      }
      setSyncSource('youtube');
      setYtError(null);
      resetYtFallback([
        item,
        ...(opts?.candidates ?? []).filter((c) => c.videoId !== item.videoId),
      ]);
      setLyricsSelectError(null);
      setYtSourceUrl(`https://www.youtube.com/watch?v=${item.videoId}`);
      setYtVideoId(item.videoId);
      setYtVisible(false);
      setActiveVideoTitle(item.title);
      setOffsetSec(0);
      setAutoTempoScale(false);
      setPlaybackTime(0);
      timerBaseSecRef.current = 0;
      ytDurationRef.current = item.durationSeconds;
      if (item.durationSeconds > 0) {
        setDurationSec(item.durationSeconds);
      }

      const cleaned = cleanYouTubeTitle(item.title, item.author);
      const targetTitle = cleaned.titleGuess || cleaned.cleanedTitle || item.title;
      const targetArtist = cleaned.artistGuess || item.author || 'YouTube';
      const primaryQuery = cleaned.cleanedQuery || cleaned.cleanedTitle || item.title;

      const artUrl = item.hqThumbnail || item.thumbnail || null;
      setTrackMeta({
        id: null,
        title: targetTitle,
        artist: targetArtist,
        isSynced: true,
        durationSec: item.durationSeconds > 0 ? item.durationSeconds : 180,
        lrcDurationSec: null,
        sourceLabel: null,
        artworkUrl: artUrl,
        spotifyUri: null,
      });

      if (opts?.queueItems && opts.queueItems.length > 0) {
        setQueue(opts.queueItems);
        const foundIdx = opts.queueItems.findIndex(
          (q) => q.youtubeVideoId === item.videoId
        );
        setQueueIndex(foundIdx >= 0 ? foundIdx : 0);
      } else {
        setQueue((prev) => {
          const idx = prev.findIndex((q) => q.youtubeVideoId === item.videoId);
          if (idx >= 0) {
            setQueueIndex(idx);
            return prev;
          }
          const single: QueueTrackItem = {
            key: `yt:${item.videoId}`,
            title: targetTitle,
            artist: targetArtist,
            durationSeconds: item.durationSeconds,
            artworkUrl: artUrl,
            youtubeVideoId: item.videoId,
            lang: opts?.lang,
          };
          setQueueIndex(0);
          return [single];
        });
      }

      const lookupLyrics = async () => {
        setLyricsRetry(null);
        setYtStatus(`Mencari lirik "${primaryQuery}"...`);
        setLyricsLoading(true);
        setVersionMatches([]);
        setParsedLines([]);
        setRawLyricsText('');
        const resolveSeq = ++resolveSeqRef.current;
        const fallbackTimer = setTimeout(() => {
          if (resolveSeqRef.current !== resolveSeq) return;
          setLyricsLoading(false);
        }, lyricWaitMs() + 500);

        try {
          let outcome = await fetchLyricsResilient(primaryQuery, {
            artistGuess: targetArtist,
            titleGuess: targetTitle,
            durationSec: item.durationSeconds || undefined,
            videoId: item.videoId,
          });
          if (resolveSeqRef.current !== resolveSeq) return;

          const rawQ = (opts?.rawSearchQuery ?? '').trim();
          if (
            outcome.tracks.length === 0 &&
            rawQ &&
            rawQ.toLowerCase() !== primaryQuery.toLowerCase()
          ) {
            outcome = await fetchLyricsResilient(rawQ, {
              artistGuess: targetArtist,
              titleGuess: targetTitle,
              durationSec: item.durationSeconds || undefined,
              videoId: item.videoId,
            });
            if (resolveSeqRef.current !== resolveSeq) return;
          }

          if (outcome.tracks.length === 0) {
            setVersionMatches([]);
            setParsedLines([]);
            setRawLyricsText('');
            setYtStatus(
              outcome.error ??
                `Lirik untuk "${targetTitle}" belum ditemukan. Anda tetap bisa memutar audio atau tempel lirik manual.`
            );
            if (outcome.error) setLyricsRetry({ message: outcome.error, run: lookupLyrics });
            return;
          }

          const sorted = [...outcome.tracks].sort(
            (a, b) =>
              scoreTrackMatch(
                b,
                targetTitle,
                targetArtist,
                item.durationSeconds || undefined
              ) -
              scoreTrackMatch(
                a,
                targetTitle,
                targetArtist,
                item.durationSeconds || undefined
              )
          );
          handleSelectLrclibTrack(sorted[0], sorted, true);
          setYtStatus(null);
        } catch {
          if (resolveSeqRef.current === resolveSeq) {
            const message = 'Gagal mencari lirik untuk video ini. Coba tempel lirik manual.';
            setYtStatus(message);
            setLyricsRetry({ message, run: lookupLyrics });
          }
        } finally {
          clearTimeout(fallbackTimer);
          if (resolveSeqRef.current === resolveSeq) {
            setLyricsLoading(false);
          }
        }
      };
      await lookupLyrics();
    },
    [
      stopAllPlayback,
      audioUrl,
      onSelectLang,
      onRequestKaraokeStage,
      handleSelectLrclibTrack,
      resetYtFallback,
    ]
  );

  const fetchAndApplyLyricsForMeta = useCallback(
    async (
      artist: string,
      title: string,
      durationSeconds: number,
      artworkUrl: string | null,
      spotifyUri: string | null,
      fallbackVideoId?: string
    ) => {
      const queryMain = `${artist} ${title}`.trim();
      let outcome = await fetchLyricsResilient(queryMain, {
        artistGuess: artist,
        titleGuess: title,
        durationSec: durationSeconds > 0 ? durationSeconds : undefined,
        videoId: fallbackVideoId,
      });

      if (outcome.tracks.length === 0 && title) {
        outcome = await fetchLyricsResilient(title, {
          artistGuess: artist,
          titleGuess: title,
          durationSec: durationSeconds > 0 ? durationSeconds : undefined,
          videoId: fallbackVideoId,
        });
      }

      if (outcome.tracks.length === 0) {
        setVersionMatches([]);
        setParsedLines([]);
        setRawLyricsText('');
        return false;
      }

      const sorted = [...outcome.tracks].sort(
        (a, b) =>
          scoreTrackMatch(b, title, artist, durationSeconds || undefined) -
          scoreTrackMatch(a, title, artist, durationSeconds || undefined)
      );

      handleSelectLrclibTrack(sorted[0], sorted, true);
      setTrackMeta((prev) => ({
        ...prev,
        artworkUrl: artworkUrl ?? prev.artworkUrl,
        spotifyUri: spotifyUri ?? prev.spotifyUri,
      }));
      return true;
    },
    [handleSelectLrclibTrack]
  );

  const handlePlayTrackThroughRouter = useCallback(
    async (
      resolved: {
        title: string;
        artist: string;
        durationSeconds: number;
        artworkUrl: string | null;
        spotifyUri: string | null;
      },
      opts?: { openStage?: boolean; queueItems?: QueueTrackItem[] }
    ) => {
      stopAllPlayback();
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      }
      setAudioFileName(null);
      setYtVideoId('');
      setYtSourceUrl('');
      setYtError(null);
      setLyricsSelectError(null);
      setOffsetSec(0);
      setAutoTempoScale(false);
      setActiveVideoTitle('');
      setPlaybackTime(0);
      timerBaseSecRef.current = 0;
      ytDurationRef.current = resolved.durationSeconds;
      activeResolvedRef.current = resolved;
      companionTrackIdRef.current = null;

      if (opts?.openStage !== false) {
        onRequestKaraokeStage?.();
      }
      if (resolved.artworkUrl) {
        setStageBackground('video_blur');
      }
      setTrackMeta({
        id: null,
        title: resolved.title,
        artist: resolved.artist,
        isSynced: true,
        durationSec: resolved.durationSeconds > 0 ? resolved.durationSeconds : 180,
        lrcDurationSec: null,
        sourceLabel: null,
        artworkUrl: resolved.artworkUrl,
        spotifyUri: resolved.spotifyUri,
      });
      if (resolved.durationSeconds > 0) {
        setDurationSec(resolved.durationSeconds);
      }

      if (opts?.queueItems && opts.queueItems.length > 0) {
        setQueue(opts.queueItems);
        const key = buildFavoriteTrackKey(resolved);
        const idx = opts.queueItems.findIndex((q) => q.key === key);
        setQueueIndex(idx >= 0 ? idx : 0);
      }

      setYtStatus(`Menyiapkan "${resolved.title}"...`);
      setLyricsLoading(true);
      setVersionMatches([]);
      setParsedLines([]);
      setRawLyricsText('');
      const resolveSeq = ++resolveSeqRef.current;
      let streamLocked = false;
      const nonBlockingTimer = setTimeout(() => {
        if (resolveSeqRef.current !== resolveSeq) return;
        setResolvingLink(false);
        setLyricsLoading(false);
        if (!streamLocked) {
          setSyncSource('timer');
        }
      }, lyricWaitMs() + 500);

      try {
        const lyricsTask = fetchAndApplyLyricsForMeta(
          resolved.artist,
          resolved.title,
          resolved.durationSeconds,
          resolved.artworkUrl,
          resolved.spotifyUri
        );

        let playedViaSpotify = false;
        let resolvedYtVideoId = '';
        if (smartPlayer.canUseSpotifyPlayback && resolved.spotifyUri) {
          setSyncSource('spotify');
          setStageBackground('video_blur');
          setYtStatus('Memutar lewat Spotify...');
          playedViaSpotify = await smartPlayer.playSpotifyUri(resolved.spotifyUri);
          if (playedViaSpotify) streamLocked = true;
        }

        if (resolveSeqRef.current !== resolveSeq) return;

        if (!playedViaSpotify) {
          setYtStatus('Mencari audio yang paling cocok...');
          const ytMatch = await findClosestYouTubeTrack(
            resolved.artist,
            resolved.title,
            resolved.durationSeconds
          );
          if (resolveSeqRef.current !== resolveSeq) return;
          if (ytMatch) {
            const { best } = ytMatch;
            streamLocked = true;
            resolvedYtVideoId = best.videoId;
            resetYtFallback(ytMatch.candidates);
            setSyncSource('youtube');
            setYtVideoId(best.videoId);
            setYtSourceUrl(`https://www.youtube.com/watch?v=${best.videoId}`);
            setYtVisible(false);
            setActiveVideoTitle(best.title);
            ytDurationRef.current = best.durationSeconds;
            if (!resolved.durationSeconds && best.durationSeconds > 0) {
              setDurationSec(best.durationSeconds);
            }
          } else {
            setSyncSource('timer');
          }
        }

        let foundLyrics = await lyricsTask;
        if (resolveSeqRef.current !== resolveSeq) return;
        if (!foundLyrics && resolvedYtVideoId) {
          foundLyrics = await fetchAndApplyLyricsForMeta(
            resolved.artist,
            resolved.title,
            resolved.durationSeconds || ytDurationRef.current,
            resolved.artworkUrl,
            resolved.spotifyUri,
            resolvedYtVideoId
          );
          if (resolveSeqRef.current !== resolveSeq) return;
        }

        if (!foundLyrics) {
          setYtStatus(
            `Lirik untuk "${resolved.title}" belum ditemukan. Anda tetap bisa menempel lirik manual.`
          );
        } else {
          setYtStatus(null);
        }
      } finally {
        clearTimeout(nonBlockingTimer);
        if (resolveSeqRef.current === resolveSeq) {
          setLyricsLoading(false);
        }
      }
    },
    [
      stopAllPlayback,
      audioUrl,
      onRequestKaraokeStage,
      fetchAndApplyLyricsForMeta,
      smartPlayer,
      resetYtFallback,
    ]
  );

  const handleRetryLyrics = useCallback(() => {
    if (!lyricsRetry) return;
    const { run } = lyricsRetry;
    setLyricsRetry(null);
    run();
  }, [lyricsRetry]);

  const handleResolveMusicUrl: (rawUrl: string) => Promise<void> = useCallback(
    async (rawUrl: string) => {
      const detected = detectMusicPlatformUrl(rawUrl);
      if (!detected) return;

      setResolvingLink(true);
      onRequestKaraokeStage?.();
      setYtError(null);
      setLyricsSelectError(null);
      setLyricsRetry(null);
      setYtStatus(
        detected.provider === 'spotify'
          ? 'Membaca tautan Spotify...'
          : 'Membaca tautan Apple Music...'
      );

      try {
        const res = await fetch(
          `/api/music/resolve?url=${encodeURIComponent(detected.url)}`
        );
        const data = (await res.json()) as ResolvedMusicTrack & { error?: string };
        if (!res.ok || !data.title) {
          setYtStatus(
            data.error ?? 'Tautan lagu belum bisa dibaca. Coba cari judulnya di atas.'
          );
          return;
        }
        await handlePlayTrackThroughRouter({
          title: data.title,
          artist: data.artist,
          durationSeconds: data.durationSeconds,
          artworkUrl: data.artworkUrl,
          spotifyUri: data.spotifyUri,
        });
      } catch {
        const message = 'Gagal membaca tautan lagu. Periksa koneksi lalu coba lagi.';
        setYtStatus(message);
        setLyricsRetry({ message, run: () => void handleResolveMusicUrl(rawUrl) });
      } finally {
        setResolvingLink(false);
      }
    },
    [onRequestKaraokeStage, handlePlayTrackThroughRouter]
  );

  const handleSelectSpotifyTrack = useCallback(
    (track: SpotifyTrackItem, queueList?: SpotifyTrackItem[]) => {
      const mappedQueue: QueueTrackItem[] | undefined = queueList?.map((t) => ({
        key: buildFavoriteTrackKey({ spotifyUri: t.uri, title: t.title, artist: t.artist }),
        title: t.title,
        artist: t.artist,
        durationSeconds: t.durationSeconds,
        artworkUrl: t.artworkUrl,
        spotifyUri: t.uri,
      }));
      handlePlayTrackThroughRouter(
        {
          title: track.title,
          artist: track.artist,
          durationSeconds: track.durationSeconds,
          artworkUrl: track.artworkUrl,
          spotifyUri: track.uri,
        },
        { queueItems: mappedQueue }
      );
    },
    [handlePlayTrackThroughRouter]
  );

  const handleSwitchSpotifyToYouTube = useCallback(async () => {
    await smartPlayer.pause();
    await handleSmartFallbackToYouTube();
  }, [smartPlayer, handleSmartFallbackToYouTube]);

  const handleEnterCompanionMode = useCallback(
    async (snapshot?: SpotifyCurrentlyPlaying | null) => {
      const target =
        snapshot ?? spotifyCurrentlyPlaying ?? (await onRefreshSpotifyPlaying());
      if (!target) {
        onRequestKaraokeStage?.();
        setYtStatus('Belum ada lagu yang sedang diputar di aplikasi Spotify kamu.');
        return;
      }

      stopAllPlayback();
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      }
      setAudioFileName(null);
      setYtVideoId('');
      setYtSourceUrl('');
      setYtError(null);
      setLyricsSelectError(null);

      companionTrackIdRef.current = target.track.id;
      activeResolvedRef.current = {
        title: target.track.title,
        artist: target.track.artist,
        durationSeconds: target.track.durationSeconds,
        artworkUrl: target.track.artworkUrl,
        spotifyUri: target.track.uri,
      };

      setSyncSource('spotify_companion');
      onRequestKaraokeStage?.();
      if (target.track.artworkUrl) {
        setStageBackground('video_blur');
      }
      setIsPlaying(target.isPlaying);
      setPlaybackTime(target.progressMs / 1000);
      setDurationSec(
        target.track.durationSeconds > 0 ? target.track.durationSeconds : 180
      );
      setTrackMeta({
        id: null,
        title: target.track.title,
        artist: target.track.artist,
        isSynced: true,
        durationSec:
          target.track.durationSeconds > 0 ? target.track.durationSeconds : 180,
        lrcDurationSec: null,
        sourceLabel: null,
        artworkUrl: target.track.artworkUrl,
        spotifyUri: target.track.uri,
      });
      setYtStatus(`Menyinkronkan lirik "${target.track.title}"...`);
      setLyricsLoading(true);
      try {
        const ok = await fetchAndApplyLyricsForMeta(
          target.track.artist,
          target.track.title,
          target.track.durationSeconds,
          target.track.artworkUrl,
          target.track.uri
        );
        setYtStatus(
          ok
            ? null
            : `Lirik untuk "${target.track.title}" belum ditemukan. Anda bisa menempel lirik manual.`
        );
      } finally {
        setLyricsLoading(false);
      }
    },
    [
      spotifyCurrentlyPlaying,
      onRefreshSpotifyPlaying,
      onRequestKaraokeStage,
      stopAllPlayback,
      audioUrl,
      fetchAndApplyLyricsForMeta,
    ]
  );

  // React to TopBar / Account "Ikuti yang Sedang Diputar" trigger
  useEffect(() => {
    if (followSpotifyNonce > 0 && followSpotifyNonce !== lastFollowNonceRef.current) {
      lastFollowNonceRef.current = followSpotifyNonce;
      handleEnterCompanionMode();
    }
  }, [followSpotifyNonce, handleEnterCompanionMode]);

  // Companion 60fps progress interpolation
  useEffect(() => {
    if (syncSource !== 'spotify_companion' || !spotifyCurrentlyPlaying) return;

    const current = spotifyCurrentlyPlaying;
    setIsPlaying(current.isPlaying);
    if (current.track.durationSeconds > 0) {
      setDurationSec(current.track.durationSeconds);
    }

    if (
      companionTrackIdRef.current &&
      current.track.id !== companionTrackIdRef.current
    ) {
      handleEnterCompanionMode(current);
      return;
    }

    if (!current.isPlaying) {
      setPlaybackTime(current.progressMs / 1000);
      return;
    }

    let rafId: number | null = null;
    const tick = () => {
      const elapsedMs = Date.now() - current.fetchedAtMs;
      setPlaybackTime(Math.max(0, (current.progressMs + elapsedMs) / 1000));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [syncSource, spotifyCurrentlyPlaying, handleEnterCompanionMode]);

  const autoFetchLyricsForYouTube = useCallback(
    async (videoId: string) => {
      const attempt = async () => {
        setLyricsRetry(null);
      setYtStatus('Mengambil info lagu...');
        setLyricsLoading(true);
        setVersionMatches([]);
        setParsedLines([]);
        setRawLyricsText('');
        try {
          const metaRes = await fetch(
            `/api/youtube/meta?videoId=${encodeURIComponent(videoId)}`
          );
          if (!metaRes.ok) {
            setYtStatus('Video siap. Cari judul lagu di atas jika lirik belum muncul.');
            return;
          }
          const meta = (await metaRes.json()) as {
            title?: string;
            cleanedQuery: string;
            cleanedTitle: string;
            artistGuess: string;
            titleGuess: string;
          };

          const query = meta.cleanedQuery || meta.cleanedTitle;
          if (meta.title) {
            setActiveVideoTitle(meta.title);
          }
          if (!query && !videoId) {
            setYtStatus('Video siap. Cari judul lagu di atas.');
            return;
          }

          setTrackMeta((prev) => ({
            ...prev,
            title: meta.titleGuess || meta.cleanedTitle || prev.title,
            artist: meta.artistGuess || 'YouTube',
            artworkUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          }));
          setYtStatus(`Mencari lirik "${query || videoId}"...`);

          const outcome = await fetchLyricsResilient(query, {
            artistGuess: meta.artistGuess,
            titleGuess: meta.titleGuess || meta.cleanedTitle,
            durationSec: ytDurationRef.current || undefined,
            videoId,
          });

          if (outcome.tracks.length === 0) {
            setYtStatus(
              outcome.error ??
                `Lirik untuk "${query}" belum ditemukan. Coba tempel lirik di Pengaturan.`
            );
            if (outcome.error) setLyricsRetry({ message: outcome.error, run: attempt });
            return;
          }

          const sorted = [...outcome.tracks].sort(
            (a, b) =>
              scoreTrackMatch(
                b,
                meta.titleGuess || meta.cleanedTitle,
                meta.artistGuess,
                ytDurationRef.current || undefined
              ) -
              scoreTrackMatch(
                a,
                meta.titleGuess || meta.cleanedTitle,
                meta.artistGuess,
                ytDurationRef.current || undefined
              )
          );

          handleSelectLrclibTrack(sorted[0], sorted, true);
          setYtStatus(null);
        } catch {
          const message = 'Gagal mengambil lirik otomatis dari tautan YouTube.';
        setYtStatus(message);
        setLyricsRetry({ message, run: attempt });
        } finally {
          setLyricsLoading(false);
        }
    
      };
      await attempt();
    },
    [handleSelectLrclibTrack]
  );

  const handleLoadYouTube = useCallback(
    (rawInput: string) => {
      const id = detectSmartYouTubeId(rawInput);
      if (!id) return;

      stopAllPlayback();
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      }
      setAudioFileName(null);
      setSyncSource('youtube');
      setYtError(null);
      // Pasted link = the exact video the user wants; never substitute another song.
      resetYtFallback([], false);
      setYtSourceUrl(rawInput.trim());
      setYtVideoId(id);
      setYtVisible(false);
      setOffsetSec(0);
      setAutoTempoScale(false);
      setActiveVideoTitle('');
      setPlaybackTime(0);
      timerBaseSecRef.current = 0;
      ytDurationRef.current = 0;
      setTrackMeta((prev) => ({
        ...prev,
        artworkUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        spotifyUri: null,
      }));
      autoFetchLyricsForYouTube(id);
    },
    [stopAllPlayback, audioUrl, autoFetchLyricsForYouTube, resetYtFallback]
  );

  const handleLoadDemo = useCallback(
    (demo: DemoLrcTrack) => {
      onRequestKaraokeStage?.();
      onSelectLang(demo.lang);
      setVersionMatches([]);
      setYtVideoId('');
      setYtSourceUrl('');
      setYtStatus(null);
      setYtError(null);
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      }
      setAudioFileName(null);
      setSyncSource('timer');
      loadRawLyrics(demo.lrc, demo.title, demo.artist, demo.durationSec, null, false, {
        artworkUrl: demo.artworkUrl ?? null,
        source: 'demo',
        sourceLabel: demo.youtubeVideoId ? 'LRCLIB · YouTube Audio' : 'Demo',
      });
    },
    [audioUrl, loadRawLyrics, onRequestKaraokeStage, onSelectLang]
  );

  const handleApplyPaste = useCallback(
    (pasteText: string) => {
      if (!pasteText.trim()) return;
      onRequestKaraokeStage?.();
      setVersionMatches([]);
      setYtStatus(null);
      setLyricsRetry(null);
      const keepExternal =
        (syncSource === 'youtube' && Boolean(ytVideoId)) ||
        (syncSource === 'audio' && Boolean(audioUrl)) ||
        (syncSource === 'spotify' && Boolean(trackMetaRef.current.spotifyUri));
      const existing = trackMetaRef.current;
      loadRawLyrics(
        pasteText,
        keepExternal && existing.title ? existing.title : 'Lirik Kustom',
        keepExternal && existing.artist ? existing.artist : 'Tempel Manual',
        keepExternal ? durationSec || null : null,
        null,
        keepExternal,
        {
          source: 'manual',
          sourceLabel: 'Lirik Manual',
          lrcDurationSec: null,
        }
      );
    },
    [audioUrl, durationSec, loadRawLyrics, onRequestKaraokeStage, syncSource, ytVideoId]
  );

  const handleLoadAudioFile = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      stopAllPlayback();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      const nextUrl = URL.createObjectURL(file);
      setYtVideoId('');
      setYtSourceUrl('');
      setYtStatus(null);
      setYtError(null);
      setAudioUrl(nextUrl);
      setAudioFileName(file.name);
      setSyncSource('audio');
      setPlaybackTime(0);
      setIsPlaying(false);
    },
    [audioUrl, stopAllPlayback]
  );

  const handleClearAudioFile = useCallback(() => {
    stopAllPlayback();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setAudioFileName(null);
    setSyncSource('timer');
    setPlaybackTime(0);
    timerBaseSecRef.current = 0;
  }, [audioUrl, stopAllPlayback]);

  // Restore saved history item
  useEffect(() => {
    if (!restoredHistory || restoredHistory.mode !== 'karaoke') return;
    const tokenKey = `${restoredHistory.id}:${restoredHistory.updatedAt}`;
    if (restoredSeqRef.current === tokenKey) return;
    restoredSeqRef.current = tokenKey;

    const historyVid = restoredHistory.youtubeUrl
      ? extractYouTubeVideoId(restoredHistory.youtubeUrl)
      : null;
    onRequestKaraokeStage?.();
    loadRawLyrics(
      restoredHistory.sourceText,
      restoredHistory.title,
      'Riwayat Tersimpan',
      null,
      null,
      false,
      historyVid ? { artworkUrl: `https://i.ytimg.com/vi/${historyVid}/hqdefault.jpg` } : undefined
    );
    if (typeof restoredHistory.syncOffsetSec === 'number') {
      setOffsetSec(restoredHistory.syncOffsetSec);
    }
    if (historyVid && restoredHistory.youtubeUrl) {
      resetYtFallback([], false);
      setSyncSource('youtube');
      setYtSourceUrl(restoredHistory.youtubeUrl);
      setYtVideoId(historyVid);
      setYtVisible(false);
    }
  }, [restoredHistory, loadRawLyrics, resetYtFallback, onRequestKaraokeStage]);

  // Auto-save Karaoke track to Riwayat
  useEffect(() => {
    if (!onRecordHistory || !rawLyricsText.trim()) return;
    if (
      rawLyricsText === initialDemo.lrc &&
      (ytVideoId === (initialDemo.youtubeVideoId ?? '') || !ytVideoId) &&
      offsetSec === 0
    ) {
      return;
    }

    const timer = setTimeout(() => {
      onRecordHistory({
        title: `${trackMeta.title}${trackMeta.artist ? ` - ${trackMeta.artist}` : ''}`,
        sourceText: rawLyricsText,
        youtubeUrl: ytVideoId ? ytSourceUrl || `https://youtu.be/${ytVideoId}` : undefined,
        syncOffsetSec: offsetSec,
      });
    }, 1200);
    return () => clearTimeout(timer);
  }, [
    onRecordHistory,
    rawLyricsText,
    trackMeta.title,
    trackMeta.artist,
    ytVideoId,
    ytSourceUrl,
    offsetSec,
    initialDemo.lrc,
    initialDemo.youtubeVideoId,
  ]);

  const handleTogglePlay = useCallback(() => {
    if (syncSource === 'timer') {
      const nowSec = playbackTimeRef.current;
      if (isPlaying) {
        timerBaseSecRef.current = nowSec;
        setIsPlaying(false);
      } else {
        if (nowSec >= durationSec - 0.1) {
          timerBaseSecRef.current = 0;
          setPlaybackTime(0);
        } else {
          timerBaseSecRef.current = nowSec;
        }
        setIsPlaying(true);
      }
      return;
    }

    if (syncSource === 'audio') {
      const audio = audioRef.current;
      if (!audio || !audioUrl) return;
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        audio.play().catch(() => {});
        setIsPlaying(true);
      }
      return;
    }

    if (syncSource === 'youtube') {
      if (!ytVideoId) return;
      if (isPlaying) {
        ytPlayerRef.current?.pause();
      } else {
        ytPlayerRef.current?.play();
      }
      return;
    }

    if (syncSource === 'spotify') {
      smartPlayer.togglePlay();
    }
  }, [syncSource, isPlaying, durationSec, audioUrl, ytVideoId, smartPlayer]);

  const handleSeekToTime = useCallback(
    (targetPlaybackSec: number) => {
      if (syncSource === 'spotify_companion') return;
      const clamped = Math.max(0, Math.min(durationSec, targetPlaybackSec));
      setPlaybackTime(clamped);

      if (syncSource === 'timer') {
        timerBaseSecRef.current = clamped;
        timerStartRef.current = performance.now();
      } else if (syncSource === 'audio' && audioRef.current) {
        audioRef.current.currentTime = clamped;
      } else if (syncSource === 'youtube') {
        ytPlayerRef.current?.seekTo(clamped);
      } else if (syncSource === 'spotify') {
        smartPlayer.seekTo(clamped);
      }
    },
    [durationSec, syncSource, smartPlayer]
  );

  const handleSeekRelative = useCallback(
    (deltaSec: number) => handleSeekToTime(playbackTimeRef.current + deltaSec),
    [handleSeekToTime]
  );

  const handleToggleMute = useCallback(() => {
    if (muted || volume === 0) {
      setMuted(false);
      if (volume === 0) setVolume(50);
    } else {
      setMuted(true);
    }
  }, [muted, volume]);

  const handleVolumeSlider = useCallback(
    (val: number) => {
      setVolume(val);
      if (val > 0 && muted) {
        setMuted(false);
      }
    },
    [muted]
  );

  const playQueueItem = useCallback(
    (item: QueueTrackItem, keepCurrentView = true) => {
      const openStage = !keepCurrentView;
      if (item.spotifyUri) {
        handlePlayTrackThroughRouter(
          {
            title: item.title,
            artist: item.artist,
            durationSeconds: item.durationSeconds,
            artworkUrl: item.artworkUrl,
            spotifyUri: item.spotifyUri,
          },
          { openStage }
        );
      } else if (item.youtubeVideoId) {
        handleSelectYouTubeResult(
          {
            videoId: item.youtubeVideoId,
            title: `${item.artist} - ${item.title}`,
            author: item.artist,
            durationText: '',
            durationSeconds: item.durationSeconds,
            views: 1000000,
            viewsText: 'Antrean',
            thumbnail:
              item.artworkUrl ||
              `https://i.ytimg.com/vi/${item.youtubeVideoId}/hqdefault.jpg`,
            hqThumbnail:
              item.artworkUrl ||
              `https://i.ytimg.com/vi/${item.youtubeVideoId}/hqdefault.jpg`,
            isOfficial: true,
          },
          { openStage, lang: item.lang }
        );
      }
    },
    [handlePlayTrackThroughRouter, handleSelectYouTubeResult]
  );

  const canPrevTrack = queue.length > 1 && queueIndex > 0;
  const canNextTrack = queue.length > 1 && queueIndex >= 0 && queueIndex < queue.length - 1;

  const handlePrevTrack = useCallback(
    (keepCurrentView = true) => {
      if (!canPrevTrack) return;
      const nextIdx = queueIndex - 1;
      setQueueIndex(nextIdx);
      playQueueItem(queue[nextIdx], keepCurrentView);
    },
    [canPrevTrack, queueIndex, queue, playQueueItem]
  );

  const handleNextTrack = useCallback(
    (keepCurrentView = true) => {
      if (!canNextTrack) return;
      const nextIdx = queueIndex + 1;
      setQueueIndex(nextIdx);
      playQueueItem(queue[nextIdx], keepCurrentView);
    },
    [canNextTrack, queueIndex, queue, playQueueItem]
  );

  const currentTrackKey = useMemo(
    () =>
      buildFavoriteTrackKey({
        spotifyUri: trackMeta.spotifyUri,
        youtubeVideoId: ytVideoId || null,
        title: trackMeta.title,
        artist: trackMeta.artist,
      }),
    [trackMeta.spotifyUri, trackMeta.title, trackMeta.artist, ytVideoId]
  );

  const isCurrentFavorited = useMemo(
    () => isTrackFavorited(currentTrackKey, favorites),
    [currentTrackKey, favorites]
  );

  const handleToggleFavorite = useCallback(() => {
    const res = toggleFavoriteTrack({
      title: trackMeta.title,
      artist: trackMeta.artist,
      artworkUrl:
        trackMeta.artworkUrl ||
        (ytVideoId ? `https://i.ytimg.com/vi/${ytVideoId}/hqdefault.jpg` : null),
      durationSeconds: durationSec,
      spotifyUri: trackMeta.spotifyUri,
      youtubeVideoId: ytVideoId || null,
    });
    setFavorites(res.list);
  }, [trackMeta, ytVideoId, durationSec]);

  const adaptiveSyncInfo = useMemo(() => {
    const isTempoModifiedTrack =
      /\b(tiktok|tik\s*tok|speed\s*up|sped\s*up|slowed|nightcore|daycore|pitch\s*shifted)\b/i.test(
        activeVideoTitle
      );
    const ytAudioDur =
      syncSource === 'youtube'
        ? ytDurationRef.current > 0
          ? ytDurationRef.current
          : durationSec
        : syncSource === 'audio'
          ? durationSec
          : 0;
    const lrcMetaDur = trackMeta.lrcDurationSec ?? 0;
    const durationDiffSec = ytAudioDur > 0 && lrcMetaDur > 0 ? ytAudioDur - lrcMetaDur : 0;
    const rawRatio = ytAudioDur > 0 && lrcMetaDur > 0 ? ytAudioDur / lrcMetaDur : 1;
    const recommendedScale = Number(Math.max(0.55, Math.min(1.65, rawRatio)).toFixed(3));
    const hasDurationMismatch =
      trackMeta.isSynced &&
      (syncSource === 'youtube' || syncSource === 'audio') &&
      ytAudioDur > 0 &&
      lrcMetaDur > 0 &&
      Math.abs(durationDiffSec) > 8 &&
      trackMeta.source !== 'youtube-manual' &&
      trackMeta.source !== 'youtube-asr' &&
      trackMeta.source !== 'youtube-description' &&
      trackMeta.source !== 'manual' &&
      trackMeta.sourceLabel !== 'YouTube Captions' &&
      trackMeta.sourceLabel !== 'YouTube Auto-Captions';
    const activeTempoScale =
      autoTempoScale && hasDurationMismatch ? recommendedScale : 1;

    return {
      isTempoModifiedTrack,
      hasDurationMismatch,
      durationDiffSec: Math.round(durationDiffSec),
      recommendedScale,
      activeTempoScale,
    };
  }, [
    activeVideoTitle,
    syncSource,
    durationSec,
    trackMeta.isSynced,
    trackMeta.lrcDurationSec,
    trackMeta.source,
    trackMeta.sourceLabel,
    autoTempoScale,
  ]);

  // Automatically enable tempo scaling when a speed-up/slowed audio track has >8s mismatch
  const autoArmedTrackKeyRef = useRef<string>('');
  useEffect(() => {
    const key = `${ytVideoId}:${trackMeta.id ?? 'x'}:${trackMeta.lrcDurationSec ?? 0}`;
    if (
      adaptiveSyncInfo.isTempoModifiedTrack &&
      adaptiveSyncInfo.hasDurationMismatch &&
      autoArmedTrackKeyRef.current !== key
    ) {
      autoArmedTrackKeyRef.current = key;
      setAutoTempoScale(true);
    }
  }, [
    ytVideoId,
    trackMeta.id,
    trackMeta.lrcDurationSec,
    adaptiveSyncInfo.isTempoModifiedTrack,
    adaptiveSyncInfo.hasDurationMismatch,
  ]);

  const displayLines = useMemo(
    () =>
      processedLines.map((line) => ({
        ...line,
        timeSec:
          adaptiveSyncInfo.activeTempoScale !== 1
            ? Math.round(line.timeSec * adaptiveSyncInfo.activeTempoScale * 100) / 100
            : line.timeSec,
        ...(line.wordTimings && adaptiveSyncInfo.activeTempoScale !== 1
          ? {
              wordTimings: line.wordTimings.map((t) => ({
                startSec: t.startSec * adaptiveSyncInfo.activeTempoScale,
                endSec: t.endSec * adaptiveSyncInfo.activeTempoScale,
              })),
            }
          : {}),
        tokens: applyCustomDictToTokens(line.tokens, customDict),
      })),
    [processedLines, customDict, adaptiveSyncInfo.activeTempoScale]
  );

  const shiftOffsetSec = useCallback((deltaSec: number) => {
    setOffsetSec((prev) => Math.round((prev + deltaSec) * 10) / 10);
  }, []);

  const activeLineIdx = useMemo(
    () => (trackMeta.isSynced ? findActiveLineIndex(displayLines, playbackTime, offsetSec) : -1),
    [trackMeta.isSynced, displayLines, playbackTime, offsetSec]
  );

  const dockSourceBadge: 'Spotify Premium' | 'YouTube Audio' | 'File Lokal' | 'Timer Lirik' =
    syncSource === 'spotify' || syncSource === 'spotify_companion'
      ? 'Spotify Premium'
      : syncSource === 'youtube'
        ? 'YouTube Audio'
        : syncSource === 'audio'
          ? 'File Lokal'
          : 'Timer Lirik';

  const canPlayPause =
    syncSource !== 'spotify_companion' &&
    !(syncSource === 'audio' && !audioUrl) &&
    !(syncSource === 'youtube' && !ytVideoId);

  return {
    stageBackground,
    setStageBackground,
    stageOverlayOpen,
    setStageOverlayOpen,
    showOriginalAbove,
    setShowOriginalAbove,
    rawLyricsText,
    trackMeta,
    currentTrackKey,
    versionMatches,
    setVersionMatches,
    parsedLines,
    processedLines,
    displayLines,
    activeLineIdx,
    batchProgress,
    syncSource,
    playbackTime,
    setPlaybackTime,
    durationSec,
    setDurationSec,
    isPlaying,
    setIsPlaying,
    offsetSec,
    setOffsetSec,
    shiftOffsetSec,
    autoTempoScale,
    setAutoTempoScale,
    adaptiveSyncInfo,
    volume,
    muted,
    audioRef,
    audioUrl,
    audioFileName,
    ytPlayerRef,
    ytSourceUrl,
    ytVideoId,
    ytVisible,
    setYtVisible,
    ytError,
    setYtError,
    ytSourceFailed,
    ytFallbackNotice,
    handleYtPlayerError,
    handleTryOtherYtSource,
    ytStatus,
    setYtStatus,
    resolvingLink,
    lyricsLoading,
    lyricsSelectError,
    setLyricsSelectError,
    lyricsRetry,
    handleRetryLyrics,
    ytDurationRef,
    queue,
    setQueue,
    queueIndex,
    setQueueIndex,
    canPrevTrack,
    canNextTrack,
    handlePrevTrack,
    handleNextTrack,
    isCurrentFavorited,
    handleToggleFavorite,
    dockSourceBadge,
    canPlayPause,
    stopAllPlayback,
    loadRawLyrics,
    handleSelectLrclibTrack,
    handleSelectYouTubeResult,
    handlePlayTrackThroughRouter,
    handleResolveMusicUrl,
    handleSelectSpotifyTrack,
    handleSwitchSpotifyToYouTube,
    handleEnterCompanionMode,
    handleLoadYouTube,
    handleLoadDemo,
    handleApplyPaste,
    handleLoadAudioFile,
    handleClearAudioFile,
    handleTogglePlay,
    handleSeekToTime,
    handleSeekRelative,
    handleToggleMute,
    handleVolumeSlider,
  };
}

export type PersistentKaraokePlayer = ReturnType<typeof usePersistentKaraokePlayer>;
