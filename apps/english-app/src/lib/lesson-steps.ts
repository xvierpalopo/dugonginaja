import type { SongLessonRef } from '@dugongin/bridge';
import type { SongWord } from '@/data/song-lessons';
import type { GapQuizItem, LessonItem, LessonPhrase, MeaningQuizItem, OrderQuizItem } from './types';

/**
 * One screen of a lesson. `retry` marks a question that comes back because it went wrong, `wordId` the word of
 * a song it asks for, and `hideReading` a review, where the reading only shows when somebody asks for it.
 */
export type LessonStep = { id: string; retry?: boolean; wordId?: string; hideReading?: boolean } & (
  | { kind: 'intro'; phrase: LessonPhrase }
  | { kind: 'meaning'; quiz: MeaningQuizItem; phrase: LessonPhrase | null }
  /** The meaning of a sentence that is only heard. */
  | { kind: 'listen'; quiz: MeaningQuizItem; phrase: LessonPhrase }
  | { kind: 'order'; quiz: OrderQuizItem }
  | { kind: 'speak'; phrase: LessonPhrase }
  /** Lessons from a song: meet a word, catch the words in the song, put a word back into its sentence. */
  | { kind: 'word'; word: SongWord }
  | { kind: 'catch'; ref: SongLessonRef; words: readonly SongWord[] }
  | { kind: 'gap'; quiz: GapQuizItem; phrase: LessonPhrase }
);

/** Listen, pick the meaning, also by ear alone, build the sentence. Speaking is added once the device proves it can listen. */
export function buildSteps(lesson: LessonItem): LessonStep[] {
  const phraseOf = (text: string) => lesson.phrases.find((phrase) => phrase.text === text);
  return [
    ...lesson.phrases.map((phrase): LessonStep => ({ id: `intro-${phrase.id}`, kind: 'intro', phrase })),
    ...lesson.meaningQuiz.map(
      (quiz): LessonStep => ({
        id: quiz.id,
        kind: 'meaning',
        quiz,
        phrase: phraseOf(quiz.prompt) ?? null,
      })
    ),
    ...lesson.listenQuiz.map((quiz): LessonStep => ({ id: quiz.id, kind: 'listen', quiz, phrase: phraseOf(quiz.prompt)! })),
    ...lesson.orderQuiz.map((quiz): LessonStep => ({ id: quiz.id, kind: 'order', quiz })),
  ];
}

export function speakStep(lesson: LessonItem): LessonStep {
  return { id: `speak-${lesson.id}`, kind: 'speak', phrase: lesson.phrases[0] };
}

const QUIZ_KINDS: ReadonlySet<LessonStep['kind']> = new Set(['meaning', 'listen', 'order', 'gap'] as const);
export const isQuiz = (step: LessonStep): boolean => QUIZ_KINDS.has(step.kind);

export interface LessonRun {
  /** What is still to come; the first one is on screen. Empty: the lesson is finished. */
  queue: LessonStep[];
  total: number;
  /** Quiz questions, and how many of them were right the first time. */
  quizzes: number;
  firstTry: number;
  /** Quiz questions answered right in the end; what a song pays for. */
  solved: number;
}

export function startRun(steps: LessonStep[]): LessonRun {
  return { queue: steps, total: steps.length, quizzes: steps.filter(isQuiz).length, firstTry: 0, solved: 0 };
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
    solved: run.solved + (isQuiz(step) && result === 'done' ? 1 : 0),
  };
}

/** “Lewati” on an introduction jumps straight to the questions. */
export function skipIntros(run: LessonRun): LessonRun {
  return { ...run, queue: run.queue.filter((step) => step.kind !== 'intro' && step.kind !== 'word') };
}

/** Questions this learner cannot answer here leave the lesson, and the bar moves on with them. */
function drop(run: LessonRun, kind: LessonStep['kind']): LessonRun {
  const gone = run.queue.filter((step) => step.kind === kind);
  if (gone.length === 0) return run;
  return {
    ...run,
    queue: run.queue.filter((step) => step.kind !== kind),
    total: run.total - gone.length,
    quizzes: run.quizzes - gone.filter((step) => isQuiz(step) && !step.retry).length,
  };
}
/** “Tidak bisa berbicara sekarang”. */
export const dropSpeaking = (run: LessonRun): LessonRun => drop(run, 'speak');
/** No voice for this language on the device, or listening is switched off. */
export const dropListening = (run: LessonRun): LessonRun => drop(run, 'listen');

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
  const { queue, total, quizzes, firstTry, solved } = run;
  return JSON.stringify({ lessonId, queue: queue.map(({ id, retry }) => (retry ? [id, 1] : [id])), total, quizzes, firstTry, solved, inARow, bestRow });
}

/** Null for another lesson, a finished one, or anything that no longer fits the questions. */
export function unpackLesson(raw: string | null, lesson: LessonItem, ownSteps: readonly LessonStep[] = buildSteps(lesson)): LessonSnapshot | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as { lessonId?: unknown; queue?: unknown; total?: unknown; quizzes?: unknown; firstTry?: unknown; solved?: unknown; inARow?: unknown; bestRow?: unknown };
    if (saved.lessonId !== lesson.id || !Array.isArray(saved.queue) || saved.queue.length === 0) return null;
    const steps = new Map([...ownSteps, speakStep(lesson)].map((step) => [step.id, step]));
    const queue = (saved.queue as unknown[]).map((item) => {
      const [id, retry] = Array.isArray(item) ? item : [];
      const step = steps.get(id);
      return step && (retry ? { ...step, retry: true } : step);
    });
    const [total, quizzes, firstTry, solved, inARow, bestRow] = [saved.total, saved.quizzes, saved.firstTry, saved.solved ?? 0, saved.inARow, saved.bestRow].map((v) =>
      typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : NaN
    );
    if (queue.some((step) => !step) || [total, quizzes, firstTry, solved, inARow, bestRow].some(Number.isNaN)) return null;
    if (queue.length > total || firstTry > quizzes || inARow > bestRow) return null;
    return { run: { queue: queue as LessonStep[], total, quizzes, firstTry, solved }, inARow, bestRow };
  } catch {
    return null;
  }
}
