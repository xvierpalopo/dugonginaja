'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { EyeOff } from 'lucide-react';
import { EASE_IN, EASE_OUT } from '@/lib/motion';

export interface YouTubePlayerHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  /** Next video swap (embed fallback) should start playing instead of staying cued. */
  armAutoplay: () => void;
}

interface YouTubeMiniPlayerProps {
  videoId: string;
  title?: string;
  volume: number;
  muted: boolean;
  visible: boolean;
  theme?: 'light' | 'dark';
  onToggleVisible: () => void;
  onTimeUpdate: (seconds: number) => void;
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
    ytApiPromise = new Promise<typeof YT>((resolve) => {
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
        document.head.appendChild(tag);
      }
    });
  }
  return ytApiPromise;
}

const YouTubeMiniPlayer = forwardRef<YouTubePlayerHandle, YouTubeMiniPlayerProps>(
  function YouTubeMiniPlayer(
    {
      videoId,
      title,
      volume,
      muted,
      visible,
      theme = 'dark',
      onToggleVisible,
      onTimeUpdate,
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

    const volumeRef = useRef(volume);
    const mutedRef = useRef(muted);
    volumeRef.current = volume;
    mutedRef.current = muted;

    const callbacksRef = useRef({
      onTimeUpdate,
      onPlayingChange,
      onDurationChange,
      onErrorMessage,
      onPlayerError,
    });
    callbacksRef.current = {
      onTimeUpdate,
      onPlayingChange,
      onDurationChange,
      onErrorMessage,
      onPlayerError,
    };

    useImperativeHandle(
      ref,
      () => ({
        play: () => {
          playRequestedRef.current = true;
          if (playerRef.current && typeof playerRef.current.playVideo === 'function') {
            pendingPlayRef.current = false;
            playerRef.current.playVideo();
          } else {
            pendingPlayRef.current = true;
          }
        },
        pause: () => {
          playRequestedRef.current = false;
          pendingPlayRef.current = false;
          playerRef.current?.pauseVideo();
        },
        seekTo: (seconds: number) => {
          playerRef.current?.seekTo(Math.max(0, seconds), true);
        },
        setVolume: (vol: number) => {
          const clamped = Math.max(0, Math.min(100, Math.round(vol)));
          playerRef.current?.setVolume(clamped);
        },
        mute: () => {
          playerRef.current?.mute();
        },
        unMute: () => {
          playerRef.current?.unMute();
        },
        armAutoplay: () => {
          resumeOnSwapRef.current = true;
        },
      }),
      []
    );

    // Initialize YT.Player once when videoId is first set, and swap video via cueVideoById
    useEffect(() => {
      let active = true;

      if (!videoId) {
        isPlayingRef.current = false;
        pendingPlayRef.current = false;
        playRequestedRef.current = false;
        resumeOnSwapRef.current = false;
        setReady(false);
        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch {
            // Ignore cleanup error
          }
          playerRef.current = null;
        }
        return;
      }

      ensureYouTubeApi()
        .then((YTNS) => {
          if (!active || !containerRef.current) return;

          const iframePresent = Boolean(containerRef.current.querySelector('iframe'));
          if (playerRef.current && !iframePresent) {
            try {
              playerRef.current.destroy();
            } catch {
              // Ignore cleanup error
            }
            playerRef.current = null;
          }

          // Consumed per swap; a blocked mobile autoplay simply leaves the video cued (no error event).
          const resume = resumeOnSwapRef.current;
          resumeOnSwapRef.current = false;
          playRequestedRef.current = resume;

          if (playerRef.current) {
            callbacksRef.current.onErrorMessage(null);
            if (resume) {
              playerRef.current.loadVideoById(videoId, 0);
            } else {
              playerRef.current.cueVideoById(videoId, 0);
            }
            playerRef.current.setVolume(Math.max(0, Math.min(100, Math.round(volumeRef.current))));
            if (mutedRef.current || volumeRef.current === 0) {
              playerRef.current.mute();
            } else {
              playerRef.current.unMute();
            }
            return;
          }

          if (resume) pendingPlayRef.current = true;

          const mountEl = document.createElement('div');
          containerRef.current.innerHTML = '';
          containerRef.current.appendChild(mountEl);

          playerRef.current = new YTNS.Player(mountEl, {
            width: '100%',
            height: '100%',
            videoId,
            playerVars: {
              playsinline: 1,
              enablejsapi: 1,
              rel: 0,
              modestbranding: 1,
              origin: typeof window !== 'undefined' ? window.location.origin : undefined,
            },
            events: {
              onReady: (ev) => {
                if (!active) return;
                setReady(true);
                callbacksRef.current.onErrorMessage(null);
                ev.target.setVolume(
                  Math.max(0, Math.min(100, Math.round(volumeRef.current)))
                );
                if (mutedRef.current || volumeRef.current === 0) {
                  ev.target.mute();
                } else {
                  ev.target.unMute();
                }
                const dur = ev.target.getDuration();
                if (dur > 0) callbacksRef.current.onDurationChange(dur);
                if (pendingPlayRef.current) {
                  pendingPlayRef.current = false;
                  ev.target.playVideo();
                }
              },
              onStateChange: (ev) => {
                if (!active) return;
                const playing = ev.data === YTNS.PlayerState.PLAYING;
                if (ev.data === YTNS.PlayerState.PAUSED || ev.data === YTNS.PlayerState.ENDED) {
                  playRequestedRef.current = false;
                }
                isPlayingRef.current = playing;
                callbacksRef.current.onPlayingChange(playing);
                const dur = ev.target.getDuration();
                if (dur > 0) callbacksRef.current.onDurationChange(dur);
                if (typeof ev.target.getCurrentTime === 'function') {
                  callbacksRef.current.onTimeUpdate(ev.target.getCurrentTime());
                }
              },
              onError: (ev) => {
                if (!active) return;
                const wasPlaying = isPlayingRef.current || playRequestedRef.current;
                playRequestedRef.current = false;
                isPlayingRef.current = false;
                callbacksRef.current.onPlayingChange(false);
                const handler = callbacksRef.current.onPlayerError;
                if (handler) {
                  handler(Number(ev.data), wasPlaying);
                } else {
                  callbacksRef.current.onErrorMessage(
                    'Video YouTube tidak dapat diputar atau disematkan.'
                  );
                }
              },
            },
          });
        })
        .catch(() => {
          if (active) {
            callbacksRef.current.onErrorMessage(
              'Gagal memuat pemutar YouTube.'
            );
          }
        });

      return () => {
        active = false;
      };
    }, [videoId]);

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

    // Clean up player on unmount
    useEffect(() => {
      return () => {
        isPlayingRef.current = false;
        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch {
            // Ignore cleanup error
          }
          playerRef.current = null;
        }
      };
    }, []);

    // Poll getPlayerState() and getCurrentTime() every 100ms for seamless bidirectional iframe sync
    useEffect(() => {
      const interval = setInterval(() => {
        const player = playerRef.current;
        if (!player) return;

        try {
          if (typeof player.getPlayerState === 'function') {
            const pState = player.getPlayerState();
            const playingState = window.YT?.PlayerState?.PLAYING ?? 1;
            const pausedState = window.YT?.PlayerState?.PAUSED ?? 2;
            const endedState = window.YT?.PlayerState?.ENDED ?? 0;
            const cuedState = window.YT?.PlayerState?.CUED ?? 5;

            if (pState === playingState && !isPlayingRef.current) {
              isPlayingRef.current = true;
              callbacksRef.current.onPlayingChange(true);
            } else if (
              (pState === pausedState || pState === endedState || pState === cuedState) &&
              isPlayingRef.current
            ) {
              isPlayingRef.current = false;
              callbacksRef.current.onPlayingChange(false);
            }
          }

          if (isPlayingRef.current && typeof player.getCurrentTime === 'function') {
            const t = player.getCurrentTime();
            callbacksRef.current.onTimeUpdate(t);
          }
        } catch {
          // Ignore transient player state error
        }
      }, 100);
      return () => clearInterval(interval);
    }, []);

    if (!videoId) return null;
    void theme;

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
            ? 'fixed right-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] z-[35] aspect-video w-48 max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-white/10 bg-black opacity-100 shadow-2xl scale-100 transition-[opacity,transform] sm:w-64 md:right-6 md:bottom-24 motion-reduce:transition-none'
            : 'fixed -bottom-96 -right-96 w-1 h-1 opacity-0 pointer-events-none overflow-hidden'
        }
      >
        {visible ? (
          <div className="pointer-events-auto absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/45 to-transparent px-3 py-2">
            <span className="text-[11px] font-semibold truncate min-w-0 flex-1 text-white drop-shadow">
              {title || 'Video Musik'}
              {ready ? '' : ' (memuat)'}
            </span>
            <button
              type="button"
              onClick={onToggleVisible}
              title="Sembunyikan Video"
              aria-label="Sembunyikan Video"
              className="shrink-0 inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[11px] font-semibold text-white/90 hover:bg-black/75 hover:text-white focus:outline-none cursor-pointer"
            >
              <EyeOff size={12} strokeWidth={1.75} />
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
