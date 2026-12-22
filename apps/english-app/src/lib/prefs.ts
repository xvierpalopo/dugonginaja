import { MASCOT_IDS, type MascotId } from '@dugongin/mascot/types';
import { DEFAULT_COURSE_ID, isCourseId, openCourse } from '@/data/courses/registry';
import { DEFAULT_UI_LOCALE, isUiLocale, type UiLocale } from './i18n';
import type { SoundLevel } from './sound-engine';
import type { CourseId, LearningAccent } from './types';

/** How somebody likes to study. Stored on the device, and part of the backup file. */
export interface LearnerPreferences {
  accent: LearningAccent;
  mascotId: MascotId;
  courseId: CourseId;
  /** The language of buttons, meanings and tips. */
  uiLocale: UiLocale;
  /** Has chosen both languages. */
  onboarded: boolean;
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
  uiLocale: DEFAULT_UI_LOCALE,
  onboarded: false,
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
  const uiLocale = isUiLocale(p.uiLocale) ? p.uiLocale : DEFAULT_UI_LOCALE;
  return {
    accent: p.accent === 'en-gb' ? 'en-gb' : 'en-us',
    mascotId: MASCOT_IDS.find((id) => id === p.mascotId) ?? DEFAULT_PREFS.mascotId,
    courseId: openCourse(isCourseId(p.courseId) ? p.courseId : DEFAULT_COURSE_ID, uiLocale),
    uiLocale,
    // Saved before there was a welcome screen: an old friend, in Indonesian.
    onboarded: flag('onboarded', Boolean(raw) && typeof raw === 'object'),
    listening: flag('listening', !muted),
    speaking: flag('speaking', true),
    showReading: flag('showReading', true),
    showMeaning: flag('showMeaning', true),
    soundLevel: p.soundLevel === 'off' || p.soundLevel === 'soft' || p.soundLevel === 'normal' ? p.soundLevel : muted ? 'off' : 'normal',
    victorySong: flag('victorySong', true),
    slowVoice: flag('slowVoice', false),
  };
}
