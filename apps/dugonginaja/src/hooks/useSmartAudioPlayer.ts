'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { YoutubeCandidate, YoutubeResolveResponse } from '@/lib/karaoke-contracts';
import type { PlayerReport } from '@/lib/karaoke-sync-engine';
import { getValidSpotifyToken } from '@/lib/spotify-auth';
import {
  detectEmeSupport,
  detectIsDesktopBrowser as detectDesktopCapability,
} from '@/lib/spotify-capability';
import type { SpotifyWebPlaybackPlayer } from '@/types/spotify-player';

export function detectIsDesktopBrowser(): boolean {
  return detectDesktopCapability();
}

/** The best video plus two to fall back on. */
export const YT_CANDIDATE_COUNT = 3;

/**
 * Best videos for one song. The server has already ranked them (studio audio, lyric video, music video),
 * compared their length with the studio recording and left out the ones that cannot be embedded.
 * Throws when YouTube could not be reached; an empty list means there is no such video.
 */
export async function fetchVideoCandidates(
  artist: string,
  title: string,
  studioSec: number,
  signal?: AbortSignal
): Promise<YoutubeCandidate[]> {
  if (!title.trim()) return [];
  const params = new URLSearchParams({ title, artist, limit: String(YT_CANDIDATE_COUNT) });
  if (studioSec > 0) params.set('duration', String(Math.round(studioSec)));
  const res = await fetch(`/api/youtube/resolve?${params}`, { signal });
  if (!res.ok) throw new Error(`Status ${res.status}`);
  return ((await res.json()) as YoutubeResolveResponse).candidates;
}

let sdkLoadPromise: Promise<void> | null = null;

function ensureSpotifyPlayerScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Pemutar hanya berjalan di peramban.'));
  }
  if (window.Spotify?.Player) {
    return Promise.resolve();
  }
  if (!sdkLoadPromise) {
    sdkLoadPromise = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Spotify player script timeout'));
      }, 10000);

      const prevReady = window.onSpotifyWebPlaybackSDKReady;
      window.onSpotifyWebPlaybackSDKReady = () => {
        clearTimeout(timeout);
        prevReady?.();
        resolve();
      };

      const existing = document.querySelector<HTMLScriptElement>(
        'script[src="https://sdk.scdn.co/spotify-player.js"]'
      );
      if (!existing) {
        const tag = document.createElement('script');
        tag.src = 'https://sdk.scdn.co/spotify-player.js';
        tag.async = true;
        tag.onerror = () => {
          clearTimeout(timeout);
          reject(new Error('Gagal memuat pemutar Spotify.'));
        };
        document.body.appendChild(tag);
      }
    });
  }
  return sdkLoadPromise;
}

interface UseSmartAudioPlayerOptions {
  isSpotifyConnected: boolean;
  isPremium: boolean;
  active: boolean;
  volume: number;
  muted: boolean;
  onReport: (report: PlayerReport) => void;
  onPlayingChange: (playing: boolean) => void;
  onDurationChange: (seconds: number) => void;
  onSilentFallbackToYouTube: () => void;
  onSdkFailed?: () => void;
}

export function useSmartAudioPlayer({
  isSpotifyConnected,
  isPremium,
  active,
  volume,
  muted,
  onReport,
  onPlayingChange,
  onDurationChange,
  onSilentFallbackToYouTube,
  onSdkFailed,
}: UseSmartAudioPlayerOptions) {
  const [isDesktop, setIsDesktop] = useState(false);
  const [emeSupported, setEmeSupported] = useState(true);
  const [spotifyFailed, setSpotifyFailed] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);

  const playerRef = useRef<SpotifyWebPlaybackPlayer | null>(null);
  const deviceIdRef = useRef<string | null>(null);
  const initPromiseRef = useRef<Promise<string | null> | null>(null);

  const callbacksRef = useRef({
    onReport,
    onPlayingChange,
    onDurationChange,
    onSilentFallbackToYouTube,
    onSdkFailed,
  });
  callbacksRef.current = {
    onReport,
    onPlayingChange,
    onDurationChange,
    onSilentFallbackToYouTube,
    onSdkFailed,
  };

  useEffect(() => {
    setIsDesktop(detectIsDesktopBrowser());
    setEmeSupported(detectEmeSupport());
  }, []);

  useEffect(() => {
    if (!isSpotifyConnected) {
      setSpotifyFailed(false);
    }
  }, [isSpotifyConnected]);

  const markFailed = useCallback(() => {
    setSpotifyFailed(true);
    setPlayerReady(false);
    callbacksRef.current.onSdkFailed?.();
  }, []);

  const canUseSpotifyPlayback =
    isSpotifyConnected && isPremium && isDesktop && emeSupported && !spotifyFailed;

  const ensureInitialized = useCallback(async (): Promise<string | null> => {
    if (!canUseSpotifyPlayback) return null;
    if (deviceIdRef.current && playerRef.current) return deviceIdRef.current;
    if (initPromiseRef.current) return initPromiseRef.current;

    initPromiseRef.current = (async () => {
      try {
        await ensureSpotifyPlayerScript();
        if (!window.Spotify?.Player) {
          throw new Error('Spotify player constructor missing');
        }

        const deviceId = await new Promise<string>((resolve, reject) => {
          const timeout = setTimeout(() => {
            reject(new Error('Spotify ready timeout'));
          }, 12000);

          const effectiveVol = muted ? 0 : Math.max(0, Math.min(1, volume / 100));
          const player = new window.Spotify!.Player({
            name: 'DugonginAja Web Player',
            getOAuthToken: (cb) => {
              getValidSpotifyToken().then((tok) => {
                if (tok) cb(tok);
              });
            },
            volume: effectiveVol,
          });

          const failFast = () => {
            clearTimeout(timeout);
            markFailed();
            reject(new Error('Spotify playback fallback'));
          };

          player.addListener('ready', ({ device_id }) => {
            clearTimeout(timeout);
            playerRef.current = player;
            deviceIdRef.current = device_id;
            setPlayerReady(true);
            resolve(device_id);
          });

          player.addListener('not_ready', () => {
            setPlayerReady(false);
          });

          player.addListener('initialization_error', failFast);
          player.addListener('authentication_error', failFast);
          player.addListener('account_error', failFast);
          player.addListener('playback_error', () => {
            markFailed();
            callbacksRef.current.onSilentFallbackToYouTube();
          });

          player.addListener('player_state_changed', (state) => {
            if (!state) return;
            const playing = !state.paused;
            callbacksRef.current.onReport({ positionMs: state.position, playing });
            callbacksRef.current.onPlayingChange(playing);
            if (state.duration > 0) {
              callbacksRef.current.onDurationChange(Math.round(state.duration / 1000));
            }
          });

          player.connect().then((connected) => {
            if (!connected) failFast();
          });
        });

        return deviceId;
      } catch {
        markFailed();
        return null;
      } finally {
        initPromiseRef.current = null;
      }
    })();

    return initPromiseRef.current;
  }, [canUseSpotifyPlayback, muted, volume, markFailed]);

  const playSpotifyUri = useCallback(
    async (spotifyUri: string): Promise<boolean> => {
      const deviceId = await ensureInitialized();
      const token = await getValidSpotifyToken();
      if (!deviceId || !token) {
        markFailed();
        return false;
      }

      try {
        const res = await fetch(
          `https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(deviceId)}`,
          {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ uris: [spotifyUri] }),
          }
        );

        if (!res.ok) {
          markFailed();
          return false;
        }
        return true;
      } catch {
        markFailed();
        return false;
      }
    },
    [ensureInitialized, markFailed]
  );

  // Sync live volume & mute changes to Spotify Web Player
  useEffect(() => {
    if (!active || !playerReady || !playerRef.current) return;
    const target = muted ? 0 : Math.max(0, Math.min(1, volume / 100));
    playerRef.current.setVolume(target).catch(() => {});
  }, [active, volume, muted, playerReady]);

  // The player only speaks up when something changes; asking once a second keeps the lyrics from drifting.
  useEffect(() => {
    if (!active || !playerReady) return;
    const interval = setInterval(() => {
      void playerRef.current
        ?.getCurrentState()
        .then((state) => {
          if (state) callbacksRef.current.onReport({ positionMs: state.position, playing: !state.paused });
        })
        .catch(() => {});
    }, 1000);
    return () => clearInterval(interval);
  }, [active, playerReady]);

  // Disconnect player cleanly on unmount
  useEffect(() => {
    return () => {
      try {
        playerRef.current?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      playerRef.current = null;
      deviceIdRef.current = null;
    };
  }, []);

  const togglePlay = useCallback(async () => {
    await playerRef.current?.togglePlay().catch(() => {});
  }, []);

  const pause = useCallback(async () => {
    await playerRef.current?.pause().catch(() => {});
  }, []);

  const seekTo = useCallback(async (seconds: number) => {
    await playerRef.current?.seek(Math.round(Math.max(0, seconds) * 1000)).catch(() => {});
  }, []);

  // Stable identity: consumers put this object in useCallback/useMemo dependency lists.
  return useMemo(
    () => ({
      canUseSpotifyPlayback,
      isDesktop,
      spotifyFailed,
      playerReady,
      playSpotifyUri,
      togglePlay,
      pause,
      seekTo,
    }),
    [
      canUseSpotifyPlayback,
      isDesktop,
      spotifyFailed,
      playerReady,
      playSpotifyUri,
      togglePlay,
      pause,
      seekTo,
    ]
  );
}
