import { t, type UiLocale } from '@/lib/i18n';
import type { CourseId, CourseMeta, LearningAccent, PhraseLang } from '@/lib/types';

const LEARN = {
  dir: 'ltr',
  tokenJoiner: ' ',
} as const;

/** Every language in the switcher, in display order. */
export const COURSES: readonly CourseMeta[] = [
  { ...LEARN, id: 'en', nativeName: 'English', tier: 'main', speechLocale: 'en-US', karaokeQuery: 'Adele' },
  { ...LEARN, id: 'ko', nativeName: '한국어', tier: 'main', speechLocale: 'ko-KR', karaokeQuery: 'IU' },
  { ...LEARN, id: 'ja', nativeName: '日本語', tier: 'main', speechLocale: 'ja-JP', tokenJoiner: '', karaokeQuery: 'YOASOBI' },
  { ...LEARN, id: 'id', nativeName: 'Bahasa Indonesia', tier: 'main', speechLocale: 'id-ID' },
  { ...LEARN, id: 'fr', nativeName: 'Français', tier: 'more', speechLocale: 'fr-FR', karaokeQuery: 'Stromae' },
  { ...LEARN, id: 'es', nativeName: 'Español', tier: 'more', speechLocale: 'es-ES', karaokeQuery: 'Shakira' },
  { ...LEARN, id: 'de', nativeName: 'Deutsch', tier: 'more', speechLocale: 'de-DE', karaokeQuery: 'Nena' },
  { ...LEARN, id: 'zh', nativeName: '中文', tier: 'more', speechLocale: 'zh-CN', tokenJoiner: '', karaokeQuery: 'Teresa Teng' },
  { ...LEARN, id: 'it', nativeName: 'Italiano', tier: 'more', speechLocale: 'it-IT', karaokeQuery: 'Laura Pausini' },
  { ...LEARN, id: 'ar', nativeName: 'العربية', tier: 'more', speechLocale: 'ar-SA', dir: 'rtl' },
  { ...LEARN, id: 'ru', nativeName: 'Русский', tier: 'more', speechLocale: 'ru-RU' },
  { ...LEARN, id: 'th', nativeName: 'ภาษาไทย', tier: 'more', speechLocale: 'th-TH', tokenJoiner: '', karaokeQuery: 'Bodyslam' },
  { ...LEARN, id: 'pt', nativeName: 'Português', tier: 'more', speechLocale: 'pt-BR' },
  { ...LEARN, id: 'nl', nativeName: 'Nederlands', tier: 'more', speechLocale: 'nl-NL' },
  { ...LEARN, id: 'vi', nativeName: 'Tiếng Việt', tier: 'more', speechLocale: 'vi-VN' },
  { ...LEARN, id: 'tl', nativeName: 'Tagalog', tier: 'more', speechLocale: 'fil-PH', karaokeQuery: 'Ben&Ben' },
];

export const DEFAULT_COURSE_ID: CourseId = 'en';

/** Nobody needs a course in the language the app already speaks to them. */
export const isCourseOpen = (id: CourseId, locale: UiLocale): boolean => id !== locale;
export const coursesFor = (locale: UiLocale): readonly CourseMeta[] => COURSES.filter(({ id }) => isCourseOpen(id, locale));
/** The course to show when the wanted one is closed: English, or Korean for an app in English. */
export const openCourse = (id: CourseId, locale: UiLocale): CourseId => (isCourseOpen(id, locale) ? id : coursesFor(locale)[0].id);

/** The language in the words of the app: “Korea”, “Korean”, “韓国語”. */
export const courseName = (id: CourseId): string => t(`lang.${id}`);

const BY_ID = new Map(COURSES.map((course) => [course.id, course]));

export function isCourseId(value: unknown): value is CourseId {
  return typeof value === 'string' && BY_ID.has(value as CourseId);
}

export function getCourse(id: CourseId): CourseMeta {
  return BY_ID.get(id) ?? COURSES[0];
}

export function isPhraseLang(value: unknown): value is PhraseLang {
  return value === 'en-us' || value === 'en-gb' || (value !== 'en' && isCourseId(value));
}

export function phraseLangFor(courseId: CourseId, accent: LearningAccent): PhraseLang {
  return courseId === 'en' ? accent : courseId;
}

/** The course a phrase belongs to: both English accents share one. */
export function courseIdOf(lang: PhraseLang): CourseId {
  return lang === 'en-us' || lang === 'en-gb' ? 'en' : lang;
}

export function speechLocaleFor(lang: PhraseLang): string {
  if (lang === 'en-us') return 'en-US';
  if (lang === 'en-gb') return 'en-GB';
  return getCourse(lang).speechLocale;
}
