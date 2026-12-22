import { t, tr } from './i18n';
import type { CourseId } from './types';

/** One small thing to read while a page loads, in the language being learned. */
export const LINES: Record<CourseId, string> = {
  en: 'Sebentar, ya. “Almost there!”',
  ko: 'Sebentar, ya. Orang Korea bilang “jamkkanmanyo”.',
  ja: 'Sebentar, ya. Orang Jepang bilang “chotto matte”.',
  id: 'Sebentar, ya. Santainya, “bentar”.',
  fr: 'Sebentar, ya. Orang Prancis bilang “un moment”.',
  es: 'Sebentar, ya. Orang Spanyol bilang “un momento”.',
  de: 'Sebentar, ya. Orang Jerman bilang “Moment, bitte”.',
  zh: 'Sebentar, ya. Orang Tiongkok bilang “deng yisya”.',
  it: 'Sebentar, ya. Orang Italia bilang “un attimo”.',
  ar: 'Sebentar, ya. Orang Arab bilang “lahzah”.',
  ru: 'Sebentar, ya. Orang Rusia bilang “minutku”.',
  th: 'Sebentar, ya. Orang Thailand bilang “ro sak kru”.',
  pt: 'Sebentar, ya. Orang Brasil bilang “um momento”.',
  nl: 'Sebentar, ya. Orang Belanda bilang “een momentje”.',
  vi: 'Sebentar, ya. Orang Vietnam bilang “ce mot cut”.',
  tl: 'Sebentar, ya. Orang Filipina bilang “sandali lang”.',
};

export function loadingLine(courseId: CourseId | null): string {
  return courseId ? tr(LINES[courseId]) : t('common.moment');
}
