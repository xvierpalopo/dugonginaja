'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getValidSpotifyToken } from '@/lib/spotify-auth';
import {
  detectEmeSupport,
  detectIsDesktopBrowser as detectDesktopCapability,
} from '@/lib/spotify-capability';
import type { YouTubeSearchResult } from '@/lib/types';
import type { SpotifyWebPlaybackPlayer } from '@/types/spotify-player';

export function detectIsDesktopBrowser(): boolean {
  return detectDesktopCapability();
}

export interface YouTubeTrackMatch {
  /** Best candidate (closest duration to target, official first). */
  best: YouTubeSearchResult;
  /** Ordered playback queue starting with `best`; used for auto-fallback when embedding fails. */
  candidates: YouTubeSearchResult[];
}

/** How many ranked candidates are kept as embed-fallback queue. */
export const YT_CANDIDATE_QUEUE_SIZE = 6;

export async function findClosestYouTubeTrack(
  artist: string,
  title: string,
  targetDurationSec: number
): Promise<YouTubeTrackMatch | null> {
  const cleanQuery = `${artist} ${title}`.trim();
  if (!cleanQuery) return null;

  const queries = [`${cleanQuery} official audio`, cleanQuery];
  for (const q of queries) {
    try {
      const durationQs =
        targetDurationSec > 0 ? `&duration=${Math.round(targetDurationSec)}` : '';
      const res = await fetch(
        `/api/youtube/search?q=${encodeURIComponent(q)}${durationQs}`
      );
      if (!res.ok) continue;
      const data = (await res.json()) as { results?: YouTubeSearchResult[] };
      const list = Array.isArray(data.results) ? data.results : [];
      if (list.length === 0) continue;

      let best = list[0];
      if (targetDurationSec && targetDurationSec > 0) {
        // Prefer results whose duration sits within ±3s of target. Inside that window keep the
        // server ranking (Topic/audio before VEVO/MV) instead of re-sorting by duration.
        const exactWindow = list.filter(
          (item) => Math.abs(item.durationSeconds - targetDurationSec) <= 3
        );
        best =
          exactWindow[0] ??
          [...list].sort(
            (a, b) =>
              Math.abs(a.durationSeconds - targetDurationSec) -
              Math.abs(b.durationSeconds - targetDurationSec)
          )[0] ??
          list[0];
      }

      // Server order is already ranked (embed-friendly first); keep it after `best`.
      const candidates = [best, ...list.filter((item) => item.videoId !== best.videoId)].slice(
        0,
        YT_CANDIDATE_QUEUE_SIZE
      );
      return { best, candidates };
    } catch {
      // Try next query variant
    }
  }
  return null;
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
  onTimeUpdate: (seconds: number) => void;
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
  onTimeUpdate,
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

  const syncPosSecRef = useRef(0);
  const syncTimestampRef = useRef(0);
  const syncPlayingRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  const callbacksRef = useRef({
    onTimeUpdate,
    onPlayingChange,
    onDurationChange,
    onSilentFallbackToYouTube,
    onSdkFailed,
  });
  callbacksRef.current = {
    onTimeUpdate,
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

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const startRaf = useCallback(() => {
    stopRaf();
    const tick = () => {
      if (!syncPlayingRef.current) return;
      const elapsed = (performance.now() - syncTimestampRef.current) / 1000;
      callbacksRef.current.onTimeUpdate(Math.max(0, syncPosSecRef.current + elapsed));
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [stopRaf]);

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
            syncPosSecRef.current = state.position / 1000;
            syncTimestampRef.current = performance.now();
            const playing = !state.paused;
            syncPlayingRef.current = playing;
            callbacksRef.current.onTimeUpdate(state.position / 1000);
            callbacksRef.current.onPlayingChange(playing);
            if (state.duration > 0) {
              callbacksRef.current.onDurationChange(Math.round(state.duration / 1000));
            }
            if (playing) {
              startRaf();
            } else {
              stopRaf();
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
  }, [canUseSpotifyPlayback, muted, volume, startRaf, stopRaf, markFailed]);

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

  // Stop interpolation loop when leaving Spotify mode
  useEffect(() => {
    if (!active) {
      syncPlayingRef.current = false;
      stopRaf();
    }
  }, [active, stopRaf]);

  // Disconnect player cleanly on unmount
  useEffect(() => {
    return () => {
      stopRaf();
      try {
        playerRef.current?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      playerRef.current = null;
      deviceIdRef.current = null;
    };
  }, [stopRaf]);

  const togglePlay = useCallback(async () => {
    await playerRef.current?.togglePlay().catch(() => {});
  }, []);

  const pause = useCallback(async () => {
    syncPlayingRef.current = false;
    stopRaf();
    await playerRef.current?.pause().catch(() => {});
  }, [stopRaf]);

  const seekTo = useCallback(async (seconds: number) => {
    const safeSec = Math.max(0, seconds);
    syncPosSecRef.current = safeSec;
    syncTimestampRef.current = performance.now();
    await playerRef.current?.seek(Math.round(safeSec * 1000)).catch(() => {});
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
