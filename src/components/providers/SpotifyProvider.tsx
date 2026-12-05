'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useSpotifySession, type SpotifySessionState } from '@/hooks/useSpotifySession';

const SpotifyContext = createContext<SpotifySessionState | null>(null);

export function SpotifyProvider({ children }: { children: ReactNode }) {
  const session = useSpotifySession();
  const {
    isConfigured,
    isConnected,
    isPremium,
    profile,
    currentlyPlaying,
    connectSpotify,
    disconnect,
    refreshCurrentlyPlaying,
  } = session;

  // useSpotifySession returns a fresh object each render; keep context identity tied to its fields.
  const value = useMemo<SpotifySessionState>(
    () => ({
      isConfigured,
      isConnected,
      isPremium,
      profile,
      currentlyPlaying,
      connectSpotify,
      disconnect,
      refreshCurrentlyPlaying,
    }),
    [
      isConfigured,
      isConnected,
      isPremium,
      profile,
      currentlyPlaying,
      connectSpotify,
      disconnect,
      refreshCurrentlyPlaying,
    ]
  );

  return <SpotifyContext.Provider value={value}>{children}</SpotifyContext.Provider>;
}

export function useSpotify(): SpotifySessionState {
  const ctx = useContext(SpotifyContext);
  if (!ctx) throw new Error('useSpotify must be used inside <SpotifyProvider>');
  return ctx;
}
