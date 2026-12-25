'use client';

import { SingerLoadingScreen } from '@/components/SingerLoadingScreen';
import { usePendingPath } from '@/hooks/usePendingPath';
import { useCallback, useEffect, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { LayoutGroup } from 'framer-motion';
import { cleanupLegacyAssetStores } from '@dugongin/phonetic-engine/asset-cache';
import { getEngineState } from '@dugongin/phonetic-engine/engine-state';
import type { HistoryItem } from '@/lib/history';
import { ACTIVE_TARGET_PROFILE } from '@/lib/languages';
import {
  MODE_PATHS,
  isAuthPath,
  isStagePath,
  isWelcomePath,
  modeFromPathname,
} from '@/lib/routes';
import { stopSpeech } from '@/lib/speech';
import { resetEngine, warmPipelineViaWorker, warmWhenIdle } from '@/lib/phonetic-worker';
import GlobalBottomPlayer from '../GlobalBottomPlayer';
import { HistoryDrawer } from '../HistoryDrawer';
import { useDocument } from '../providers/DocumentProvider';
import { useKaraokePlayer } from '../providers/KaraokePlayerProvider';
import { usePreferences } from '../providers/PreferencesProvider';
import TopBar, { MobileBottomNav } from '../TopBar';
import { StatusNotices } from './StatusNotices';

// Always mounted (keeps its WebGL context) but never server-rendered.
const InteractiveParticleField = dynamic(
  () => import('../InteractiveParticleField').then((m) => m.InteractiveParticleField),
  { ssr: false }
);

/**
 * Persistent app shell (mounted once in the root layout, so it survives every route change):
 * particle field, top bar, global bottom player, mobile nav and history drawer.
 *
 * Visibility is derived from `pathname`:
 * - `/`                      Welcome: particles only
 * - `/auth/*`                bare (no chrome, no particles)
 * - `/karaoke/[videoId]`     Stage: bottom player only (the stage draws its own ambient halo)
 * - everything else          full chrome
 *
 * NOTE: never call `useKaraokeTime` here or in TopBar. It ticks ~10x/s and would re-render the shell.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const isWelcome = isWelcomePath(pathname);
  const isAuth = isAuthPath(pathname);
  const isStage = isStagePath(pathname);
  const mode = modeFromPathname(pathname);

  const showTopBar = !isWelcome && !isAuth && !isStage;
  const showBottomDock = !isWelcome && !isAuth;

  const {
    theme,
    selectedLang,
    setSelectedLang,
    readingStyle,
    setReadingStyle,
    protectEntities,
    setProtectEntities,
    particlesEnabled,
    historyItems,
    historyOpen,
    setHistoryOpen,
    recordHistory,
    deleteHistory,
    clearHistory,
  } = usePreferences();
  const { text, setText } = useDocument();
  const pendingPath = usePendingPath();
  const { followCurrentlyPlaying, restoreHistory, openStage, closeStage } = useKaraokePlayer();

  // Service worker (production only).
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  // Drop the storage of the old triple-cache design (the service worker does it too on activate; this covers dev / first load).
  useEffect(() => {
    cleanupLegacyAssetStores();
  }, []);

  // Back online after a network-caused engine failure: retry on our own instead of waiting for the button.
  useEffect(() => {
    const onOnline = () => {
      const { phase, error } = getEngineState();
      if (phase === 'error' && (error?.code === 'download' || error?.code === 'stalled')) {
        resetEngine();
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  // Moving to another page always silences text-to-speech.
  useEffect(() => {
    stopSpeech();
  }, [pathname]);

  // The front page is where a first visit starts, so the first song finds the reading ready.
  useEffect(() => (isAuth ? undefined : warmWhenIdle(ACTIVE_TARGET_PROFILE)), [isAuth]);

  // On a working page there is no waiting for a quiet moment, and the language is known.
  const inWorkArea = !isWelcome && !isAuth;
  useEffect(() => {
    if (!inWorkArea) return;
    warmPipelineViaWorker(selectedLang, () => {}, ACTIVE_TARGET_PROFILE).catch(() => {});
  }, [selectedLang, inWorkArea]);

  // Auto-save Teks / Teleprompter text to Riwayat (Karaoke records itself from the player provider).
  const textMode = mode === 'dokumen' || mode === 'teleprompter' ? mode : null;
  useEffect(() => {
    if (!textMode) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    const timer = setTimeout(() => {
      recordHistory({
        mode: textMode,
        sourceText: text,
        sourceLang: selectedLang,
        readingStyle,
        protectEntities,
      });
    }, 1400);
    return () => clearTimeout(timer);
  }, [textMode, text, selectedLang, readingStyle, protectEntities, recordHistory]);

  const handleFollowCurrentlyPlaying = useCallback(() => {
    followCurrentlyPlaying();
    // The player requests the stage itself once it has the Spotify track; land on Karaoke meanwhile.
    if (!mode || mode !== 'karaoke') router.push(MODE_PATHS.karaoke);
  }, [followCurrentlyPlaying, mode, router]);

  const handleSelectHistory = useCallback(
    (item: HistoryItem) => {
      setSelectedLang(item.sourceLang);
      setReadingStyle(item.readingStyle ?? 'santai');
      setProtectEntities(item.protectEntities ?? true);
      if (item.mode === 'karaoke') {
        restoreHistory(item); // the player requests the stage route once the entry is loaded
      } else {
        setText(item.sourceText);
        router.push(MODE_PATHS[item.mode]);
      }
    },
    [setSelectedLang, setReadingStyle, setProtectEntities, restoreHistory, setText, router]
  );

  return (
    <LayoutGroup id="dugongin-app">
      <div className="relative flex min-h-dvh flex-col bg-[var(--bg)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] text-[var(--ink)]">
        {/* Fades out and pauses its rAF loop on the stage / auth pages and on the teleprompter with particles off. */}
        <InteractiveParticleField
          theme={theme}
          visible={!isStage && !isAuth && (isWelcome || mode !== 'teleprompter' || particlesEnabled)}
          className="z-0"
        />

        {showTopBar ? <TopBar onFollowCurrentlyPlaying={handleFollowCurrentlyPlaying} /> : null}

        {/* Offline notice + phonetic-engine download progress / recoverable error. Fixed, never grows the page. */}
        <StatusNotices engineEnabled={inWorkArea} onStage={isStage} />

        <div className="relative flex flex-1 flex-col">
          {children}
          {pendingPath ? (
            <div className="absolute inset-0 z-20 flex">
              <SingerLoadingScreen />
            </div>
          ) : null}
        </div>

        {showBottomDock ? (
          <GlobalBottomPlayer
            visible
            isStage={isStage}
            onOpenStage={openStage}
            onCloseStage={closeStage}
          />
        ) : null}

        {showTopBar ? <MobileBottomNav /> : null}

        {showBottomDock ? (
          <HistoryDrawer
            open={historyOpen}
            onClose={() => setHistoryOpen(false)}
            items={historyItems}
            onSelect={handleSelectHistory}
            onDelete={deleteHistory}
            onClearAll={clearHistory}
          />
        ) : null}
      </div>
    </LayoutGroup>
  );
}
