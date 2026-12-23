'use client';

import { memo, useEffect, useState, type KeyboardEvent } from 'react';
import type { LyricLayers } from '@/lib/karaoke-layers';
import { resolveWordSpans, wordPlayState, type WordPlayState } from '@/lib/lyrics/word-timing';
import type { AlignedWord, ProcessedLyricLine } from '@/lib/types';
import { KaraokeWordSpan } from '../KaraokeWordSpan';
import { useKaraokePlayer } from '../providers/KaraokePlayerProvider';

interface LyricLineProps {
  line: ProcessedLyricLine;
  index: number;
  isActive: boolean;
  /** 0 = active or nothing active yet, then 1, 2, 3 (= everything further away). */
  distance: 0 | 1 | 2 | 3;
  nextLineSec: number | null;
  /** Real timestamps: without them a word highlight would be a guess. */
  isSynced: boolean;
  isLight: boolean;
  layers: LyricLayers;
  textScale: number;
  /** Undefined = layer off. Empty text keeps its row, so nothing moves when it arrives. */
  soramimi?: { text: string; reading: string | null };
  translation?: string;
  onSelect: (index: number) => void;
  /** Left out while taps set the timing: a word would swallow the tap on the line that is being sung. */
  onEditWord?: (word: AlignedWord, line: ProcessedLyricLine, el: HTMLElement) => void;
}

const DISTANCE_CLASS = ['opacity-100', 'opacity-85', 'opacity-70', 'opacity-60'] as const;

/** Rows reserve one line of text, so a reading or translation that arrives late does not push the lyrics. */
const row = (minRem: number, vw: number, maxRem: number, scale: number, lineHeight = 1.4) => ({
  fontSize: `calc(clamp(${minRem}rem, ${vw}vw, ${maxRem}rem) * ${scale})`,
  lineHeight,
  minHeight: `calc(clamp(${minRem}rem, ${vw}vw, ${maxRem}rem) * ${scale * lineHeight})`,
});

const TEXT_FADE =
  'transition-[color,opacity] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none';

function LyricLineImpl({
  line,
  index,
  isActive,
  distance,
  nextLineSec,
  isSynced,
  isLight,
  layers,
  textScale,
  soramimi,
  translation,
  onSelect,
  onEditWord,
}: LyricLineProps) {
  const hasReading = line.tokens.length > 0;
  // Until the reading is there, the original line keeps the stage useful.
  const mainIsOriginal = !layers.reading && !soramimi;
  const showOriginalRow = layers.original && !mainIsOriginal;
  const big = `font-display break-words font-semibold tracking-tight ${TEXT_FADE} ${
    isActive ? 'text-[var(--ink)]' : 'text-[var(--ink)]/85'
  }`;
  const bigStyle = row(1.12, 2.5, 1.6, textScale, 1.38);

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    onSelect(index);
  };

  return (
    <div
      data-lyric-line-idx={index}
      data-lyric-active={isActive ? 'true' : 'false'}
      aria-current={isActive ? 'true' : undefined}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(index)}
      onKeyDown={handleKeyDown}
      className={`relative flex min-h-11 w-full origin-center cursor-pointer flex-col justify-center rounded-3xl px-4 py-2 transition-[scale,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none sm:px-7 ${
        DISTANCE_CLASS[distance]
      } ${isActive ? 'scale-[1.03] motion-reduce:scale-100' : 'scale-100 hover:opacity-100'}`}
    >
      {/* The card fades in on its own layer: no size, border or shadow of the line itself changes. */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 rounded-3xl transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          isLight
            ? 'bg-white/85 shadow-[0_12px_36px_-12px_rgba(7,27,43,0.18)] ring-1 ring-[#0E6370]/25'
            : 'bg-white/[0.07] shadow-[0_14px_40px_-10px_rgba(0,0,0,0.72)] ring-1 ring-[#38BDF8]/40'
        } ${isActive ? 'opacity-100' : 'opacity-0'}`}
      />
      <div className="relative mx-auto w-full max-w-2xl text-center">
        {showOriginalRow ? (
          <p
            style={row(0.86, 1.35, 1, textScale)}
            className={`mb-0.5 font-medium ${TEXT_FADE} ${isActive ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'}`}
          >
            {line.originalLine}
          </p>
        ) : null}

        {mainIsOriginal ? (
          <p style={bigStyle} className={big}>
            {line.originalLine}
          </p>
        ) : null}

        {layers.reading ? (
          <p style={bigStyle} className={big} data-testid="karaoke-reading-line">
            {!hasReading ? (
              showOriginalRow ? '\u00A0' : line.originalLine
            ) : isActive && isSynced && layers.words ? (
              <ActiveWords line={line} nextLineSec={nextLineSec} isLight={isLight} onEditWord={onEditWord} />
            ) : (
              <Words line={line} isLight={isLight} onEditWord={isActive ? onEditWord : undefined} />
            )}
          </p>
        ) : null}

        {soramimi ? (
          <>
            <p
              data-testid="karaoke-soramimi-line"
              style={layers.reading ? row(0.95, 1.6, 1.15, textScale) : bigStyle}
              className={layers.reading ? `mt-0.5 font-semibold text-[var(--accent)] ${TEXT_FADE}` : big}
            >
              {soramimi.text || '\u00A0'}
            </p>
            {soramimi.reading !== null ? (
              <p
                data-testid="karaoke-soramimi-reading-line"
                style={row(0.82, 1.2, 0.95, textScale)}
                className={`mt-0.5 break-words font-medium text-[var(--accent)] ${TEXT_FADE}`}
              >
                {soramimi.reading || '\u00A0'}
              </p>
            ) : null}
          </>
        ) : null}

        {translation !== undefined ? (
          <p
            data-testid="karaoke-translation-line"
            style={row(0.82, 1.15, 0.95, textScale)}
            className={`mt-0.5 break-words text-pretty ${TEXT_FADE} ${
              isActive ? 'text-[var(--ink)]/80' : 'text-[var(--ink-muted)]'
            }`}
          >
            {translation || '\u00A0'}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export const LyricLine = memo(LyricLineImpl);

function Words({
  line,
  states,
  isLight,
  onEditWord,
}: {
  line: ProcessedLyricLine;
  states?: WordPlayState[];
  isLight: boolean;
  /** Only the active line hands its words over; a tap on any other line selects the line. */
  onEditWord?: LyricLineProps['onEditWord'];
}) {
  let ordinal = -1;
  return (
    <>
      {line.tokens.map((token, i) => {
        if (token.kind !== 'word') return <span key={i}>{token.text}</span>;
        ordinal += 1;
        return (
          <span key={i}>
            <KaraokeWordSpan
              word={token.word}
              state={states ? (states[ordinal] ?? 'future') : 'idle'}
              isLight={isLight}
              onEdit={onEditWord ? (word, el) => onEditWord(word, line, el) : undefined}
            />
            {line.tokens[i + 1]?.kind === 'word' ? ' ' : null}
          </span>
        );
      })}
    </>
  );
}

/** Reads the clock on every frame, renders only when another word starts or ends. */
function ActiveWords({
  line,
  nextLineSec,
  isLight,
  onEditWord,
}: Pick<LyricLineProps, 'line' | 'nextLineSec' | 'isLight' | 'onEditWord'>) {
  const { subscribeFrame } = useKaraokePlayer();
  const [states, setStates] = useState<WordPlayState[]>([]);

  useEffect(() => {
    const words = line.tokens.flatMap((t) => (t.kind === 'word' ? [t.word.readingText] : []));
    const spans = resolveWordSpans(line, words, nextLineSec);
    let shown = '';
    return subscribeFrame(({ lyricMs }) => {
      const next = spans.map((span) => wordPlayState(span, lyricMs / 1000));
      const key = next.join();
      if (key === shown) return;
      shown = key;
      setStates(next);
    });
  }, [line, nextLineSec, subscribeFrame]);

  return <Words line={line} states={states} isLight={isLight} onEditWord={onEditWord} />;
}
