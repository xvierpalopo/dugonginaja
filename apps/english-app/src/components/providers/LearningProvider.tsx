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
import { DEFAULT_COURSE_ID, getCourse, isCourseId } from '@/data/courses/registry';
import { cleanupEnglishLegacyCaches, resetEnglishEngine } from '@/lib/phonetic-worker';
import {
  DEFAULT_PROGRESS,
  PREFS_STORAGE_KEY,
  THEME_STORAGE_KEY,
  applyLessonCompletion,
  buildBackup,
  buyCheerBadge,
  buyHeartRefill,
  buyStreakFreeze,
  claimDailyQuestReward,
  claimUnitChestReward,
  currentMonthKey,
  decrementLearnerHeart,
  getDailyQuestDefs,
  incrementPracticeSentence,
  loadLearnerProgress,
  markLeagueSeen,
  persistLearnerProgress,
  recordAnswer,
  recordQuizMistake,
  removeSavedPhrase,
  resolveQuizMistake,
  restoreBackup,
  setLearnerProfileName,
  switchCourse,
  upsertSavedPhrase,
} from '@/lib/progress';
import type {
  CourseId,
  CourseMeta,
  DailyQuestDef,
  DailyQuestId,
  LearnerProgress,
  LearningAccent,
  MistakeItem,
  PhraseLang,
  ThemeMode,
} from '@/lib/types';

interface LearningContextValue {
  hydrated: boolean;
  course: CourseMeta;
  setCourseId: (id: CourseId) => void;
  accent: LearningAccent;
  setAccent: (accent: LearningAccent) => void;
  mascotId: MascotId;
  setMascotId: (id: MascotId) => void;
  sound: boolean;
  setSound: (on: boolean) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  progress: LearnerProgress;
  dailyQuests: DailyQuestDef[];
  monthlyQuestsCount: number;
  completeLesson: (lessonId: string, xpReward: number, scorePercent: number, bestRow: number) => void;
  logAnswer: (right: boolean) => void;
  seeLeague: (rank: number | null) => void;
  savePhrase: (input: {
    text: string;
    sourceLang: PhraseLang;
    reading?: string;
    context?: string;
    origin?: 'dugonginaja' | 'english-app';
    videoId?: string;
    lineIndex?: number;
  }) => void;
  deletePhrase: (phraseId: string) => void;
  recordMistake: (input: Omit<MistakeItem, 'id' | 'createdAt'>) => void;
  resolveMistake: (mistakeId: string) => void;
  loseHeart: () => void;
  logPracticeSentence: () => void;
  claimChest: (unitId: string) => void;
  claimQuest: (questId: DailyQuestId) => void;
  purchaseHeartRefill: () => void;
  purchaseStreakFreeze: () => void;
  purchaseCheerBadge: () => void;
  updateProfileName: (name: string) => void;
  setDailyTarget: (xp: number) => void;
  exportBackup: () => string;
  importBackup: (raw: string) => boolean;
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
  const [sound, setSound] = useState(true);
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [progress, setProgress] = useState<LearnerProgress>(DEFAULT_PROGRESS);

  // Hydrate persisted preferences, theme, and learning progress after mount to avoid hydration mismatch.
  useEffect(() => {
    setTheme(readInitialTheme());
    let courseId: CourseId = DEFAULT_COURSE_ID;
    try {
      const rawPrefs = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (rawPrefs) {
        const parsed = JSON.parse(rawPrefs) as {
          accent?: unknown;
          mascotId?: unknown;
          courseId?: unknown;
          sound?: unknown;
        };
        if (isCourseId(parsed.courseId)) courseId = parsed.courseId;
        if (parsed.sound === false) setSound(false);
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
    setProgress(loadLearnerProgress(courseId));
    setHydrated(true);
  }, []);

  // The saved language is on screen now; show what the layout script held back.
  useEffect(() => {
    if (hydrated) delete document.documentElement.dataset.coursePending;
  }, [hydrated]);

  const { courseId } = progress;
  const course = getCourse(courseId);

  // Persist preferences when updated after hydration.
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ accent, mascotId, courseId, sound })
      );
    } catch {
      // Ignore storage errors.
    }
  }, [accent, mascotId, courseId, sound, hydrated]);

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

  const mutateProgress = useCallback(
    (updater: (prev: LearnerProgress) => LearnerProgress) => {
      setProgress((prev) => {
        const next = updater(prev);
        if (next !== prev) persistLearnerProgress(next);
        return next;
      });
    },
    []
  );

  const setCourseId = useCallback((next: CourseId) => {
    setProgress((prev) => switchCourse(prev, next));
  }, []);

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
    (lessonId: string, xpReward: number, scorePercent: number, bestRow: number) => {
      mutateProgress((prev) => applyLessonCompletion(prev, lessonId, xpReward, scorePercent, new Date(), bestRow));
    },
    [mutateProgress]
  );

  const logAnswer = useCallback((right: boolean) => mutateProgress((prev) => recordAnswer(prev, right)), [mutateProgress]);
  const seeLeague = useCallback((rank: number | null) => mutateProgress((prev) => markLeagueSeen(prev, rank)), [mutateProgress]);

  const savePhrase = useCallback(
    (input: {
      text: string;
      sourceLang: PhraseLang;
      reading?: string;
      context?: string;
      origin?: 'dugonginaja' | 'english-app';
      videoId?: string;
      lineIndex?: number;
    }) => {
      mutateProgress((prev) => upsertSavedPhrase(prev, input));
    },
    [mutateProgress]
  );

  const deletePhrase = useCallback(
    (phraseId: string) => {
      mutateProgress((prev) => removeSavedPhrase(prev, phraseId));
    },
    [mutateProgress]
  );

  const recordMistake = useCallback(
    (input: Omit<MistakeItem, 'id' | 'createdAt'>) => {
      mutateProgress((prev) => recordQuizMistake(prev, input));
    },
    [mutateProgress]
  );

  const resolveMistake = useCallback(
    (mistakeId: string) => {
      mutateProgress((prev) => resolveQuizMistake(prev, mistakeId));
    },
    [mutateProgress]
  );

  const loseHeart = useCallback(() => {
    mutateProgress((prev) => decrementLearnerHeart(prev));
  }, [mutateProgress]);

  const logPracticeSentence = useCallback(() => {
    mutateProgress((prev) => incrementPracticeSentence(prev));
  }, [mutateProgress]);

  const claimChest = useCallback(
    (unitId: string) => {
      mutateProgress((prev) => claimUnitChestReward(prev, unitId));
    },
    [mutateProgress]
  );

  const claimQuest = useCallback(
    (questId: DailyQuestId) => {
      mutateProgress((prev) => claimDailyQuestReward(prev, questId));
    },
    [mutateProgress]
  );

  const purchaseHeartRefill = useCallback(() => {
    mutateProgress((prev) => buyHeartRefill(prev));
  }, [mutateProgress]);

  const purchaseStreakFreeze = useCallback(() => {
    mutateProgress((prev) => buyStreakFreeze(prev));
  }, [mutateProgress]);

  const purchaseCheerBadge = useCallback(() => {
    mutateProgress((prev) => buyCheerBadge(prev));
  }, [mutateProgress]);

  const updateProfileName = useCallback(
    (name: string) => {
      mutateProgress((prev) => setLearnerProfileName(prev, name));
    },
    [mutateProgress]
  );

  const setDailyTarget = useCallback(
    (xp: number) => {
      mutateProgress((prev) => ({ ...prev, dailyTargetXp: xp }));
    },
    [mutateProgress]
  );

  const importBackup = useCallback(
    (raw: string) => {
      if (!restoreBackup(raw)) return false;
      setProgress(loadLearnerProgress(courseId));
      return true;
    },
    [courseId]
  );

  const dailyQuests = useMemo(
    () => getDailyQuestDefs(progress.daily, progress.dailyTargetXp),
    [progress.daily, progress.dailyTargetXp]
  );
  const monthlyQuestsCount = useMemo(
    () => progress.monthlyBadges[currentMonthKey()] ?? 0,
    [progress.monthlyBadges]
  );

  const value = useMemo<LearningContextValue>(
    () => ({
      hydrated,
      course,
      setCourseId,
      accent,
      setAccent,
      mascotId,
      setMascotId,
      sound,
      theme,
      toggleTheme,
      progress,
      dailyQuests,
      monthlyQuestsCount,
      completeLesson,
      logAnswer,
      seeLeague,
      savePhrase,
      deletePhrase,
      recordMistake,
      resolveMistake,
      loseHeart,
      logPracticeSentence,
      claimChest,
      claimQuest,
      purchaseHeartRefill,
      purchaseStreakFreeze,
      purchaseCheerBadge,
      updateProfileName,
      setSound,
      setDailyTarget,
      exportBackup: buildBackup,
      importBackup,
    }),
    [
      hydrated,
      course,
      setCourseId,
      accent,
      setAccent,
      mascotId,
      setMascotId,
      sound,
      theme,
      toggleTheme,
      progress,
      dailyQuests,
      monthlyQuestsCount,
      completeLesson,
      logAnswer,
      seeLeague,
      savePhrase,
      deletePhrase,
      recordMistake,
      resolveMistake,
      loseHeart,
      logPracticeSentence,
      claimChest,
      claimQuest,
      purchaseHeartRefill,
      purchaseStreakFreeze,
      purchaseCheerBadge,
      updateProfileName,
      setDailyTarget,
      importBackup,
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
