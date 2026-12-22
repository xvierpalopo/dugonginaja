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
import type { MascotId } from '@dugongin/mascot';
import { getEngineState } from '@dugongin/phonetic-engine/engine-state';
import { getCourse } from '@/data/courses/registry';
import { cleanupEnglishLegacyCaches, resetEnglishEngine } from '@/lib/phonetic-worker';
import {
  DEFAULT_PROGRESS,
  THEME_STORAGE_KEY,
  applyLessonCompletion,
  buildBackup,
  buyCheerBadge,
  buyHeartRefill,
  buyStreakFreeze,
  claimCommitment,
  claimDailyQuestReward,
  claimUnitChestReward,
  currentMonthKey,
  decrementLearnerHeart,
  dismissCommitment,
  getDailyQuestDefs,
  incrementPracticeSentence,
  loadLearnerProgress,
  loadPrefs,
  markLeagueSeen,
  persistLearnerProgress,
  recordAnswer,
  recordQuizMistake,
  removeSavedPhrase,
  resolveQuizMistake,
  restoreBackup,
  savePrefs,
  setLearnerProfileName,
  startCommitment,
  switchCourse,
  upsertSavedPhrase,
} from '@/lib/progress';
import type { CommitmentDays, CommitmentMode } from '@/lib/commitment';
import { DEFAULT_PREFS, type LearnerPreferences } from '@/lib/prefs';
import type {
  CourseId,
  CourseMeta,
  DailyQuestDef,
  DailyLessons,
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
  prefs: LearnerPreferences;
  setPref: <K extends keyof LearnerPreferences>(key: K, value: LearnerPreferences[K]) => void;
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
  setDailyLessons: (lessons: DailyLessons) => void;
  startPromise: (days: CommitmentDays, mode: CommitmentMode) => void;
  claimPromise: () => void;
  dismissPromise: () => void;
  exportBackup: () => string;
  importBackup: (raw: string) => boolean;
}

const LearningContext = createContext<LearningContextValue | null>(null);

function readInitialTheme(): ThemeMode {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.dataset.theme;
    if (attr === 'dark' || attr === 'light') return attr;
  }
  return 'light';
}

export function LearningProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [prefs, setPrefs] = useState<LearnerPreferences>(DEFAULT_PREFS);
  const { accent, mascotId } = prefs;
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [progress, setProgress] = useState<LearnerProgress>(DEFAULT_PROGRESS);

  // Hydrate persisted preferences, theme, and learning progress after mount to avoid hydration mismatch.
  useEffect(() => {
    setTheme(readInitialTheme());
    const stored = loadPrefs();
    setPrefs(stored);
    setProgress(loadLearnerProgress(stored.courseId));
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
    if (hydrated) savePrefs({ ...prefs, courseId });
  }, [prefs, courseId, hydrated]);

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

  const setPref = useCallback(<K extends keyof LearnerPreferences>(key: K, value: LearnerPreferences[K]) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
  }, []);
  const setAccent = useCallback((next: LearningAccent) => setPref('accent', next), [setPref]);
  const setMascotId = useCallback((next: MascotId) => setPref('mascotId', next), [setPref]);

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

  const setDailyLessons = useCallback(
    (dailyLessons: DailyLessons) => mutateProgress((prev) => ({ ...prev, dailyLessons })),
    [mutateProgress]
  );

  const startPromise = useCallback(
    (days: CommitmentDays, mode: CommitmentMode) => mutateProgress((prev) => startCommitment(prev, days, mode)),
    [mutateProgress]
  );
  const claimPromise = useCallback(() => mutateProgress((prev) => claimCommitment(prev)), [mutateProgress]);
  const dismissPromise = useCallback(() => mutateProgress(dismissCommitment), [mutateProgress]);

  const importBackup = useCallback((raw: string) => {
    if (!restoreBackup(raw)) return false;
    const stored = loadPrefs();
    setPrefs(stored);
    setProgress(loadLearnerProgress(stored.courseId));
    return true;
  }, []);

  const dailyQuests = useMemo(
    () => getDailyQuestDefs(progress.daily, progress.dailyLessons),
    [progress.daily, progress.dailyLessons]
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
      prefs,
      setPref,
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
      setDailyLessons,
      startPromise,
      claimPromise,
      dismissPromise,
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
      prefs,
      setPref,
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
      setDailyLessons,
      startPromise,
      claimPromise,
      dismissPromise,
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
