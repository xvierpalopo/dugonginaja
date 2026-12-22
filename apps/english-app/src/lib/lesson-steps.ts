import type { LessonItem, LessonPhrase, MeaningQuizItem, OrderQuizItem } from './types';

/** One screen of a lesson. `retry` marks a question that comes back because it went wrong. */
export type LessonStep = { id: string; retry?: boolean } & (
  | { kind: 'intro'; phrase: LessonPhrase }
  | { kind: 'meaning'; quiz: MeaningQuizItem; phrase: LessonPhrase | null }
  | { kind: 'order'; quiz: OrderQuizItem }
  | { kind: 'speak'; phrase: LessonPhrase }
);

/** Listen, pick the meaning, build the sentence. Speaking is added once the device proves it can listen. */
export function buildSteps(lesson: LessonItem): LessonStep[] {
  return [
    ...lesson.phrases.map((phrase): LessonStep => ({ id: `intro-${phrase.id}`, kind: 'intro', phrase })),
    ...lesson.meaningQuiz.map(
      (quiz): LessonStep => ({
        id: quiz.id,
        kind: 'meaning',
        quiz,
        phrase: lesson.phrases.find((phrase) => phrase.text === quiz.prompt) ?? null,
      })
    ),
    ...lesson.orderQuiz.map((quiz): LessonStep => ({ id: quiz.id, kind: 'order', quiz })),
  ];
}

export function speakStep(lesson: LessonItem): LessonStep {
  return { id: `speak-${lesson.id}`, kind: 'speak', phrase: lesson.phrases[0] };
}

export const isQuiz = (step: LessonStep): boolean => step.kind === 'meaning' || step.kind === 'order';

export interface LessonRun {
  /** What is still to come; the first one is on screen. Empty: the lesson is finished. */
  queue: LessonStep[];
  total: number;
  /** Quiz questions, and how many of them were right the first time. */
  quizzes: number;
  firstTry: number;
}

export function startRun(steps: LessonStep[]): LessonRun {
  return { queue: steps, total: steps.length, quizzes: steps.filter(isQuiz).length, firstTry: 0 };
}

/**
 * Moves on. A wrong answer, or a question skipped the first time, comes back at the end;
 * skipping it again lets it go, so nobody gets stuck.
 */
export function advance(run: LessonRun, result: 'done' | 'wrong' | 'skipped'): LessonRun {
  const [step, ...rest] = run.queue;
  if (!step) return run;
  const again = isQuiz(step) && (result === 'wrong' || (result === 'skipped' && !step.retry));
  return {
    ...run,
    queue: again ? [...rest, { ...step, retry: true }] : rest,
    firstTry: run.firstTry + (isQuiz(step) && result === 'done' && !step.retry ? 1 : 0),
  };
}

/** “Lewati” on an introduction jumps straight to the questions. */
export function skipIntros(run: LessonRun): LessonRun {
  return { ...run, queue: run.queue.filter((step) => step.kind !== 'intro') };
}

/** “Tidak bisa berbicara sekarang”: the speaking question leaves the lesson, and the bar moves on with it. */
export function dropSpeaking(run: LessonRun): LessonRun {
  const queue = run.queue.filter((step) => step.kind !== 'speak');
  return queue.length === run.queue.length ? run : { ...run, queue, total: run.total - (run.queue.length - queue.length) };
}

export const progressOf = (run: LessonRun): number =>
  run.total === 0 ? 0 : (run.total - run.queue.length) / run.total;

export const accuracyOf = (run: LessonRun): number =>
  run.quizzes === 0 ? 100 : Math.round((run.firstTry / run.quizzes) * 100);

/* ---------- A lesson that survives a reload ---------- */

export interface LessonSnapshot {
  run: LessonRun;
  inARow: number;
  bestRow: number;
}
/** One lesson per tab: a reload goes on where it was, a new tab starts fresh. */
export const LESSON_STORAGE_KEY = 'belajar-pelajaran-berjalan-v1';

export function packLesson(lessonId: string, { run, inARow, bestRow }: LessonSnapshot): string {
  const { queue, total, quizzes, firstTry } = run;
  return JSON.stringify({ lessonId, queue: queue.map(({ id, retry }) => (retry ? [id, 1] : [id])), total, quizzes, firstTry, inARow, bestRow });
}

/** Null for another lesson, a finished one, or anything that no longer fits the questions. */
export function unpackLesson(raw: string | null, lesson: LessonItem): LessonSnapshot | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as { lessonId?: unknown; queue?: unknown; total?: unknown; quizzes?: unknown; firstTry?: unknown; inARow?: unknown; bestRow?: unknown };
    if (saved.lessonId !== lesson.id || !Array.isArray(saved.queue) || saved.queue.length === 0) return null;
    const steps = new Map([...buildSteps(lesson), speakStep(lesson)].map((step) => [step.id, step]));
    const queue = (saved.queue as unknown[]).map((item) => {
      const [id, retry] = Array.isArray(item) ? item : [];
      const step = steps.get(id);
      return step && (retry ? { ...step, retry: true } : step);
    });
    const [total, quizzes, firstTry, inARow, bestRow] = [saved.total, saved.quizzes, saved.firstTry, saved.inARow, saved.bestRow].map((v) =>
      typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : NaN
    );
    if (queue.some((step) => !step) || [total, quizzes, firstTry, inARow, bestRow].some(Number.isNaN)) return null;
    if (queue.length > total || firstTry > quizzes || inARow > bestRow) return null;
    return { run: { queue: queue as LessonStep[], total, quizzes, firstTry }, inARow, bestRow };
  } catch {
    return null;
  }
}
