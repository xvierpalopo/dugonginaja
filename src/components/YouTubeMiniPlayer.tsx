'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { EyeOff } from 'lucide-react';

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

    // Poll getCurrentTime() every 100ms while playing
    useEffect(() => {
      const interval = setInterval(() => {
        if (
          isPlayingRef.current &&
          playerRef.current &&
          typeof playerRef.current.getCurrentTime === 'function'
        ) {
          try {
            const t = playerRef.current.getCurrentTime();
            callbacksRef.current.onTimeUpdate(t);
          } catch {
            // Ignore transient player state error
          }
        }
      }, 100);
      return () => clearInterval(interval);
    }, []);

    if (!videoId) return null;

    // Never use display:none or negative left offscreen offsets; shrink & clip to 1px when hidden so audio plays with zero visual box
    return (
      <div
        data-testid="youtube-mini-player"
        style={visible ? undefined : { clipPath: 'inset(50%)' }}
        className={
          visible
            ? 'fixed bottom-24 right-4 sm:right-6 z-30 w-[290px] sm:w-[320px] max-w-[calc(100vw-24px)] rounded-3xl ocean-glass-dark text-[#FFFDF9] overflow-hidden'
            : 'fixed bottom-0 right-0 -z-10 w-px h-px overflow-hidden opacity-0 invisible pointer-events-none'
        }
      >
        {visible ? (
          <div className="px-3.5 py-2 flex items-center justify-between gap-2 border-b border-[#B9E4E8]/15 bg-[#071B2B]/90">
            <span className="text-[11px] font-semibold text-[#B9E4E8] truncate min-w-0 flex-1">
              {title || 'Video Musik'}
              {ready ? '' : ' (memuat)'}
            </span>
            <button
              type="button"
              onClick={onToggleVisible}
              title="Sembunyikan Video"
              className="shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-[#B9E4E8]/80 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9] focus:outline-none cursor-pointer"
            >
              <EyeOff size={12} strokeWidth={1.75} />
              <span>Tutup</span>
            </button>
          </div>
        ) : null}

        <div
          ref={containerRef}
          className={
            visible
              ? 'relative w-full aspect-video bg-black [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:block'
              : 'w-px h-px overflow-hidden [&>iframe]:w-px [&>iframe]:h-px'
          }
        />
      </div>
    );
  }
);

export default YouTubeMiniPlayer;
