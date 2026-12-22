/**
 * Victory dance (MOTION_SPEC_V1_9): the "simple Brazil dance", timed from the reference recording.
 * One forearm crosses the chest on the diagonal with the fist at the chin while the other arm drops low
 * beside the hip; they keep trading places, and the foot under the crossing arm digs its heel. Eight beats
 * hold the sides for 2, 2, 2, 1 and 1 beats, then the same eight are mirrored. Keys are written in beats, so
 * every character dances at the tempo of its own song. Arm angles count outwards, like engine/arm.ts.
 */
import { DANCE_BPM } from '../../tempo';
import type { MascotId } from '../../types';
import type { Channel, Clip, EaseId, Gesture, Key, MouthShape, Track } from './types';

export const DANCE_BEATS = 16;
const HALF = DANCE_BEATS / 2;
/** Beat on which the sides are swapped: slow, slow, slow, quick, quick. The right arm crosses first. */
export const SWAPS = [0, 2, 4, 6, 7] as const;
/** The three moves of eight beats, as [from, to]. */
export const PHASES = { running: [0, 4], heel: [4, 6], pump: [6, 8] } as const;
/** Heel out, arm across: held still with reduced motion. */
export const STILL_BEAT = 5;

type Tracks = Partial<Record<Channel, Track>>;
/** [beat, value, easing]. */
type BeatKey = readonly [number, number, EaseId?];
/** Shoulder, elbow and wrist, outwards. */
type Arm = readonly [number, number, number];

interface Style {
  /** Units the hips drop on the beat (the knees bend to match), and squash-and-stretch on top of it. */
  bounce: number;
  squash: number;
  /** How high the free foot is lifted, and how far out its heel digs. */
  lift: number;
  dig: number;
  /** Hip swing along the diagonal: units sideways and degrees. */
  hip: number;
  lean: number;
  /** Head tilt in degrees. */
  tilt: number;
  /** Forearm pump between beats, in degrees. */
  pump: number;
  /** Units added to the reach of the heart elbows, and how crooked the heart is held. */
  heart: number;
  crooked: number;
  /** How an arm arrives: 2 snaps, 1 flows. */
  snap: EaseId;
  mouth: MouthShape;
  smile: boolean;
}

const STYLE: Readonly<Record<Exclude<MascotId, 'dugong'>, Style>> = {
  // Koplo hips, laughing.
  nath: { bounce: 11, squash: 0.02, lift: 17, dig: 11, hip: 11, lean: 5.4, tilt: 7, pump: 13, heart: 6, crooked: 0, snap: 1, mouth: 'Happy_Open', smile: true },
  // Quick, a little cheeky; her heart hangs crooked on purpose.
  jejes: { bounce: 11.5, squash: 0.018, lift: 18, dig: 9, hip: 7, lean: 4.2, tilt: 8, pump: 14, heart: 0, crooked: 7, snap: 2, mouth: 'Smirk', smile: false },
  // Everything at full power.
  vanvan: { bounce: 17, squash: 0.045, lift: 23, dig: 12, hip: 8, lean: 5, tilt: 6, pump: 18, heart: 2, crooked: 0, snap: 2, mouth: 'Happy_Open', smile: true },
  // Smooth and small, never late.
  zazam: { bounce: 8.5, squash: 0.01, lift: 12, dig: 8, hip: 6.5, lean: 3.2, tilt: 4, pump: 9, heart: 0, crooked: 0, snap: 1, mouth: 'Encourage_Warm', smile: false },
};

/** Fist at the chin, elbow away from the body. */
const CHIN: Arm = [14, -138, -16];
/** Fist at the other shoulder: the longest diagonal. */
const FAR: Arm = [-18, -112, -18];
/** Forearm flat across the chest. */
const BAR: Arm = [-4, -98, -6];
/** Both forearms pass each other in front of the chest. */
const PASS: Arm = [16, -92, 0];
/** The other arm: low, beside the hip. */
const LOW: Arm = [36, -18, 12];
const FLUNG: Arm = [52, -10, 16];
const HEART: Arm = [74, -146, -24];
const SWAY_FOLD: Arm = [34, -112, -8];
const SWAY_LOW: Arm = [26, -22, 8];

const keysToTrack = (keys: readonly BeatKey[], beat: number): Track => keys.map(([b, v, e]) => [b * beat, v, e] as Key);

/** Down on the beat, up between beats. */
const pulse = (from: number, to: number, low: number, high: number, down: EaseId = 1): BeatKey[] => {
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

/** The first eight beats, then the same with left and right swapped. */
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

/** Key poses of one arm through the eight beats. `lag` lets the forearm and the hand arrive later. */
function armKeys(poses: readonly (readonly [number, Arm, EaseId])[], joint: 0 | 1 | 2, out: 1 | -1, lag: number): BeatKey[] {
  return poses.map(([b, arm, e]) => [b === 0 ? 0 : b + lag, out * arm[joint], e] as BeatKey);
}

/**
 * One arm through the eight beats. It crosses on every second swap; in between it swings low. On each half
 * beat it pumps along the diagonal, so the hands never stand still.
 */
function armPath(crossesFirst: boolean, s: Style): (readonly [number, Arm, EaseId])[] {
  const keys: (readonly [number, Arm, EaseId])[] = [];
  SWAPS.forEach((at, i) => {
    const until = SWAPS[i + 1] ?? HALF;
    const across = (i % 2 === 0) === crossesFirst;
    const high = at >= PHASES.pump[0] ? BAR : at >= PHASES.heel[0] ? FAR : CHIN;
    const low = at >= PHASES.heel[0] && at < PHASES.pump[0] ? FLUNG : LOW;
    const up = (by: number): Arm => (across ? [high[0] + by * 0.3, high[1] - by * 0.7, high[2]] : [low[0] + by * 0.7, low[1] - by * 0.4, low[2] + 4]);
    const rest = up(0);
    for (let b = at; b < until; b += 1) {
      if (at === PHASES.pump[0] || at === 7) keys.push([b, rest, 2], [b + 0.25, up(s.pump), 1], [b + 0.5, rest, 1]);
      else if (b + 1 < until) keys.push([b, rest, 1], [b + 0.5, up(s.pump), 1]);
      else keys.push([b, rest, 1], [b + 0.42, up(s.pump * 0.8), 1]);
    }
    keys.push([until - 0.24, PASS, s.snap]);
  });
  return keys;
}

type FootKeys = { ty: BeatKey[]; tx: BeatKey[]; rot: BeatKey[] };
/** The foot under the crossing arm. `out` points away from the other foot. */
function footPath(crossesFirst: boolean, s: Style, out: 1 | -1): FootKeys {
  const ty: BeatKey[] = [];
  const tx: BeatKey[] = [];
  const rot: BeatKey[] = [];
  const at = (b: number, lift: number, away: number, toe: number, e: EaseId = 1) => {
    ty.push([b, -lift, e]);
    tx.push([b, out * away, e]);
    rot.push([b, -out * toe, e]);
  };
  if (!crossesFirst) at(0, 0, 0, 0, 0);
  SWAPS.forEach((b, i) => {
    if ((i % 2 === 0) !== crossesFirst) return;
    if (b < PHASES.heel[0]) {
      // Running man: knee up on the first beat, heel down on the second.
      if (b > 0) at(b - 0.4, 0, 0, 0, 2);
      at(b, s.lift, s.dig * 0.3, -10);
      at(b + 0.42, s.lift * 0.7, s.dig * 0.7, 6, 3);
      at(b + 0.95, 0, s.dig, 24, 0);
      at(b + 1.35, 0, s.dig, 24);
      at(b + 1.6, s.lift * 0.25, s.dig * 0.4, 6, 3);
      at(b + 1.85, 0, 0, 0, 0);
    } else if (b < PHASES.pump[0]) {
      // Heel out to the side, twice.
      at(b - 0.42, 0, 0, 0, 2);
      at(b - 0.2, s.lift * 0.6, s.dig, 8, 3);
      at(b, 0, s.dig * 1.7, 28, 0);
      at(b + 0.35, 0, s.dig * 1.7, 28);
      at(b + 0.62, s.lift * 0.6, s.dig * 1.3, 4, 3);
      at(b + 0.95, 0, s.dig * 1.7, 28, 0);
      at(b + 1.35, 0, s.dig * 1.7, 28);
      at(b + 1.58, s.lift * 0.35, s.dig * 0.6, 4, 3);
      at(b + 1.8, 0, 0, 0, 0);
    } else {
      at(b - 0.18, 0, 0, 0, 2);
      at(b + 0.14, s.lift * 0.75, s.dig * 0.4, -12);
      at(b + 0.36, s.lift * 0.6, s.dig * 0.4, -10, 3);
      at(b + 0.62, 0, 0, 0, 0);
    }
  });
  return { ty, tx, rot };
}

/** Along the diagonal: low and in on the beat, high and out between beats; `k` per phase [running, heel, pump]. */
function diagonal(inner: readonly [number, number, number], outer: readonly [number, number, number]): BeatKey[] {
  const keys: BeatKey[] = [];
  SWAPS.forEach((at, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const phase = at >= PHASES.pump[0] ? 2 : at >= PHASES.heel[0] ? 1 : 0;
    for (let b = at; b < (SWAPS[i + 1] ?? HALF); b += 1) keys.push([b, side * inner[phase], 1], [b + 0.5, side * outer[phase], 1]);
  });
  return keys;
}

function humanDance(s: Style, bpm: number): Clip {
  const beat = 60_000 / bpm;
  const [left, right] = [armPath(false, s), armPath(true, s)];
  const [footL, footR] = [footPath(false, s, -1), footPath(true, s, 1)];
  // Hips and head go over the foot that carries the weight: away from the crossing arm.
  const tilt = diagonal([s.tilt * 0.45, s.tilt * 1.35, s.tilt * 0.3], [s.tilt, s.tilt * 1.1, s.tilt * 0.9]);
  return {
    duration: DANCE_BEATS * beat,
    beat,
    mouth: s.mouth,
    eyes: s.smile ? 'Happy_Arc' : 'Open',
    staticAt: STILL_BEAT * beat,
    saccade: null,
    lag: { 'hairBack.rot': 70, 'hairBack.ty': 60 },
    tracks: mirrored(
      {
        'upper.ty': pulse(0, HALF, s.bounce, 0),
        kneeL: [[0, 1]],
        kneeR: [[0, 1]],
        'body.sy': pulse(0, HALF, 1 - s.squash, 1 + s.squash * 0.7),
        'body.sx': pulse(0, HALF, 1 + s.squash * 0.8, 1 - s.squash * 0.5),
        'torso.sy': pulse(0, HALF, 0.986, 1.016),
        'upper.tx': diagonal([s.hip * 0.15, s.hip * 1.1, s.hip * 0.1], [s.hip, s.hip * 1.35, s.hip * 0.8]),
        'upper.rot': diagonal([s.lean * 0.3, s.lean * 1.45, s.lean * 0.2], [s.lean, s.lean * 1.15, s.lean * 0.9]),
        'head.rot': tilt,
        'hairBack.rot': tilt,
        'head.ty': pulse(0, HALF, 2.6, -1),
        'hairBack.ty': pulse(0, HALF, 3, -1.4),
        'armL.rot': armKeys(left, 0, 1, 0),
        'elbowL.rot': armKeys(left, 1, 1, 0.04),
        'wristL.rot': armKeys(left, 2, 1, 0.08),
        'armR.rot': armKeys(right, 0, -1, 0),
        'elbowR.rot': armKeys(right, 1, -1, 0.04),
        'wristR.rot': armKeys(right, 2, -1, 0.08),
        'footL.ty': footL.ty,
        'footR.ty': footR.ty,
        'footL.tx': footL.tx,
        'footR.tx': footR.tx,
        'shoeL.rot': footL.rot,
        'shoeR.rot': footR.rot,
        'browL.ty': pulse(0, HALF, -2.4, -4),
        'browR.ty': pulse(0, HALF, -2.4, -4),
        'shadow.sx': pulse(0, HALF, 1.05, 0.98),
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

/** No elbows or knees to bend: one flipper folds over the belly, the other flaps out, and the body rides the diagonal. */
function dugongDance(bpm: number): Clip {
  const beat = 60_000 / bpm;
  // The two flippers have different shapes, so all sixteen beats are written out instead of mirrored.
  const flipper = (across: number, up: number, out: number, flap: number, crossesFirst: boolean): BeatKey[] => {
    const keys: BeatKey[] = [];
    for (const from of [0, HALF]) {
      SWAPS.forEach((at, i) => {
        const folded = (i % 2 === 0) === (crossesFirst === (from === 0));
        for (let b = at; b < (SWAPS[i + 1] ?? HALF); b += 1) keys.push([from + b, folded ? across : out, 1], [from + b + 0.45, folded ? up : flap, 2]);
      });
    }
    return [...keys, [DANCE_BEATS, keys[0][1]]];
  };
  return {
    duration: DANCE_BEATS * beat,
    beat,
    mouth: 'Happy_Open',
    eyes: 'Happy_Arc',
    staticAt: STILL_BEAT * beat,
    saccade: null,
    lag: { 'head.rot': 50 },
    tracks: {
      ...mirrored(
        {
          'body.ty': pulse(0, HALF, 0, -15),
          'body.sy': pulse(0, HALF, 0.95, 1.035),
          'body.sx': pulse(0, HALF, 1.045, 0.975),
          'upper.tx': diagonal([0, 5, 0], [9, 9, 7]),
          'upper.rot': diagonal([1.5, 7, 1], [6, 6, 5]),
          'head.rot': diagonal([1, 3, 1], [3, 2, 3]),
          'tail.rot': diagonal([-15, -17, -15], [12, 14, 12]),
          'snout.ty': pulse(0, HALF, 0.8, -1.8),
          'browL.ty': [[0, -4]],
          'browR.ty': [[0, -4]],
          'shadow.sx': pulse(0, HALF, 1.03, 0.88),
          'shadow.opacity': pulse(0, HALF, 1, 0.82),
          lidLow: [[0, 1]],
        },
        beat
      ),
      'armL.rot': keysToTrack(flipper(-90, -72, 40, 66, false), beat),
      'armR.rot': keysToTrack(flipper(80, 64, -38, -74, true), beat),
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

/**
 * Hands to a heart: the answer to a tap and a sweet moment while idle. Absolute poses that fade in over
 * whatever the arms were doing, so it works with a hand on the hip or a book in both hands.
 */
export function heartGesture(id: MascotId): Gesture {
  const at = { duration: 1900, weight: [[0, 0, 1], [320, 1], [1390, 1, 1], [1900, 0]] as Track };
  const size: Track = [[0, 0], [190, 0, 6], [430, 1, 1], [700, 0.9, 1], [960, 1.04, 1], [1220, 0.92, 1], [1390, 1, 3], [1590, 0]];
  if (id === 'dugong') {
    return {
      ...at,
      mouth: 'Happy_Open',
      eyes: 'Happy_Arc',
      tracks: { 'armL.rot': [[0, -92, 1], [700, -86, 1], [1200, -92]], 'armR.rot': [[0, 82, 1], [700, 76, 1], [1200, 82]], 'fx.heart': size },
    };
  }
  const s = STYLE[id];
  const pose = (side: 1 | -1): Arm => [HEART[0] + s.heart + side * s.crooked, HEART[1] - side * s.crooked * 0.5, HEART[2]];
  const [l, r] = [pose(1), pose(-1)];
  const hold = (v: number, by = 0): Track => [[0, v, 1], [700, v + by, 1], [960, v, 1], [1220, v + by, 1], [1390, v]];
  return {
    ...at,
    mouth: s.mouth,
    eyes: s.smile ? 'Happy_Arc' : 'Open',
    tracks: {
      'armL.rot': hold(l[0], 4), 'elbowL.rot': hold(l[1]), 'wristL.rot': hold(l[2]),
      'armR.rot': hold(-r[0], -4), 'elbowR.rot': hold(-r[1]), 'wristR.rot': hold(-r[2]),
      'head.rot': [[0, s.crooked ? 7 : 4]],
      prop: [[0, 0]],
      'fx.heart': size,
    },
  };
}

export type DanceClips = Record<'victory-dance' | 'victory-sway', Clip>;

export function danceClips(id: MascotId): DanceClips {
  const bpm = DANCE_BPM[id];
  if (id === 'dugong') return { 'victory-dance': dugongDance(bpm), 'victory-sway': dugongSway(bpm) };
  return { 'victory-dance': humanDance(STYLE[id], bpm), 'victory-sway': humanSway(STYLE[id], bpm) };
}
