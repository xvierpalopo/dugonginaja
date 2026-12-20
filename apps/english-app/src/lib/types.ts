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

export interface LearnerProgress {
  xp: number;
  streakDays: number;
  lastStudyDate: string | null;
  completedLessonIds: string[];
  lessonScores: Record<string, number>;
  savedPhrases: SavedPhrase[];
}

export interface LearnerPreferences {
  accent: LearningAccent;
  mascotId: MascotId;
  theme: ThemeMode;
}
