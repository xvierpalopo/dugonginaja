import type { BridgeSourceLang } from '@dugongin/bridge';
import type { CommitmentState, DayMark } from './commitment';
import type { LeagueState } from './league';

export type LearningAccent = Extract<BridgeSourceLang, 'en-us' | 'en-gb'>;
export type ThemeMode = 'light' | 'dark';
export type CefrLevel = 'A1' | 'A2';

export type CourseId =
  | 'en'
  | 'ko'
  | 'ja'
  | 'id'
  | 'fr'
  | 'es'
  | 'de'
  | 'zh'
  | 'it'
  | 'ar'
  | 'ru'
  | 'th'
  | 'pt'
  | 'nl'
  | 'vi'
  | 'tl';

/** What a saved phrase is written in. English keeps its accent so the reading stays right. */
export type PhraseLang = LearningAccent | Exclude<CourseId, 'en'>;

export interface CourseMeta {
  id: CourseId;
  nativeName: string;
  tier: 'main' | 'more';
  /** BCP 47 tag for text-to-speech, speech recognition and `lang`. English follows the accent. */
  speechLocale: string;
  dir: 'ltr' | 'rtl';
  /** Between tiles when a sentence is put together: Japanese, Chinese and Thai use no spaces. */
  tokenJoiner: '' | ' ';
  /** Search that finds songs in this language on DugonginAja. Missing: DugonginAja cannot read it yet. */
  karaokeQuery?: string;
}

export interface LessonPhrase {
  id: string;
  /** The sentence in the script of the language itself. */
  text: string;
  /** The words of `text` in order, punctuation attached. Missing: split at spaces. */
  words?: string[];
  /** How to say it, in the spelling of the app language. */
  reading: string;
  /** The same in Indonesian spelling, whatever the app language: the mascot's mouth reads this one. */
  sound: string;
  /** English only: `reading` is American, this one British. */
  readingUk?: string;
  meaning: string;
  tip?: string;
  /** English only: `tip` is for the American accent, this one for the British. */
  tipUk?: string;
  exampleReply?: string;
  /** Indonesian only: what people say to a friend. */
  casual?: string;
}

export interface MeaningQuizItem {
  id: string;
  prompt: string;
  /** `reading`: how is this word read? For scripts that are still new. */
  ask: 'meaning' | 'reading';
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface OrderQuizItem {
  id: string;
  prompt: string;
  correctTokens: string[];
  distractorTokens?: string[];
  /** Small print under a tile, for scripts a beginner cannot read yet. */
  tokenReadings?: Record<string, string>;
  hint: string;
}

/** One word is missing from a sentence. */
export interface GapQuizItem {
  id: string;
  /** What the whole sentence means. */
  prompt: string;
  before: string;
  after: string;
  options: string[];
  /** How the options are read, in the same order. */
  readings: string[];
  correctIndex: number;
  answer: string;
}

export interface LessonItem {
  id: string;
  courseId: CourseId;
  unitId: string;
  order: number;
  level: CefrLevel;
  title: string;
  summary: string;
  estimatedMinutes: number;
  xpReward: number;
  phrases: LessonPhrase[];
  meaningQuiz: MeaningQuizItem[];
  /** Only heard: neither the sentence nor its reading is on screen before the answer. */
  listenQuiz: MeaningQuizItem[];
  orderQuiz: OrderQuizItem[];
}

export interface CurriculumUnit {
  id: string;
  order: number;
  level: CefrLevel;
  title: string;
  description: string;
  lessons: LessonItem[];
}

export interface SavedPhrase {
  id: string;
  text: string;
  sourceLang: PhraseLang;
  reading?: string;
  context?: string;
  origin?: 'dugonginaja' | 'english-app';
  videoId?: string;
  lineIndex?: number;
  savedAt: string;
}

export interface MistakeItem {
  id: string;
  kind: 'meaning' | 'order';
  lessonId: string;
  lessonTitle: string;
  prompt: string;
  expectedAnswer: string;
  options?: string[];
  correctIndex?: number;
  explanation?: string;
  createdAt: string;
}

export type DailyQuestId = 'xp-40' | 'score-90' | 'row-5';
export type ChestTier = 'perunggu' | 'perak' | 'emas';

export interface DailyQuestState {
  date: string;
  xpEarned: number;
  lessonsCompleted: number;
  sentencesPracticed: number;
  /** Best lesson score today, in percent. */
  bestScore: number;
  /** Right answers in a row: now, and the longest today. */
  row: number;
  bestRow: number;
  claimedQuestIds: DailyQuestId[];
}

export interface DailyQuestDef {
  id: DailyQuestId;
  title: string;
  chest: ChestTier;
  target: number;
  current: number;
  rewardXp: number;
  rewardGems: number;
  claimed: boolean;
  completed: boolean;
}

/** Belongs to one language. Stored under its own key, so languages never overwrite each other. */
export interface UserCourseProgress {
  xp: number;
  completedLessonIds: string[];
  claimedChestUnitIds: string[];
  lessonScores: Record<string, number>;
  savedPhrases: SavedPhrase[];
  mistakes: MistakeItem[];
}

/** Belongs to the person, whichever language they study. */
export type DailyLessons = 1 | 2 | 3 | 4;

export interface LearnerProfile {
  gems: number;
  streakDays: number;
  streakFreezes: number;
  lastStudyDate: string | null;
  /** The last two weeks, day by day. */
  dayMarks: Record<string, DayMark>;
  daily: DailyQuestState;
  monthlyBadges: Record<string, number>;
  unlockedPackIds: string[];
  profileName: string;
  /** Lessons a day; drives the first daily mission. */
  dailyLessons: DailyLessons;
  league: LeagueState;
  commitment: CommitmentState;
}

/** What the screens read: the person plus the language being studied right now. */
export interface LearnerProgress extends LearnerProfile, UserCourseProgress {
  courseId: CourseId;
}

