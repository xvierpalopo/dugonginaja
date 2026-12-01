'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  disconnectSpotify,
  fetchSpotifyCurrentlyPlaying,
  fetchSpotifyProfile,
  getStoredSpotifyProfile,
  getValidSpotifyToken,
  isSpotifyConfigured,
  SPOTIFY_AUTH_EVENT,
  startSpotifyLogin,
} from '@/lib/spotify-auth';
import type { SpotifyCurrentlyPlaying, SpotifyUserProfile } from '@/lib/types';

export interface SpotifySessionState {
  isConfigured: boolean;
  isConnected: boolean;
  isPremium: boolean;
  profile: SpotifyUserProfile | null;
  currentlyPlaying: SpotifyCurrentlyPlaying | null;
  connectSpotify: () => Promise<void>;
  disconnect: () => void;
  refreshCurrentlyPlaying: () => Promise<SpotifyCurrentlyPlaying | null>;
}

export function useSpotifySession(): SpotifySessionState {
  const isConfigured = isSpotifyConfigured();
  const [profile, setProfile] = useState<SpotifyUserProfile | null>(null);
  const [currentlyPlaying, setCurrentlyPlaying] = useState<SpotifyCurrentlyPlaying | null>(
    null
  );

  const syncFromStorage = useCallback(async () => {
    const token = await getValidSpotifyToken();
    if (!token) {
      setProfile(null);
      setCurrentlyPlaying(null);
      return;
    }

    const cached = getStoredSpotifyProfile();
    if (cached) {
      setProfile(cached);
    } else {
      try {
        const fresh = await fetchSpotifyProfile(token);
        setProfile(fresh);
      } catch {
        setProfile(null);
      }
    }
  }, []);

  useEffect(() => {
    syncFromStorage();

    const onAuthChange = () => {
      syncFromStorage();
    };
    window.addEventListener(SPOTIFY_AUTH_EVENT, onAuthChange);
    window.addEventListener('storage', onAuthChange);
    return () => {
      window.removeEventListener(SPOTIFY_AUTH_EVENT, onAuthChange);
      window.removeEventListener('storage', onAuthChange);
    };
  }, [syncFromStorage]);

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

  const isConnected = Boolean(profile);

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
      refreshCurrentlyPlaying();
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
    await startSpotifyLogin();
  }, []);

  const disconnect = useCallback(() => {
    disconnectSpotify();
    setProfile(null);
    setCurrentlyPlaying(null);
  }, []);

  return {
    isConfigured,
    isConnected,
    isPremium: Boolean(profile?.isPremium),
    profile,
    currentlyPlaying,
    connectSpotify,
    disconnect,
    refreshCurrentlyPlaying,
  };
}
