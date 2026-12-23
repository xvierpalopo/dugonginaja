/** Building blocks of the dances: tracks written in beats, turned into milliseconds at the tempo of a song. */
import type { Channel, EaseId, Key, Track } from './types';

export type Tracks = Partial<Record<Channel, Track>>;
/** [beat, value, easing]. */
export type BeatKey = readonly [number, number, EaseId?];
export type BeatTracks = Partial<Record<Channel, readonly BeatKey[]>>;
/** Shoulder, elbow and wrist, outwards. */
export type Arm = readonly [number, number, number];

export const keysToTrack = (keys: readonly BeatKey[], beat: number): Track => keys.map(([b, v, e]) => [b * beat, v, e] as Key);

/** Down on the beat, up between beats. */
export const pulse = (from: number, to: number, low: number, high: number, down: EaseId = 1): BeatKey[] => {
  const keys: BeatKey[] = [];
  for (let b = from; b < to; b += 1) keys.push([b, low, 1], [b + 0.5, high, down]);
  return keys;
};

const PAIR: readonly (readonly [Channel, Channel, number])[] = [
  ['armL.rot', 'armR.rot', -1],
  ['elbowL.rot', 'elbowR.rot', -1],
  ['wristL.rot', 'wristR.rot', -1],
  ['shoeL.rot', 'shoeR.rot', -1],
  ['footL.tx', 'footR.tx', -1],
  ['footL.ty', 'footR.ty', 1],
  ['browL.ty', 'browR.ty', 1],
];
const FLIP: readonly Channel[] = ['upper.tx', 'upper.rot', 'head.rot', 'head.tx', 'hairBack.rot', 'tail.rot', 'yaw'];

const TWIN: Readonly<Record<string, readonly [Channel, number]>> = Object.fromEntries([
  ...PAIR.flatMap(([l, r, sign]) => [[l, [r, sign]], [r, [l, sign]]]),
  ...FLIP.map((ch) => [ch, [ch, -1]]),
]);

/** The same moves with left and right swapped. */
export function flipped(half: BeatTracks): BeatTracks {
  const out: BeatTracks = {};
  for (const ch of Object.keys(half) as Channel[]) {
    const [from, sign] = TWIN[ch] ?? [ch, 1];
    out[ch] = (half[from] ?? half[ch]!).map(([b, v, e]) => [b, v * sign, e] as BeatKey);
  }
  return out;
}

/** The first `beats`, then the same with left and right swapped. */
export function mirrored(half: BeatTracks, beat: number, beats: number): Tracks {
  const twin = flipped(half);
  const out: Tracks = {};
  for (const ch of Object.keys(half) as Channel[]) {
    out[ch] = keysToTrack([...half[ch]!, ...twin[ch]!.map(([b, v, e]) => [b + beats, v, e] as BeatKey), [2 * beats, half[ch]![0][1]]], beat);
  }
  return out;
}
