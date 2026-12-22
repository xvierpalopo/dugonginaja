'use client';

import type { ReactNode } from 'react';
import { CheckIcon, CrossIcon } from '@/components/icons';

export type Verdict = 'correct' | 'wrong' | null;

/** One bar for every screen. After a check the same bar turns into the answer, so nothing is covered. */
export function LessonFooter({
  verdict = null,
  title,
  detail,
  left,
  narrow = false,
  primary,
}: {
  verdict?: Verdict;
  title?: string;
  detail?: ReactNode;
  left?: ReactNode;
  /** Two equal buttons under a narrow column, as on the finish screen. */
  narrow?: boolean;
  primary: { label: string; onClick: () => void; disabled?: boolean; /** The click brings its own sound. */ quiet?: boolean };
}) {
  const Icon = verdict === 'correct' ? CheckIcon : CrossIcon;
  return (
    <footer
      data-testid="lesson-bottom-bar"
      data-banner-mode={verdict ?? 'idle'}
      className={`shrink-0 border-t-2 pb-[env(safe-area-inset-bottom,0px)] ${
        verdict === 'correct'
          ? 'border-[var(--success-banner)] bg-[var(--success-banner)]'
          : verdict === 'wrong'
            ? 'border-[var(--danger-banner)] bg-[var(--danger-banner)]'
            : 'border-[var(--line)] bg-[var(--bg)]'
      }`}
    >
      <div
        className={
          narrow
            ? 'mx-auto flex w-full max-w-[480px] items-center gap-3 px-4 py-4 [&>button]:min-w-0 [&>button]:flex-1'
            : `mx-auto flex w-full max-w-[1000px] gap-4 px-4 py-4 sm:min-h-[138px] sm:flex-row sm:items-center sm:justify-between sm:px-10 sm:py-5 ${
                verdict ? 'flex-col' : 'items-center'
              }`
        }
      >
        <div role="status" className={verdict ? 'min-w-0 flex-1' : 'contents'}>
          {verdict ? (
            <div className="flex items-center gap-3 sm:gap-4">
              <span
                className={`verdict-pop flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--bg)] sm:h-20 sm:w-20 ${
                  verdict === 'correct' ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                }`}
              >
                <Icon className="h-6 w-6 sm:h-10 sm:w-10" />
              </span>
              <div className={`min-w-0 ${verdict === 'correct' ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
                <p className="text-[19px] leading-tight font-bold sm:text-[24px]">{title}</p>
                {detail ? <div className="mt-1 text-[15px] leading-snug sm:text-[17px]">{detail}</div> : null}
              </div>
            </div>
          ) : null}
        </div>
        {verdict ? null : left}
        <button
          type="button"
          data-testid="lesson-primary"
          data-sound={primary.quiet ? 'none' : undefined}
          disabled={primary.disabled}
          onClick={primary.onClick}
          className={`h-12.5 shrink-0 rounded-2xl px-6 text-[16px] font-bold tracking-[0.05em] uppercase ${narrow ? '' : 'sm:ml-auto sm:w-auto sm:min-w-[150px]'} ${
            verdict ? 'w-full' : narrow ? 'flex-1' : 'flex-1 sm:flex-none'
          } ${verdict === 'wrong' ? 'tactile-danger' : verdict === 'correct' ? 'tactile-success' : 'tactile-primary'}`}
        >
          {primary.label}
        </button>
      </div>
    </footer>
  );
}
