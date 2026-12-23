'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { YouTubePlayerHandle } from '@/components/YouTubeMiniPlayer';
import { useEngineEpoch } from '@/hooks/useEngineState';
import { useKaraokeSync } from '@/hooks/useKaraokeSync';
import { fetchVideoCandidates, useSmartAudioPlayer } from '@/hooks/useSmartAudioPlayer';
import { applyCustomDictToTokens, type CustomDictMap } from '@/lib/custom-dict';
import {
  buildFavoriteTrackKey,
  isTrackFavorited,
  loadFavoriteTracks,
  toggleFavoriteTrack,
  type FavoriteTrackRecord,
} from '@/lib/favorites';
import type { HistoryItem } from '@/lib/history';
import type { LyricsResult, YoutubeCandidate } from '@/lib/karaoke-contracts';
import { LatestRequest, songOffsetKey, type PlayerReport } from '@/lib/karaoke-sync-engine';
import { processLyricsInBatches, type BatchCancelToken } from '@/lib/lyrics/batch-phonetics';
import { detectSmartYouTubeId, findLyrics, type SongInfo } from '@/lib/lyrics/find-lyrics';
import { ROUGH_TIMING_TAG, extractYouTubeVideoId, parseLrcLyrics } from '@/lib/lyrics/lrc-parser';
import { detectMusicPlatformUrl } from '@/lib/lyrics/music-url';
import { DEFAULT_KARAOKE_TRACK, type DemoLrcTrack } from '@/lib/lyrics/samples';
import { cleanYouTubeTitle } from '@/lib/lyrics/youtube-title';
import { lyricWaitMs } from '@/lib/mobile';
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

export const PLAYBACK_RATES = [0.75, 0.85, 1, 1.15, 1.25] as const;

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
   * True while the URL is the stage of the bundled demo song. Its Japanese lyrics are only read once somebody opens
   * that stage or presses play: they would otherwise download the Japanese dictionary for every other song.
   */
  demoOnStage: boolean;
}

interface TrackMeta {
  id: number | null;
  title: string;
  artist: string;
  isSynced: boolean;
  /** The times were made for another cut: good enough to scroll by, not to call it in sync. */
  isRough: boolean;
  /** Measured speed of the video against the studio recording; the lyrics already follow it. */
  tempoRatio: number | null;
  /** Length of the recording the lyrics were timed for, when that is worth comparing with the audio. */
  lrcDurationSec: number | null;
  source: LyricSourceId | null;
  artworkUrl: string | null;
  spotifyUri: string | null;
}

export type VideoChoicesStatus = 'idle' | 'loading' | 'ready' | 'error';

const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const coverUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

const BLOCKED_TEXT = 'Video ini tidak bisa diputar di sini. Pindah ke video lain…';
const NO_VIDEO_TEXT = 'Belum ada video yang bisa diputar.';
const OFFLINE_TEXT = 'Tidak ada koneksi internet. Sambungkan dulu, lalu coba lagi.';

/** These time their lines against the very video that plays, so its length says nothing about the tempo. */
const TIMED_ON_VIDEO: ReadonlySet<LyricSourceId> = new Set([
  'youtube-manual',
  'youtube-asr',
  'youtube-description',
  'manual',
]);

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
  demoOnStage,
}: UsePersistentKaraokePlayerOptions) {
  const initialDemo = DEFAULT_KARAOKE_TRACK;

  const [stageOverlayOpen, setStageOverlayOpen] = useState(false);

  // ── What is on stage ──────────────────────────────────────────────────────────────────────────────
  const [rawLyricsText, setRawLyricsText] = useState<string>(initialDemo.lrc);
  const rawLyricsRef = useRef(rawLyricsText);
  const [trackMeta, setTrackMeta] = useState<TrackMeta>({
    id: initialDemo.lrclibId ?? null,
    title: initialDemo.title,
    artist: initialDemo.artist,
    isSynced: true,
    isRough: false,
    tempoRatio: null,
    lrcDurationSec: initialDemo.lrcDurationSec ?? initialDemo.durationSec,
    source: 'demo',
    artworkUrl: initialDemo.artworkUrl ?? null,
    spotifyUri: null,
  });
  const trackMetaRef = useRef(trackMeta);
  trackMetaRef.current = trackMeta;

  const [versionMatches, setVersionMatches] = useState<LrclibTrack[]>([]);
  const [parsedLines, setParsedLines] = useState<ParsedLyricLine[]>(
    () => parseLrcLyrics(initialDemo.lrc, initialDemo.durationSec).lines
  );
  // The untouched demo lines of the first render: while `parsedLines` is still this exact array, nobody picked a track.
  const [initialDemoLines] = useState(parsedLines);
  /** `of` names the lines this reading belongs to, so a reading never shows up under another song. */
  const [processed, setProcessed] = useState<{ of: ParsedLyricLine[]; lines: ProcessedLyricLine[] } | null>(null);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);

  const [syncSource, setSyncSourceState] = useState<KaraokeSyncSource>(
    initialDemo.youtubeVideoId ? 'youtube' : 'timer'
  );
  /** Reports of a player that is no longer the active one are dropped by comparing with this. */
  const syncSourceRef = useRef(syncSource);
  const setSyncSource = useCallback((next: KaraokeSyncSource) => {
    syncSourceRef.current = next;
    setSyncSourceState(next);
  }, []);

  const [durationSec, setDurationSec] = useState(initialDemo.durationSec);
  const durationSecRef = useRef(durationSec);
  durationSecRef.current = durationSec;
  const [isPlaying, setIsPlaying] = useState(false);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  const sync = useKaraokeSync(isPlaying);
  const { engine, load: loadSync, seek: seekSync, report: reportSync, setOffsetSec, offsetSec } = sync;

  // Latched: once the demo was opened or played, its reading keeps running when navigating elsewhere.
  const [demoWanted, setDemoWanted] = useState(false);
  useEffect(() => {
    if (demoOnStage || isPlaying) setDemoWanted(true);
  }, [demoOnStage, isPlaying]);
  const shouldProcessLyrics = demoWanted || parsedLines !== initialDemoLines;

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

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState<string | null>(null);

  // ── Video ─────────────────────────────────────────────────────────────────────────────────────────
  const ytPlayerRef = useRef<YouTubePlayerHandle | null>(null);
  const [ytVideoId, setYtVideoIdState] = useState(initialDemo.youtubeVideoId ?? '');
  const ytVideoIdRef = useRef(ytVideoId);
  const setYtVideoId = useCallback((id: string) => {
    ytVideoIdRef.current = id;
    setYtVideoIdState(id);
  }, []);
  const [ytVisible, setYtVisible] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [ytStatus, setYtStatus] = useState<string | null>(null);
  const [ytSourceFailed, setYtSourceFailed] = useState(false);
  const [ytFallbackNotice, setYtFallbackNotice] = useState<string | null>(null);
  /** The three ranked videos of this song: the list under "Sumber Video" and the queue when one cannot play. */
  const [videoChoices, setVideoChoices] = useState<{ status: VideoChoicesStatus; items: YoutubeCandidate[] }>({
    status: 'idle',
    items: [],
  });
  const videoChoicesRef = useRef(videoChoices);
  const videoChoicesTask = useRef<Promise<YoutubeCandidate[] | null> | null>(null);
  const updateVideoChoices = useCallback((next: { status: VideoChoicesStatus; items: YoutubeCandidate[] }) => {
    videoChoicesRef.current = next;
    setVideoChoices(next);
  }, []);
  const [failedVideoIds, setFailedVideoIds] = useState<ReadonlySet<string>>(new Set());
  const failedIdsRef = useRef<Set<string>>(new Set());
  /** A pasted link failed before its title was known: move on as soon as there is something to search for. */
  const failedBeforeMetaRef = useRef<{ wasPlaying: boolean } | null>(null);

  const [resolvingLink, setResolvingLink] = useState(false);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsSelectError, setLyricsSelectError] = useState<string | null>(null);
  /** Set when a lyrics lookup failed because of the network; `run` repeats just that lookup (no playback reset). */
  const [lyricsRetry, setLyricsRetry] = useState<{ message: string; run: () => void } | null>(null);

  /** Real length of the video or file that plays, 0 while unknown. */
  const mediaDurationRef = useRef<number>(initialDemo.durationSec);
  /** One slot each: starting another song aborts whatever was still loading for the previous one. */
  const [songRequest] = useState(() => new LatestRequest());
  const [videoRequest] = useState(() => new LatestRequest());
  const songRef = useRef<SongInfo & { queries: string[] }>({
    title: initialDemo.title,
    artist: initialDemo.artist,
    studioSec: initialDemo.durationSec,
    queries: [`${initialDemo.artist} ${initialDemo.title}`],
  });
  const companionTrackIdRef = useRef<string | null>(null);
  const lastFollowNonceRef = useRef<number>(0);
  const restoredSeqRef = useRef<string | null>(null);

  // Restore saved volume, mute, favorites and the offset of the bundled song on mount
  useEffect(() => {
    setFavorites(loadFavoriteTracks());
    loadSync(songOffsetKey(initialDemo.youtubeVideoId, 'demo'), initialDemo.durationSec);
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
  }, [initialDemo, loadSync]);

  useEffect(
    () => () => {
      songRequest.cancel();
      videoRequest.cancel();
    },
    [songRequest, videoRequest]
  );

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

  // Owns the object URL: replacing or clearing the file releases it.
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
      setProcessed(null);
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
      .then((lines) => {
        if (cancelToken.cancelled) return;
        setProcessed({ of: parsedLines, lines });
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

  // ── Clock feeds ───────────────────────────────────────────────────────────────────────────────────

  /** Every player talks to the clock through here; only the active one is heard. */
  const reportFrom = useCallback(
    (source: KaraokeSyncSource, report: PlayerReport) => {
      if (syncSourceRef.current === source) reportSync(report);
    },
    [reportSync]
  );
  const reportYouTube = useCallback((report: PlayerReport) => reportFrom('youtube', report), [reportFrom]);
  const reportAudio = useCallback((report: PlayerReport) => reportFrom('audio', report), [reportFrom]);
  const reportSpotify = useCallback((report: PlayerReport) => reportFrom('spotify', report), [reportFrom]);

  const handlePlayingChange = useCallback((source: KaraokeSyncSource, playing: boolean) => {
    if (syncSourceRef.current === source) setIsPlaying(playing);
  }, []);
  const handleYtPlayingChange = useCallback(
    (playing: boolean) => handlePlayingChange('youtube', playing),
    [handlePlayingChange]
  );

  const handleMediaDuration = useCallback((seconds: number) => {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    mediaDurationRef.current = seconds;
    setDurationSec(seconds);
  }, []);

  useEffect(() => {
    engine.setDuration(durationSec * 1000);
    sync.publish();
    // `sync.publish` is stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, durationSec, sync.loadCount]);

  // Without audio the clock itself is the player: stop it at the end of the song.
  sync.onFrameRef.current = ({ mediaMs }) => {
    if (syncSourceRef.current !== 'timer' || mediaMs < durationSecRef.current * 1000) return;
    engine.clock.pause();
    seekSync(durationSecRef.current);
    setIsPlaying(false);
  };

  // Speed: the video and the file follow; Spotify has no such control.
  useEffect(() => {
    ytPlayerRef.current?.setPlaybackRate(playbackRate);
    if (audioRef.current) audioRef.current.playbackRate = playbackRate;
    if (syncSource === 'timer') engine.clock.setPlaybackRate(playbackRate);
  }, [engine, playbackRate, syncSource, audioUrl, sync.loadCount]);

  // ── Video fallback ────────────────────────────────────────────────────────────────────────────────

  // Fade the lightweight fallback notice once playback resumes (or after a few seconds).
  useEffect(() => {
    if (!ytFallbackNotice) return;
    const timer = setTimeout(() => setYtFallbackNotice(null), isPlaying ? 1500 : 6000);
    return () => clearTimeout(timer);
  }, [ytFallbackNotice, isPlaying]);

  /** Asks for the three videos of the current song once. `null` = another song took over meanwhile. */
  const loadVideoChoices = useCallback((): Promise<YoutubeCandidate[] | null> => {
    if (videoChoicesRef.current.status === 'ready') return Promise.resolve(videoChoicesRef.current.items);
    // The settings panel and a failing video may ask at the same time: both get the same answer.
    if (videoChoicesTask.current) return videoChoicesTask.current;
    const { title, artist, studioSec } = songRef.current;
    if (!title) return Promise.resolve([]);

    updateVideoChoices({ status: 'loading', items: [] });
    const task = videoRequest
      .run((signal) => fetchVideoCandidates(artist, title, studioSec, signal))
      .then(
        (result) => {
          if (result.stale) return null;
          updateVideoChoices({ status: 'ready', items: result.value });
          return result.value;
        },
        () => {
          updateVideoChoices({ status: 'error', items: [] });
          return [];
        }
      )
      .finally(() => {
        if (videoChoicesTask.current === task) videoChoicesTask.current = null;
      });
    videoChoicesTask.current = task;
    return task;
  }, [updateVideoChoices, videoRequest]);

  /** Puts a video under the current lyrics. The clock starts over, with the offset saved for that video. */
  const attachVideo = useCallback(
    (video: YoutubeCandidate) => {
      const previousId = ytVideoIdRef.current;
      setYtError(null);
      setYtSourceFailed(false);
      setIsPlaying(false);
      setSyncSource('youtube');
      setYtVideoId(video.videoId);
      setActiveVideoTitle(video.title);
      mediaDurationRef.current = video.durationSec;
      if (video.durationSec > 0) setDurationSec(video.durationSec);
      setTrackMeta((prev) =>
        !prev.artworkUrl || (previousId && prev.artworkUrl.includes(`/vi/${previousId}/`))
          ? { ...prev, artworkUrl: video.thumbnailUrl || coverUrl(video.videoId) }
          : prev
      );
      loadSync(songOffsetKey(video.videoId, ''), video.durationSec);
    },
    [loadSync, setSyncSource, setYtVideoId]
  );

  const failYtSource = useCallback((message: string) => {
    setYtFallbackNotice(null);
    setYtSourceFailed(true);
    setYtError(message);
  }, []);

  const clearLyrics = useCallback(() => {
    rawLyricsRef.current = '';
    setRawLyricsText('');
    setVersionMatches([]);
    setParsedLines([]);
  }, []);

  /** Lyrics only: the song, the clock and the player stay as they are. */
  const showLyrics = useCallback(
    (
      raw: string,
      info: {
        id?: number | null;
        source: LyricSourceId;
        durationSec?: number | null;
        lrcDurationSec?: number | null;
        tempoRatio?: number | null;
        title?: string;
        artist?: string;
      }
    ) => {
      const parsed = parseLrcLyrics(raw, info.durationSec);
      // The same text again (looked up for another video) must not read every line anew.
      if (raw !== rawLyricsRef.current) {
        rawLyricsRef.current = raw;
        setRawLyricsText(raw);
        setParsedLines(parsed.lines);
      }
      setTrackMeta((prev) => ({
        ...prev,
        id: info.id ?? null,
        title: info.title || prev.title,
        artist: info.artist || prev.artist,
        isSynced: parsed.isSynced,
        isRough: parsed.isRough,
        tempoRatio: info.tempoRatio ?? null,
        lrcDurationSec: info.lrcDurationSec ?? null,
        source: info.source,
      }));
      setDurationSec((prev) => (prev > 0 ? prev : parsed.estimatedDurationSec));
    },
    []
  );

  const showLyricsOf = useCallback(
    (track: LrclibTrack, keepNames: boolean) => {
      const source = track.source ?? 'lrclib';
      showLyrics(track.syncedLyrics || track.plainLyrics || '', {
        id: track.id,
        source,
        durationSec: track.duration,
        lrcDurationSec: TIMED_ON_VIDEO.has(source) ? null : track.duration || null,
        tempoRatio: track.tempoRatio,
        ...(keepNames ? {} : { title: track.trackName, artist: track.artistName }),
      });
    },
    [showLyrics]
  );

  /**
   * Looks up the lyrics of `songRef` and puts them on stage. In the background (after a change of video)
   * the lyrics that are there stay until better ones arrive.
   */
  const lookupLyrics = useCallback(
    async ({ background = false, keepNames = false } = {}) => {
      const song = songRef.current;
      const retry = () => void lookupLyrics({ keepNames });
      setLyricsRetry(null);
      if (!background) {
        setYtStatus(`Mencari lirik "${song.title}"...`);
        setLyricsLoading(true);
        clearLyrics();
      }
      const slow = setTimeout(() => setLyricsLoading(false), lyricWaitMs() + 500);
      try {
        const result = await songRequest.run((signal) =>
          findLyrics(
            song,
            {
              videoId: ytVideoIdRef.current || undefined,
              durationSec: mediaDurationRef.current,
              queries: song.queries,
            },
            signal
          )
        );
        if (result.stale) return;
        const { tracks, error } = result.value;
        setLyricsLoading(false);
        if (tracks.length > 0) {
          setYtStatus(null);
          // Words alone are no reason to take timed lyrics away. The same lyrics with times that turned out
          // to belong to another cut are: saying "in sync" would be wrong for this video.
          const isRough = tracks[0].plainLyrics?.startsWith(ROUGH_TIMING_TAG);
          if (background && trackMetaRef.current.isSynced && !tracks[0].syncedLyrics && !isRough) return;
          setVersionMatches(tracks);
          showLyricsOf(tracks[0], keepNames);
        } else if (!background) {
          setYtStatus(error ? null : `Lirik "${song.title}" belum ditemukan.`);
          if (error) setLyricsRetry({ message: error, run: retry });
        }
      } catch {
        setLyricsLoading(false);
        if (!background) {
          setYtStatus(null);
          setLyricsRetry({ message: 'Gagal mencari lirik lagu ini.', run: retry });
        }
      } finally {
        clearTimeout(slow);
      }
    },
    [clearLyrics, showLyricsOf, songRequest]
  );

  /** Changes the video of the current song and measures the lyrics against the new one. */
  const switchVideo = useCallback(
    (video: YoutubeCandidate, resume: boolean) => {
      // Keep playing if the user was; if the browser blocks autoplay the video just stays cued.
      if (resume) ytPlayerRef.current?.armAutoplay();
      attachVideo(video);
      const { source } = trackMetaRef.current;
      if (source === 'manual') return;
      const hasLyrics = source !== null;
      void lookupLyrics({ background: hasLyrics, keepNames: true });
    },
    [attachVideo, lookupLyrics]
  );

  /** Moves on to the next video that has not failed yet. */
  const advanceVideo = useCallback(
    async (message: string, resume: boolean): Promise<'switched' | 'none' | 'stale'> => {
      if (isOffline()) {
        failYtSource(OFFLINE_TEXT);
        return 'none';
      }
      setYtFallbackNotice(message);
      const items = await loadVideoChoices();
      if (items === null) return 'stale';
      const next = items.find((c) => !failedIdsRef.current.has(c.videoId) && c.videoId !== ytVideoIdRef.current);
      if (next) {
        switchVideo(next, resume);
        return 'switched';
      }
      failYtSource(NO_VIDEO_TEXT);
      return 'none';
    },
    [failYtSource, loadVideoChoices, switchVideo]
  );

  /** Called by the iframe host: 101/150 = not allowed here, 100 = gone, 2/5 = cannot be loaded. */
  const handleYtPlayerError = useCallback(
    (_code: number, wasPlaying = false) => {
      const failedId = ytVideoIdRef.current;
      if (!failedId || syncSourceRef.current !== 'youtube' || failedIdsRef.current.has(failedId)) return;
      setIsPlaying(false);
      // Without internet every video fails; none of them is to blame.
      if (isOffline()) {
        failYtSource(OFFLINE_TEXT);
        return;
      }
      failedIdsRef.current.add(failedId);
      setFailedVideoIds(new Set(failedIdsRef.current));
      if (!songRef.current.title) {
        failedBeforeMetaRef.current = { wasPlaying };
        return;
      }
      void advanceVideo(BLOCKED_TEXT, wasPlaying);
    },
    [advanceVideo, failYtSource]
  );

  /** "Coba video lain": everything that failed gets another chance once the list has run out. */
  const handleTryOtherYtSource = useCallback(async () => {
    if (videoChoicesRef.current.items.every((c) => failedIdsRef.current.has(c.videoId))) {
      failedIdsRef.current = new Set();
      setFailedVideoIds(new Set());
    }
    // Triggered by a button press (user gesture), so autoplay is expected to be allowed.
    await advanceVideo('Mencari video lain…', true);
  }, [advanceVideo]);

  /** "Ganti Sumber Video": the user picks one of the three. */
  const handleSelectVideo = useCallback(
    (video: YoutubeCandidate) => {
      if (syncSourceRef.current === 'youtube' && video.videoId === ytVideoIdRef.current) return;
      failedIdsRef.current.delete(video.videoId);
      setFailedVideoIds(new Set(failedIdsRef.current));
      const resume = isPlayingRef.current;
      if (syncSourceRef.current !== 'youtube') stopAllPlaybackRef.current();
      setAudioUrl(null);
      setAudioFileName(null);
      switchVideo(video, resume);
    },
    [switchVideo]
  );

  const handleSpotifyToYouTube = useCallback(async (resume = isPlayingRef.current) => {
    setYtStatus('Mencari video musik terdekat...');
    const items = await loadVideoChoices();
    if (items === null) return;
    setYtStatus(null);
    if (items.length > 0) {
      switchVideo(items[0], resume);
    } else {
      setSyncSource('timer');
      setYtStatus('Lagunya belum ditemukan. Liriknya tetap jalan sendiri.');
    }
  }, [loadVideoChoices, setSyncSource, switchVideo]);

  const smartPlayer = useSmartAudioPlayer({
    isSpotifyConnected,
    isPremium: isSpotifyPremium,
    active: syncSource === 'spotify',
    volume,
    muted,
    onReport: reportSpotify,
    onPlayingChange: (playing) => handlePlayingChange('spotify', playing),
    onDurationChange: (seconds) => {
      if (syncSourceRef.current === 'spotify') handleMediaDuration(seconds);
    },
    onSilentFallbackToYouTube: () => void handleSpotifyToYouTube(),
    onSdkFailed: onSpotifySdkFailed,
  });

  const stopAllPlayback = useCallback(() => {
    setIsPlaying(false);
    engine.clock.pause();
    audioRef.current?.pause();
    ytPlayerRef.current?.pause();
    void smartPlayer.pause();
  }, [engine, smartPlayer]);
  const stopAllPlaybackRef = useRef(stopAllPlayback);
  stopAllPlaybackRef.current = stopAllPlayback;

  // ── Opening a song ────────────────────────────────────────────────────────────────────────────────

  /**
   * The one way onto the stage. Aborts what was still loading, stops every player and clears everything
   * the previous song left behind, so nothing of it can turn up in the next one.
   */
  const openSong = useCallback(
    (next: {
      title: string;
      artist: string;
      source: KaraokeSyncSource;
      videoId?: string;
      videoTitle?: string;
      durationSec?: number;
      /** Length according to a music store; leave out when it is only the length of a video. */
      studioSec?: number;
      queries?: string[];
      artworkUrl?: string | null;
      spotifyUri?: string | null;
      lang?: SourceLanguageSelection;
      openStage?: boolean;
    }) => {
      songRequest.cancel();
      videoRequest.cancel();
      stopAllPlayback();
      setAudioUrl(null);
      setAudioFileName(null);

      setResolvingLink(false);
      setLyricsLoading(false);
      setLyricsRetry(null);
      setLyricsSelectError(null);
      setYtStatus(null);
      setYtError(null);
      setYtSourceFailed(false);
      setYtFallbackNotice(null);
      setYtVisible(false);
      setAutoTempoScale(false);
      // A speed chosen for practising one song would make the next one sound wrong.
      setPlaybackRate(1);
      clearLyrics();
      videoChoicesTask.current = null;
      updateVideoChoices({ status: 'idle', items: [] });
      failedIdsRef.current = new Set();
      setFailedVideoIds(new Set());
      failedBeforeMetaRef.current = null;
      companionTrackIdRef.current = null;

      const videoId = next.videoId ?? '';
      const seconds = next.durationSec ?? 0;
      songRef.current = {
        title: next.title,
        artist: next.artist,
        studioSec: next.studioSec ?? 0,
        lang: next.lang && next.lang !== 'auto' ? next.lang : undefined,
        queries: next.queries ?? [`${next.artist} ${next.title}`, next.title],
      };
      // A language picked for the previous song would read this one wrong.
      onSelectLang(next.lang ?? 'auto');
      setSyncSource(next.source);
      // The same video again: the player sees no change, so take it back to the start by hand.
      if (videoId && videoId === ytVideoIdRef.current && engine.clock.position() > 0) ytPlayerRef.current?.seekTo(0);
      setYtVideoId(videoId);
      setActiveVideoTitle(next.videoTitle ?? '');
      mediaDurationRef.current = seconds;
      setDurationSec(seconds);
      setTrackMeta({
        id: null,
        title: next.title,
        artist: next.artist,
        isSynced: true,
        isRough: false,
        tempoRatio: null,
        lrcDurationSec: null,
        source: null,
        artworkUrl: next.artworkUrl ?? (videoId ? coverUrl(videoId) : null),
        spotifyUri: next.spotifyUri ?? null,
      });
      loadSync(
        songOffsetKey(
          videoId,
          buildFavoriteTrackKey({ spotifyUri: next.spotifyUri, title: next.title, artist: next.artist })
        ),
        seconds
      );
      if (next.openStage !== false) onRequestKaraokeStage?.();
    },
    [
      clearLyrics,
      engine,
      loadSync,
      onRequestKaraokeStage,
      onSelectLang,
      setSyncSource,
      setYtVideoId,
      songRequest,
      stopAllPlayback,
      updateVideoChoices,
      videoRequest,
    ]
  );

  /** `preservePlayback`: another version of the lyrics for the song that is playing. */
  const handleSelectLrclibTrack = useCallback(
    (track: LrclibTrack, allVersions?: LrclibTrack[], preservePlayback = false) => {
      const raw = track.syncedLyrics || track.plainLyrics || '';
      if (!raw.trim()) {
        setLyricsSelectError(
          track.instrumental
            ? 'Lagu ini ditandai sebagai instrumental dan tidak memiliki lirik.'
            : 'Lagu ini belum memiliki data lirik.'
        );
        return;
      }
      if (preservePlayback) {
        // The choice of the user beats a lookup that is still running.
        songRequest.cancel();
        setLyricsLoading(false);
        setLyricsSelectError(null);
        onRequestKaraokeStage?.();
      } else {
        openSong({
          title: track.trackName,
          artist: track.artistName,
          source: 'timer',
          durationSec: track.duration ?? 0,
          studioSec: track.duration ?? 0,
        });
      }
      if (allVersions) setVersionMatches(allVersions);
      showLyricsOf(track, preservePlayback);
    },
    [onRequestKaraokeStage, openSong, showLyricsOf, songRequest]
  );

  const handleSelectYouTubeResult = useCallback(
    async (
      item: YouTubeSearchResult,
      opts?: {
        openStage?: boolean;
        queueItems?: QueueTrackItem[];
        rawSearchQuery?: string;
        lang?: SourceLanguageSelection;
        /** Keep the music going, e.g. "next song" while one is playing. */
        autoplay?: boolean;
      }
    ) => {
      const cleaned = cleanYouTubeTitle(item.title, item.author);
      const title = cleaned.titleGuess || cleaned.cleanedTitle || item.title;
      const artist = cleaned.artistGuess || item.author || 'YouTube';
      const artworkUrl = item.hqThumbnail || item.thumbnail || null;

      openSong({
        title,
        artist,
        source: 'youtube',
        videoId: item.videoId,
        videoTitle: item.title,
        durationSec: item.durationSeconds,
        queries: [cleaned.cleanedQuery || cleaned.cleanedTitle || item.title, opts?.rawSearchQuery ?? ''],
        artworkUrl,
        lang: opts?.lang,
        openStage: opts?.openStage,
      });
      if (opts?.autoplay) ytPlayerRef.current?.armAutoplay();

      const list = opts?.queueItems?.length
        ? opts.queueItems
        : queueRef.current.some((q) => q.youtubeVideoId === item.videoId)
          ? queueRef.current
          : [
              {
                key: `yt:${item.videoId}`,
                title,
                artist,
                durationSeconds: item.durationSeconds,
                artworkUrl,
                youtubeVideoId: item.videoId,
                lang: opts?.lang,
              },
            ];
      setQueue(list);
      setQueueIndex(Math.max(0, list.findIndex((q) => q.youtubeVideoId === item.videoId)));

      await lookupLyrics();
    },
    [lookupLyrics, openSong]
  );
  const queueRef = useRef(queue);
  queueRef.current = queue;

  const handlePlayTrackThroughRouter = useCallback(
    async (
      resolved: {
        title: string;
        artist: string;
        durationSeconds: number;
        artworkUrl: string | null;
        spotifyUri: string | null;
      },
      opts?: {
        openStage?: boolean;
        queueItems?: QueueTrackItem[];
        lang?: SourceLanguageSelection;
        autoplay?: boolean;
      }
    ) => {
      const viaSpotify = smartPlayer.canUseSpotifyPlayback && Boolean(resolved.spotifyUri);
      openSong({
        title: resolved.title,
        artist: resolved.artist,
        source: viaSpotify ? 'spotify' : 'timer',
        durationSec: resolved.durationSeconds,
        studioSec: resolved.durationSeconds,
        artworkUrl: resolved.artworkUrl,
        spotifyUri: resolved.spotifyUri,
        lang: opts?.lang,
        openStage: opts?.openStage,
      });
      if (opts?.queueItems && opts.queueItems.length > 0) {
        setQueue(opts.queueItems);
        const key = buildFavoriteTrackKey(resolved);
        setQueueIndex(Math.max(0, opts.queueItems.findIndex((q) => q.key === key)));
      }

      // Playing the song and finding its lyrics do not have to wait for each other.
      void lookupLyrics({ keepNames: true });

      if (viaSpotify && resolved.spotifyUri) {
        const song = songRef.current;
        const started = await smartPlayer.playSpotifyUri(resolved.spotifyUri);
        if (songRef.current !== song) {
          // Another song was opened while Spotify was starting this one.
          if (started && syncSourceRef.current !== 'spotify') void smartPlayer.pause();
          return;
        }
        if (started) return;
        setSyncSource('timer');
      }

      const items = await loadVideoChoices();
      if (items === null) return;
      if (items.length === 0) {
        failYtSource(isOffline() ? OFFLINE_TEXT : NO_VIDEO_TEXT);
        return;
      }
      if (opts?.autoplay) ytPlayerRef.current?.armAutoplay();
      attachVideo(items[0]);
      // The first lookup did not know the video yet; its captions may have what the others did not.
      void lookupLyrics({ background: trackMetaRef.current.source !== null, keepNames: true });
    },
    [attachVideo, failYtSource, loadVideoChoices, lookupLyrics, openSong, setSyncSource, smartPlayer]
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
      const store = detected.provider === 'spotify' ? 'Spotify' : 'Apple Music';
      openSong({ title: `Lagu dari ${store}`, artist: '', source: 'timer' });
      setResolvingLink(true);
      setYtStatus(`Membaca tautan ${store}...`);

      try {
        const result = await songRequest.run(async (signal) => {
          const res = await fetch(`/api/music/resolve?url=${encodeURIComponent(detected.url)}`, { signal });
          const data = (await res.json()) as ResolvedMusicTrack & { error?: string };
          return res.ok && data.title ? { data, error: null } : { data: null, error: data.error ?? '' };
        });
        if (result.stale) return;
        setResolvingLink(false);
        const { data, error } = result.value;
        if (!data) {
          setYtStatus(null);
          setLyricsSelectError(error || 'Tautan lagu belum bisa dibaca. Coba cari judulnya.');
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
        setResolvingLink(false);
        setYtStatus(null);
        setLyricsRetry({
          message: isOffline() ? OFFLINE_TEXT : 'Gagal membaca tautan lagu.',
          run: () => void handleResolveMusicUrl(rawUrl),
        });
      }
    },
    [handlePlayTrackThroughRouter, openSong, songRequest]
  );

  const handleSelectSpotifyTrack = useCallback(
    (track: SpotifyTrackItem, queueList?: SpotifyTrackItem[]) => {
      const queueItems: QueueTrackItem[] | undefined = queueList?.map((t) => ({
        key: buildFavoriteTrackKey({ spotifyUri: t.uri, title: t.title, artist: t.artist }),
        title: t.title,
        artist: t.artist,
        durationSeconds: t.durationSeconds,
        artworkUrl: t.artworkUrl,
        spotifyUri: t.uri,
      }));
      void handlePlayTrackThroughRouter(
        {
          title: track.title,
          artist: track.artist,
          durationSeconds: track.durationSeconds,
          artworkUrl: track.artworkUrl,
          spotifyUri: track.uri,
        },
        { queueItems }
      );
    },
    [handlePlayTrackThroughRouter]
  );

  const handleSwitchSpotifyToYouTube = useCallback(async () => {
    const resume = isPlayingRef.current;
    await smartPlayer.pause();
    await handleSpotifyToYouTube(resume);
  }, [smartPlayer, handleSpotifyToYouTube]);

  // ── Spotify companion: lyrics for what plays in the Spotify app ───────────────────────────────────

  const handleEnterCompanionMode = useCallback(
    async (snapshot?: SpotifyCurrentlyPlaying | null, openStage = true) => {
      const target = snapshot ?? spotifyCurrentlyPlaying ?? (await onRefreshSpotifyPlaying());
      if (!target) {
        onRequestKaraokeStage?.();
        setYtStatus('Belum ada lagu yang sedang diputar di aplikasi Spotify kamu.');
        return;
      }
      const { track } = target;
      openSong({
        title: track.title,
        artist: track.artist,
        source: 'spotify_companion',
        durationSec: track.durationSeconds,
        studioSec: track.durationSeconds,
        artworkUrl: track.artworkUrl,
        spotifyUri: track.uri,
        openStage,
      });
      companionTrackIdRef.current = track.id;
      seekSync(target.progressMs / 1000);
      await lookupLyrics({ keepNames: true });
    },
    [spotifyCurrentlyPlaying, onRefreshSpotifyPlaying, onRequestKaraokeStage, openSong, seekSync, lookupLyrics]
  );

  // React to TopBar / Account "Ikuti yang Sedang Diputar" trigger
  useEffect(() => {
    if (followSpotifyNonce > 0 && followSpotifyNonce !== lastFollowNonceRef.current) {
      lastFollowNonceRef.current = followSpotifyNonce;
      void handleEnterCompanionMode();
    }
  }, [followSpotifyNonce, handleEnterCompanionMode]);

  // Every answer from Spotify re-anchors the clock; between two answers the clock runs on its own.
  useEffect(() => {
    if (syncSource !== 'spotify_companion' || !spotifyCurrentlyPlaying) return;
    const current = spotifyCurrentlyPlaying;
    if (companionTrackIdRef.current && current.track.id !== companionTrackIdRef.current) {
      // The next song started in Spotify: change the lyrics, but leave the user on the page they are on.
      void handleEnterCompanionMode(current, false);
      return;
    }
    if (current.track.durationSeconds > 0) setDurationSec(current.track.durationSeconds);
    const elapsedMs = current.isPlaying ? Date.now() - current.fetchedAtMs : 0;
    reportSync({ positionMs: Math.max(0, current.progressMs + elapsedMs), playing: current.isPlaying });
    setIsPlaying(current.isPlaying);
  }, [syncSource, spotifyCurrentlyPlaying, handleEnterCompanionMode, reportSync]);

  // ── Links, samples, own lyrics and files ──────────────────────────────────────────────────────────

  const loadVideoInfoAndLyrics = useCallback(
    async (videoId: string) => {
      setLyricsRetry(null);
      setLyricsLoading(true);
      setYtStatus('Mengambil info lagu...');
      try {
        const result = await songRequest.run(async (signal) => {
          const res = await fetch(`/api/youtube/meta?videoId=${encodeURIComponent(videoId)}`, { signal });
          if (!res.ok) return null;
          return (await res.json()) as {
            title?: string;
            cleanedQuery: string;
            cleanedTitle: string;
            artistGuess: string;
            titleGuess: string;
          };
        });
        if (result.stale) return;
        const meta = result.value;
        const title = meta?.titleGuess || meta?.cleanedTitle || '';
        if (meta && title) {
          songRef.current = {
            title,
            artist: meta.artistGuess,
            studioSec: 0,
            queries: [meta.cleanedQuery || meta.cleanedTitle],
          };
          setActiveVideoTitle(meta.title ?? '');
          setTrackMeta((prev) => ({ ...prev, title, artist: meta.artistGuess || 'YouTube' }));
        }
        const failed = failedBeforeMetaRef.current;
        failedBeforeMetaRef.current = null;
        if (failed && !title) failYtSource('Video ini tidak bisa diputar di sini.');
        if (failed && title) {
          const outcome = await advanceVideo(BLOCKED_TEXT, failed.wasPlaying);
          // A new video brings its own lookup.
          if (outcome !== 'none') return;
        }
        // Without a title the captions of the video can still have the lyrics.
        await lookupLyrics();
      } catch {
        setLyricsLoading(false);
        setYtStatus(null);
        setLyricsRetry({
          message: isOffline() ? OFFLINE_TEXT : 'Info lagunya belum bisa diambil.',
          run: () => void loadVideoInfoAndLyrics(videoId),
        });
      }
    },
    [advanceVideo, failYtSource, lookupLyrics, songRequest]
  );

  const handleLoadYouTube = useCallback(
    (rawInput: string) => {
      const id = detectSmartYouTubeId(rawInput);
      if (!id) return;
      openSong({ title: 'Video YouTube', artist: '', source: 'youtube', videoId: id, openStage: false });
      // Not a name to search for: the real one comes from YouTube.
      songRef.current = { title: '', artist: '', studioSec: 0, queries: [] };
      void loadVideoInfoAndLyrics(id);
    },
    [loadVideoInfoAndLyrics, openSong]
  );

  const handleLoadDemo = useCallback(
    (demo: DemoLrcTrack) => {
      openSong({
        title: demo.title,
        artist: demo.artist,
        source: demo.youtubeVideoId ? 'youtube' : 'timer',
        videoId: demo.youtubeVideoId,
        durationSec: demo.durationSec,
        studioSec: demo.durationSec,
        artworkUrl: demo.artworkUrl,
        lang: demo.lang,
      });
      showLyrics(demo.lrc, {
        source: 'demo',
        durationSec: demo.durationSec,
        lrcDurationSec: demo.lrcDurationSec ?? demo.durationSec,
      });
    },
    [openSong, showLyrics]
  );

  const handleApplyPaste = useCallback(
    (pasteText: string) => {
      if (!pasteText.trim()) return;
      const source = syncSourceRef.current;
      const hasMusic =
        (source === 'youtube' && Boolean(ytVideoIdRef.current)) ||
        (source === 'audio' && Boolean(audioUrl)) ||
        source === 'spotify' ||
        source === 'spotify_companion';
      if (hasMusic) {
        // Own lyrics for the song that is playing: a lookup still on its way must not replace them.
        songRequest.cancel();
        setLyricsLoading(false);
        setLyricsRetry(null);
        setYtStatus(null);
        setVersionMatches([]);
        onSelectLang('auto');
        onRequestKaraokeStage?.();
      } else {
        openSong({ title: 'Lirik Kustom', artist: 'Tempel Manual', source: 'timer' });
      }
      showLyrics(pasteText, { source: 'manual', durationSec: hasMusic ? durationSecRef.current : null });
    },
    [audioUrl, onRequestKaraokeStage, onSelectLang, openSong, showLyrics, songRequest]
  );

  const handleLoadAudioFile = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      stopAllPlayback();
      videoRequest.cancel();
      setYtVideoId('');
      setYtStatus(null);
      setYtError(null);
      setYtSourceFailed(false);
      setAudioUrl(URL.createObjectURL(file));
      setAudioFileName(file.name);
      setSyncSource('audio');
      mediaDurationRef.current = 0;
      loadSync(`file:${file.name}:${file.size}`);
    },
    [loadSync, setSyncSource, setYtVideoId, stopAllPlayback, videoRequest]
  );

  const handleClearAudioFile = useCallback(() => {
    stopAllPlayback();
    setAudioUrl(null);
    setAudioFileName(null);
    setSyncSource('timer');
    const { title, artist } = trackMetaRef.current;
    loadSync(buildFavoriteTrackKey({ title, artist }), durationSecRef.current);
  }, [loadSync, setSyncSource, stopAllPlayback]);

  // Restore saved history item
  useEffect(() => {
    if (!restoredHistory || restoredHistory.mode !== 'karaoke') return;
    const tokenKey = `${restoredHistory.id}:${restoredHistory.updatedAt}`;
    if (restoredSeqRef.current === tokenKey) return;
    restoredSeqRef.current = tokenKey;

    const videoId = restoredHistory.youtubeUrl ? extractYouTubeVideoId(restoredHistory.youtubeUrl) : null;
    openSong({
      title: restoredHistory.title,
      artist: '',
      source: videoId ? 'youtube' : 'timer',
      videoId: videoId ?? undefined,
      lang: restoredHistory.sourceLang,
    });
    showLyrics(restoredHistory.sourceText, { source: 'manual' });
    // Entries from before offsets were saved per video.
    if (restoredHistory.syncOffsetSec && engine.state().offsetMs === 0) setOffsetSec(restoredHistory.syncOffsetSec);
  }, [restoredHistory, engine, openSong, setOffsetSec, showLyrics]);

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
        youtubeUrl: ytVideoId ? watchUrl(ytVideoId) : undefined,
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
    offsetSec,
    initialDemo.lrc,
    initialDemo.youtubeVideoId,
  ]);

  // ── Transport ─────────────────────────────────────────────────────────────────────────────────────

  const setPlaying = useCallback(
    (play: boolean) => {
      const source = syncSourceRef.current;
      if (source === 'timer') {
        if (play && durationSecRef.current <= 0) return;
        if (play && engine.clock.position() >= durationSecRef.current * 1000 - 100) seekSync(0);
        if (play) engine.clock.play();
        else engine.clock.pause();
        setIsPlaying(play);
      } else if (source === 'audio') {
        const audio = audioRef.current;
        if (play) audio?.play().catch(() => {});
        else audio?.pause();
      } else if (source === 'youtube') {
        if (play) ytPlayerRef.current?.play();
        else ytPlayerRef.current?.pause();
      } else if (source === 'spotify' && play !== isPlayingRef.current) {
        void smartPlayer.togglePlay();
      }
    },
    [engine, seekSync, smartPlayer]
  );

  const handleTogglePlay = useCallback(() => setPlaying(!isPlayingRef.current), [setPlaying]);

  const handleSeekToTime = useCallback(
    (targetSec: number) => {
      const source = syncSourceRef.current;
      if (source === 'spotify_companion') return;
      const end = durationSecRef.current;
      const clamped = Math.max(0, end > 0 ? Math.min(end, targetSec) : targetSec);
      seekSync(clamped);
      if (source === 'audio' && audioRef.current) audioRef.current.currentTime = clamped;
      else if (source === 'youtube') ytPlayerRef.current?.seekTo(clamped);
      else if (source === 'spotify') void smartPlayer.seekTo(clamped);
    },
    [seekSync, smartPlayer]
  );

  const handleSeekRelative = useCallback(
    (deltaSec: number) => handleSeekToTime(engine.clock.position() / 1000 + deltaSec),
    [engine, handleSeekToTime]
  );

  /** Jumps to the first word of a line, with the offset of the user taken into account. */
  const seekToLine = useCallback(
    (index: number) => {
      const target = engine.seekTargetFor(index);
      if (target !== null) handleSeekToTime(target / 1000);
    },
    [engine, handleSeekToTime]
  );

  /** When a line starts in the music that plays, with every correction applied. For subtitle files. */
  const lineStartSec = useCallback((index: number) => (engine.seekTargetFor(index) ?? 0) / 1000, [engine]);

  /** "Ulangi baris": back to the start of the line and sing it again. */
  const handleRepeatLine = useCallback(
    (index: number) => {
      seekToLine(index);
      if (!isPlayingRef.current) setPlaying(true);
    },
    [seekToLine, setPlaying]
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
      const opts = { openStage: !keepCurrentView, lang: item.lang, autoplay: isPlayingRef.current };
      if (item.spotifyUri) {
        void handlePlayTrackThroughRouter(
          {
            title: item.title,
            artist: item.artist,
            durationSeconds: item.durationSeconds,
            artworkUrl: item.artworkUrl,
            spotifyUri: item.spotifyUri,
          },
          opts
        );
      } else if (item.youtubeVideoId) {
        const cover = item.artworkUrl || coverUrl(item.youtubeVideoId);
        void handleSelectYouTubeResult(
          {
            videoId: item.youtubeVideoId,
            title: item.title.includes(item.artist) ? item.title : `${item.artist} - ${item.title}`,
            author: item.artist,
            durationText: '',
            durationSeconds: item.durationSeconds,
            views: 0,
            viewsText: '',
            thumbnail: cover,
            hqThumbnail: cover,
            isOfficial: true,
          },
          opts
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
      setQueueIndex(queueIndex - 1);
      playQueueItem(queue[queueIndex - 1], keepCurrentView);
    },
    [canPrevTrack, queueIndex, queue, playQueueItem]
  );

  const handleNextTrack = useCallback(
    (keepCurrentView = true) => {
      if (!canNextTrack) return;
      setQueueIndex(queueIndex + 1);
      playQueueItem(queue[queueIndex + 1], keepCurrentView);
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
      artworkUrl: trackMeta.artworkUrl || (ytVideoId ? coverUrl(ytVideoId) : null),
      durationSeconds: durationSec,
      spotifyUri: trackMeta.spotifyUri,
      youtubeVideoId: ytVideoId || null,
    });
    setFavorites(res.list);
  }, [trackMeta, ytVideoId, durationSec]);

  // ── Tempo: sped-up or slowed audio under lyrics of the normal version ─────────────────────────────

  const adaptiveSyncInfo = useMemo(() => {
    const isTempoModifiedTrack =
      /\b(tiktok|tik\s*tok|speed\s*up|sped\s*up|slowed|nightcore|daycore|pitch\s*shifted)\b/i.test(
        activeVideoTitle
      );
    const audioSec = syncSource === 'youtube' || syncSource === 'audio' ? durationSec : 0;
    const lyricSec = trackMeta.lrcDurationSec ?? 0;
    const comparable = (trackMeta.isSynced || trackMeta.isRough) && audioSec > 0 && lyricSec > 0;
    const hasDurationMismatch = comparable && Math.abs(audioSec - lyricSec) > 8;
    const recommendedScale = comparable
      ? Number(Math.max(0.55, Math.min(1.65, audioSec / lyricSec)).toFixed(3))
      : 1;
    return {
      isTempoModifiedTrack,
      hasDurationMismatch,
      activeTempoScale: autoTempoScale && hasDurationMismatch ? recommendedScale : 1,
    };
  }, [
    activeVideoTitle,
    syncSource,
    durationSec,
    trackMeta.isSynced,
    trackMeta.isRough,
    trackMeta.lrcDurationSec,
    autoTempoScale,
  ]);
  const { activeTempoScale } = adaptiveSyncInfo;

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

  // The engine gets the lines as soon as they are known; their reading may still be on its way.
  const { setLyrics: setSyncLyrics, loadCount } = sync;
  useEffect(() => {
    const synced = trackMeta.isSynced;
    const isTimed = synced || trackMeta.isRough;
    const lyrics: LyricsResult | null =
      parsedLines.length === 0
        ? null
        : {
            source: synced ? 'lrclib' : 'plain_fallback',
            synced,
            matchConfidence: synced ? 'exact' : 'plain',
            lines: parsedLines.map((line) => ({
              id: line.id,
              startMs: isTimed ? line.timeSec * activeTempoScale * 1000 : null,
              text: line.originalLine,
            })),
          };
    setSyncLyrics(lyrics);
  }, [parsedLines, trackMeta.isSynced, trackMeta.isRough, activeTempoScale, loadCount, setSyncLyrics]);

  /** Lines with their reading. Until the reading is ready (or if it fails) `tokens` is empty. */
  const displayLines = useMemo<ProcessedLyricLine[]>(() => {
    if (!shouldProcessLyrics) return [];
    const readings = processed?.of === parsedLines ? processed.lines : [];
    const scale = activeTempoScale;
    return parsedLines.map((line, idx) => ({
      ...line,
      timeSec: Math.round(line.timeSec * scale * 100) / 100,
      ...(line.wordTimings
        ? {
            wordTimings: line.wordTimings.map((t) => ({
              startSec: t.startSec * scale,
              endSec: t.endSec * scale,
            })),
          }
        : {}),
      tokens: applyCustomDictToTokens(readings[idx]?.tokens ?? [], customDict),
      ipaText: readings[idx]?.ipaText ?? '',
      hasForeignSound: readings[idx]?.hasForeignSound ?? false,
    }));
  }, [shouldProcessLyrics, processed, parsedLines, customDict, activeTempoScale]);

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
    !(syncSource === 'youtube' && !ytVideoId) &&
    !(syncSource === 'timer' && durationSec <= 0);

  return {
    stageOverlayOpen,
    setStageOverlayOpen,
    rawLyricsText,
    trackMeta,
    currentTrackKey,
    versionMatches,
    displayLines,
    batchProgress,
    syncSource,
    durationSec,
    isPlaying,
    playbackRate,
    setPlaybackRate,
    // Sync engine
    activeLineIdx: sync.activeLineIdx,
    offsetSec,
    setOffsetSec,
    shiftOffsetSec: sync.shiftOffsetSec,
    tempoScale: sync.tempoScale,
    tapProgress: sync.tapProgress,
    tapLine: sync.tapLine,
    resetSync: sync.resetSync,
    lineStartSec,
    subscribeTime: sync.subscribeTime,
    subscribeFrame: sync.subscribeFrame,
    getTime: sync.getTime,
    autoTempoScale,
    setAutoTempoScale,
    adaptiveSyncInfo,
    // Players
    volume,
    muted,
    audioRef,
    audioUrl,
    audioFileName,
    reportAudio,
    reportYouTube,
    handlePlayingChange,
    handleYtPlayingChange,
    handleMediaDuration,
    ytPlayerRef,
    ytVideoId,
    ytVisible,
    setYtVisible,
    ytError,
    setYtError,
    ytSourceFailed,
    ytFallbackNotice,
    videoChoices,
    failedVideoIds,
    loadVideoChoices,
    handleSelectVideo,
    handleYtPlayerError,
    handleTryOtherYtSource,
    ytStatus,
    resolvingLink,
    lyricsLoading,
    lyricsSelectError,
    setLyricsSelectError,
    lyricsRetry,
    handleRetryLyrics,
    queue,
    queueIndex,
    canPrevTrack,
    canNextTrack,
    handlePrevTrack,
    handleNextTrack,
    isCurrentFavorited,
    handleToggleFavorite,
    dockSourceBadge,
    canPlayPause,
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
    seekToLine,
    handleRepeatLine,
    handleToggleMute,
    handleVolumeSlider,
  };
}

export type PersistentKaraokePlayer = ReturnType<typeof usePersistentKaraokePlayer>;
