import type { LyricLine } from '../karaoke-contracts';
import { foldText } from '../lyrics/track-match';
import type { CaptionCue } from './youtube-captions';

/*
 * Compares studio lyrics with the words heard in a video: how much later the video starts, and whether it
 * runs at the speed of the studio recording. Uploads that dodge Content ID are often a few percent faster
 * or slower, which no offset can repair.
 */

/** Words of one sentence are heard this close to the shared offset. */
const WINDOW_MS = 1400;
/** Speeds that are tried; anything further away would be noticed as another version. */
const MIN_RATIO = 0.8;
const MAX_RATIO = 1.25;
const RATIO_STEP = 0.0025;
/** A speed can only be read from sentences that are far enough apart. */
const MIN_SPAN_MS = 30_000;
const MIN_TEMPO_LINES = 5;
/** Below this the difference is the reaction time of the speech recognition, not the tempo. */
const TEMPO_NOISE = 0.004;

/** One place in the video where the first words of a line were heard. */
interface Vote {
  line: number;
  lyricMs: number;
  heardMs: number;
}

const UNSPACED_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0e00-\u0e7f]/;

/** Latin text in words, the rest in characters: Japanese has no spaces and Korean captions put them elsewhere. */
const tokensOf = (text: string): string[] =>
  foldText(text)
    .split(' ')
    .filter(Boolean)
    .flatMap((word) => (UNSPACED_RE.test(word) ? [...word] : [word]));

/** The first three words of a line, or six characters; `null` when it is too short to recognise. */
function openingOf(text: string): string[] | null {
  const opening: string[] = [];
  let weight = 0;
  for (const token of tokensOf(text)) {
    if (weight >= 3) break;
    opening.push(token);
    weight += UNSPACED_RE.test(token) ? 0.5 : 1;
  }
  return weight >= 2 ? opening : null;
}

function collectVotes(lines: LyricLine[], cues: CaptionCue[]): Vote[] {
  const heard = cues.flatMap((cue) => tokensOf(cue.text).map((token) => ({ token, ms: cue.timeSec * 1000 })));
  const places = new Map<string, number[]>();
  heard.forEach(({ token }, i) => places.set(token, [...(places.get(token) ?? []), i]));

  return lines.flatMap(({ id, startMs, text }) => {
    const opening = startMs === null ? null : openingOf(text);
    if (!opening) return [];
    return (places.get(opening[0]) ?? [])
      .filter((i) => opening.every((token, k) => heard[i + k]?.token === token))
      .map((i) => ({ line: id, lyricMs: startMs!, heardMs: heard[i].ms }));
  });
}

/** The shift most lines agree on when the video runs at `ratio`. Repeated choruses scatter their wrong votes. */
function agreeing(votes: Vote[], ratio: number): { votes: Vote[]; lines: number } {
  const sorted = votes
    .map((vote) => ({ vote, delta: vote.heardMs - vote.lyricMs * ratio }))
    .sort((a, b) => a.delta - b.delta);
  const perLine = new Map<number, number>();
  let best = { from: 0, to: 0, lines: 0 };
  for (let from = 0, to = 0; to < sorted.length; to++) {
    const { line } = sorted[to].vote;
    perLine.set(line, (perLine.get(line) ?? 0) + 1);
    while (sorted[to].delta - sorted[from].delta > WINDOW_MS) {
      const gone = sorted[from++].vote.line;
      const left = perLine.get(gone)! - 1;
      if (left === 0) perLine.delete(gone);
      else perLine.set(gone, left);
    }
    if (perLine.size > best.lines) best = { from, to: to + 1, lines: perLine.size };
  }
  return { votes: sorted.slice(best.from, best.to).map(({ vote }) => vote), lines: best.lines };
}

const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const medianShift = (votes: Vote[], ratio: number): number => median(votes.map((v) => v.heardMs - v.lyricMs * ratio));

/** Straight line through the votes: the ratio of the spans, without letting one late word tilt it. */
function slopeOf(votes: Vote[]): number {
  const meanX = votes.reduce((sum, v) => sum + v.lyricMs, 0) / votes.length;
  const meanY = votes.reduce((sum, v) => sum + v.heardMs, 0) / votes.length;
  const spread = votes.reduce((sum, v) => sum + (v.lyricMs - meanX) ** 2, 0);
  return votes.reduce((sum, v) => sum + (v.lyricMs - meanX) * (v.heardMs - meanY), 0) / spread;
}

/** Two half-songs with different shifts (a break in the middle of the video) have no single offset. */
const isConvincing = (lines: number, votes: Vote[], atLeast: number): boolean =>
  lines >= atLeast && lines >= new Set(votes.map((v) => v.line)).size / 2;

const toOffset = (shiftMs: number): number => -Math.round(shiftMs / 100) * 100 || 0;

/**
 * How far the video runs from the lyrics when both have the same speed. Lyrics must wait when the video
 * starts later, and waiting is a negative offset.
 */
export function measureOffsetMs(lines: LyricLine[], cues: CaptionCue[]): number | null {
  const votes = collectVotes(lines, cues);
  const best = agreeing(votes, 1);
  return isConvincing(best.lines, votes, 4) ? toOffset(medianShift(best.votes, 1)) : null;
}

export interface TimingFit {
  /** Video span ÷ lyrics span: 1.04 = the video needs 4 % longer for the same sentences. */
  tempoRatio: number;
  /** Offset once the lyrics have been stretched by `tempoRatio`. */
  offsetMs: number;
}

/** Offset and speed together. `null` when the video and the lyrics share too few sentences. */
export function fitTiming(lines: LyricLine[], cues: CaptionCue[]): TimingFit | null {
  const votes = collectVotes(lines, cues);
  const atOne = agreeing(votes, 1);
  const plain = isConvincing(atOne.lines, votes, 4)
    ? { tempoRatio: 1, offsetMs: toOffset(medianShift(atOne.votes, 1)) }
    : null;

  let best = atOne;
  let ratio = 1;
  for (let step = MIN_RATIO; step <= MAX_RATIO; step += RATIO_STEP) {
    const found = agreeing(votes, step);
    // Equal support: the speed closer to 1:1 is the simpler explanation.
    if (found.lines > best.lines || (found.lines === best.lines && Math.abs(step - 1) < Math.abs(ratio - 1))) {
      best = found;
      ratio = step;
    }
  }
  const times = best.votes.map((v) => v.lyricMs);
  const span = times.length > 0 ? Math.max(...times) - Math.min(...times) : 0;
  if (!isConvincing(best.lines, votes, MIN_TEMPO_LINES) || span < MIN_SPAN_MS) return plain;

  // Twice: the first line through the votes decides which of them were strays.
  for (let round = 0; round < 2; round++) {
    ratio = slopeOf(best.votes);
    const near = agreeing(votes, ratio);
    if (near.lines < MIN_TEMPO_LINES) break;
    best = near;
  }
  if (Math.abs(ratio - 1) < TEMPO_NOISE) return plain ?? { tempoRatio: 1, offsetMs: toOffset(medianShift(best.votes, 1)) };
  if (ratio < MIN_RATIO || ratio > MAX_RATIO) return plain;
  return { tempoRatio: Number(ratio.toFixed(4)), offsetMs: toOffset(medianShift(best.votes, ratio)) };
}

/** The same lyrics for a video that runs at another speed: every line and word tag is stretched. */
export function stretchLrc(lrc: string, ratio: number): string {
  const tag = (open: string, close: string) => (_: string, min: string, sec: string, frac = '0') => {
    const total = Math.round((Number(min) * 60 + Number(sec) + Number(`0.${frac}`)) * ratio * 100);
    const two = (n: number) => String(n).padStart(2, '0');
    return `${open}${two(Math.floor(total / 6000))}:${two(Math.floor((total % 6000) / 100))}.${two(total % 100)}${close}`;
  };
  return lrc
    .replace(/\[offset:\s*([+-]?\d+)\s*\]/gi, (_, ms: string) => `[offset:${Math.round(Number(ms) * ratio)}]`)
    .replace(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g, tag('[', ']'))
    .replace(/<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g, tag('<', '>'));
}
