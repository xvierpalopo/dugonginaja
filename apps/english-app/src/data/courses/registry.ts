import type { CourseId, CourseMeta, LearningAccent, PhraseLang } from '@/lib/types';

const LEARN = {
  dir: 'ltr',
  tokenJoiner: ' ',
  readingLabel: 'Cara baca',
  meaningPrompt: 'Apa artinya?',
  orderPrompt: 'Susun kalimatnya',
} as const;

/** Every language in the switcher, in display order. */
export const COURSES: readonly CourseMeta[] = [
  { ...LEARN, id: 'en', name: 'Inggris', nativeName: 'English', tier: 'main', speechLocale: 'en-US', karaokeQuery: 'Adele' },
  { ...LEARN, id: 'ko', name: 'Korea', nativeName: '한국어', tier: 'main', speechLocale: 'ko-KR', karaokeQuery: 'IU' },
  { ...LEARN, id: 'ja', name: 'Jepang', nativeName: '日本語', tier: 'main', speechLocale: 'ja-JP', tokenJoiner: '', karaokeQuery: 'YOASOBI' },
  {
    ...LEARN,
    id: 'id',
    name: 'Indonesia',
    nativeName: 'Baku dan santai',
    tier: 'main',
    speechLocale: 'id-ID',
    readingLabel: 'Versi santai',
    meaningPrompt: 'Mana versi santainya?',
    orderPrompt: 'Susun versi bakunya',
  },
  { ...LEARN, id: 'fr', name: 'Prancis', nativeName: 'Français', tier: 'more', speechLocale: 'fr-FR', karaokeQuery: 'Stromae' },
  { ...LEARN, id: 'es', name: 'Spanyol', nativeName: 'Español', tier: 'more', speechLocale: 'es-ES', karaokeQuery: 'Shakira' },
  { ...LEARN, id: 'de', name: 'Jerman', nativeName: 'Deutsch', tier: 'more', speechLocale: 'de-DE', karaokeQuery: 'Nena' },
  { ...LEARN, id: 'zh', name: 'Mandarin', nativeName: '中文', tier: 'more', speechLocale: 'zh-CN', tokenJoiner: '', karaokeQuery: 'Teresa Teng' },
  { ...LEARN, id: 'it', name: 'Italia', nativeName: 'Italiano', tier: 'more', speechLocale: 'it-IT', karaokeQuery: 'Laura Pausini' },
  { ...LEARN, id: 'ar', name: 'Arab', nativeName: 'العربية', tier: 'more', speechLocale: 'ar-SA', dir: 'rtl' },
  { ...LEARN, id: 'ru', name: 'Rusia', nativeName: 'Русский', tier: 'more', speechLocale: 'ru-RU' },
  { ...LEARN, id: 'th', name: 'Thailand', nativeName: 'ภาษาไทย', tier: 'more', speechLocale: 'th-TH', tokenJoiner: '', karaokeQuery: 'Bodyslam' },
  { ...LEARN, id: 'pt', name: 'Portugis', nativeName: 'Português', tier: 'more', speechLocale: 'pt-BR' },
  { ...LEARN, id: 'nl', name: 'Belanda', nativeName: 'Nederlands', tier: 'more', speechLocale: 'nl-NL' },
  { ...LEARN, id: 'vi', name: 'Vietnam', nativeName: 'Tiếng Việt', tier: 'more', speechLocale: 'vi-VN' },
  { ...LEARN, id: 'tl', name: 'Filipina', nativeName: 'Tagalog', tier: 'more', speechLocale: 'fil-PH', karaokeQuery: 'Ben&Ben' },
];

export const DEFAULT_COURSE_ID: CourseId = 'en';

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
