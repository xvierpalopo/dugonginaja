'use client';

import {
  createContext,
  memo,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from 'react';
import {
  usePersistentKaraokePlayer,
  type PersistentKaraokePlayer,
} from '@/hooks/usePersistentKaraokePlayer';
import type { HistoryItem } from '@/lib/history';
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
  /**
   * Phase 2A bridge: the player asks "show the Karaoke stage" (e.g. after picking a song) and the
   * temporary navigation owner (Workspace) answers. Phase 2B replaces this with router navigation.
   */
  registerStageRequestHandler: (handler: (() => void) | null) => () => void;
  /** Navigation gate for the floating YouTube PiP (only allowed while the Karaoke route is on screen). */
  setYtPipAllowed: Dispatch<SetStateAction<boolean>>;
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

  const [followSpotifyNonce, setFollowSpotifyNonce] = useState<number>(0);
  const [restoredHistory, setRestoredHistory] = useState<HistoryItem | null>(null);
  const [ytPipAllowed, setYtPipAllowed] = useState<boolean>(false);

  const stageHandlerRef = useRef<(() => void) | null>(null);
  const registerStageRequestHandler = useCallback((handler: (() => void) | null) => {
    stageHandlerRef.current = handler;
    return () => {
      if (stageHandlerRef.current === handler) stageHandlerRef.current = null;
    };
  }, []);
  const onRequestKaraokeStage = useCallback(() => {
    stageHandlerRef.current?.();
  }, []);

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
    followSpotifyNonce,
    restoredHistory,
    onRecordHistory: handleRecordKaraokeHistory,
    onRequestKaraokeStage,
  });

  const { playbackTime, setPlaybackTime, ...playerRest } = player;

  // Constant key set => constant dependency count; identity only changes when a field changes.
  const apiFields: KaraokePlayerContextValue = {
    ...playerRest,
    followCurrentlyPlaying,
    restoreHistory,
    registerStageRequestHandler,
    setYtPipAllowed,
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const api = useMemo(() => apiFields, Object.values(apiFields));

  const timeValue = useMemo<KaraokeTimeContextValue>(() => ({ playbackTime }), [playbackTime]);

  const pipVisible =
    ytPipAllowed &&
    player.viewState === 'stage' &&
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
