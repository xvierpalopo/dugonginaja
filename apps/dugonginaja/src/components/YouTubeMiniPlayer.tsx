'use client';

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { EyeOff } from 'lucide-react';
import type { PlayerReport } from '@/lib/karaoke-sync-engine';
import { EASE_OUT } from '@/lib/motion';

export interface YouTubePlayerHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  /** Next video swap (embed fallback) should start playing instead of staying cued. */
  armAutoplay: () => void;
  setPlaybackRate: (rate: number) => void;
}

interface YouTubeMiniPlayerProps {
  videoId: string;
  title?: string;
  volume: number;
  muted: boolean;
  visible: boolean;
  onToggleVisible: () => void;
  /** Position, speed and buffering, on every poll and every state change. */
  onReport: (report: PlayerReport) => void;
  onPlayingChange: (playing: boolean) => void;
  onDurationChange: (seconds: number) => void;
  onErrorMessage: (msg: string | null) => void;
  /**
   * Raw YT.PlayerError code (2, 5, 100, 101, 150). When set, it replaces the generic error message.
   * `wasPlaying` is true when the user was playing (or had just pressed play) when it failed.
   */
  onPlayerError?: (code: number, wasPlaying: boolean) => void;
}

let ytApiPromise: Promise<typeof YT> | null = null;

function ensureYouTubeApi(): Promise<typeof YT> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube API hanya berjalan di peramban.'));
  }
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (!ytApiPromise) {
    ytApiPromise = new Promise<typeof YT>((resolve, reject) => {
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        if (window.YT) resolve(window.YT);
      };
      const existing = document.querySelector<HTMLScriptElement>(
        'script[src="https://www.youtube.com/iframe_api"]'
      );
      if (!existing) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        // Offline or blocked: forget this attempt, so the next song can try again.
        tag.onerror = () => {
          tag.remove();
          ytApiPromise = null;
          reject(new Error('YouTube API'));
        };
        document.head.appendChild(tag);
      }
    });
  }
  return ytApiPromise;
}

function destroyPlayer(player: YT.Player | null): void {
  try {
    player?.destroy();
  } catch {
    // Already gone.
  }
}

const YouTubeMiniPlayer = forwardRef<YouTubePlayerHandle, YouTubeMiniPlayerProps>(
  function YouTubeMiniPlayer(
    {
      videoId,
      title,
      volume,
      muted,
      visible,
      onToggleVisible,
      onReport,
      onPlayingChange,
      onDurationChange,
      onErrorMessage,
      onPlayerError,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YT.Player | null>(null);
    const isPlayingRef = useRef(false);
    const pendingPlayRef = useRef(false);
    // User intent: play was requested and not paused/ended since. Survives the error that kills playback.
    const playRequestedRef = useRef(false);
    const resumeOnSwapRef = useRef(false);
    const [ready, setReady] = useState(false);
    const [attempt, setAttempt] = useState(0);
    /** Player methods exist only after `onReady`; calling them earlier throws. */
    const readyRef = useRef(false);
    const latestVideoIdRef = useRef(videoId);
    latestVideoIdRef.current = videoId;
    /** Seek asked for before the player was ready. */
    const pendingSeekRef = useRef<number | null>(null);
    const rateRef = useRef(1);
    /** A video starts at the speed of the app; YouTube may still remember one from an earlier video. */
    const rateSettledRef = useRef(false);
    /** After a swap the player still reports the old video until its first state change. */
    const swapUntilRef = useRef(0);
    const mountedRef = useRef(true);
    /** True until a video plays for the first time without anybody having picked a position. */
    const untouchedRef = useRef(true);
    const firstPlayRef = useRef(0);

    const volumeRef = useRef(volume);
    const mutedRef = useRef(muted);
    volumeRef.current = volume;
    mutedRef.current = muted;

    const callbacksRef = useRef({
      onReport,
      onPlayingChange,
      onDurationChange,
      onErrorMessage,
      onPlayerError,
    });
    callbacksRef.current = {
      onReport,
      onPlayingChange,
      onDurationChange,
      onErrorMessage,
      onPlayerError,
    };

    /** Tells the clock where the player is. Buffering in the middle of a song still counts as playing. */
    const reportPlayer = useCallback((player: YT.Player, state: number) => {
      const { PLAYING, BUFFERING } = window.YT!.PlayerState;
      const buffering = state === BUFFERING && isPlayingRef.current;
      const playing = state === PLAYING || buffering;
      // YouTube continues where a signed-in viewer stopped last time, and only says so a moment after it
      // started. A song starts at the beginning, so the first seconds are watched for such a jump.
      if (state === PLAYING && !rateSettledRef.current) {
        rateSettledRef.current = true;
        if (player.getPlaybackRate() !== rateRef.current) player.setPlaybackRate(rateRef.current);
      }
      if (state === PLAYING && untouchedRef.current) {
        const now = performance.now();
        firstPlayRef.current ||= now;
        const playedSec = (now - firstPlayRef.current) / 1000;
        if (player.getCurrentTime() > playedSec * rateRef.current + 1.5) {
          untouchedRef.current = false;
          player.seekTo(0, true);
        } else if (playedSec > 2.5) {
          untouchedRef.current = false;
        }
      }
      if (playing !== isPlayingRef.current) {
        isPlayingRef.current = playing;
        callbacksRef.current.onPlayingChange(playing);
      }
      callbacksRef.current.onReport({
        positionMs: (player.getCurrentTime() || 0) * 1000,
        playing,
        buffering,
        playbackRate: player.getPlaybackRate() || 1,
      });
    }, []);

    useImperativeHandle(
      ref,
      () => {
        const whenReady = (act: (player: YT.Player) => void) => {
          if (readyRef.current && playerRef.current) act(playerRef.current);
        };
        return {
          play: () => {
            playRequestedRef.current = true;
            pendingPlayRef.current = !readyRef.current;
            // No player at all: YouTube could not be loaded before, so this press tries again.
            if (!playerRef.current) setAttempt((n) => n + 1);
            whenReady((player) => player.playVideo());
          },
          pause: () => {
            playRequestedRef.current = false;
            pendingPlayRef.current = false;
            whenReady((player) => player.pauseVideo());
          },
          seekTo: (seconds: number) => {
            const target = Math.max(0, seconds);
            untouchedRef.current = false;
            if (!readyRef.current) pendingSeekRef.current = target;
            whenReady((player) => player.seekTo(target, true));
          },
          setVolume: (vol: number) => {
            whenReady((player) => player.setVolume(Math.max(0, Math.min(100, Math.round(vol)))));
          },
          mute: () => whenReady((player) => player.mute()),
          unMute: () => whenReady((player) => player.unMute()),
          armAutoplay: () => {
            resumeOnSwapRef.current = true;
          },
          setPlaybackRate: (rate: number) => {
            rateRef.current = rate;
            whenReady((player) => player.setPlaybackRate(rate));
          },
        };
      },
      []
    );

    // One YT.Player for the whole session: created with the first video, later videos are cued into it.
    useEffect(() => {
      let active = true;
      pendingSeekRef.current = null;

      if (!videoId) {
        isPlayingRef.current = false;
        pendingPlayRef.current = false;
        playRequestedRef.current = false;
        resumeOnSwapRef.current = false;
        readyRef.current = false;
        setReady(false);
        destroyPlayer(playerRef.current);
        playerRef.current = null;
        return;
      }

      const applySound = (player: YT.Player) => {
        player.setVolume(Math.max(0, Math.min(100, Math.round(volumeRef.current))));
        if (mutedRef.current || volumeRef.current === 0) player.mute();
        else player.unMute();
      };

      /** Loads the newest video; `resume` keeps the music going, otherwise it waits for play. */
      const swapTo = (player: YT.Player, id: string, resume: boolean) => {
        swapUntilRef.current = performance.now() + 3000;
        untouchedRef.current = true;
        rateSettledRef.current = false;
        firstPlayRef.current = 0;
        isPlayingRef.current = false;
        if (resume) player.loadVideoById(id, 0);
        else player.cueVideoById(id, 0);
        applySound(player);
        player.setPlaybackRate(rateRef.current);
      };

      ensureYouTubeApi()
        .then((YTNS) => {
          if (!active || !containerRef.current) return;

          if (playerRef.current && !containerRef.current.querySelector('iframe')) {
            destroyPlayer(playerRef.current);
            playerRef.current = null;
            readyRef.current = false;
          }

          // Consumed per swap; a blocked mobile autoplay simply leaves the video cued (no error event).
          const resume = resumeOnSwapRef.current;
          resumeOnSwapRef.current = false;
          playRequestedRef.current = resume || pendingPlayRef.current;

          if (playerRef.current) {
            callbacksRef.current.onErrorMessage(null);
            if (readyRef.current) swapTo(playerRef.current, videoId, resume);
            // Still starting up: `onReady` sees that another video is wanted by now.
            else if (resume) pendingPlayRef.current = true;
            return;
          }

          if (resume) pendingPlayRef.current = true;

          const mountEl = document.createElement('div');
          containerRef.current.innerHTML = '';
          containerRef.current.appendChild(mountEl);

          // The player outlives this effect, so its events must not depend on `active`.
          const isCurrent = (target: YT.Player) => mountedRef.current && playerRef.current === target;

          untouchedRef.current = pendingSeekRef.current === null;
          rateSettledRef.current = false;
          firstPlayRef.current = 0;
          const player: YT.Player = new YTNS.Player(mountEl, {
            width: '100%',
            height: '100%',
            videoId,
            playerVars: {
              playsinline: 1,
              enablejsapi: 1,
              rel: 0,
              modestbranding: 1,
              origin: window.location.origin,
            },
            events: {
              onReady: () => {
                if (!isCurrent(player)) return;
                readyRef.current = true;
                setReady(true);
                callbacksRef.current.onErrorMessage(null);
                const play = pendingPlayRef.current;
                pendingPlayRef.current = false;
                const seek = pendingSeekRef.current;
                pendingSeekRef.current = null;
                if (latestVideoIdRef.current && latestVideoIdRef.current !== videoId) {
                  swapTo(player, latestVideoIdRef.current, play);
                } else {
                  applySound(player);
                  player.setPlaybackRate(rateRef.current);
                  const dur = player.getDuration();
                  if (dur > 0) callbacksRef.current.onDurationChange(dur);
                  if (play) player.playVideo();
                }
                if (seek !== null) player.seekTo(seek, true);
              },
              onStateChange: (ev) => {
                if (!isCurrent(player)) return;
                swapUntilRef.current = 0;
                const { PAUSED, ENDED } = YTNS.PlayerState;
                if (ev.data === PAUSED || ev.data === ENDED) playRequestedRef.current = false;
                reportPlayer(player, ev.data);
                const dur = player.getDuration();
                if (dur > 0) callbacksRef.current.onDurationChange(dur);
              },
              onError: (ev) => {
                if (!isCurrent(player)) return;
                // An error can still arrive for the video that was just replaced; the new one is not to blame.
                const failedId = player.getVideoData?.()?.video_id;
                if (failedId && failedId !== latestVideoIdRef.current) return;
                const wasPlaying = isPlayingRef.current || playRequestedRef.current;
                playRequestedRef.current = false;
                isPlayingRef.current = false;
                callbacksRef.current.onPlayingChange(false);
                const handler = callbacksRef.current.onPlayerError;
                if (handler) {
                  handler(Number(ev.data), wasPlaying);
                } else {
                  callbacksRef.current.onErrorMessage('Video ini tidak bisa diputar di sini.');
                }
              },
            },
          });
          playerRef.current = player;
        })
        .catch(() => {
          if (active) callbacksRef.current.onErrorMessage('Gagal memuat pemutar YouTube. Tekan putar untuk mencoba lagi.');
        });

      return () => {
        active = false;
      };
    }, [videoId, attempt, reportPlayer]);

    // Sync live dock volume and mute state into YouTube Player API
    useEffect(() => {
      if (!ready || !playerRef.current) return;
      try {
        playerRef.current.setVolume(Math.max(0, Math.min(100, Math.round(volume))));
        if (muted || volume === 0) {
          playerRef.current.mute();
        } else {
          playerRef.current.unMute();
        }
      } catch {
        // Ignore transient iframe state error
      }
    }, [volume, muted, ready]);

    useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
        isPlayingRef.current = false;
        readyRef.current = false;
        destroyPlayer(playerRef.current);
        playerRef.current = null;
      };
    }, []);

    // Ten times per second: catches pause, seek and speed changes made inside the video itself.
    useEffect(() => {
      const interval = setInterval(() => {
        const player = playerRef.current;
        if (!player || !readyRef.current || performance.now() < swapUntilRef.current) return;
        try {
          reportPlayer(player, player.getPlayerState());
        } catch {
          // The iframe is being replaced; the next poll sees the new one.
        }
      }, 100);
      return () => clearInterval(interval);
    }, [reportPlayer]);

    if (!videoId) return null;

    // Off-screen sink by default keeps audio playing without floating over the UI; PiP shows bottom-right only on explicit toggle
    return (
      <div
        data-testid="youtube-mini-player"
        aria-hidden={!visible}
        style={
          visible
            ? {
                transitionTimingFunction: `cubic-bezier(${EASE_OUT.join(',')})`,
                transitionDuration: '200ms',
              }
            : undefined
        }
        className={
          visible
            ? 'fixed right-3 bottom-[calc(var(--dock-h,76px)+4.75rem)] z-[43] aspect-video w-52 max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-white/10 bg-black opacity-100 shadow-2xl scale-100 transition-[opacity,transform] sm:w-64 md:right-6 motion-reduce:transition-none'
            : 'fixed -bottom-96 -right-96 w-1 h-1 opacity-0 pointer-events-none overflow-hidden'
        }
      >
        {visible ? (
          <div className="pointer-events-auto absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/45 to-transparent p-1 pl-3">
            <span className="text-xs font-semibold truncate min-w-0 flex-1 text-white drop-shadow">
              {title || 'Video Musik'}
              {ready ? '' : ' (memuat)'}
            </span>
            <button
              type="button"
              onClick={onToggleVisible}
              title="Sembunyikan Video"
              aria-label="Sembunyikan Video"
              className="shrink-0 inline-flex h-11 items-center gap-1.5 rounded-full bg-black/60 px-3 text-xs font-semibold text-white/90 hover:bg-black/75 hover:text-white focus:outline-none cursor-pointer"
            >
              <EyeOff size={14} strokeWidth={1.75} />
              <span>Tutup</span>
            </button>
          </div>
        ) : null}

        <div
          ref={containerRef}
          className="relative w-full h-full bg-black [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:block"
        />
      </div>
    );
  }
);

export default YouTubeMiniPlayer;
