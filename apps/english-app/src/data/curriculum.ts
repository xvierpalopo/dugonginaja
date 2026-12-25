import { uiLocale } from '@/lib/i18n';
import type { CourseId, CurriculumUnit, LearningAccent, LessonItem, LessonPhrase, MistakeItem } from '@/lib/types';
import { buildCourse, type UnitSeed } from './courses/build';
import { EN_UNITS } from './courses/en';
import { ID_UNITS } from './courses/id';
import { JA_UNITS } from './courses/ja';
import { KO_UNITS } from './courses/ko';
import { MORE_UNITS } from './courses/more';
import { COURSES } from './courses/registry';
import { songSoundOf } from './song-lessons';

export const SEEDS: Readonly<Record<CourseId, readonly UnitSeed[]>> = { ...MORE_UNITS, en: EN_UNITS, ko: KO_UNITS, ja: JA_UNITS, id: ID_UNITS };

/** Built when somebody opens a course, once per language of the app. */
const built = new Map<string, { units: CurriculumUnit[]; lessons: LessonItem[] }>();
function courseOf(courseId: CourseId) {
  const key = `${uiLocale()}:${courseId}`;
  let course = built.get(key);
  if (!course) {
    const units = buildCourse(courseId, SEEDS[courseId]);
    course = { units, lessons: units.flatMap((unit) => unit.lessons) };
    built.set(key, course);
  }
  return course;
}

export const getUnits = (courseId: CourseId): CurriculumUnit[] => courseOf(courseId).units;
export const getLessons = (courseId: CourseId): LessonItem[] => courseOf(courseId).lessons;
export const countLessons = (courseId: CourseId): number => SEEDS[courseId].reduce((sum, unit) => sum + unit.lessons.length, 0);
/** Finished lessons of the path; lessons from songs do not count towards it. */
export const countDone = (courseId: CourseId, doneIds: readonly string[]): number => getLessons(courseId).filter(({ id }) => doneIds.includes(id)).length;
export const getAllLessons = (): LessonItem[] => COURSES.flatMap(({ id }) => getLessons(id));

export function getLessonById(lessonId: string): {
  unit: CurriculumUnit;
  lesson: LessonItem;
  nextLesson: LessonItem | null;
} | null {
  for (const { id } of COURSES) {
    const { units, lessons } = courseOf(id);
    const index = lessons.findIndex((item) => item.id === lessonId);
    if (index < 0) continue;
    const lesson = lessons[index];
    return { unit: units.find((unit) => unit.id === lesson.unitId)!, lesson, nextLesson: lessons[index + 1] ?? null };
  }
  return null;
}

/**
 * Where the path goes on: after the furthest finished lesson. New lessons that a later version put in front of it
 * stay open to visit, but nobody is sent back to the start.
 */
export function currentLesson(lessons: readonly LessonItem[], done: ReadonlySet<string>): LessonItem | undefined {
  const furthest = lessons.findLastIndex((lesson) => done.has(lesson.id));
  return lessons.slice(furthest + 1).find((lesson) => !done.has(lesson.id)) ?? lessons.find((lesson) => !done.has(lesson.id));
}

/** Everything up to the current lesson is open, also what was skipped or was added later in front of it. */
export function isLessonOpen(lessons: readonly LessonItem[], done: ReadonlySet<string>, lesson: LessonItem): boolean {
  const current = currentLesson(lessons, done);
  return !current || done.has(lesson.id) || lessons.indexOf(lesson) <= lessons.indexOf(current) || lessons.indexOf(lesson) < lessons.findLastIndex(({ id }) => done.has(id));
}

/** A stored mistake was written in the app language of that day; this is the same question in today's. */
export function localizeMistake(mistake: MistakeItem): MistakeItem {
  const lesson = getLessonById(mistake.lessonId)?.lesson;
  if (!lesson) return mistake;
  const lessonTitle = lesson.title;
  if (mistake.kind === 'order') {
    const quiz = lesson.orderQuiz.find((q) => q.correctTokens.join(' ') === mistake.expectedAnswer);
    return quiz ? { ...mistake, lessonTitle, prompt: quiz.prompt, explanation: quiz.hint } : { ...mistake, lessonTitle };
  }
  const quiz = [...lesson.meaningQuiz, ...lesson.listenQuiz].find((q) => q.prompt === mistake.prompt);
  return quiz
    ? { ...mistake, lessonTitle, options: quiz.options, correctIndex: quiz.correctIndex, expectedAnswer: quiz.options[quiz.correctIndex], explanation: quiz.explanation }
    : { ...mistake, lessonTitle };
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

/** How a lesson sentence sounds, for the mascot's mouth. */
export function soundOf(courseId: CourseId, text: string): { reading?: string; words?: string[] } {
  const phrase = getLessons(courseId).flatMap((lesson) => lesson.phrases).find((p) => p.text === text) ?? songSoundOf(courseId, text);
  return phrase ? { reading: phrase.sound, words: wordsOf(phrase) } : {};
}
