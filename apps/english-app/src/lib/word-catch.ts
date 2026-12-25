/** Reacting takes a moment, and the times are those of whole lines. */
const EARLY_SEC = 0.4;
const LATE_SEC = 1.8;

/** Which singing of the word the tap belongs to; -1 when it was not sung just now. */
export const heardAt = (spans: readonly (readonly [number, number])[], sec: number): number =>
  spans.findIndex(([from, to]) => sec >= from - EARLY_SEC && sec <= to + LATE_SEC);
