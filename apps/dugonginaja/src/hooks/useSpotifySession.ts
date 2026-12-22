'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  disconnectSpotify,
  fetchSpotifyCurrentlyPlaying,
  fetchSpotifyProfile,
  getStoredSpotifyProfile,
  getStoredSpotifyTokenExpiry,
  getValidSpotifyToken,
  hasStoredSpotifySession,
  isSpotifyConfigured,
  resumeSpotifyLoginAfterHop,
  SPOTIFY_AUTH_EVENT,
  startSpotifyLogin,
} from '@/lib/spotify-auth';
import {
  detectEmeSupport,
  detectIsDesktopBrowser,
  isSpotifyDevModeError,
  resolveSpotifyCapability,
  type SpotifyPlaybackCapability,
} from '@/lib/spotify-capability';
import type { SpotifyCurrentlyPlaying, SpotifyUserProfile } from '@/lib/types';

export interface SpotifySessionState {
  isConfigured: boolean;
  isConnected: boolean;
  isPremium: boolean;
  isDesktop: boolean;
  sdkFailed: boolean;
  devModeBlocked: boolean;
  capability: SpotifyPlaybackCapability;
  profile: SpotifyUserProfile | null;
  currentlyPlaying: SpotifyCurrentlyPlaying | null;
  connectSpotify: () => Promise<void>;
  disconnect: () => void;
  markSdkFailed: () => void;
  markDevModeBlocked: () => void;
  refreshCurrentlyPlaying: () => Promise<SpotifyCurrentlyPlaying | null>;
}

export function useSpotifySession(): SpotifySessionState {
  const isConfigured = isSpotifyConfigured();
  const [profile, setProfile] = useState<SpotifyUserProfile | null>(null);
  const [currentlyPlaying, setCurrentlyPlaying] = useState<SpotifyCurrentlyPlaying | null>(
    null
  );
  const [isDesktop, setIsDesktop] = useState(false);
  const [emeSupported, setEmeSupported] = useState(true);
  const [sdkFailed, setSdkFailed] = useState(false);
  const [devModeBlocked, setDevModeBlocked] = useState(false);

  useEffect(() => {
    setIsDesktop(detectIsDesktopBrowser());
    setEmeSupported(detectEmeSupport());
  }, []);

  const syncFromStorage = useCallback(async () => {
    const token = await getValidSpotifyToken();
    const cached = getStoredSpotifyProfile();
    if (!token) {
      // Offline or Spotify is down: stay logged in and retry later.
      setProfile(hasStoredSpotifySession() ? cached : null);
      setCurrentlyPlaying(null);
      setSdkFailed(false);
      return;
    }

    if (cached) {
      setProfile(cached);
      setDevModeBlocked(false);
    } else {
      try {
        const fresh = await fetchSpotifyProfile(token);
        setProfile(fresh);
        setDevModeBlocked(false);
      } catch (err) {
        const status =
          typeof err === 'object' && err !== null && 'status' in err
            ? Number((err as { status?: unknown }).status)
            : null;
        const msg = err instanceof Error ? err.message : '';
        if (isSpotifyDevModeError(status, msg)) {
          setDevModeBlocked(true);
          disconnectSpotify();
        }
        setProfile(null);
      }
    }
  }, []);

  useEffect(() => {
    if (resumeSpotifyLoginAfterHop()) return;
    syncFromStorage();

    const onAuthChange = () => {
      syncFromStorage();
    };
    window.addEventListener(SPOTIFY_AUTH_EVENT, onAuthChange);
    window.addEventListener('storage', onAuthChange);
    window.addEventListener('online', onAuthChange);
    return () => {
      window.removeEventListener(SPOTIFY_AUTH_EVENT, onAuthChange);
      window.removeEventListener('storage', onAuthChange);
      window.removeEventListener('online', onAuthChange);
    };
  }, [syncFromStorage]);

  const isConnected = Boolean(profile) && !devModeBlocked;

  // Proactive background token refresh before expiry so sessions stay seamless across tabs/devices.
  useEffect(() => {
    if (!isConnected) return;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let active = true;

    const scheduleRefresh = () => {
      if (!active) return;
      if (timerId) clearTimeout(timerId);
      const expiresAt = getStoredSpotifyTokenExpiry();
      if (!expiresAt) return;
      const delayMs = Math.max(30_000, expiresAt - Date.now() - 120_000);
      timerId = setTimeout(async () => {
        if (!active) return;
        const token = await getValidSpotifyToken();
        if (!active) return;
        if (!token && !hasStoredSpotifySession()) {
          setProfile(null);
          setCurrentlyPlaying(null);
          return;
        }
        scheduleRefresh();
      }, Math.min(delayMs, 3_600_000));
    };

    const onVisible = () => {
      if (!document.hidden && active) {
        void getValidSpotifyToken().then((token) => {
          if (active && !token && !hasStoredSpotifySession()) {
            setProfile(null);
            setCurrentlyPlaying(null);
          } else {
            scheduleRefresh();
          }
        });
      }
    };

    scheduleRefresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      if (timerId) clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isConnected]);

  const refreshCurrentlyPlaying = useCallback(async () => {
    const token = await getValidSpotifyToken();
    if (!token) {
      setCurrentlyPlaying(null);
      return null;
    }
    try {
      const current = await fetchSpotifyCurrentlyPlaying();
      setCurrentlyPlaying(current);
      return current;
    } catch {
      return null;
    }
  }, []);

  // Polite 4-second background presence polling paused while tab is hidden
  useEffect(() => {
    if (!isConnected) {
      setCurrentlyPlaying(null);
      return;
    }

    let active = true;
    let timerId: ReturnType<typeof setInterval> | null = null;

    const poll = () => {
      if (!active || document.hidden) return;
      void refreshCurrentlyPlaying();
    };

    const handleVisibility = () => {
      if (!document.hidden && active) {
        poll();
      }
    };

    poll();
    timerId = setInterval(poll, 4000);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      if (timerId) clearInterval(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isConnected, refreshCurrentlyPlaying]);

  const connectSpotify = useCallback(async () => {
    setDevModeBlocked(false);
    setSdkFailed(false);
    await startSpotifyLogin();
  }, []);

  const disconnect = useCallback(() => {
    disconnectSpotify();
    setProfile(null);
    setCurrentlyPlaying(null);
    setSdkFailed(false);
    setDevModeBlocked(false);
  }, []);

  const markSdkFailed = useCallback(() => {
    setSdkFailed(true);
  }, []);

  const markDevModeBlocked = useCallback(() => {
    setDevModeBlocked(true);
    disconnectSpotify();
    setProfile(null);
    setCurrentlyPlaying(null);
  }, []);

  const capability = useMemo(
    () =>
      resolveSpotifyCapability({
        isConnected,
        product: profile?.product,
        isPremium: profile?.isPremium,
        isDesktop,
        emeSupported,
        sdkFailed,
        devModeBlocked,
      }),
    [isConnected, profile?.product, profile?.isPremium, isDesktop, emeSupported, sdkFailed, devModeBlocked]
  );

  return {
    isConfigured,
    isConnected,
    isPremium: Boolean(profile?.isPremium) && !devModeBlocked,
    isDesktop,
    sdkFailed,
    devModeBlocked,
    capability,
    profile: devModeBlocked ? null : profile,
    currentlyPlaying,
    connectSpotify,
    disconnect,
    markSdkFailed,
    markDevModeBlocked,
    refreshCurrentlyPlaying,
  };
}
