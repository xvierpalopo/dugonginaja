'use client';

import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  usePersistentKaraokePlayer,
  type PersistentKaraokePlayer,
} from '@/hooks/usePersistentKaraokePlayer';
import type { HistoryItem } from '@/lib/history';
import {
  STAGE_LOCAL_ID,
  isStagePath,
  isYouTubeId,
  stagePath,
  stageSegmentFromPath,
} from '@/lib/routes';
import { DEFAULT_KARAOKE_TRACK } from '@/lib/lyrics/samples';
import YouTubeMiniPlayer, { type YouTubePlayerHandle } from '../YouTubeMiniPlayer';
import { usePreferences } from './PreferencesProvider';
import { useSpotify } from './SpotifyProvider';

/**
 * Two contexts on purpose (anti render storm):
 * - KaraokePlayerContext: metadata, queue, lyrics, status and action callbacks. Its value keeps the
 *   same identity until one of those fields really changes, so TopBar & co. never re-render on ticks.
 * - KaraokeTimeContext: only `playbackTime`, which changes ~10x/second. Subscribe to it only where
 *   the playhead is actually drawn (lyrics highlight, seek bar).
 */
export type KaraokePlayerContextValue = Omit<
  PersistentKaraokePlayer,
  'playbackTime' | 'setPlaybackTime'
> & {
  /** Bump to make the player enter Spotify companion mode (TopBar "Ikuti yang Sedang Diputar"). */
  followCurrentlyPlaying: () => void;
  /** Load a saved Karaoke history entry into the player. */
  restoreHistory: (item: HistoryItem) => void;
  /** True while the URL is `/karaoke/[videoId]` (Stage 3). Derived from the route, never stored. */
  isStage: boolean;
  /** Navigate to the Stage of the currently loaded track (`/karaoke/[videoId]`). */
  openStage: () => void;
  /** Leave the Stage for Karaoke Home (`/karaoke`). Audio keeps playing. */
  closeStage: () => void;
};

export interface KaraokeTimeContextValue {
  playbackTime: number;
}

const KaraokePlayerContext = createContext<KaraokePlayerContextValue | null>(null);
const KaraokeTimeContext = createContext<KaraokeTimeContextValue | null>(null);

interface MediaHostProps {
  audioUrl: string | null;
  audioRef: RefObject<HTMLAudioElement | null>;
  ytPlayerRef: MutableRefObject<YouTubePlayerHandle | null>;
  ytDurationRef: MutableRefObject<number>;
  ytVideoId: string;
  title: string;
  volume: number;
  muted: boolean;
  theme: 'light' | 'dark';
  pipVisible: boolean;
  setPlaybackTime: (sec: number) => void;
  setDurationSec: (sec: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setYtVisible: Dispatch<SetStateAction<boolean>>;
  setYtError: (msg: string | null) => void;
  onPlayerError: (code: number, wasPlaying?: boolean) => void;
}

/** Persistent <audio> + YouTube iframe host. Memoized so playback ticks do not re-render it. */
const MediaHost = memo(function MediaHost({
  audioUrl,
  audioRef,
  ytPlayerRef,
  ytDurationRef,
  ytVideoId,
  title,
  volume,
  muted,
  theme,
  pipVisible,
  setPlaybackTime,
  setDurationSec,
  setIsPlaying,
  setYtVisible,
  setYtError,
  onPlayerError,
}: MediaHostProps) {
  const handleToggleVisible = useCallback(() => setYtVisible((v) => !v), [setYtVisible]);
  const handleDuration = useCallback(
    (dur: number) => {
      ytDurationRef.current = dur;
      setDurationSec(dur);
    },
    [ytDurationRef, setDurationSec]
  );

  return (
    <>
      {/* Persistent Hidden HTML5 Audio Element */}
      {audioUrl ? (
        <audio
          ref={audioRef}
          src={audioUrl}
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) setDurationSec(dur);
          }}
          onTimeUpdate={(e) => setPlaybackTime(e.currentTarget.currentTime)}
          onEnded={() => setIsPlaying(false)}
          onPause={() => setIsPlaying(false)}
          onPlay={() => setIsPlaying(true)}
        />
      ) : null}

      {/* Persistent YouTube Audio/Video Iframe Host */}
      <YouTubeMiniPlayer
        ref={ytPlayerRef}
        videoId={ytVideoId}
        title={title}
        volume={volume}
        muted={muted}
        theme={theme}
        visible={pipVisible}
        onToggleVisible={handleToggleVisible}
        onTimeUpdate={setPlaybackTime}
        onPlayingChange={setIsPlaying}
        onDurationChange={handleDuration}
        onErrorMessage={setYtError}
        onPlayerError={onPlayerError}
      />
    </>
  );
});

export function KaraokePlayerProvider({ children }: { children: ReactNode }) {
  const {
    theme,
    selectedLang,
    setSelectedLang,
    readingStyle,
    targetScript,
    protectEntities,
    convertEnglishInMixed,
    customDict,
    recordHistory,
  } = usePreferences();
  const spotify = useSpotify();

  const router = useRouter();
  const pathname = usePathname();
  const isStage = isStagePath(pathname);
  const routeSegment = stageSegmentFromPath(pathname);

  const [followSpotifyNonce, setFollowSpotifyNonce] = useState<number>(0);
  const [restoredHistory, setRestoredHistory] = useState<HistoryItem | null>(null);

  // The player asks "show the stage" (song picked, link resolved, ...). It is answered by an effect
  // below (after the same batch's state, e.g. ytVideoId, has committed) so the pushed URL is right.
  const [stageRequestNonce, setStageRequestNonce] = useState<number>(0);
  const onRequestKaraokeStage = useCallback(() => setStageRequestNonce((n) => n + 1), []);

  const followCurrentlyPlaying = useCallback(() => setFollowSpotifyNonce((n) => n + 1), []);
  const restoreHistory = useCallback((item: HistoryItem) => setRestoredHistory(item), []);

  const handleRecordKaraokeHistory = useCallback(
    (entry: {
      title: string;
      sourceText: string;
      youtubeUrl?: string;
      syncOffsetSec: number;
    }) => {
      recordHistory({
        mode: 'karaoke',
        title: entry.title,
        sourceText: entry.sourceText,
        sourceLang: selectedLang,
        readingStyle,
        protectEntities,
        youtubeUrl: entry.youtubeUrl,
        syncOffsetSec: entry.syncOffsetSec,
      });
    },
    [recordHistory, selectedLang, readingStyle, protectEntities]
  );

  const player = usePersistentKaraokePlayer({
    selectedLang,
    onSelectLang: setSelectedLang,
    readingStyle,
    targetScript,
    protectEntities,
    convertEnglishInMixed,
    customDict,
    isSpotifyConnected: spotify.isConnected,
    isSpotifyPremium: spotify.isPremium,
    spotifyCurrentlyPlaying: spotify.currentlyPlaying,
    onRefreshSpotifyPlaying: spotify.refreshCurrentlyPlaying,
    onSpotifySdkFailed: spotify.markSdkFailed,
    followSpotifyNonce,
    restoredHistory,
    onRecordHistory: handleRecordKaraokeHistory,
    onRequestKaraokeStage,
    demoOnStage: routeSegment === DEFAULT_KARAOKE_TRACK.youtubeVideoId,
  });

  const { playbackTime, setPlaybackTime, ...playerRest } = player;
  const { ytVideoId, setYtVisible, handleLoadYouTube } = player;

  // Latest values for effects that must not re-run when they change.
  const latestRef = useRef({ pathname, ytVideoId, handleLoadYouTube });
  latestRef.current = { pathname, ytVideoId, handleLoadYouTube };

  const openStage = useCallback(() => {
    router.push(stagePath(latestRef.current.ytVideoId));
  }, [router]);
  const closeStage = useCallback(() => {
    setYtVisible(false);
    router.push('/karaoke');
  }, [router, setYtVisible]);

  // Answer player stage requests with a real navigation (replace when already on a stage URL).
  useEffect(() => {
    if (stageRequestNonce === 0) return;
    const { pathname: current, ytVideoId: id } = latestRef.current;
    const target = stagePath(id);
    if (current === target) return;
    if (isStagePath(current)) router.replace(target);
    else router.push(target);
  }, [stageRequestNonce, router]);

  // Keep `/karaoke/[videoId]` and the loaded track in sync, in both directions:
  // - route changed (deep link / refresh / back / forward) -> load that video (cue only, no autoplay);
  // - player changed (embed fallback, async lookup, new pick) -> rewrite the URL without a new entry.
  // Warm navigation (route id === active video id) touches nothing, so audio never reloads.
  const syncRef = useRef<{ segment: string | null; yt: string } | null>(null);
  const bootedRef = useRef(false);
  useEffect(() => {
    const prev = syncRef.current;
    syncRef.current = { segment: routeSegment, yt: ytVideoId };
    const cold = !bootedRef.current;
    bootedRef.current = true;

    if (routeSegment === null) return;
    if (routeSegment === (ytVideoId || STAGE_LOCAL_ID)) return;

    if (cold) {
      if (isYouTubeId(routeSegment)) {
        latestRef.current.handleLoadYouTube(`https://www.youtube.com/watch?v=${routeSegment}`);
      } else {
        router.replace('/karaoke');
      }
      return;
    }

    const ytChanged = !prev || prev.yt !== ytVideoId;
    const routeChanged = !prev || prev.segment !== routeSegment;
    if (ytChanged) {
      router.replace(stagePath(ytVideoId));
    } else if (routeChanged) {
      if (isYouTubeId(routeSegment)) {
        latestRef.current.handleLoadYouTube(`https://www.youtube.com/watch?v=${routeSegment}`);
      } else {
        router.replace(stagePath(ytVideoId));
      }
    }
  }, [routeSegment, ytVideoId, router]);

  // The floating YouTube PiP only exists on the stage; hide it whenever the stage is left.
  useEffect(() => {
    if (!isStage) setYtVisible(false);
  }, [isStage, setYtVisible]);

  // Constant key set => constant dependency count; identity only changes when a field changes.
  const apiFields: KaraokePlayerContextValue = {
    ...playerRest,
    followCurrentlyPlaying,
    restoreHistory,
    isStage,
    openStage,
    closeStage,
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const api = useMemo(() => apiFields, Object.values(apiFields));

  const timeValue = useMemo<KaraokeTimeContextValue>(() => ({ playbackTime }), [playbackTime]);

  const pipVisible =
    isStage &&
    player.syncSource === 'youtube' &&
    Boolean(player.ytVideoId) &&
    player.ytVisible &&
    !player.stageOverlayOpen;

  return (
    <KaraokePlayerContext.Provider value={api}>
      <KaraokeTimeContext.Provider value={timeValue}>
        {children}
        <MediaHost
          audioUrl={player.audioUrl}
          audioRef={player.audioRef}
          ytPlayerRef={player.ytPlayerRef}
          ytDurationRef={player.ytDurationRef}
          ytVideoId={player.ytVideoId}
          title={player.trackMeta.title}
          volume={player.volume}
          muted={player.muted}
          theme={theme}
          pipVisible={pipVisible}
          setPlaybackTime={setPlaybackTime}
          setDurationSec={player.setDurationSec}
          setIsPlaying={player.setIsPlaying}
          setYtVisible={player.setYtVisible}
          setYtError={player.setYtError}
          onPlayerError={player.handleYtPlayerError}
        />
      </KaraokeTimeContext.Provider>
    </KaraokePlayerContext.Provider>
  );
}

export function useKaraokePlayer(): KaraokePlayerContextValue {
  const ctx = useContext(KaraokePlayerContext);
  if (!ctx) throw new Error('useKaraokePlayer must be used inside <KaraokePlayerProvider>');
  return ctx;
}

/** High-frequency playhead. Do NOT call this from shells/toolbars; only where time is rendered. */
export function useKaraokeTime(): number {
  const ctx = useContext(KaraokeTimeContext);
  if (!ctx) throw new Error('useKaraokeTime must be used inside <KaraokePlayerProvider>');
  return ctx.playbackTime;
}
