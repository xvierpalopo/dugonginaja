import type {
  DailyQuestDef,
  DailyQuestId,
  DailyQuestState,
  LearnerProgress,
  LearningAccent,
  MistakeItem,
  SavedPhrase,
} from './types';

export const PROGRESS_STORAGE_KEY = 'englishapp-progress-v1';
export const PREFS_STORAGE_KEY = 'englishapp-prefs-v1';
export const THEME_STORAGE_KEY = 'englishapp-theme';

export const MAX_HEARTS = 5;
export const MAX_STREAK_FREEZES = 2;
export const HEART_REFILL_COST_GEMS = 25;
export const STREAK_FREEZE_COST_GEMS = 50;
export const CHEER_BADGE_COST_GEMS = 80;
export const CHEER_BADGE_ID = 'lencana-semangat';
export const UNIT_CHEST_XP = 50;
export const UNIT_CHEST_GEMS = 40;
export const MONTHLY_BADGE_TARGET = 20;

export function todayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function currentMonthKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function hoursUntilMidnight(now: Date = new Date()): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  const diffMs = Math.max(0, next.getTime() - now.getTime());
  return Math.max(1, Math.ceil(diffMs / 3_600_000));
}

function createEmptyDaily(date: string): DailyQuestState {
  return {
    date,
    xpEarned: 0,
    lessonsCompleted: 0,
    sentencesPracticed: 0,
    claimedQuestIds: [],
  };
}

export const DEFAULT_PROGRESS: LearnerProgress = {
  xp: 0,
  gems: 0,
  hearts: MAX_HEARTS,
  streakDays: 0,
  streakFreezes: 0,
  lastStudyDate: null,
  completedLessonIds: [],
  claimedChestUnitIds: [],
  lessonScores: {},
  savedPhrases: [],
  mistakes: [],
  daily: createEmptyDaily(''),
  monthlyBadges: {},
  unlockedPackIds: [],
  profileName: 'Pembelajar',
};

function dayDifference(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round((b - a) / 86_400_000);
}

const VALID_QUEST_IDS: ReadonlySet<string> = new Set(['xp-40', 'lesson-1', 'practice-3']);

function sanitizeDaily(raw: unknown, today: string): DailyQuestState {
  if (!raw || typeof raw !== 'object') return createEmptyDaily(today);
  const d = raw as Partial<DailyQuestState>;
  if (d.date !== today) return createEmptyDaily(today);
  return {
    date: today,
    xpEarned:
      typeof d.xpEarned === 'number' && Number.isFinite(d.xpEarned)
        ? Math.max(0, Math.floor(d.xpEarned))
        : 0,
    lessonsCompleted:
      typeof d.lessonsCompleted === 'number' && Number.isFinite(d.lessonsCompleted)
        ? Math.max(0, Math.floor(d.lessonsCompleted))
        : 0,
    sentencesPracticed:
      typeof d.sentencesPracticed === 'number' && Number.isFinite(d.sentencesPracticed)
        ? Math.max(0, Math.floor(d.sentencesPracticed))
        : 0,
    claimedQuestIds: Array.isArray(d.claimedQuestIds)
      ? d.claimedQuestIds.filter(
          (id): id is DailyQuestId => typeof id === 'string' && VALID_QUEST_IDS.has(id)
        )
      : [],
  };
}

function sanitizeMistake(item: unknown): MistakeItem | null {
  if (!item || typeof item !== 'object') return null;
  const m = item as Partial<MistakeItem>;
  if (
    typeof m.id !== 'string' ||
    (m.kind !== 'meaning' && m.kind !== 'order') ||
    typeof m.lessonId !== 'string' ||
    typeof m.lessonTitle !== 'string' ||
    typeof m.prompt !== 'string' ||
    typeof m.expectedAnswer !== 'string'
  ) {
    return null;
  }
  return {
    id: m.id,
    kind: m.kind,
    lessonId: m.lessonId,
    lessonTitle: m.lessonTitle,
    prompt: m.prompt,
    expectedAnswer: m.expectedAnswer,
    ...(Array.isArray(m.options)
      ? { options: m.options.filter((o): o is string => typeof o === 'string') }
      : {}),
    ...(typeof m.correctIndex === 'number' ? { correctIndex: m.correctIndex } : {}),
    ...(typeof m.explanation === 'string' ? { explanation: m.explanation } : {}),
    createdAt: typeof m.createdAt === 'string' ? m.createdAt : new Date().toISOString(),
  };
}

function clampNonNegativeInt(raw: unknown, fallback: number, max?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  const floored = Math.max(0, Math.floor(raw));
  return max !== undefined ? Math.min(max, floored) : floored;
}

export function loadLearnerProgress(now: Date = new Date()): LearnerProgress {
  const today = todayIsoDate(now);
  if (typeof window === 'undefined') {
    return { ...DEFAULT_PROGRESS, daily: createEmptyDaily(today) };
  }
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS, daily: createEmptyDaily(today) };
    const parsed = JSON.parse(raw) as Partial<LearnerProgress>;

    let streakDays = clampNonNegativeInt(parsed.streakDays, 0);
    let streakFreezes = clampNonNegativeInt(parsed.streakFreezes, 0, MAX_STREAK_FREEZES);
    let lastStudyDate =
      typeof parsed.lastStudyDate === 'string' ? parsed.lastStudyDate : null;

    // Apply streak freeze automatically when exactly one study day was missed.
    if (lastStudyDate && streakDays > 0) {
      const gap = dayDifference(lastStudyDate, today);
      if (gap === 2 && streakFreezes > 0) {
        streakFreezes -= 1;
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);
        lastStudyDate = todayIsoDate(yesterday);
      } else if (gap > 1) {
        streakDays = 0;
      }
    }

    const monthlyBadges: Record<string, number> = {};
    if (parsed.monthlyBadges && typeof parsed.monthlyBadges === 'object') {
      for (const [k, v] of Object.entries(parsed.monthlyBadges)) {
        if (/^\d{4}-\d{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v)) {
          monthlyBadges[k] = Math.max(0, Math.floor(v));
        }
      }
    }

    const cleanName =
      typeof parsed.profileName === 'string' && parsed.profileName.trim().length > 0
        ? parsed.profileName.trim().slice(0, 32)
        : 'Pembelajar';

    return {
      xp: clampNonNegativeInt(parsed.xp, 0),
      gems: clampNonNegativeInt(parsed.gems, 0),
      hearts: clampNonNegativeInt(parsed.hearts, MAX_HEARTS, MAX_HEARTS),
      streakDays,
      streakFreezes,
      lastStudyDate,
      completedLessonIds: Array.isArray(parsed.completedLessonIds)
        ? parsed.completedLessonIds.filter((id): id is string => typeof id === 'string')
        : [],
      claimedChestUnitIds: Array.isArray(parsed.claimedChestUnitIds)
        ? parsed.claimedChestUnitIds.filter((id): id is string => typeof id === 'string')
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
      mistakes: Array.isArray(parsed.mistakes)
        ? parsed.mistakes.map(sanitizeMistake).filter((m): m is MistakeItem => m !== null)
        : [],
      daily: sanitizeDaily(parsed.daily, today),
      monthlyBadges,
      unlockedPackIds: Array.isArray(parsed.unlockedPackIds)
        ? parsed.unlockedPackIds.filter((id): id is string => typeof id === 'string')
        : [],
      profileName: cleanName,
    };
  } catch {
    return { ...DEFAULT_PROGRESS, daily: createEmptyDaily(today) };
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

function ensureDaily(current: LearnerProgress, now: Date): DailyQuestState {
  const today = todayIsoDate(now);
  if (current.daily.date === today) return current.daily;
  return createEmptyDaily(today);
}

export function getDailyQuestDefs(daily: DailyQuestState): DailyQuestDef[] {
  const defs: Array<{
    id: DailyQuestId;
    title: string;
    target: number;
    current: number;
    rewardXp: number;
    rewardGems: number;
  }> = [
    {
      id: 'xp-40',
      title: 'Kumpulkan 40 XP',
      target: 40,
      current: Math.min(40, daily.xpEarned),
      rewardXp: 15,
      rewardGems: 20,
    },
    {
      id: 'lesson-1',
      title: 'Selesaikan 1 pelajaran',
      target: 1,
      current: Math.min(1, daily.lessonsCompleted),
      rewardXp: 20,
      rewardGems: 25,
    },
    {
      id: 'practice-3',
      title: 'Latih 3 kalimat',
      target: 3,
      current: Math.min(3, daily.sentencesPracticed),
      rewardXp: 15,
      rewardGems: 20,
    },
  ];

  return defs.map((def) => {
    const claimed = daily.claimedQuestIds.includes(def.id);
    return {
      ...def,
      claimed,
      completed: def.current >= def.target,
    };
  });
}

export function applyLessonCompletion(
  current: LearnerProgress,
  lessonId: string,
  xpReward: number,
  scorePercent: number,
  now: Date = new Date()
): LearnerProgress {
  const today = todayIsoDate(now);
  const daily = ensureDaily(current, now);
  const alreadyCompleted = current.completedLessonIds.includes(lessonId);
  const prevBest = current.lessonScores[lessonId] ?? 0;
  const gainedXp = alreadyCompleted ? Math.round(xpReward * 0.25) : xpReward;
  const gainedGems = alreadyCompleted ? 5 : 20;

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
    xp: current.xp + gainedXp,
    gems: current.gems + gainedGems,
    streakDays: nextStreak,
    lastStudyDate: today,
    completedLessonIds: alreadyCompleted
      ? current.completedLessonIds
      : [...current.completedLessonIds, lessonId],
    lessonScores: {
      ...current.lessonScores,
      [lessonId]: Math.max(prevBest, Math.round(scorePercent)),
    },
    daily: {
      ...daily,
      xpEarned: daily.xpEarned + gainedXp,
      lessonsCompleted: daily.lessonsCompleted + 1,
    },
  };
}

export function recordQuizMistake(
  current: LearnerProgress,
  input: Omit<MistakeItem, 'id' | 'createdAt'>
): LearnerProgress {
  const normKey = `${input.kind}:${input.prompt.trim().toLowerCase()}`;
  const filtered = current.mistakes.filter(
    (m) => `${m.kind}:${m.prompt.trim().toLowerCase()}` !== normKey
  );
  const entry: MistakeItem = {
    ...input,
    id: `mistake-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  return {
    ...current,
    mistakes: [entry, ...filtered].slice(0, 30),
  };
}

export function resolveQuizMistake(
  current: LearnerProgress,
  mistakeId: string,
  now: Date = new Date()
): LearnerProgress {
  if (!current.mistakes.some((m) => m.id === mistakeId)) return current;
  const daily = ensureDaily(current, now);
  return {
    ...current,
    xp: current.xp + 5,
    gems: current.gems + 2,
    mistakes: current.mistakes.filter((m) => m.id !== mistakeId),
    daily: {
      ...daily,
      xpEarned: daily.xpEarned + 5,
    },
  };
}

export function decrementLearnerHeart(current: LearnerProgress): LearnerProgress {
  if (current.hearts <= 0) return current;
  return {
    ...current,
    hearts: Math.max(0, current.hearts - 1),
  };
}

export function incrementPracticeSentence(
  current: LearnerProgress,
  now: Date = new Date()
): LearnerProgress {
  const daily = ensureDaily(current, now);
  return {
    ...current,
    daily: {
      ...daily,
      sentencesPracticed: daily.sentencesPracticed + 1,
    },
  };
}

export function claimUnitChestReward(
  current: LearnerProgress,
  unitId: string,
  now: Date = new Date()
): LearnerProgress {
  if (current.claimedChestUnitIds.includes(unitId)) return current;
  const daily = ensureDaily(current, now);
  return {
    ...current,
    xp: current.xp + UNIT_CHEST_XP,
    gems: current.gems + UNIT_CHEST_GEMS,
    claimedChestUnitIds: [...current.claimedChestUnitIds, unitId],
    daily: {
      ...daily,
      xpEarned: daily.xpEarned + UNIT_CHEST_XP,
    },
  };
}

export function claimDailyQuestReward(
  current: LearnerProgress,
  questId: DailyQuestId,
  now: Date = new Date()
): LearnerProgress {
  const daily = ensureDaily(current, now);
  const quest = getDailyQuestDefs(daily).find((q) => q.id === questId);
  if (!quest || !quest.completed || quest.claimed) return current;

  const monthKey = currentMonthKey(now);
  const prevMonthCount = current.monthlyBadges[monthKey] ?? 0;

  return {
    ...current,
    xp: current.xp + quest.rewardXp,
    gems: current.gems + quest.rewardGems,
    daily: {
      ...daily,
      claimedQuestIds: [...daily.claimedQuestIds, questId],
    },
    monthlyBadges: {
      ...current.monthlyBadges,
      [monthKey]: prevMonthCount + 1,
    },
  };
}

export function buyHeartRefill(current: LearnerProgress): LearnerProgress {
  if (current.hearts >= MAX_HEARTS || current.gems < HEART_REFILL_COST_GEMS) return current;
  return {
    ...current,
    gems: current.gems - HEART_REFILL_COST_GEMS,
    hearts: MAX_HEARTS,
  };
}

export function buyStreakFreeze(current: LearnerProgress): LearnerProgress {
  if (
    current.streakFreezes >= MAX_STREAK_FREEZES ||
    current.gems < STREAK_FREEZE_COST_GEMS
  ) {
    return current;
  }
  return {
    ...current,
    gems: current.gems - STREAK_FREEZE_COST_GEMS,
    streakFreezes: current.streakFreezes + 1,
  };
}

export function buyCheerBadge(current: LearnerProgress): LearnerProgress {
  if (
    current.unlockedPackIds.includes(CHEER_BADGE_ID) ||
    current.gems < CHEER_BADGE_COST_GEMS
  ) {
    return current;
  }
  return {
    ...current,
    gems: current.gems - CHEER_BADGE_COST_GEMS,
    unlockedPackIds: [...current.unlockedPackIds, CHEER_BADGE_ID],
  };
}

export function setLearnerProfileName(
  current: LearnerProgress,
  rawName: string
): LearnerProgress {
  const cleaned = rawName.replace(/\s+/g, ' ').trim().slice(0, 32);
  return {
    ...current,
    profileName: cleaned || 'Pembelajar',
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
