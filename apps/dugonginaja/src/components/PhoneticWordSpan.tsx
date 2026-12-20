'use client';

import { formatSyllableText } from '@dugongin/phonetic-engine/ml/syllabifier';
import type { AlignedWord, ForeignHint, StressStyle } from '@/lib/types';

interface PhoneticWordSpanProps {
  word: AlignedWord;
  stressStyle: StressStyle;
  emphasizeCleanStress?: boolean;
  showIpa?: boolean;
  showForeignHints?: boolean;
  isHighlighted?: boolean;
  needsVisualGap?: boolean;
  onHoverWord?: (wordIdx: number | null) => void;
  onClickWord?: (sourceText: string) => void;
  onOpenHint?: (el: HTMLElement, hint: ForeignHint) => void;
  onScheduleCloseHint?: () => void;
}

export default function PhoneticWordSpan({
  word,
  stressStyle,
  emphasizeCleanStress = false,
  showIpa = false,
  showForeignHints = false,
  isHighlighted = false,
  needsVisualGap = false,
  onHoverWord,
  onClickWord,
  onOpenHint,
  onScheduleCloseHint,
}: PhoneticWordSpanProps) {
  const useHyphens = stressStyle !== 'clean';
  const interactive = Boolean(onClickWord || onHoverWord);

  return (
    <>
      <span
        data-output-word-idx={word.wordIndex}
        onMouseEnter={onHoverWord ? () => onHoverWord(word.wordIndex) : undefined}
        onMouseLeave={onHoverWord ? () => onHoverWord(null) : undefined}
        onClick={
          onClickWord
            ? (e) => {
                e.stopPropagation();
                onClickWord(word.sourceText);
              }
            : undefined
        }
        role={onClickWord ? 'button' : undefined}
        tabIndex={onClickWord ? 0 : undefined}
        onKeyDown={
          onClickWord
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onClickWord(word.sourceText);
                }
              }
            : undefined
        }
        title={onClickWord ? `Klik untuk dengar: "${word.sourceText}"` : undefined}
        className={`inline-flex flex-col items-start align-baseline px-0.5 -mx-0.5 rounded-[3px] transition-colors ${
          interactive ? 'cursor-pointer' : ''
        } ${
          isHighlighted
            ? 'bg-[var(--accent-tint)] outline outline-1 outline-[var(--accent-border)]'
            : onClickWord
              ? 'hover:bg-[var(--surface-subtle)]'
              : ''
        }`}
      >
      <span>
        {word.syllables.map((syll, sIdx) => {
          const isStressed = syll.stressed;
          const syllableWeightClass =
            stressStyle === 'bold' && isStressed
              ? 'font-bold text-[var(--ink)]'
              : stressStyle === 'kapital' && isStressed
                ? 'font-semibold text-[var(--accent)] tracking-[0.01em]'
                : emphasizeCleanStress && isStressed
                  ? 'font-semibold text-[var(--ink)]'
                  : 'font-normal text-[var(--ink)]';

          return (
            <span key={sIdx} className={syllableWeightClass}>
              {sIdx > 0 && useHyphens ? (
                <span className="text-[var(--ink-muted)] font-normal">-</span>
              ) : null}
              {syll.spans.map((sp, spIdx) => {
                const displayText = formatSyllableText(
                  sp.text,
                  isStressed,
                  stressStyle
                );
                if (showForeignHints && sp.hint && onOpenHint) {
                  const hint = sp.hint;
                  return (
                    <span
                      key={spIdx}
                      data-foreign-hint-trigger="true"
                      onMouseEnter={(e) => onOpenHint(e.currentTarget, hint)}
                      onMouseLeave={onScheduleCloseHint}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenHint(e.currentTarget, hint);
                      }}
                      className="underline decoration-dotted decoration-[var(--accent)] decoration-2 underline-offset-[4px] cursor-help"
                    >
                      {displayText}
                    </span>
                  );
                }
                return <span key={spIdx}>{displayText}</span>;
              })}
            </span>
          );
        })}
      </span>

      {showIpa && word.ipa ? (
        <span className="mt-0.5 mb-1 select-all text-[11px] leading-[1.2] text-[var(--ink-muted)]">
          /{word.ipa}/
        </span>
      ) : null}
      </span>
      {needsVisualGap ? ' ' : null}
    </>
  );
}
