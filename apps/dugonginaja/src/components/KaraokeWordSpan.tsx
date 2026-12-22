'use client';

import { memo } from 'react';
import type { AlignedWord } from '@/lib/types';
import type { WordPlayState } from '@/lib/lyrics/word-timing';

interface KaraokeWordSpanProps {
  word: AlignedWord;
  /** `idle` = no highlight (inherits the line styling) */
  state: WordPlayState | 'idle';
  isLight: boolean;
  /** Without it the word is plain text and a tap belongs to the line. */
  onEdit?: (word: AlignedWord, el: HTMLElement) => void;
}

// Weight stays constant across states so a word lighting up never re-wraps the line.
const STATE_CLASS: Record<WordPlayState | 'idle', string> = {
  idle: '',
  past: 'text-[var(--ink)]',
  active: 'text-[var(--accent)]',
  future: 'text-[var(--ink)]/55',
};

function KaraokeWordSpanImpl({ word, state, isLight, onEdit }: KaraokeWordSpanProps) {
  return (
    <span
      onClick={
        onEdit
          ? (e) => {
              e.stopPropagation();
              onEdit(word, e.currentTarget);
            }
          : undefined
      }
      title={onEdit ? `Ubah ejaan atau latih "${word.sourceText}"` : undefined}
      data-word-state={state}
      style={{
        transformOrigin: '50% 80%',
        transform: state === 'active' ? 'scale(1.04)' : undefined,
        transition:
          'transform 120ms cubic-bezier(0, 0, 0.2, 1), color 120ms cubic-bezier(0, 0, 0.2, 1)',
      }}
      className={`-mx-0.5 inline-block rounded-md px-0.5 font-semibold motion-reduce:!transform-none motion-reduce:!transition-none ${STATE_CLASS[state]} ${
        onEdit ? (isLight ? 'hover:bg-[#0E6370]/15' : 'hover:bg-white/[0.12]') : ''
      } ${
        word.isCustomOverride
          ? 'underline decoration-[var(--accent)] decoration-dotted underline-offset-4'
          : ''
      }`}
    >
      {word.readingText}
    </span>
  );
}

export const KaraokeWordSpan = memo(KaraokeWordSpanImpl);
export default KaraokeWordSpan;
