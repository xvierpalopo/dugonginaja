'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { MotionConfig } from 'framer-motion';
import { MASCOT_IDS, type MascotId } from '@dugongin/mascot';
import { getEngineState } from '@dugongin/phonetic-engine/engine-state';
import {
  cleanupEnglishLegacyCaches,
  resetEnglishEngine,
  warmEnglishPipeline,
} from '@/lib/phonetic-worker';
import {
  DEFAULT_PROGRESS,
  PREFS_STORAGE_KEY,
  THEME_STORAGE_KEY,
  applyLessonCompletion,
  loadLearnerProgress,
  persistLearnerProgress,
  removeSavedPhrase,
  upsertSavedPhrase,
} from '@/lib/progress';
import type { LearnerProgress, LearningAccent, ThemeMode } from '@/lib/types';

interface LearningContextValue {
  hydrated: boolean;
  accent: LearningAccent;
  setAccent: (accent: LearningAccent) => void;
  mascotId: MascotId;
  setMascotId: (id: MascotId) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  progress: LearnerProgress;
  completeLesson: (lessonId: string, xpReward: number, scorePercent: number) => void;
  savePhrase: (input: {
    text: string;
    sourceLang: LearningAccent;
    reading?: string;
    ipa?: string;
    context?: string;
    origin?: 'dugonginaja' | 'english-app';
    videoId?: string;
    lineIndex?: number;
  }) => void;
  deletePhrase: (phraseId: string) => void;
}

const LearningContext = createContext<LearningContextValue | null>(null);

function isMascotId(value: unknown): value is MascotId {
  return typeof value === 'string' && (MASCOT_IDS as readonly string[]).includes(value);
}

function readInitialTheme(): ThemeMode {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.dataset.theme;
    if (attr === 'dark' || attr === 'light') return attr;
  }
  return 'light';
}

export function LearningProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [accent, setAccentState] = useState<LearningAccent>('en-us');
  const [mascotId, setMascotIdState] = useState<MascotId>('vanvan');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [progress, setProgress] = useState<LearnerProgress>(DEFAULT_PROGRESS);

  // Hydrate persisted preferences, theme, and learning progress after mount to avoid hydration mismatch.
  useEffect(() => {
    setTheme(readInitialTheme());
    setProgress(loadLearnerProgress());
    try {
      const rawPrefs = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (rawPrefs) {
        const parsed = JSON.parse(rawPrefs) as { accent?: unknown; mascotId?: unknown };
        if (parsed.accent === 'en-us' || parsed.accent === 'en-gb') {
          setAccentState(parsed.accent);
        }
        if (isMascotId(parsed.mascotId)) {
          setMascotIdState(parsed.mascotId);
        }
      }
    } catch {
      // Ignore storage errors cleanly.
    }
    setHydrated(true);
  }, []);

  // Persist preferences when updated after hydration.
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ accent, mascotId })
      );
    } catch {
      // Ignore storage errors.
    }
  }, [accent, mascotId, hydrated]);

  // Keep service worker registered only in production builds.
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  useEffect(() => {
    cleanupEnglishLegacyCaches();
  }, []);

  // Auto-retry engine once browser comes back online after a download failure.
  useEffect(() => {
    const onOnline = () => {
      const { phase, error } = getEngineState();
      if (phase === 'error' && (error?.code === 'download' || error?.code === 'stalled')) {
        resetEnglishEngine();
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  // Warm the lightweight English-only phonetic worker for the selected accent.
  useEffect(() => {
    warmEnglishPipeline(accent).catch(() => {});
  }, [accent]);

  const setAccent = useCallback((next: LearningAccent) => {
    setAccentState(next);
  }, []);

  const setMascotId = useCallback((next: MascotId) => {
    setMascotIdState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      document.documentElement.style.colorScheme = next;
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }, []);

  const completeLesson = useCallback(
    (lessonId: string, xpReward: number, scorePercent: number) => {
      setProgress((prev) => {
        const next = applyLessonCompletion(prev, lessonId, xpReward, scorePercent);
        persistLearnerProgress(next);
        return next;
      });
    },
    []
  );

  const savePhrase = useCallback(
    (input: {
      text: string;
      sourceLang: LearningAccent;
      reading?: string;
      ipa?: string;
      context?: string;
      origin?: 'dugonginaja' | 'english-app';
      videoId?: string;
      lineIndex?: number;
    }) => {
      setProgress((prev) => {
        const next = upsertSavedPhrase(prev, input);
        persistLearnerProgress(next);
        return next;
      });
    },
    []
  );

  const deletePhrase = useCallback((phraseId: string) => {
    setProgress((prev) => {
      const next = removeSavedPhrase(prev, phraseId);
      persistLearnerProgress(next);
      return next;
    });
  }, []);

  const value = useMemo<LearningContextValue>(
    () => ({
      hydrated,
      accent,
      setAccent,
      mascotId,
      setMascotId,
      theme,
      toggleTheme,
      progress,
      completeLesson,
      savePhrase,
      deletePhrase,
    }),
    [
      hydrated,
      accent,
      setAccent,
      mascotId,
      setMascotId,
      theme,
      toggleTheme,
      progress,
      completeLesson,
      savePhrase,
      deletePhrase,
    ]
  );

  return (
    <MotionConfig reducedMotion="user">
      <LearningContext.Provider value={value}>{children}</LearningContext.Provider>
    </MotionConfig>
  );
}

export function useLearning(): LearningContextValue {
  const ctx = useContext(LearningContext);
  if (!ctx) {
    throw new Error('useLearning must be used inside LearningProvider.');
  }
  return ctx;
}
