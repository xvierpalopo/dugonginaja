'use client';

import type { Verdict } from '@/components/lesson/LessonFooter';
import type { CourseMeta, GapQuizItem } from '@/lib/types';

/** What the sentence means, and the sentence with a hole in it. The hole keeps its size when the word drops in. */
export function GapPrompt({ quiz, course, picked, verdict }: { quiz: GapQuizItem; course: CourseMeta; picked: number | null; verdict: Verdict }) {
  const word = verdict ? quiz.answer : picked === null ? '' : quiz.options[picked];
  return (
    <>
      <p lang={course.id} dir={course.dir} data-testid="gap-sentence" className="text-[20px] leading-9 font-bold text-[var(--ink)] sm:text-[22px]">
        {quiz.before}
        <span
          data-testid="gap"
          className={`inline-flex h-8 min-w-20 items-center justify-center border-b-[3px] px-1.5 align-bottom ${
            verdict === 'correct' ? 'border-[var(--success)] text-[var(--success)]' : verdict === 'wrong' ? 'border-[var(--danger)] text-[var(--danger)]' : 'border-[var(--accent)] text-[var(--accent)]'
          }`}
        >
          {word}
        </span>
        {quiz.after}
      </p>
      <p className="mt-1 text-[15px] leading-snug text-[var(--ink-muted)]">{quiz.prompt}</p>
    </>
  );
}
