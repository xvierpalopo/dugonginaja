'use client';

import {
  Fragment,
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
import { getCourse, isCourseOpen, openCourse } from '@/data/courses/registry';
import { setUiLocale as showIn, uiLocale, type UiLocale } from '@/lib/i18n';
import { useUiLocale } from '@/hooks/useUiLocale';
import { cleanupEnglishLegacyCaches, resetEnglishEngine } from '@/lib/phonetic-worker';
import {
  DEFAULT_PROGRESS,
  PREFS_STORAGE_KEY,
  PROFILE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  applyLessonCompletion,
  buildBackup,
  buyCheerBadge,
  buyStreakFreeze,
  claimCommitment,
  claimDailyQuestReward,
  claimUnitChestReward,
  courseStorageKey,
  currentMonthKey,
  dismissCommitment,
  dismissQuizMistake,
  getDailyQuestDefs,
  incrementPracticeSentence,
  loadDeck,
  loadLearnerProgress,
  loadPrefs,
  markLeagueSeen,
  persistLearnerProgress,
  recordAnswer,
  recordQuizMistake,
  removeSavedPhrase,
  resolveQuizMistake,
  restoreBackup,
  rollDay,
  saveDeck,
  savePrefs,
  setLearnerProfileName,
  startCommitment,
  switchCourse,
  upsertSavedPhrase,
} from '@/lib/progress';
import type { CommitmentDays, CommitmentMode } from '@/lib/commitment';
import { DEFAULT_PREFS, type LearnerPreferences } from '@/lib/prefs';
import { REVIEW_STORAGE_KEY, missWord, passWord, type ReviewDeck } from '@/lib/review';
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
  /** Does nothing for a course in the language of the app. */
  setCourseId: (id: CourseId) => void;
  setUiLocale: (locale: UiLocale) => void;
  /** Both languages are chosen. */
  finishOnboarding: (courseId: CourseId) => void;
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
  dismissMistake: (mistakeId: string) => void;
  logPracticeSentence: () => void;
  /** Words from songs that come back on their day. */
  reviewDeck: ReviewDeck;
  logWord: (wordId: string, right: boolean) => void;
  claimChest: (unitId: string) => void;
  /** False when there was nothing to take, for example right after midnight. */
  claimQuest: (questId: DailyQuestId) => boolean;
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
  const [reviewDeck, setReviewDeck] = useState<ReviewDeck>([]);

  // Hydrate persisted preferences, theme, and learning progress after mount to avoid hydration mismatch.
  useEffect(() => {
    setTheme(readInitialTheme());
    const stored = loadPrefs();
    const show = () => {
      setPrefs(stored);
      setProgress(loadLearnerProgress(stored.courseId));
      setReviewDeck(loadDeck());
      setHydrated(true);
    };
    if (stored.uiLocale === uiLocale()) return show();
    // Nothing is shown before the texts of the chosen language are there.
    let gone = false;
    void showIn(stored.uiLocale).then(() => {
      if (!gone) show();
    });
    return () => {
      gone = true;
    };
  }, []);

  const locale = useUiLocale();
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // The saved language is on screen now; show what the layout script held back.
  useEffect(() => {
    if (!hydrated) return;
    delete document.documentElement.dataset.coursePending;
    delete document.documentElement.dataset.localePending;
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

  // A new day while the app is open: missions, streak and league, as after a reload.
  useEffect(() => {
    if (!hydrated) return;
    const roll = () => {
      if (!document.hidden) mutateProgress((prev) => rollDay(prev));
    };
    const timer = window.setInterval(roll, 30_000);
    document.addEventListener('visibilitychange', roll);
    window.addEventListener('pageshow', roll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', roll);
      window.removeEventListener('pageshow', roll);
    };
  }, [hydrated, mutateProgress]);

  // Another tab saved something. Without this, the next answer here would write the older progress over it.
  useEffect(() => {
    if (!hydrated) return;
    const onStorage = ({ key }: StorageEvent) => {
      if (key === null || key === PROFILE_STORAGE_KEY || key === courseStorageKey(courseId)) {
        setProgress((prev) => loadLearnerProgress(prev.courseId));
      }
      if (key === null || key === REVIEW_STORAGE_KEY) setReviewDeck(loadDeck());
      if (key === null || key === PREFS_STORAGE_KEY) {
        // Each tab keeps its own language, so two tabs do not pull each other back and forth.
        setPrefs((prev) => {
          const next = { ...loadPrefs(), courseId: prev.courseId, uiLocale: prev.uiLocale };
          return JSON.stringify(next) === JSON.stringify(prev) ? prev : next;
        });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [hydrated, courseId]);

  const setCourseId = useCallback((next: CourseId) => {
    if (isCourseOpen(next, uiLocale())) setProgress((prev) => switchCourse(prev, next));
  }, []);
  const setUiLocale = useCallback((next: UiLocale) => {
    void showIn(next).then((shown) => {
      if (shown !== next) return;
      setPrefs((prev) => ({ ...prev, uiLocale: next }));
      setProgress((prev) => switchCourse(prev, openCourse(prev.courseId, next)));
    });
  }, []);
  const finishOnboarding = useCallback((wanted: CourseId) => {
    const shown = uiLocale();
    setPrefs((prev) => ({ ...prev, uiLocale: shown, onboarded: true }));
    setProgress((prev) => switchCourse(prev, openCourse(wanted, shown)));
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

  const dismissMistake = useCallback(
    (mistakeId: string) => mutateProgress((prev) => dismissQuizMistake(prev, mistakeId)),
    [mutateProgress]
  );

  const logPracticeSentence = useCallback(() => {
    mutateProgress((prev) => incrementPracticeSentence(prev));
  }, [mutateProgress]);

  const logWord = useCallback((wordId: string, right: boolean) => {
    setReviewDeck((prev) => {
      const next = (right ? passWord : missWord)(prev, wordId);
      if (next !== prev) saveDeck(next);
      return next;
    });
  }, []);

  const claimChest = useCallback(
    (unitId: string) => {
      mutateProgress((prev) => claimUnitChestReward(prev, unitId));
    },
    [mutateProgress]
  );

  const claimQuest = useCallback(
    (questId: DailyQuestId) => {
      const now = new Date();
      const paid = claimDailyQuestReward(progress, questId, now) !== progress;
      mutateProgress((prev) => (paid ? claimDailyQuestReward(prev, questId, now) : rollDay(prev, now)));
      return paid;
    },
    [mutateProgress, progress]
  );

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
    void showIn(stored.uiLocale);
    setPrefs(stored);
    setProgress(loadLearnerProgress(stored.courseId));
    setReviewDeck(loadDeck());
    return true;
  }, []);

  const dailyQuests = useMemo(
    () => getDailyQuestDefs(progress.daily, progress.dailyLessons),
    // The titles are in the language of the app.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [progress.daily, progress.dailyLessons, locale]
  );
  const monthlyQuestsCount = progress.monthlyBadges[currentMonthKey()] ?? 0;

  const value = useMemo<LearningContextValue>(
    () => ({
      hydrated,
      course,
      setCourseId,
      setUiLocale,
      finishOnboarding,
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
      dismissMistake,
      logPracticeSentence,
      reviewDeck,
      logWord,
      claimChest,
      claimQuest,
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
      setUiLocale,
      finishOnboarding,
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
      dismissMistake,
      logPracticeSentence,
      reviewDeck,
      logWord,
      claimChest,
      claimQuest,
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
      <LearningContext.Provider value={value}>
        {/* Texts are read while rendering, so another language builds the page again. */}
        <Fragment key={locale}>{children}</Fragment>
      </LearningContext.Provider>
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
