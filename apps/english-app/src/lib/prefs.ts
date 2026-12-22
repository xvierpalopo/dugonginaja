import { MASCOT_IDS, type MascotId } from '@dugongin/mascot/types';
import { DEFAULT_COURSE_ID, isCourseId } from '@/data/courses/registry';
import type { SoundLevel } from './sound-engine';
import type { CourseId, LearningAccent } from './types';

/** How somebody likes to study. Stored on the device, and part of the backup file. */
export interface LearnerPreferences {
  accent: LearningAccent;
  mascotId: MascotId;
  courseId: CourseId;
  /** New sentences are read aloud. */
  listening: boolean;
  /** Lessons end with a sentence to say. */
  speaking: boolean;
  showReading: boolean;
  showMeaning: boolean;
  soundLevel: SoundLevel;
  victorySong: boolean;
  slowVoice: boolean;
}

export const DEFAULT_PREFS: LearnerPreferences = {
  accent: 'en-us',
  mascotId: 'vanvan',
  courseId: DEFAULT_COURSE_ID,
  listening: true,
  speaking: true,
  showReading: true,
  showMeaning: true,
  soundLevel: 'normal',
  victorySong: true,
  slowVoice: false,
};

export function sanitizePrefs(raw: unknown): LearnerPreferences {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  // One switch used to cover the voice and the effects.
  const muted = p.sound === false;
  const flag = (key: keyof LearnerPreferences, fallback: boolean) => (typeof p[key] === 'boolean' ? (p[key] as boolean) : fallback);
  return {
    accent: p.accent === 'en-gb' ? 'en-gb' : 'en-us',
    mascotId: MASCOT_IDS.find((id) => id === p.mascotId) ?? DEFAULT_PREFS.mascotId,
    courseId: isCourseId(p.courseId) ? p.courseId : DEFAULT_COURSE_ID,
    listening: flag('listening', !muted),
    speaking: flag('speaking', true),
    showReading: flag('showReading', true),
    showMeaning: flag('showMeaning', true),
    soundLevel: p.soundLevel === 'off' || p.soundLevel === 'soft' || p.soundLevel === 'normal' ? p.soundLevel : muted ? 'off' : 'normal',
    victorySong: flag('victorySong', true),
    slowVoice: flag('slowVoice', false),
  };
}
