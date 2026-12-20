import type { BridgeSourceLang } from '@dugongin/bridge';
import type { MascotId } from '@dugongin/mascot';

export type LearningAccent = BridgeSourceLang;
export type ThemeMode = 'light' | 'dark';
export type CefrLevel = 'A1' | 'A2';

export interface LessonPhrase {
  id: string;
  english: string;
  indonesian: string;
  usNote: string;
  ukNote: string;
  exampleReply?: string;
}

export interface MeaningQuizItem {
  id: string;
  promptEnglish: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface OrderQuizItem {
  id: string;
  promptIndonesian: string;
  correctTokens: string[];
  distractorTokens?: string[];
  hint: string;
}

export interface LessonItem {
  id: string;
  unitId: string;
  order: number;
  level: CefrLevel;
  title: string;
  summary: string;
  estimatedMinutes: number;
  xpReward: number;
  phrases: LessonPhrase[];
  meaningQuiz: MeaningQuizItem[];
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
  sourceLang: LearningAccent;
  reading?: string;
  ipa?: string;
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

export type DailyQuestId = 'xp-40' | 'lesson-1' | 'practice-3';

export interface DailyQuestState {
  date: string;
  xpEarned: number;
  lessonsCompleted: number;
  sentencesPracticed: number;
  claimedQuestIds: DailyQuestId[];
}

export interface DailyQuestDef {
  id: DailyQuestId;
  title: string;
  target: number;
  current: number;
  rewardXp: number;
  rewardGems: number;
  claimed: boolean;
  completed: boolean;
}

export interface LearnerProgress {
  xp: number;
  gems: number;
  hearts: number;
  streakDays: number;
  streakFreezes: number;
  lastStudyDate: string | null;
  completedLessonIds: string[];
  claimedChestUnitIds: string[];
  lessonScores: Record<string, number>;
  savedPhrases: SavedPhrase[];
  mistakes: MistakeItem[];
  daily: DailyQuestState;
  monthlyBadges: Record<string, number>;
  unlockedPackIds: string[];
  profileName: string;
}

export interface LearnerPreferences {
  accent: LearningAccent;
  mascotId: MascotId;
  theme: ThemeMode;
}
