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
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YT.Player | null>(null);
    const isPlayingRef = useRef(false);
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
    });
    callbacksRef.current = {
      onTimeUpdate,
      onPlayingChange,
      onDurationChange,
      onErrorMessage,
    };

    useImperativeHandle(
      ref,
      () => ({
        play: () => {
          playerRef.current?.playVideo();
        },
        pause: () => {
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
      }),
      []
    );

    // Initialize YT.Player once when videoId is first set, and swap video via cueVideoById
    useEffect(() => {
      let active = true;

      if (!videoId) {
        isPlayingRef.current = false;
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

          if (playerRef.current) {
            callbacksRef.current.onErrorMessage(null);
            playerRef.current.cueVideoById(videoId, 0);
            playerRef.current.setVolume(Math.max(0, Math.min(100, Math.round(volumeRef.current))));
            if (mutedRef.current || volumeRef.current === 0) {
              playerRef.current.mute();
            } else {
              playerRef.current.unMute();
            }
            return;
          }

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
              },
              onStateChange: (ev) => {
                if (!active) return;
                const playing = ev.data === YTNS.PlayerState.PLAYING;
                isPlayingRef.current = playing;
                callbacksRef.current.onPlayingChange(playing);
                const dur = ev.target.getDuration();
                if (dur > 0) callbacksRef.current.onDurationChange(dur);
                if (typeof ev.target.getCurrentTime === 'function') {
                  callbacksRef.current.onTimeUpdate(ev.target.getCurrentTime());
                }
              },
              onError: () => {
                if (!active) return;
                isPlayingRef.current = false;
                callbacksRef.current.onPlayingChange(false);
                callbacksRef.current.onErrorMessage(
                  'Video YouTube tidak dapat diputar atau disematkan.'
                );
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

    const isLight = theme === 'light';

    // Keep iframe mounted at full playable size when collapsed (`Tutup`) so audio continues cleanly without interrupting playback
    return (
      <div
        data-testid="youtube-mini-player"
        aria-hidden={!visible}
        style={{
          transitionTimingFunction: visible
            ? `cubic-bezier(${EASE_OUT.join(',')})`
            : `cubic-bezier(${EASE_IN.join(',')})`,
          transitionDuration: visible ? '200ms' : '160ms',
        }}
        className={
          visible
            ? `fixed bottom-24 right-4 sm:right-6 z-20 w-[290px] sm:w-[320px] max-w-[calc(100vw-24px)] rounded-3xl overflow-hidden transition-[opacity,transform] opacity-100 scale-100 ${
                isLight ? 'ocean-glass text-[#071B2B]' : 'ocean-glass-dark text-[#F8FAFC]'
              }`
            : 'fixed -top-[9999px] -left-[9999px] -z-10 w-[320px] rounded-3xl overflow-hidden opacity-0 pointer-events-none'
        }
      >
        {visible ? (
          <div
            className={`px-3.5 py-2 flex items-center justify-between gap-2 border-b ${
              isLight
                ? 'border-[var(--border)] bg-[#FFFDF9]/90'
                : 'border-white/[0.08] bg-[#0B0D13]/92'
            }`}
          >
            <span
              className={`text-[11px] font-semibold truncate min-w-0 flex-1 ${
                isLight ? 'text-[#071B2B]' : 'text-[#F8FAFC]'
              }`}
            >
              {title || 'Video Musik'}
              {ready ? '' : ' (memuat)'}
            </span>
            <button
              type="button"
              onClick={onToggleVisible}
              title="Sembunyikan Video"
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold focus:outline-none cursor-pointer ${
                isLight
                  ? 'text-[#0E6370] hover:bg-[#0E6370]/10'
                  : 'text-[#94A3B8] hover:bg-white/[0.08] hover:text-[#F8FAFC]'
              }`}
            >
              <EyeOff size={12} strokeWidth={1.75} />
              <span>Tutup</span>
            </button>
          </div>
        ) : null}

        <div
          ref={containerRef}
          className="relative w-full aspect-video bg-black [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:block"
        />
      </div>
    );
  }
);

export default YouTubeMiniPlayer;
