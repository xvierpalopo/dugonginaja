/**
 * Three dances of their own (MOTION_SPEC_V1_8), each written down from a recording, beat by beat:
 * nath the Brazil step of “Body Pata Pata”, jejes the hand-over-mouth sweep of “Ai Đưa Em Về”, zazam the
 * fists, finger guns and camera of “Kasih Tau Mama”. Beat 0 of a dance is beat 0 of its song, so the big
 * moments land where the dancers put them. `drop` is how far the hips come down; the knees follow.
 */
import { flipped, keysToTrack, mirrored, pulse, type Arm, type BeatKey, type BeatTracks } from './beats';
import type { Clip, EaseId, MouthShape, Track } from './types';

/** Beats of one round, and the pose that stands for the dance when motion is reduced. */
export const ROUNDS = { nath: 16, jejes: 32, zazam: 32 } as const;
export const STILLS = { nath: 4.5, jejes: 2.5, zazam: 12 } as const;

/** [beat, left arm, right arm, easing]. */
type ArmStep = readonly [number, Arm, Arm, EaseId?];
/** [beat, drop, sideways, lean, head tilt, easing]. Right is positive. */
type BodyStep = readonly [number, number, number, number, number, EaseId?];
/** [beat, lift, outwards, toes up, easing]. */
type FootStep = readonly [number, number, number, number, EaseId?];
/** [beat, mouth, beats]. */
type Face = readonly [number, MouthShape, number];

/** The forearm and the hand arrive a moment after the upper arm. */
const LAG = [0, 0.03, 0.06] as const;
function arms(steps: readonly ArmStep[]): BeatTracks {
  const joint = (side: 1 | 2, j: 0 | 1 | 2): BeatKey[] => steps.map((s) => [s[0] === 0 ? 0 : s[0] + LAG[j], (side === 1 ? 1 : -1) * s[side][j], s[3] ?? 1]);
  return {
    'armL.rot': joint(1, 0), 'elbowL.rot': joint(1, 1), 'wristL.rot': joint(1, 2),
    'armR.rot': joint(2, 0), 'elbowR.rot': joint(2, 1), 'wristR.rot': joint(2, 2),
  };
}

function body(steps: readonly BodyStep[]): BeatTracks {
  const at = (of: (s: BodyStep) => number): BeatKey[] => steps.map((s) => [s[0], of(s), s[5] ?? 1]);
  const tilt = at((s) => s[4]);
  return {
    'upper.ty': at((s) => s[1]),
    'upper.tx': at((s) => s[2]),
    'upper.rot': at((s) => s[3]),
    'head.rot': tilt,
    'hairBack.rot': tilt,
    'body.sy': at((s) => 1.012 - s[1] * 0.0022),
    'body.sx': at((s) => 0.992 + s[1] * 0.0016),
    'shadow.sx': at((s) => 0.98 + s[1] * 0.005),
  };
}

function feet(left: readonly FootStep[], right: readonly FootStep[]): BeatTracks {
  const at = (steps: readonly FootStep[], of: (s: FootStep) => number): BeatKey[] => steps.map((s) => [s[0], of(s), s[4] ?? 1]);
  return {
    'footL.ty': at(left, (s) => -s[1]), 'footL.tx': at(left, (s) => -s[2]), 'shoeL.rot': at(left, (s) => s[3]),
    'footR.ty': at(right, (s) => -s[1]), 'footR.tx': at(right, (s) => s[2]), 'shoeR.rot': at(right, (s) => -s[3]),
  };
}

const KNEES = { kneeL: [[0, 1]] as Track, kneeR: [[0, 1]] as Track };
const HAIR = { 'hairBack.rot': 70, 'hairBack.ty': 60 } as const;
const faces = (list: readonly Face[], beat: number, rounds: readonly number[] = [0]) =>
  rounds.flatMap((from) => list.map(([b, shape, len]) => [(from + b) * beat, shape, len * beat] as const));
const later = (keys: BeatTracks, by: number): BeatTracks =>
  Object.fromEntries(Object.entries(keys).map(([ch, track]) => [ch, track!.map(([b, v, e]) => [b + by, v, e] as BeatKey)]));
const kept = (keys: BeatTracks, on: (beat: number) => boolean): BeatTracks => Object.fromEntries(Object.entries(keys).map(([ch, track]) => [ch, track!.filter(([b]) => on(b))]));
const joined = (...parts: readonly BeatTracks[]): BeatTracks => {
  const out: Record<string, BeatKey[]> = {};
  for (const part of parts) for (const [ch, keys] of Object.entries(part)) (out[ch] ??= []).push(...keys!);
  return out;
};

/* ---------- nath: Brazil step, two slow and two quick ---------- */

/** Beats on which a new arm is across: slow, slow, slow, quick, quick. The quick ones fall between the beats. */
export const NATH_HITS = [0, 2, 4, 5.5, 6.5] as const;

export function nathDance(bpm: number): Clip {
  const beat = 60_000 / bpm;
  /** Forearm on the diagonal, hand past the other cheek; then to the nose; then a little out again. */
  const FAR: Arm = [-6, -128, -24];
  const NOSE: Arm = [-16, -148, -10];
  const AWAY: Arm = [-10, -136, -12];
  const LIPS: Arm = [-16, -150, -4];
  const PASS: Arm = [6, -92, 0];
  const LOW: Arm = [28, -14, 10];
  const SWING: Arm = [38, -20, 14];
  const FLUNG: Arm = [68, 14, 16];
  const half = joined(
    arms([
      [0, LOW, FAR], [0.5, SWING, NOSE], [1, LOW, AWAY], [1.5, PASS, PASS, 2],
      [2, FAR, LOW], [2.5, NOSE, SWING], [3, AWAY, LOW], [3.5, PASS, PASS, 2],
      [4, LOW, FAR], [4.5, SWING, NOSE], [5, PASS, PASS],
      [5.5, LIPS, FLUNG], [6, PASS, PASS], [6.5, FLUNG, LIPS], [7, PASS, PASS, 1], [7.5, AWAY, SWING],
    ]),
    // Weight on the foot that stays down: away from the arm that crosses.
    body([
      [0, 10, -11, -6, -7], [0.5, 2, -15, -9, -9], [1, 9, -9, -4, -5], [1.5, 1, 0, 0, 0],
      [2, 10, 11, 6, 7], [2.5, 2, 15, 9, 9], [3, 9, 9, 4, 5], [3.5, 1, 0, 0, 0],
      [4, 10, -11, -6, -7], [4.5, 2, -15, -9, -9], [5, 3, 0, 0, 0],
      [5.5, 13, 11, 8, 9], [6, 1, 0, 0, 0], [6.5, 13, -11, -8, -9], [7, 1, 0, 0, 0], [7.5, 5, 6, 3, 4],
    ]),
    feet(
      [[0, 0, 0, 0, 0], ...slowFoot(2), ...quickFoot(5.5), [7.6, 0, 0, 0, 2]],
      [...slowFoot(0), ...slowFoot(4).slice(0, 4), [5.2, 0, 0, 0, 0], ...quickFoot(6.5)]
    ),
    { 'browL.ty': pulse(0, 8, -2.4, -4), 'browR.ty': pulse(0, 8, -2.4, -4), 'head.ty': pulse(0, 8, 2.6, -1), 'torso.sy': pulse(0, 8, 0.986, 1.016) }
  );
  return {
    duration: ROUNDS.nath * beat,
    beat,
    anchored: true,
    armsFront: true,
    mouth: 'Encourage_Warm',
    mutter: faces([[0, 'Happy_Open', 1.3], [2, 'Happy_Open', 1.3], [4, 'Happy_Open', 0.9], [5.4, 'Wow_O', 0.5], [6.4, 'Happy_Open', 0.6]], beat, [0, 8]),
    eyes: 'Happy_Arc',
    staticAt: STILLS.nath * beat,
    saccade: null,
    lag: HAIR,
    tracks: { ...mirrored(half, beat, ROUNDS.nath / 2), ...KNEES },
  };
}
/** Knee up on the beat, heel dug in after it, a small lift, and home. */
function slowFoot(h: number): FootStep[] {
  const up: FootStep = [h, 20, 3, -10];
  const rest: FootStep[] = [[h + 0.45, 0, 9, 26, 0], [h + 0.75, 0, 9, 26, 1], [h + 1.02, 7, 7, 10, 3], [h + 1.45, 0, 0, 0, 0]];
  return h === 0 ? [up, ...rest] : [[h - 0.4, 0, 0, 0, 2], up, ...rest];
}
/** The ball of the foot lets go and the toes point out. */
const quickFoot = (h: number): FootStep[] => [[h - 0.3, 0, 0, 0, 2], [h, 6, 13, 20], [h + 0.2, 5, 13, 18, 3], [h + 0.5, 0, 0, 0, 0]];

/* ---------- jejes: hand over the mouth, sweep, cross, open ---------- */

/** One phrase of the reference is four beats; the groove begins where the bass drops. */
export const JEJES_PARTS = { phrase: 4, groove: 16, turned: 24 } as const;

export function jejesDance(bpm: number): Clip {
  const beat = 60_000 / bpm;
  const HUSH: Arm = [-15, -146, 8];
  const HIGH: Arm = [146, 6, 8];
  const SWEEP: Arm = [-14, -44, -12];
  const CROSS: Arm = [-15, -114, -14];
  const OPEN: Arm = [62, -92, 0];
  const FIST_UP: Arm = [18, -144, -6];
  const FIST_OUT: Arm = [72, -116, 8];
  const { groove, turned } = JEJES_PARTS;

  const phrase = joined(
    arms([
      [0, HUSH, SWEEP], [0.5, HUSH, HIGH], [1, HUSH, SWEEP], [1.5, CROSS, CROSS],
      [2, OPEN, OPEN], [2.5, CROSS, CROSS], [3, OPEN, OPEN], [3.5, HUSH, HIGH],
    ]),
    body([
      [0, 16, -10, -10, -4], [0.5, 1, 4, 3, -8], [1, 16, -10, -10, -4], [1.5, 1, 0, 0, 4],
      [2, 18, 0, 0, 0], [2.5, 1, 0, 0, -4], [3, 18, 0, 0, 0], [3.5, 1, 4, 3, -8],
    ]),
    feet(
      [[0, 0, 0, 0], [2, 0, 5, 0], [3, 0, 5, 0], [3.5, 0, 0, 0]],
      // The heel of the sweeping side comes up as the arm flies up.
      [[0, 0, 4, 0], [0.5, 0, 6, 20], [1, 0, 4, 0], [1.5, 0, 2, 0], [2, 0, 5, 0], [3, 0, 5, 0], [3.5, 0, 6, 20]]
    ),
    {
      'head.ty': [[0, 20, 1], [0.5, 18, 1], [1, 20, 1], [1.5, -1, 1], [2, 2, 1], [2.5, -1, 1], [3, 2, 1], [3.5, 18, 1]],
      // The face comes down to the hand: an arm of the rig ends at the chin.
      'head.tx': [[0, -9, 1], [0.5, -9, 1], [1, -9, 1], [1.5, 0, 1], [3, 0, 1], [3.5, -9, 1]],
      // A small hop under every cross.
      'body.ty': [[0, 0, 0], [1.1, 0, 4], [1.5, -9, 3], [1.9, 0, 0], [2.1, 0, 4], [2.5, -9, 3], [2.9, 0, 0]],
      'browL.ty': [[0, -2, 1], [0.5, -5, 1], [1, -2, 1], [1.5, -5, 1], [2, -3, 1], [2.5, -5, 1], [3, -3, 1], [3.5, -5, 1]],
      'browR.ty': [[0, -2, 1], [0.5, -5, 1], [1, -2, 1], [1.5, -5, 1], [2, -3, 1], [2.5, -5, 1], [3, -3, 1], [3.5, -5, 1]],
    }
  );
  // Down through the middle on the beat, up and over to one side between beats, fists rolling.
  const sides = Array.from({ length: turned - groove }, (_, i) => [i, i % 2 === 0 ? 1 : -1] as const);
  const FISTS: Arm = [44, -128, 0];
  const swing = joined(
    arms(sides.flatMap(([b, s]): ArmStep[] => [[b, FISTS, FISTS], [b + 0.5, s > 0 ? FIST_UP : FIST_OUT, s > 0 ? FIST_OUT : FIST_UP]])),
    body(sides.flatMap(([b, s]): BodyStep[] => [[b, 15, s * 2, 0, 0], [b + 0.5, 2, s * 9, s * 6, s * 8]])),
    feet(
      sides.flatMap(([b, s]): FootStep[] => [[b, 0, 0, 0], [b + 0.5, s > 0 ? 10 : 0, s > 0 ? 3 : 0, s > 0 ? -12 : 0]]),
      sides.flatMap(([b, s]): FootStep[] => [[b, 0, 0, 0], [b + 0.5, s < 0 ? 10 : 0, s < 0 ? 3 : 0, s < 0 ? -12 : 0]])
    ),
    { 'head.ty': pulse(0, 8, 3, -1), 'head.tx': [[0, 0, 0]], 'body.ty': [[0, 0, 0]], 'browL.ty': pulse(0, 8, -3, -5), 'browR.ty': pulse(0, 8, -3, -5) }
  );
  const back = flipped(phrase);
  // The last raise is already on the side of the next round.
  const PICKUP = 3.4;
  const last = joined(kept(back, (b) => b < PICKUP), kept(phrase, (b) => b >= PICKUP));
  const round = joined(phrase, later(phrase, 4), later(phrase, 8), later(phrase, 12), later(swing, groove), later(back, turned), later(last, turned + 4));
  return {
    duration: ROUNDS.jejes * beat,
    beat,
    anchored: true,
    armsFront: true,
    // Her smirk hides behind the hand; the arms fly open and she laughs.
    mouth: 'Smirk',
    mutter: [
      ...faces([[1.4, 'Happy_Open', 1.95]], beat, [0, 4, 8, 12, turned, turned + 4]),
      ...faces([[0, 'Happy_Open', turned - groove - 0.1]], beat, [groove]),
    ],
    eyes: 'Open',
    staticAt: STILLS.jejes * beat,
    saccade: null,
    lag: HAIR,
    tracks: {
      ...Object.fromEntries(Object.entries(round).map(([ch, keys]) => [ch, keysToTrack([...keys!, [ROUNDS.jejes, keys![0][1]]], beat)])),
      ...KNEES,
    },
  };
}

/* ---------- zazam: fists, finger guns, “call me”, camera, slow motion ---------- */

/** From the caption of the reference: fist 2x, (fist, guns) 2x, fist 4x, “call me” 3x, camera, slow motion. */
export const ZAZAM_CUES = { fists: [0, 0.5, 3.5, 5, 6.5, 7, 7.5, 8], guns: [4, 5.5], call: [9, 10, 11], camera: 12, slow: [13, 15.5] } as const;

export function zazamDance(bpm: number): Clip {
  const beat = 60_000 / bpm;
  /** One fist lands on top of the other in front of the chest. */
  const ON_TOP: Arm = [24, -142, 0];
  const UNDER: Arm = [30, -120, 0];
  const RAISED: Arm = [-2, -148, -6];
  const LOWERED: Arm = [38, -94, 0];
  const GUN: Arm = [-21, -156, -30];
  const LOOSE: Arm = [16, -34, 4];
  const FORWARD: Arm = [24, -64, 0];
  const CALL: Arm = [148, 16, 18];
  const EAR: Arm = [70, 82, -10];
  const HIP: Arm = [44, -86, 0];
  const FRAME: Arm = [-21, -156, -30];
  const { fists, call, camera } = ZAZAM_CUES;

  const quick = [6.5, 7, 7.5].flatMap((b): ArmStep[] => [[b, UNDER, ON_TOP], [b + 0.25, LOWERED, RAISED]]);
  const half = joined(
    arms([
      [0, UNDER, ON_TOP], [0.25, LOWERED, RAISED], [0.5, UNDER, ON_TOP], [0.75, UNDER, ON_TOP],
      [1, LOOSE, FORWARD], [1.5, FORWARD, FORWARD], [2, FORWARD, LOOSE], [2.75, LOOSE, LOOSE], [3.2, LOWERED, RAISED],
      [3.5, UNDER, ON_TOP, 2], [4, GUN, GUN], [4.5, GUN, GUN], [4.75, LOWERED, RAISED],
      [5, UNDER, ON_TOP, 2], [5.5, GUN, GUN], [6, GUN, GUN], [6.25, LOWERED, RAISED],
      ...quick,
      [8, UNDER, ON_TOP], [8.25, UNDER, ON_TOP], [8.6, HIP, EAR],
      ...call.flatMap((b): ArmStep[] => [[b, HIP, CALL], [b + 0.25, HIP, CALL], [b + 0.6, HIP, EAR, 1]]),
      [camera, FRAME, CALL], [12.7, FRAME, CALL],
    ]),
    // Slow motion: both hands float down past the ears, wrists rolling.
    arms([
      [13.3, [138, 8, 20], [138, 8, -20]], [13.6, [124, 26, -20], [124, 26, 20]], [14, [104, 42, 20], [104, 42, -20]],
      [14.5, [82, 48, -20], [82, 48, 20]], [15, [58, 34, 20], [58, 34, -20]], [15.45, [36, -40, 0], [36, -40, 0]],
      // Already the other way round for the second half.
      [15.75, RAISED, LOWERED],
    ]),
    body([
      ...fists.slice(0, 2).flatMap((b): BodyStep[] => [[b, 9, 0, 0, 3], [b + 0.25, 2, 0, 0, -1]]),
      [1, 8, 7, 3, 4], [1.5, 1, 0, 0, 0], [2, 8, -7, -3, -4], [2.5, 1, 0, 0, 0], [3, 7, 0, 0, 0], [3.25, 1, 0, 0, -2],
      [3.5, 9, 0, 0, 3], [4, 0, -5, -4, -6], [4.5, 2, -6, -4, -7], [4.75, 1, 0, 0, -2],
      [5, 9, 0, 0, 3], [5.5, 0, 5, 4, 6], [6, 2, 6, 4, 7], [6.25, 1, 0, 0, -2],
      ...[6.5, 7, 7.5].flatMap((b): BodyStep[] => [[b, 9, 0, 0, 3], [b + 0.25, 2, 0, 0, -1]]),
      [8, 10, 0, 0, 4], [8.6, 1, -4, -3, -4],
      ...call.flatMap((b): BodyStep[] => [[b, 11, 8, 6, 6], [b + 0.5, 1, -3, -2, -3]]),
      [camera, 7, 9, 7, 10], [12.75, 7, 9, 7, 10],
      [13.1, 0, 0, 0, 0], [13.9, 6, -10, -6, -7], [15, 6, 10, 6, 7], [15.75, 1, 0, 0, -2],
    ]),
    feet(
      [[0, 0, 0, 0], [0.7, 0, 0, 0], [0.85, 6, 6, 4], [1, 0, 9, 12], [1.3, 0, 9, 12], [1.6, 0, 0, 0], [5.2, 0, 0, 0], [5.5, 0, 6, 18], [6, 0, 6, 18], [6.25, 0, 0, 0], [13.6, 0, 0, 0], [15, 3, 4, 8], [15.6, 0, 0, 0]],
      [
        [0, 0, 0, 0], [1.6, 0, 0, 0], [1.8, 6, 6, 4], [2, 0, 9, 12], [2.3, 0, 9, 12], [2.7, 0, 0, 0], [3.7, 0, 0, 0], [4, 0, 6, 18], [4.5, 0, 6, 18], [4.75, 0, 0, 0], [8.4, 0, 0, 0],
        ...call.flatMap((b): FootStep[] => [[b - 0.2, 8, 6, 8], [b, 0, 11, 24], [b + 0.35, 0, 11, 24]]),
        [11.8, 6, 8, 10], [camera, 0, 13, 26], [12.75, 0, 13, 26], [13.1, 0, 0, 0], [13.2, 0, 0, 0], [13.9, 3, 4, 8], [14.6, 0, 0, 0],
      ]
    ),
    {
      'head.ty': [...fists.flatMap((b): BeatKey[] => [[b, 4, 1], [b + 0.24, 0, 1]]), [camera, -2, 1], [13, 0, 1]],
      'torso.sy': [[0, 1, 1], [9, 1.01, 1], [13, 1.02, 1], [14.5, 0.99, 1], [15.8, 1, 1]],
      'browL.ty': [[0, -2, 1], [3.8, -2, 1], [4, -5, 1], [6.2, -3, 1], [9, -5, 1], [11.5, -4, 1], [13, -3, 1]],
      'browR.ty': [[0, -2, 1], [3.8, -2, 1], [4, -5, 1], [6.2, -3, 1], [9, -5, 1], [11.5, -4, 1], [13, -3, 1]],
      // The flash: a glint on the glasses, and he blinks into it.
      lid: [[0, 0, 0], [12.25, 0, 1], [12.4, 1, 0], [12.7, 1, 1], [12.9, 0, 0]],
      'fx.glint': [[0, 0, 0], [camera, 0, 4], [12.9, 1, 0], [12.91, 0, 0]],
    }
  );
  return {
    duration: ROUNDS.zazam * beat,
    beat,
    anchored: true,
    armsFront: true,
    mouth: 'Encourage_Warm',
    mutter: faces([[3.95, 'Smirk', 0.7], [5.45, 'Smirk', 0.7], [8.9, 'Happy_Open', 0.5], [9.9, 'Happy_Open', 0.5], [10.9, 'Happy_Open', 0.5], [11.9, 'Smirk', 1], [13, 'Happy_Open', 2.6]], beat, [0, 16]),
    eyes: 'Open',
    staticAt: STILLS.zazam * beat,
    saccade: null,
    lag: HAIR,
    tracks: { ...mirrored(half, beat, ROUNDS.zazam / 2), ...KNEES },
  };
}
