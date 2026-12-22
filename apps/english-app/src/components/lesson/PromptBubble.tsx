'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { SpeakerIcon, TurtleIcon } from '@/components/icons';
import { glossOf } from '@/data/glosses';
import { SLOW, type SpeechSpeed } from '@/lib/speech';
import type { CourseMeta } from '@/lib/types';
import { t } from '@/lib/i18n';

interface Hint {
  index: number;
  meaning: string;
  x: number;
  y: number;
}

const HINT_HALF = 92;

/** The words of the sentence; a tap shows what one of them means. */
export function TappableSentence({
  words,
  course,
  matched,
  onWord,
}: {
  words: string[];
  course: CourseMeta;
  /** Words already heard from the learner, while the microphone is open. */
  matched?: readonly boolean[];
  onWord?: (word: string) => void;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [hint, setHint] = useState<Hint | null>(null);

  useEffect(() => {
    if (!hint) return;
    const close = () => setHint(null);
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element && ref.current?.contains(e.target))) close();
    };
    // Capture first, so Escape closes the hint and not the lesson.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', close, { passive: true, capture: true });
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', close, { capture: true });
      window.removeEventListener('resize', close);
    };
  }, [hint]);

  return (
    <span ref={ref} lang={course.id} dir={course.dir}>
      {words.map((word, index) => {
        const meaning = glossOf(course.id, word);
        const gap = index < words.length - 1 ? course.tokenJoiner : '';
        const heard = matched?.[index] ? '' : undefined;
        if (!meaning) return <span key={index} data-heard={heard} className="spoken-word">{word + gap}</span>;
        return (
          <span key={index}>
            <button
              type="button"
              data-word={word}
              data-heard={heard}
              aria-expanded={hint?.index === index}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const x = Math.max(HINT_HALF + 8, Math.min(document.documentElement.clientWidth - HINT_HALF - 8, r.left + r.width / 2));
                setHint(hint?.index === index ? null : { index, meaning, x, y: r.bottom + 10 });
                onWord?.(word);
              }}
              className="word-hint spoken-word"
            >
              {word}
            </button>
            {gap}
          </span>
        );
      })}
      {hint
        ? createPortal(
            <span
              role="status"
              data-testid="word-meaning"
              className="hint-in pointer-events-none fixed z-50 w-max max-w-[184px] -translate-x-1/2 rounded-[15px] border-2 border-[var(--line)] bg-[var(--surface-elevated)] px-4 py-2.5 text-center text-[16px] leading-snug text-[var(--ink)]"
              style={{ left: hint.x, top: hint.y }}
            >
              {hint.meaning}
            </span>,
            document.body
          )
        : null}
    </span>
  );
}

/** Mascot on the left, its speech bubble right next to it. No card around either of them. */
export function PromptScene({ mascot, wide, children }: { mascot: ReactNode; /** The dugong is broader than the others. */ wide: boolean; children: ReactNode }) {
  return (
    <div className="flex items-end gap-3 sm:items-center sm:gap-4.5">
      <div className={`shrink-0 ${wide ? '-mx-2 sm:-mr-4' : '-mr-5 -ml-6 lg:-mr-8 lg:-ml-8'}`}>{mascot}</div>
      <div
        data-bubble-avoid="20"
        className="prompt-bubble relative mb-6 min-w-0 rounded-xl border-2 border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 sm:mb-0"
      >
        {children}
      </div>
    </div>
  );
}

/** Speaker, sentence, turtle; how to read it on its own line; the meaning last and lightest. */
export function SpokenPrompt({
  words,
  course,
  reading,
  meaning,
  speed,
  pace = 1,
  canSpeak,
  matched,
  onSpeak,
  onWord,
}: {
  words: string[];
  course: CourseMeta;
  reading?: string;
  meaning?: string;
  speed: SpeechSpeed | null;
  /** The speed of the speaker button. When that is slow already, the turtle has nothing to add. */
  pace?: SpeechSpeed;
  canSpeak: boolean;
  matched?: readonly boolean[];
  onSpeak: (speed: SpeechSpeed) => void;
  onWord?: (word: string) => void;
}) {
  return (
    <>
      <div className="flex items-start gap-1.5">
        <button
          type="button"
          disabled={!canSpeak}
          onClick={() => onSpeak(pace)}
          aria-label={t('common.listenAria')}
          data-playing={speed === pace ? '' : undefined}
          className="speak-btn hit-44 -ml-1"
        >
          <SpeakerIcon className="h-7 w-7" />
        </button>
        <p data-testid="target-sentence" className="min-w-0 pt-px text-[20px] leading-8 font-bold text-[var(--ink)] sm:text-[22px]">
          <TappableSentence words={words} course={course} matched={matched} onWord={onWord} />
        </p>
        {pace === SLOW ? null : (
          <button
            type="button"
            disabled={!canSpeak}
            onClick={() => onSpeak(SLOW)}
            aria-label={t('common.listenSlowly')}
            data-sound="slow"
            data-playing={speed === SLOW ? '' : undefined}
            className="speak-btn hit-44"
          >
            <TurtleIcon className="h-5.5 w-5.5" />
          </button>
        )}
      </div>
      {reading ? (
        <p data-testid="reading" className="mt-1.5 pl-8 text-[15px] leading-snug font-medium text-[var(--reading)]">
          <span className="sr-only">{t('common.reading')}: </span>
          {reading}
        </p>
      ) : null}
      {meaning ? <p className="mt-1 pl-8 text-[15px] leading-snug text-[var(--ink-muted)]">{meaning}</p> : null}
    </>
  );
}
