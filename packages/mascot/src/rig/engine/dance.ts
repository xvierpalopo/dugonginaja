/**
 * Victory dance (MOTION_SPEC_V1_8): a front-facing “simple Brazil dance” in four moves of two beats,
 * then the same eight beats mirrored. Keys are written in beats, so every character dances at the tempo
 * of its own song. Arm angles count outwards from the body, like engine/arm.ts.
 */
import { DANCE_BPM } from '../../tempo';
import type { MascotId } from '../../types';
import type { Channel, Clip, EaseId, Key, MouthShape, Track } from './types';

export const DANCE_BEATS = 16;
const HALF = DANCE_BEATS / 2;
/** The middle of the heart, held still with reduced motion. */
export const HEART_BEAT = 3;

type Tracks = Partial<Record<Channel, Track>>;
/** [beat, value, easing]. */
type BeatKey = readonly [number, number, EaseId?];
/** Shoulder, elbow and wrist, outwards. */
type Arm = readonly [number, number, number];

interface Style {
  /** Units the hips drop on the beat (the knees bend to match), and squash-and-stretch on top of it. */
  bounce: number;
  squash: number;
  /** How high the free foot is lifted, and how far it swings in. */
  lift: number;
  cross: number;
  /** Hip swing: units sideways and degrees. */
  hip: number;
  lean: number;
  /** Head tilt in degrees. */
  tilt: number;
  /** Shoulder pump during the chest bounce, in degrees. */
  pump: number;
  /** Units added to the reach of the heart elbows, and how crooked the heart is held. */
  heart: number;
  crooked: number;
  /** How a move arrives: 2 snaps, 1 flows. */
  snap: EaseId;
  mouth: MouthShape;
  smile: boolean;
}

const STYLE: Readonly<Record<Exclude<MascotId, 'dugong'>, Style>> = {
  // Koplo hips, wide heart, laughing.
  nath: { bounce: 9, squash: 0.02, lift: 15, cross: 5, hip: 9, lean: 4.6, tilt: 7, pump: 9, heart: 6, crooked: 0, snap: 1, mouth: 'Happy_Open', smile: true },
  // Quick, a little cheeky; the heart hangs crooked on purpose.
  jejes: { bounce: 10, squash: 0.018, lift: 17, cross: 2, hip: 5, lean: 3, tilt: -6, pump: 10, heart: 0, crooked: 7, snap: 2, mouth: 'Smirk', smile: false },
  // Everything at full power.
  vanvan: { bounce: 16, squash: 0.045, lift: 21, cross: 3, hip: 6, lean: 3.6, tilt: 6, pump: 16, heart: 2, crooked: 0, snap: 2, mouth: 'Happy_Open', smile: true },
  // Smooth and small, never late.
  zazam: { bounce: 7.5, squash: 0.01, lift: 10, cross: 3, hip: 5.5, lean: 2.6, tilt: 4, pump: 6, heart: 0, crooked: 0, snap: 1, mouth: 'Encourage_Warm', smile: false },
};

const CHEST: Arm = [38, -148, -6];
const HEART: Arm = [74, -146, -24];
const CHEEK: Arm = [96, 78, 8];
const LOW: Arm = [24, 12, 12];
const ACROSS: Arm = [-6, -40, -8];
const HOOK: Arm = [48, -140, -10];
const LOOSE: Arm = [30, 8, 14];
const SWAY_FOLD: Arm = [34, -112, -8];
const SWAY_LOW: Arm = [26, -22, 8];

const keysToTrack = (keys: readonly BeatKey[], beat: number): Track => keys.map(([b, v, e]) => [b * beat, v, e] as Key);

/** Down on the beat, up between beats: the knees are deepest when the arms fold. */
const pulse = (from: number, to: number, low: number, high: number, down: EaseId = 1): BeatKey[] => {
  const keys: BeatKey[] = [];
  for (let b = from; b < to; b += 1) keys.push([b, low, 1], [b + 0.5, high, down]);
  return keys;
};
/** The free foot leaves the floor while the weight is on the other one: off at `at`, back a beat later. */
const step = (beats: readonly number[], height: number): BeatKey[] => [
  [0, 0],
  ...beats.flatMap((b): BeatKey[] => [[b + 0.05, 0, 2], [b + 0.42, height, 1], [b + 0.68, height * 0.85, 3], [b + 0.96, 0]]),
];
/** A swing that is on one side on even beats and on the other on odd ones. */
const swing = (from: number, to: number, a: number, b: number): BeatKey[] => {
  const keys: BeatKey[] = [];
  for (let i = from; i < to; i += 1) keys.push([i, (i - from) % 2 ? a : b, 1], [i + 0.5, (i - from) % 2 ? b : a, 1]);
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

/** The first eight beats, then the same with left and right swapped. Both halves start in the same pose. */
function mirrored(half: Partial<Record<Channel, readonly BeatKey[]>>, beat: number): Tracks {
  const twin: Record<string, readonly [Channel, number]> = {};
  for (const [l, r, sign] of PAIR) {
    twin[l] = [r, sign];
    twin[r] = [l, sign];
  }
  for (const ch of FLIP) twin[ch] = [ch, -1];
  const out: Tracks = {};
  for (const ch of Object.keys(half) as Channel[]) {
    const [from, sign] = twin[ch] ?? [ch, 1];
    const second = half[from] ?? half[ch]!;
    out[ch] = keysToTrack([...half[ch]!, ...second.map(([b, v, e]) => [b + HALF, v * sign, e] as BeatKey), [DANCE_BEATS, half[ch]![0][1]]], beat);
  }
  return out;
}

/** Key poses of one arm through the eight beats. */
function armKeys(poses: readonly (readonly [number, Arm, EaseId])[], joint: 0 | 1 | 2, out: 1 | -1, lag: number): BeatKey[] {
  return poses.map(([b, arm, e]) => [b === 0 ? 0 : b + lag, out * arm[joint], e] as BeatKey);
}

function humanDance(s: Style, bpm: number): Clip {
  const beat = 60_000 / bpm;
  const up = (a: Arm, by: number): Arm => [a[0] + by, a[1] + by * 0.35, a[2]];
  const heart = (side: 1 | -1): Arm => [HEART[0] + s.heart + side * s.crooked, HEART[1] - side * s.crooked * 0.5, HEART[2]];
  const chest: (readonly [number, Arm, EaseId])[] = [
    [0, CHEST, 2],
    [0.45, up(CHEST, s.pump), 1],
    [1, CHEST, 2],
    [1.45, up(CHEST, s.pump), 1],
  ];
  // Left: heart, up to the cheek, down, then the loose arm. Right: heart, down, up to the cheek, then the hook.
  const left: (readonly [number, Arm, EaseId])[] = [
    ...chest,
    [2, heart(1), 1], [2.5, up(heart(1), 5), 1], [3, heart(1), 1], [3.5, up(heart(1), 4), s.snap],
    [4, CHEEK, 1], [4.55, up(CHEEK, 6), s.snap],
    [5, LOW, 1], [5.55, ACROSS, s.snap],
    [6, LOOSE, 1], [6.5, ACROSS, 1], [7, LOOSE, 1], [7.5, up(ACROSS, 8), 1],
  ];
  const right: (readonly [number, Arm, EaseId])[] = [
    ...chest,
    [2, heart(-1), 1], [2.5, up(heart(-1), 5), 1], [3, heart(-1), 1], [3.5, up(heart(-1), 4), s.snap],
    [4, LOW, 1], [4.55, ACROSS, s.snap],
    [5, CHEEK, 1], [5.55, up(CHEEK, 6), s.snap],
    [6, HOOK, 2], [6.25, up(HOOK, 16), 1], [6.5, HOOK, 2], [6.75, up(HOOK, 16), 1],
    [7, HOOK, 2], [7.25, up(HOOK, 16), 1], [7.5, HOOK, 1],
  ];
  const hips = swing(4, HALF, s.hip, -s.hip);
  const tilt = (k: number): BeatKey[] => [
    [0, 0, 1], [0.5, 0.35 * k, 1], [1, 0, 1], [1.5, -0.35 * k, 1],
    [2, s.crooked ? k * 0.9 : k * 0.55, 1], [3.4, s.crooked ? k * 1.1 : -k * 0.55, 1],
    ...swing(4, HALF, k, -k),
  ];
  return {
    duration: DANCE_BEATS * beat,
    beat,
    mouth: s.mouth,
    eyes: s.smile ? 'Happy_Arc' : 'Open',
    staticAt: HEART_BEAT * beat,
    saccade: null,
    lag: { 'hairBack.rot': 70, 'hairBack.ty': 60, 'wristL.rot': 40, 'wristR.rot': 40 },
    tracks: mirrored(
      {
        'upper.ty': pulse(0, HALF, s.bounce, 1.5),
        kneeL: [[0, 1]],
        kneeR: [[0, 1]],
        'body.sy': pulse(0, HALF, 1 - s.squash, 1 + s.squash * 0.7),
        'body.sx': pulse(0, HALF, 1 + s.squash * 0.8, 1 - s.squash * 0.5),
        'torso.sy': pulse(0, HALF, 0.988, 1.014),
        'upper.tx': [[0, 0, 1], [0.5, s.hip * 0.4, 1], [1, 0, 1], [1.5, -s.hip * 0.4, 1], [2, 0, 1], [2.5, s.hip * 0.45, 1], [3.5, -s.hip * 0.45, 1], ...hips],
        'upper.rot': [[0, 0, 1], [2, 0, 1], [2.5, s.lean * 0.45, 1], [3.5, -s.lean * 0.45, 1], ...swing(4, HALF, s.lean, -s.lean)],
        'head.rot': tilt(s.tilt),
        'hairBack.rot': tilt(s.tilt),
        'head.ty': pulse(0, HALF, 2.6, -1),
        'hairBack.ty': pulse(0, HALF, 3, -1.4),
        'armL.rot': armKeys(left, 0, 1, 0),
        'elbowL.rot': armKeys(left, 1, 1, 0.06),
        'wristL.rot': armKeys(left, 2, 1, 0.1),
        'armR.rot': armKeys(right, 0, -1, 0),
        'elbowR.rot': armKeys(right, 1, -1, 0.06),
        'wristR.rot': armKeys(right, 2, -1, 0.1),
        // Hips go right on 4 and 6, left on 5 and 7: the other foot is free.
        'footL.ty': step([4, 6], -s.lift),
        'footR.ty': step([5, 7], -s.lift),
        'footL.tx': step([4, 6], s.cross),
        'footR.tx': step([5, 7], -s.cross),
        'shoeL.rot': step([4, 6], -16),
        'shoeR.rot': step([5, 7], 16),
        'browL.ty': pulse(0, HALF, -2.4, -4),
        'browR.ty': pulse(0, HALF, -2.4, -4),
        'shadow.sx': pulse(0, HALF, 1.05, 0.98),
        'fx.heart': [[0, 0], [2.05, 0, 6], [2.5, 1, 1], [3, 0.9, 1], [3.4, 1, 3], [3.8, 0]],
      },
      beat
    ),
  };
}

/** Fewer and smaller moves while the mascot talks: weight from foot to foot, forearms in the groove. */
function humanSway(s: Style, bpm: number): Clip {
  const beat = 60_000 / bpm;
  const turn = (a: number, b: number): BeatKey[] => [[0, a, 1], [1, b, 1], [2, a, 1], [3, b, 1], [4, a]];
  const side = (k: number): BeatKey[] => turn(k, -k);
  const at = (keys: readonly BeatKey[]) => keysToTrack(keys, beat);
  const soft = pulse(0, 4, s.bounce * 0.5, 0.8);
  const closed = (keys: readonly BeatKey[]) => at([...keys, [4, keys[0][1]]]);
  return {
    duration: 4 * beat,
    beat,
    mouth: s.mouth === 'Smirk' ? 'Smirk' : 'Encourage_Warm',
    eyes: 'Open',
    staticAt: 0,
    saccade: { rx: 1.2, ry: 0.5, every: [1200, 2400] },
    lag: { 'head.rot': beat * 0.2, 'hairBack.rot': beat * 0.35, 'elbowL.rot': beat * 0.15, 'elbowR.rot': beat * 0.15 },
    tracks: {
      'upper.tx': at(side(s.hip * 0.55)),
      'upper.rot': at(side(s.lean * 0.55)),
      'upper.ty': closed(soft),
      kneeL: [[0, 1]],
      kneeR: [[0, 1]],
      'head.rot': at(side(s.tilt * 0.4)),
      'hairBack.rot': at(side(s.tilt * 0.4)),
      // One forearm folds in front of the waist as the other swings low, on the same beat as the knees.
      'armL.rot': at(turn(SWAY_FOLD[0], SWAY_LOW[0])),
      'elbowL.rot': at(turn(SWAY_FOLD[1], SWAY_LOW[1])),
      'wristL.rot': at(turn(SWAY_FOLD[2], SWAY_LOW[2])),
      'armR.rot': at(turn(-SWAY_LOW[0], -SWAY_FOLD[0])),
      'elbowR.rot': at(turn(-SWAY_LOW[1], -SWAY_FOLD[1])),
      'wristR.rot': at(turn(-SWAY_LOW[2], -SWAY_FOLD[2])),
      'browL.ty': [[0, -2]],
      'browR.ty': [[0, -2]],
    },
  };
}

/** No elbows or knees to bend: flippers, tail and the whole round body do the work. */
function dugongDance(bpm: number): Clip {
  const beat = 60_000 / bpm;
  const flipL = [[0, -34, 2], [0.45, -62, 1], [1, -34, 2], [1.45, -62, 1]] as const;
  const flipR = [[0, 30, 2], [0.45, 56, 1], [1, 30, 2], [1.45, 56, 1]] as const;
  return {
    duration: DANCE_BEATS * beat,
    beat,
    mouth: 'Happy_Open',
    eyes: 'Happy_Arc',
    staticAt: HEART_BEAT * beat,
    saccade: null,
    lag: { 'head.rot': 50 },
    tracks: {
      ...mirrored(
        {
          'body.ty': pulse(0, HALF, 0, -13),
          'body.sy': pulse(0, HALF, 0.95, 1.035),
          'body.sx': pulse(0, HALF, 1.045, 0.975),
          'upper.rot': [[0, 0, 1], [2, 0, 1], [2.5, 2.4, 1], [3.5, -2.4, 1], ...swing(4, HALF, 5, -5)],
          'head.rot': [[0, 0, 1], [2, 0, 1], [2.5, -3, 1], [3.5, 3, 1], ...swing(4, HALF, -4, 4)],
          'tail.rot': swing(0, HALF, 17, -17),
          'snout.ty': pulse(0, HALF, 0.8, -1.8),
          'browL.ty': [[0, -4]],
          'browR.ty': [[0, -4]],
          'shadow.sx': pulse(0, HALF, 1.03, 0.88),
          'shadow.opacity': pulse(0, HALF, 1, 0.82),
          lidLow: [[0, 1]],
          'fx.heart': [[0, 0], [2.05, 0, 6], [2.5, 1, 1], [3, 0.9, 1], [3.4, 1, 3], [3.8, 0]],
        },
        beat
      ),
      // The two flippers have different shapes, so their second half is written out instead of mirrored.
      'armL.rot': keysToTrack(
        [
          ...flipL, [2, -92, 1], [2.5, -84, 1], [3, -92, 1], [3.5, -86, 2],
          [4, 58, 1], [4.5, 44, 2], [5, -20, 1], [5.5, -8, 2], [6, 34, 1], [6.5, 4, 1], [7, 34, 1], [7.5, 0, 1],
          ...flipL.map(([b, v, e]) => [b + 8, v, e] as BeatKey), [10, -92, 1], [10.5, -84, 1], [11, -92, 1], [11.5, -86, 2],
          [12, -20, 1], [12.5, -8, 2], [13, 58, 1], [13.5, 44, 2], [14, -60, 2], [14.25, -78, 1], [14.5, -60, 2], [14.75, -78, 1], [15, -60, 2], [15.25, -78, 1], [15.5, -56, 1],
          [16, -34],
        ],
        beat
      ),
      'armR.rot': keysToTrack(
        [
          ...flipR, [2, 82, 1], [2.5, 74, 1], [3, 82, 1], [3.5, 76, 2],
          [4, 18, 1], [4.5, 6, 2], [5, -78, 1], [5.5, -62, 2], [6, 54, 2], [6.25, 70, 1], [6.5, 54, 2], [6.75, 70, 1], [7, 54, 2], [7.25, 70, 1], [7.5, 50, 1],
          ...flipR.map(([b, v, e]) => [b + 8, v, e] as BeatKey), [10, 82, 1], [10.5, 74, 1], [11, 82, 1], [11.5, 76, 2],
          [12, -78, 1], [12.5, -62, 2], [13, 18, 1], [13.5, 6, 2], [14, -40, 1], [14.5, -6, 1], [15, -40, 1], [15.5, 0, 1],
          [16, 30],
        ],
        beat
      ),
    },
  };
}

function dugongSway(bpm: number): Clip {
  const beat = 60_000 / bpm;
  const at = (keys: readonly BeatKey[]) => keysToTrack(keys, beat);
  const side = (k: number) => at([[0, k, 1], [1, -k, 1], [2, k, 1], [3, -k, 1], [4, k]]);
  return {
    duration: 4 * beat,
    beat,
    mouth: 'Encourage_Warm',
    eyes: 'Open',
    staticAt: 0,
    saccade: { rx: 1.2, ry: 0.5, every: [1200, 2400] },
    lag: { 'head.rot': beat * 0.2, 'tail.rot': beat * 0.3 },
    tracks: {
      'body.ty': at([[0, 0, 1], [1, -6, 1], [2, 0, 1], [3, -6, 1], [4, 0]]),
      'upper.rot': side(1.8),
      'head.rot': side(-1.6),
      'tail.rot': side(8),
      'armL.rot': side(9),
      'armR.rot': side(8),
      'browL.ty': [[0, -2.5]],
      'browR.ty': [[0, -2.5]],
      lidLow: [[0, 0.5]],
    },
  };
}

export type DanceClips = Record<'victory-dance' | 'victory-sway', Clip>;

export function danceClips(id: MascotId): DanceClips {
  const bpm = DANCE_BPM[id];
  if (id === 'dugong') return { 'victory-dance': dugongDance(bpm), 'victory-sway': dugongSway(bpm) };
  return { 'victory-dance': humanDance(STYLE[id], bpm), 'victory-sway': humanSway(STYLE[id], bpm) };
}
