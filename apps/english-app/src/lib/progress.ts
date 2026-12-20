import type { LearnerProgress, LearningAccent, SavedPhrase } from './types';

export const PROGRESS_STORAGE_KEY = 'englishapp-progress-v1';
export const PREFS_STORAGE_KEY = 'englishapp-prefs-v1';
export const THEME_STORAGE_KEY = 'englishapp-theme';

export const DEFAULT_PROGRESS: LearnerProgress = {
  xp: 0,
  streakDays: 0,
  lastStudyDate: null,
  completedLessonIds: [],
  lessonScores: {},
  savedPhrases: [],
};

function todayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dayDifference(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round((b - a) / 86_400_000);
}

export function loadLearnerProgress(): LearnerProgress {
  if (typeof window === 'undefined') return DEFAULT_PROGRESS;
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<LearnerProgress>;
    return {
      xp: typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? Math.max(0, parsed.xp) : 0,
      streakDays:
        typeof parsed.streakDays === 'number' && Number.isFinite(parsed.streakDays)
          ? Math.max(0, parsed.streakDays)
          : 0,
      lastStudyDate: typeof parsed.lastStudyDate === 'string' ? parsed.lastStudyDate : null,
      completedLessonIds: Array.isArray(parsed.completedLessonIds)
        ? parsed.completedLessonIds.filter((id): id is string => typeof id === 'string')
        : [],
      lessonScores:
        parsed.lessonScores && typeof parsed.lessonScores === 'object' ? parsed.lessonScores : {},
      savedPhrases: Array.isArray(parsed.savedPhrases)
        ? parsed.savedPhrases.filter(
            (item): item is SavedPhrase =>
              Boolean(item) &&
              typeof item.id === 'string' &&
              typeof item.text === 'string' &&
              (item.sourceLang === 'en-us' || item.sourceLang === 'en-gb')
          )
        : [],
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function persistLearnerProgress(progress: LearnerProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota/private-mode storage failures cleanly.
  }
}

export function applyLessonCompletion(
  current: LearnerProgress,
  lessonId: string,
  xpReward: number,
  scorePercent: number,
  now: Date = new Date()
): LearnerProgress {
  const today = todayIsoDate(now);
  const alreadyCompleted = current.completedLessonIds.includes(lessonId);
  const prevBest = current.lessonScores[lessonId] ?? 0;

  let nextStreak = current.streakDays;
  if (!current.lastStudyDate) {
    nextStreak = 1;
  } else {
    const diff = dayDifference(current.lastStudyDate, today);
    if (diff === 1) nextStreak = current.streakDays + 1;
    else if (diff > 1) nextStreak = 1;
    else if (nextStreak === 0) nextStreak = 1;
  }

  return {
    ...current,
    xp: current.xp + (alreadyCompleted ? Math.round(xpReward * 0.25) : xpReward),
    streakDays: nextStreak,
    lastStudyDate: today,
    completedLessonIds: alreadyCompleted
      ? current.completedLessonIds
      : [...current.completedLessonIds, lessonId],
    lessonScores: {
      ...current.lessonScores,
      [lessonId]: Math.max(prevBest, Math.round(scorePercent)),
    },
  };
}

export function upsertSavedPhrase(
  current: LearnerProgress,
  input: {
    text: string;
    sourceLang: LearningAccent;
    reading?: string;
    ipa?: string;
    context?: string;
    origin?: 'dugonginaja' | 'english-app';
    videoId?: string;
    lineIndex?: number;
  }
): LearnerProgress {
  const cleanText = input.text.trim().replace(/\s+/g, ' ');
  if (!cleanText) return current;

  const key = `${input.sourceLang}:${cleanText.toLowerCase()}`;
  const existing = current.savedPhrases.find(
    (p) => `${p.sourceLang}:${p.text.toLowerCase()}` === key
  );
  const entry: SavedPhrase = {
    id: existing?.id ?? `phrase-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text: cleanText,
    sourceLang: input.sourceLang,
    ...(input.reading ? { reading: input.reading } : {}),
    ...(input.ipa ? { ipa: input.ipa } : {}),
    ...(input.context ? { context: input.context } : {}),
    ...(input.origin ? { origin: input.origin } : {}),
    ...(input.videoId ? { videoId: input.videoId } : {}),
    ...(input.lineIndex !== undefined ? { lineIndex: input.lineIndex } : {}),
    savedAt: new Date().toISOString(),
  };

  const rest = current.savedPhrases.filter(
    (p) => `${p.sourceLang}:${p.text.toLowerCase()}` !== key
  );
  return {
    ...current,
    savedPhrases: [entry, ...rest].slice(0, 60),
  };
}

export function removeSavedPhrase(current: LearnerProgress, phraseId: string): LearnerProgress {
  return {
    ...current,
    savedPhrases: current.savedPhrases.filter((item) => item.id !== phraseId),
  };
}
