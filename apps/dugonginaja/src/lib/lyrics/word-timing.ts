import type { WordTiming } from '../types';

// shortcut: a line is assumed sung within 8s even if the next line is far away (instrumental gap); raise if slow ballads sweep too fast
export const MAX_LINE_SUNG_SEC = 8;

/**
 * Splits [startSec, endSec] across words proportionally to their weights:
 * t_start,i = start + span * sum(w_<i) / sum(w), t_end,i = t_start,i + span * w_i / sum(w).
 */
export function splitSpan(weights: number[], startSec: number, endSec: number): WordTiming[] {
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const span = endSec - startSec;
  let acc = 0;
  return weights.map((w) => {
    const s = startSec + (span * acc) / total;
    acc += w;
    return { startSec: s, endSec: startSec + (span * acc) / total };
  });
}

export const wordWeight = (text: string): number => Math.max(1, text.length);

/**
 * One timing per displayed word. Uses authentic word-level LRC timings when they line up with the
 * rendered words; otherwise spreads the line's time span by word length.
 */
export function resolveWordSpans(
  line: { timeSec: number; wordTimings?: WordTiming[] },
  words: string[],
  nextLineSec: number | null
): WordTiming[] {
  if (words.length === 0) return [];
  const timed = line.wordTimings;
  if (timed && timed.length === words.length) return timed;

  const start = timed?.length ? timed[0].startSec : line.timeSec;
  const end = timed?.length
    ? timed[timed.length - 1].endSec
    : Math.min(nextLineSec ?? start + 4, start + MAX_LINE_SUNG_SEC);
  return splitSpan(words.map(wordWeight), start, Math.max(end, start + 0.3));
}

/** Pauses at least this long get a countdown. */
const PAUSE_SEC = 3;

/** The pause between a line and the next one, or null when the highlight is still busy with the line until then. */
export function pauseAfter(line: { timeSec: number; wordTimings?: WordTiming[] }, nextLineSec: number): { fromSec: number; toSec: number } | null {
  const timed = line.wordTimings;
  const fromSec = timed?.length ? timed[timed.length - 1].endSec : line.timeSec + MAX_LINE_SUNG_SEC;
  return nextLineSec - fromSec >= PAUSE_SEC ? { fromSec, toSec: nextLineSec } : null;
}

export type WordPlayState = 'past' | 'active' | 'future';

export function wordPlayState(span: WordTiming, clockSec: number): WordPlayState {
  if (clockSec >= span.endSec) return 'past';
  return clockSec >= span.startSec ? 'active' : 'future';
}
