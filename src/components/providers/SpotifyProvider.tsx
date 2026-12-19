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
    isDesktop,
    sdkFailed,
    devModeBlocked,
    capability,
    profile,
    currentlyPlaying,
    connectSpotify,
    disconnect,
    markSdkFailed,
    markDevModeBlocked,
    refreshCurrentlyPlaying,
  } = session;

  // useSpotifySession returns a fresh object each render; keep context identity tied to its fields.
  const value = useMemo<SpotifySessionState>(
    () => ({
      isConfigured,
      isConnected,
      isPremium,
      isDesktop,
      sdkFailed,
      devModeBlocked,
      capability,
      profile,
      currentlyPlaying,
      connectSpotify,
      disconnect,
      markSdkFailed,
      markDevModeBlocked,
      refreshCurrentlyPlaying,
    }),
    [
      isConfigured,
      isConnected,
      isPremium,
      isDesktop,
      sdkFailed,
      devModeBlocked,
      capability,
      profile,
      currentlyPlaying,
      connectSpotify,
      disconnect,
      markSdkFailed,
      markDevModeBlocked,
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
