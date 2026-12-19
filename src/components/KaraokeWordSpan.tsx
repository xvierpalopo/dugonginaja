'use client';

import { memo } from 'react';
import type { AlignedWord } from '@/lib/types';
import type { WordPlayState } from '@/lib/lyrics/word-timing';

interface KaraokeWordSpanProps {
  word: AlignedWord;
  /** `idle` = word of a non-active line (inherits the line styling) */
  state: WordPlayState | 'idle';
  isLight: boolean;
  onEdit: (word: AlignedWord, el: HTMLElement) => void;
}

// Weight stays constant across states so a word lighting up never re-wraps the line.
const STATE_CLASS: Record<WordPlayState, { dark: string; light: string }> = {
  past: { dark: 'text-white font-semibold opacity-95', light: 'text-[#071B2B] font-semibold opacity-95' },
  active: { dark: 'text-[#38BDF8] font-semibold', light: 'text-[#167D8D] font-semibold' },
  future: { dark: 'text-slate-500/70 font-semibold', light: 'text-slate-500/70 font-semibold' },
};

function KaraokeWordSpanImpl({ word, state, isLight, onEdit }: KaraokeWordSpanProps) {
  const isActive = state === 'active';
  const colorClass = state === 'idle' ? 'font-semibold' : STATE_CLASS[state][isLight ? 'light' : 'dark'];
  const glow = isLight ? 'rgba(22,125,141,0.35)' : 'rgba(56,189,248,0.45)';

  return (
    <span
      onClick={(e) => {
        e.stopPropagation();
        onEdit(word, e.currentTarget);
      }}
      title={`Klik kata untuk ubah ejaan "${word.sourceText}"`}
      data-word-state={state}
      style={{
        display: 'inline-block',
        transformOrigin: '50% 80%',
        transform: isActive ? 'scale(1.04)' : 'scale(1)',
        filter: isActive ? `drop-shadow(0 0 12px ${glow})` : 'none',
        transition:
          'transform 120ms cubic-bezier(0, 0, 0.2, 1), opacity 120ms cubic-bezier(0, 0, 0.2, 1), color 120ms cubic-bezier(0, 0, 0.2, 1), background-color 120ms cubic-bezier(0, 0, 0.2, 1), filter 120ms cubic-bezier(0, 0, 0.2, 1)',
      }}
      className={`rounded-md px-0.5 -mx-0.5 motion-reduce:transition-none motion-reduce:transform-none ${colorClass} ${
        isLight ? 'hover:bg-[#0E6370]/15' : 'hover:bg-white/[0.08]'
      } ${
        word.isCustomOverride
          ? isLight
            ? 'underline decoration-[#0E6370] decoration-dotted underline-offset-4'
            : 'underline decoration-[#38BDF8] decoration-dotted underline-offset-4'
          : ''
      }`}
    >
      {word.readingText}
    </span>
  );
}

export const KaraokeWordSpan = memo(KaraokeWordSpanImpl);
export default KaraokeWordSpan;
