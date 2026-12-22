import type { CourseId, CurriculumUnit, LearningAccent, LessonItem, LessonPhrase } from '@/lib/types';
import { buildCourse } from './courses/build';
import { EN_UNITS } from './courses/en';
import { ID_UNITS } from './courses/id';
import { JA_UNITS } from './courses/ja';
import { KO_UNITS } from './courses/ko';
import { MORE_UNITS } from './courses/more';
import { COURSES } from './courses/registry';

const SEEDS = { ...MORE_UNITS, ko: KO_UNITS, ja: JA_UNITS, id: ID_UNITS };

const UNITS = Object.fromEntries(
  COURSES.map(({ id }) => [id, id === 'en' ? EN_UNITS : buildCourse(id, SEEDS[id])])
) as Record<CourseId, CurriculumUnit[]>;

const LESSONS = Object.fromEntries(
  COURSES.map(({ id }) => [id, UNITS[id].flatMap((unit) => unit.lessons)])
) as Record<CourseId, LessonItem[]>;

export function getUnits(courseId: CourseId): CurriculumUnit[] {
  return UNITS[courseId];
}

export function getLessons(courseId: CourseId): LessonItem[] {
  return LESSONS[courseId];
}

export const ALL_LESSONS: LessonItem[] = COURSES.flatMap(({ id }) => LESSONS[id]);

export function getLessonById(lessonId: string): {
  unit: CurriculumUnit;
  lesson: LessonItem;
  nextLesson: LessonItem | null;
} | null {
  const lesson = ALL_LESSONS.find((item) => item.id === lessonId);
  const unit = lesson && UNITS[lesson.courseId].find((item) => item.id === lesson.unitId);
  if (!lesson || !unit) return null;
  const siblings = LESSONS[lesson.courseId];
  return { unit, lesson, nextLesson: siblings[siblings.indexOf(lesson) + 1] ?? null };
}

/** Reading and sound tip for the chosen accent. Only English has two of them. */
export function phraseForAccent(
  phrase: LessonPhrase,
  accent: LearningAccent
): { reading: string; tip?: string } {
  const uk = accent === 'en-gb';
  return {
    reading: (uk && phrase.readingUk) || phrase.reading,
    tip: (uk && phrase.tipUk) || phrase.tip,
  };
}

/** Words to show and tap one by one. French puts a space before “?”, which stays with its word. */
export function wordsOf(phrase: Pick<LessonPhrase, 'text' | 'words'>): string[] {
  if (phrase.words) return phrase.words;
  const words: string[] = [];
  for (const part of phrase.text.split(/\s+/)) {
    if (words.length > 0 && !/[\p{L}\p{N}]/u.test(part)) words[words.length - 1] += `\u00a0${part}`;
    else words.push(part);
  }
  return words;
}

/** How a lesson sentence sounds, for the mascot's mouth. In Indonesian the reading is another wording. */
export function soundOf(courseId: CourseId, text: string): { reading?: string; words?: string[] } {
  const phrase = courseId === 'id' ? undefined : getLessons(courseId).flatMap((lesson) => lesson.phrases).find((p) => p.text === text);
  return phrase ? { reading: phrase.reading, words: wordsOf(phrase) } : {};
}
