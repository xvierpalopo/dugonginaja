'use client';

import type { ReactNode } from 'react';
import { DocumentProvider } from './DocumentProvider';
import { KaraokePlayerProvider } from './KaraokePlayerProvider';
import { PreferencesProvider } from './PreferencesProvider';
import { SpotifyProvider } from './SpotifyProvider';

/** Dependency order is strict: Preferences -> Spotify -> Document -> KaraokePlayer. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <PreferencesProvider>
      <SpotifyProvider>
        <DocumentProvider>
          <KaraokePlayerProvider>{children}</KaraokePlayerProvider>
        </DocumentProvider>
      </SpotifyProvider>
    </PreferencesProvider>
  );
}
