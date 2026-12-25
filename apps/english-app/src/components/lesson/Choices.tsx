'use client';

import type { Verdict } from '@/components/lesson/LessonFooter';

/** The answers of a multiple-choice question, one under the other. */
export function Choices({
  label,
  options,
  readings,
  correctIndex,
  picked,
  verdict,
  onPick,
  lang,
  dir,
}: {
  label: string;
  options: readonly string[];
  /** How each answer is read, where the answers are words to be learned. */
  readings?: readonly string[];
  correctIndex: number;
  picked: number | null;
  verdict: Verdict;
  onPick: (index: number) => void;
  /** Set when the answers are in the language being learned. */
  lang?: string;
  dir?: 'ltr' | 'rtl';
}) {
  const stateOf = (index: number) => {
    if (!verdict) return picked === index ? 'selected' : 'default';
    if (index === correctIndex) return 'correct';
    return picked === index ? 'wrong' : 'default';
  };
  return (
    <div data-answer role="radiogroup" aria-label={label} lang={lang} dir={dir} className="mt-7 flex flex-col gap-2.5">
      {options.map((text, index) => (
        <button
          key={text}
          type="button"
          role="radio"
          aria-checked={picked === index}
          disabled={verdict !== null}
          data-state={stateOf(index)}
          data-quiz-option={index + 1}
          onClick={() => onPick(index)}
          className="tactile-option flex min-h-14 items-center gap-4 rounded-xl px-4 py-2.5 text-left text-[17px] leading-snug sm:text-[18px]"
        >
          <span
            aria-hidden="true"
            className="option-key hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 text-[15px] font-bold sm:inline-flex"
          >
            {index + 1}
          </span>
          {text}
          {readings?.[index] && readings[index] !== text ? <span dir="ltr" className="text-[15px] font-medium text-[var(--reading)]">{readings[index]}</span> : null}
        </button>
      ))}
    </div>
  );
}
