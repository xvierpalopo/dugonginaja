import { COURSES, DEFAULT_COURSE_ID, isPhraseLang } from '@/data/courses/registry';
import {
  closePromise,
  dayDifference,
  emptyCommitment,
  keepPromise,
  markDay,
  prizeOf,
  promise,
  sanitizeCommitment,
  sanitizeMarks,
  settleStreak,
  type CommitmentDays,
  type CommitmentMode,
} from './commitment';
import { emptyLeague, lessonGain, sanitizeLeague, settleLeague, type LeagueState, type LessonGain } from './league';
import { t } from './i18n';
import { sanitizePrefs, type LearnerPreferences } from './prefs';
import type {
  CourseId,
  ChestTier,
  DailyLessons,
  DailyQuestDef,
  DailyQuestId,
  DailyQuestState,
  LearnerProfile,
  LearnerProgress,
  MistakeItem,
  PhraseLang,
  SavedPhrase,
  UserCourseProgress,
} from './types';

/** Before the app taught more than English, everything lived here. Read once, never deleted. */
export const LEGACY_PROGRESS_KEY = 'englishapp-progress-v1';
export const PROFILE_STORAGE_KEY = 'belajar-profil-v1';
export const courseStorageKey = (courseId: CourseId) => `belajar-kursus-${courseId}-v1`;
export const PREFS_STORAGE_KEY = 'englishapp-prefs-v1';
export const THEME_STORAGE_KEY = 'englishapp-theme';

/** Stored as it is; the screens translate it. */
const DEFAULT_NAME = 'Pembelajar';
/** The set name can be the default one in any language of the app. */
export const shownName = (name: string): string => (name === DEFAULT_NAME ? t('profile.defaultName') : name);

export const MAX_HEARTS = 5;
/** The shop sells up to two; rewards come on top of that. */
export const MAX_STREAK_FREEZES = 2;
const MOST_FREEZES = 99;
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
    bestScore: 0,
    row: 0,
    bestRow: 0,
    claimedQuestIds: [],
  };
}

export const DAILY_LESSONS: readonly DailyLessons[] = [1, 2, 3, 4];
export const DEFAULT_DAILY_LESSONS: DailyLessons = 2;
/** The target was an amount of XP before; one lesson was about 20. */
const LESSONS_OF_XP: Readonly<Record<number, DailyLessons>> = { 20: 1, 40: 2, 60: 3 };

const DEFAULT_PROFILE: LearnerProfile = {
  gems: 0,
  hearts: MAX_HEARTS,
  streakDays: 0,
  streakFreezes: 0,
  lastStudyDate: null,
  dayMarks: {},
  daily: createEmptyDaily(''),
  monthlyBadges: {},
  unlockedPackIds: [],
  profileName: DEFAULT_NAME,
  dailyLessons: DEFAULT_DAILY_LESSONS,
  league: { ...emptyLeague(), week: '' },
  commitment: emptyCommitment(),
};

const DEFAULT_COURSE_PROGRESS: UserCourseProgress = {
  xp: 0,
  completedLessonIds: [],
  claimedChestUnitIds: [],
  lessonScores: {},
  savedPhrases: [],
  mistakes: [],
};

export const DEFAULT_PROGRESS: LearnerProgress = {
  ...DEFAULT_PROFILE,
  ...DEFAULT_COURSE_PROGRESS,
  courseId: DEFAULT_COURSE_ID,
};

const VALID_QUEST_IDS: ReadonlySet<string> = new Set<DailyQuestId>(['xp-40', 'score-90', 'row-5']);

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
    bestScore: clampNonNegativeInt(d.bestScore, 0, 100),
    row: clampNonNegativeInt(d.row, 0),
    bestRow: clampNonNegativeInt(d.bestRow, 0),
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

function stringList(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
}

function sanitizeSavedPhrase(item: unknown): SavedPhrase | null {
  if (!item || typeof item !== 'object') return null;
  const p = item as Partial<SavedPhrase>;
  if (typeof p.id !== 'string' || typeof p.text !== 'string' || !isPhraseLang(p.sourceLang)) return null;
  return {
    id: p.id,
    text: p.text,
    sourceLang: p.sourceLang,
    ...(typeof p.reading === 'string' ? { reading: p.reading } : {}),
    ...(typeof p.context === 'string' ? { context: p.context } : {}),
    ...(p.origin === 'dugonginaja' || p.origin === 'english-app' ? { origin: p.origin } : {}),
    ...(typeof p.videoId === 'string' ? { videoId: p.videoId } : {}),
    ...(typeof p.lineIndex === 'number' ? { lineIndex: p.lineIndex } : {}),
    savedAt: typeof p.savedAt === 'string' ? p.savedAt : new Date().toISOString(),
  };
}

export function sanitizeCourseProgress(raw: unknown): UserCourseProgress {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<UserCourseProgress>;
  const lessonScores: Record<string, number> = {};
  for (const [id, score] of Object.entries(c.lessonScores ?? {})) {
    if (typeof score === 'number' && Number.isFinite(score)) {
      lessonScores[id] = Math.min(100, Math.max(0, Math.round(score)));
    }
  }
  return {
    xp: clampNonNegativeInt(c.xp, 0),
    completedLessonIds: stringList(c.completedLessonIds),
    claimedChestUnitIds: stringList(c.claimedChestUnitIds),
    lessonScores,
    savedPhrases: Array.isArray(c.savedPhrases)
      ? c.savedPhrases.map(sanitizeSavedPhrase).filter((p): p is SavedPhrase => p !== null)
      : [],
    mistakes: Array.isArray(c.mistakes)
      ? c.mistakes.map(sanitizeMistake).filter((m): m is MistakeItem => m !== null)
      : [],
  };
}

/** Hearts are full again every morning; without that they could only ever go down or be bought. */
const isOlderDay = (date: unknown, today: string) => typeof date === 'string' && date !== '' && date < today;

export function sanitizeProfile(raw: unknown, now: Date = new Date()): LearnerProfile {
  const today = todayIsoDate(now);
  const p = (raw && typeof raw === 'object' ? raw : {}) as Partial<LearnerProfile> & { dailyTargetXp?: unknown };

  const streakDays = clampNonNegativeInt(p.streakDays, 0);
  const lastStudyDate = typeof p.lastStudyDate === 'string' ? p.lastStudyDate : null;
  const streak = settleStreak(
    {
      streakDays,
      streakFreezes: clampNonNegativeInt(p.streakFreezes, 0, MOST_FREEZES),
      lastStudyDate,
      dayMarks: sanitizeMarks(p.dayMarks, lastStudyDate, streakDays),
      commitment: sanitizeCommitment(p.commitment, today),
    },
    today
  );

  const monthlyBadges: Record<string, number> = {};
  for (const [month, count] of Object.entries(p.monthlyBadges ?? {})) {
    if (/^\d{4}-\d{2}$/.test(month) && typeof count === 'number' && Number.isFinite(count)) {
      monthlyBadges[month] = Math.max(0, Math.floor(count));
    }
  }

  return {
    ...streak,
    gems: clampNonNegativeInt(p.gems, 0),
    hearts: isOlderDay(p.daily?.date, today) ? MAX_HEARTS : clampNonNegativeInt(p.hearts, MAX_HEARTS, MAX_HEARTS),
    daily: sanitizeDaily(p.daily, today),
    monthlyBadges,
    unlockedPackIds: stringList(p.unlockedPackIds),
    profileName: (typeof p.profileName === 'string' && p.profileName.trim().slice(0, 32)) || DEFAULT_NAME,
    dailyLessons: DAILY_LESSONS.find((n) => n === p.dailyLessons) ?? LESSONS_OF_XP[Number(p.dailyTargetXp)] ?? DEFAULT_DAILY_LESSONS,
    league: sanitizeLeague(p.league, now),
  };
}

function readJson(key: string): unknown {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked: the session still works, it just is not kept.
  }
}

/** Progress without any preferences comes from the first version: that learner is not new either. */
export const loadPrefs = (): LearnerPreferences =>
  sanitizePrefs(readJson(PREFS_STORAGE_KEY) ?? (readJson(PROFILE_STORAGE_KEY) || readJson(LEGACY_PROGRESS_KEY) ? {} : null));
export const savePrefs = (prefs: LearnerPreferences): void => writeJson(PREFS_STORAGE_KEY, prefs);

/** English progress from the older single-language version counts until the new key exists. */
export function loadCourseProgress(courseId: CourseId): UserCourseProgress {
  const stored =
    readJson(courseStorageKey(courseId)) ??
    (courseId === 'en' ? readJson(LEGACY_PROGRESS_KEY) : null);
  return sanitizeCourseProgress(stored);
}

export function loadProfile(now: Date = new Date()): LearnerProfile {
  return sanitizeProfile(readJson(PROFILE_STORAGE_KEY) ?? readJson(LEGACY_PROGRESS_KEY), now);
}

export function loadLearnerProgress(courseId: CourseId, now: Date = new Date()): LearnerProgress {
  return { ...loadProfile(now), ...loadCourseProgress(courseId), courseId };
}

function splitProgress(progress: LearnerProgress): {
  profile: LearnerProfile;
  course: UserCourseProgress;
} {
  const { courseId: _courseId, xp, completedLessonIds, claimedChestUnitIds, lessonScores, savedPhrases, mistakes, ...profile } =
    progress;
  return {
    profile,
    course: { xp, completedLessonIds, claimedChestUnitIds, lessonScores, savedPhrases, mistakes },
  };
}

export function persistLearnerProgress(progress: LearnerProgress): void {
  const { profile, course } = splitProgress(progress);
  writeJson(PROFILE_STORAGE_KEY, profile);
  writeJson(courseStorageKey(progress.courseId), course);
}

/** Same person, other language: gems and streak come along, lessons and XP do not. */
export function switchCourse(current: LearnerProgress, courseId: CourseId): LearnerProgress {
  if (current.courseId === courseId) return current;
  return { ...splitProgress(current).profile, ...loadCourseProgress(courseId), courseId };
}

/* ---------- Backup file ---------- */

const BACKUP_APP = 'dugongin-belajar';

export function buildBackup(now: Date = new Date()): string {
  const courses: Partial<Record<CourseId, UserCourseProgress>> = {};
  for (const { id } of COURSES) {
    const course = loadCourseProgress(id);
    if (course.xp > 0 || [course.savedPhrases, course.completedLessonIds, course.claimedChestUnitIds, course.mistakes].some((list) => list.length > 0)) {
      courses[id] = course;
    }
  }
  return JSON.stringify(
    { app: BACKUP_APP, version: 1, savedAt: now.toISOString(), profile: loadProfile(now), courses, prefs: loadPrefs() },
    null,
    2
  );
}

/** Replaces what is on this device. Returns false, and changes nothing, for any other kind of file. */
export function restoreBackup(raw: string, now: Date = new Date()): boolean {
  let data: { app?: unknown; version?: unknown; profile?: unknown; courses?: unknown; prefs?: unknown } | null;
  try {
    data = JSON.parse(raw);
  } catch {
    return false;
  }
  if (data?.app !== BACKUP_APP || data.version !== 1 || !data.courses || typeof data.courses !== 'object') {
    return false;
  }
  const courses = data.courses as Partial<Record<CourseId, unknown>>;
  writeJson(PROFILE_STORAGE_KEY, sanitizeProfile(data.profile, now));
  for (const { id } of COURSES) writeJson(courseStorageKey(id), sanitizeCourseProgress(courses[id]));
  // Older files have no preferences; the ones on this device stay.
  if (data.prefs) savePrefs(sanitizePrefs(data.prefs));
  return true;
}

/** The app stayed open past midnight: what a reload would have done. Returns the same object when nothing changed. */
export function rollDay(current: LearnerProgress, now: Date = new Date()): LearnerProgress {
  const today = todayIsoDate(now);
  const settled = settleStreak(current, today);
  const league = settled.league.week ? settleLeague(settled.league, now) : settled.league;
  if (settled === current && league === current.league && current.daily.date === today) return current;
  return {
    ...settled,
    league,
    hearts: isOlderDay(current.daily.date, today) ? MAX_HEARTS : current.hearts,
    daily: ensureDaily(settled, now),
  };
}

function ensureDaily(current: LearnerProgress, now: Date): DailyQuestState {
  const today = todayIsoDate(now);
  if (current.daily.date === today) return current.daily;
  return createEmptyDaily(today);
}

/** XP counts for the language, for today and for the league at once. */
function earn(current: LearnerProgress, xp: number, now: Date): { xp: number; league: LeagueState } {
  const league = settleLeague(current.league.week ? current.league : emptyLeague(now), now);
  return { xp: current.xp + xp, league: { ...league, xp: league.xp + xp } };
}

export function getDailyQuestDefs(
  daily: DailyQuestState,
  lessons: number = DEFAULT_DAILY_LESSONS
): DailyQuestDef[] {
  const defs: Array<{
    id: DailyQuestId;
    title: string;
    chest: ChestTier;
    target: number;
    current: number;
    rewardXp: number;
    rewardGems: number;
  }> = [
    {
      id: 'xp-40',
      title: lessons >= 4 ? t('quests.lessonsMore') : lessons === 1 ? t('quests.lesson') : t('quests.lessons', { n: lessons }),
      chest: 'perunggu',
      target: lessons,
      current: Math.min(lessons, daily.lessonsCompleted),
      rewardXp: 10,
      rewardGems: 15,
    },
    {
      id: 'score-90',
      title: t('quests.score'),
      chest: 'perak',
      target: 1,
      current: daily.bestScore >= 90 ? 1 : 0,
      rewardXp: 15,
      rewardGems: 20,
    },
    {
      id: 'row-5',
      title: t('quests.row'),
      chest: 'emas',
      target: 5,
      current: Math.min(5, daily.bestRow),
      rewardXp: 20,
      rewardGems: 30,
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

/** Repeating a finished lesson is worth a quarter. */
export const lessonXp = (xpReward: number, repeated: boolean): number => (repeated ? Math.round(xpReward * 0.25) : xpReward);

/** What finishing this lesson now would bring. */
export function gainFor(before: LearnerProgress, lessonId: string, xpReward: number, accuracy: number, bestRow: number, now: Date = new Date()): LessonGain {
  const current = settleStreak(before, todayIsoDate(now));
  const base = lessonXp(xpReward, current.completedLessonIds.includes(lessonId));
  const gap = current.lastStudyDate ? dayDifference(current.lastStudyDate, todayIsoDate(now)) : 0;
  return lessonGain(base, { accuracy, bestRow, streakDays: current.streakDays + (gap === 1 ? 1 : 0) });
}

export function applyLessonCompletion(
  before: LearnerProgress,
  lessonId: string,
  xpReward: number,
  scorePercent: number,
  now: Date = new Date(),
  bestRow = 0
): LearnerProgress {
  const today = todayIsoDate(now);
  // The app may have stayed open overnight.
  const current = settleStreak(before, today);
  const daily = ensureDaily(current, now);
  const alreadyCompleted = current.completedLessonIds.includes(lessonId);
  const prevBest = current.lessonScores[lessonId] ?? 0;
  const gainedXp = gainFor(current, lessonId, xpReward, scorePercent, bestRow, now).total;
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
    ...earn(current, gainedXp, now),
    gems: current.gems + gainedGems,
    streakDays: nextStreak,
    lastStudyDate: today,
    dayMarks: markDay(current.dayMarks, today, 'done'),
    commitment: keepPromise(current.commitment, today),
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
      bestScore: Math.max(daily.bestScore, Math.round(scorePercent)),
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
    ...earn(current, 5, now),
    gems: current.gems + 2,
    mistakes: current.mistakes.filter((m) => m.id !== mistakeId),
    daily: {
      ...daily,
      xpEarned: daily.xpEarned + 5,
    },
  };
}

/** Put away without an answer: nothing was learned, so nothing is paid. */
export function dismissQuizMistake(current: LearnerProgress, mistakeId: string): LearnerProgress {
  if (!current.mistakes.some((m) => m.id === mistakeId)) return current;
  return { ...current, mistakes: current.mistakes.filter((m) => m.id !== mistakeId) };
}

export function decrementLearnerHeart(current: LearnerProgress): LearnerProgress {
  if (current.hearts <= 0) return current;
  return {
    ...current,
    hearts: Math.max(0, current.hearts - 1),
  };
}

/** Keeps the run of right answers of today, across lessons. */
export function recordAnswer(current: LearnerProgress, right: boolean, now: Date = new Date()): LearnerProgress {
  const daily = ensureDaily(current, now);
  const row = right ? daily.row + 1 : 0;
  return { ...current, daily: { ...daily, row, bestRow: Math.max(daily.bestRow, row) } };
}

/** The learner has looked at the ranking: remember the rank and put the result of last week away. */
export function markLeagueSeen(current: LearnerProgress, rank: number | null): LearnerProgress {
  if (current.league.seenRank === rank && !current.league.result) return current;
  return { ...current, league: { ...current.league, seenRank: rank, result: null } };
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
    ...earn(current, UNIT_CHEST_XP, now),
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
  const quest = getDailyQuestDefs(daily, current.dailyLessons).find((q) => q.id === questId);
  if (!quest || !quest.completed || quest.claimed) return current;

  const monthKey = currentMonthKey(now);
  const prevMonthCount = current.monthlyBadges[monthKey] ?? 0;

  return {
    ...current,
    ...earn(current, quest.rewardXp, now),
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

/** Starts a promise. A bet puts its XP aside; without enough of it nothing happens. */
export function startCommitment(current: LearnerProgress, days: CommitmentDays, mode: CommitmentMode, now: Date = new Date()): LearnerProgress {
  const { stake } = prizeOf(mode, days);
  const running = current.commitment.current;
  if (current.xp < stake || running?.status === 'active' || running?.status === 'won') return current;
  const today = todayIsoDate(now);
  return {
    ...current,
    xp: current.xp - stake,
    commitment: promise(closePromise(current.commitment), days, mode, today, current.lastStudyDate === today),
  };
}

/** The prize of a promise that was kept, once. The league counts what was won, not the stake coming home. */
export function claimCommitment(current: LearnerProgress, now: Date = new Date()): LearnerProgress {
  const done = current.commitment.current;
  if (done?.status !== 'won') return current;
  const { xp, freezes, stake } = prizeOf(done.mode, done.days);
  const won = earn(current, xp - stake, now);
  return {
    ...current,
    ...won,
    xp: won.xp + stake,
    streakFreezes: Math.min(MOST_FREEZES, current.streakFreezes + freezes),
    commitment: closePromise(current.commitment),
  };
}

/** “Nanti dulu”, or a broken promise that has been read. */
export function dismissCommitment(current: LearnerProgress): LearnerProgress {
  const { commitment } = current;
  if (commitment.offered && commitment.current?.status !== 'broken') return current;
  return { ...current, commitment: { ...(commitment.current?.status === 'broken' ? closePromise(commitment) : commitment), offered: true } };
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
    profileName: cleaned || DEFAULT_NAME,
  };
}

export function upsertSavedPhrase(
  current: LearnerProgress,
  input: {
    text: string;
    sourceLang: PhraseLang;
    reading?: string;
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
