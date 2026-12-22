/**
 * Motion personalities (MOTION_SPEC_V1_3 §3–§4). Every character owns its clips, tempo, phase, blink,
 * reaction delay and idle quirks, so mascots mounted together never move in unison:
 * - idle periods have pairwise irrational ratios, so two loops never return to the same phase pair;
 * - start phases are frac(n·φ⁻¹), which spreads them without clustering.
 */
import type { MascotExpression, MascotId } from '../../types';
import { CLIPS, ENTER_LEAN } from './clips';
import { danceClips, heartGesture } from './dance';
import type { Channel, Clip, Key, MotionProfile, Poke, Quirk, Track } from './types';

const INV_PHI = (Math.sqrt(5) - 1) / 2;
const phaseOf = (n: number) => (n * INV_PHI) % 1;
const BASE_IDLE_MS = 4000;

type Tracks = Partial<Record<Channel, Track>>;

/** Keys as fractions of the loop → ms. */
const loop = (d: number, keys: readonly Key[]): Track => keys.map(([t, v, e]) => [t * d, v, e] as Key);
/** a → b → a, eased like a sine. */
const sway = (d: number, a: number, b: number): Track => [[0, a, 1], [d / 2, b, 1], [d, a]];
const scaleValues = (track: Track, k: number): Track => track.map(([t, v, e]) => [t, v * k, e] as Key);
const shift = (track: Track, by: number): Track => track.map(([t, v, e]) => [t, v + by, e] as Key);

/** The shared jump with a new height and a tail of its own: `after` keys replace everything past `from`. */
function happyClip(opts: {
  hop: number;
  duration: number;
  arms?: number;
  mouthSettle?: number;
  after?: Partial<Record<Channel, readonly Key[]>>;
  add?: Tracks;
}): Clip {
  const base = CLIPS.happy;
  const tracks: Tracks = {};
  for (const [ch, track] of Object.entries(base.tracks) as [Channel, Track][]) {
    let t = track;
    if (ch === 'body.ty') t = scaleValues(track, opts.hop);
    if (ch === 'shadow.sx') t = track.map(([ms, v, e]) => [ms, v < 1 ? 1 - (1 - v) * opts.hop : v, e] as Key);
    if (ch === 'shadow.opacity') t = track.map(([ms, v, e]) => [ms, 1 - (1 - v) * opts.hop, e] as Key);
    if (opts.arms !== undefined && /^(arm|elbow|wrist)/.test(ch)) t = scaleValues(track, opts.arms);
    // Hold the landed pose until the loop closes.
    if (opts.duration > base.duration && t[t.length - 1][0] < opts.duration) t = [...t, [opts.duration, t[t.length - 1][1]]];
    tracks[ch] = t;
  }
  for (const [ch, keys] of Object.entries(opts.after ?? {}) as [Channel, readonly Key[]][]) {
    const head = (tracks[ch] ?? [[0, 0]]).filter((k) => k[0] < keys[0][0]);
    tracks[ch] = [...head, ...keys];
  }
  return { ...base, duration: opts.duration, mouthSettle: opts.mouthSettle, tracks: { ...tracks, ...opts.add } };
}

/** Same fist pump, each with a hop and a lean of their own. */
function streakClip(hop: number, extra: Pick<Clip, 'lag'> & { add?: Tracks } = {}): Clip {
  const tracks: Tracks = { ...CLIPS.streak.tracks, ...extra.add };
  tracks['body.ty'] = scaleValues(CLIPS.streak.tracks['body.ty']!, hop);
  tracks['shadow.sx'] = CLIPS.streak.tracks['shadow.sx']!.map(([t, v, e]) => [t, v < 1 ? 1 - (1 - v) * hop : v, e] as Key);
  return { ...CLIPS.streak, lag: extra.lag, tracks };
}

// ---------- nath: musical, spontaneous ----------

const D_NATH = BASE_IDLE_MS / Math.SQRT2;
const nathIdle: Clip = {
  ...CLIPS.idle,
  duration: D_NATH,
  saccade: { rx: 3, ry: 1.2, every: [700, 1900] },
  lag: { 'head.rot': 90, 'hairBack.rot': 170, 'hairBack.ty': 80, 'elbowL.rot': 110, 'elbowR.rot': 110, 'wristL.rot': 190, 'wristR.rot': 190 },
  tracks: {
    'upper.tx': loop(D_NATH, [[0, 0, 4], [0.25, 1.8, 1], [0.75, -1.8, 3], [1, 0]]),
    'upper.rot': loop(D_NATH, [[0, 0, 4], [0.25, 1.6, 1], [0.75, -1.6, 3], [1, 0]]),
    'upper.ty': loop(D_NATH, [[0, 0, 1], [0.25, -1.5, 1], [0.5, 0, 1], [0.75, -1.5, 1], [1, 0]]),
    'torso.sy': sway(D_NATH, 1, 1.014),
    'head.rot': loop(D_NATH, [[0, 2, 4], [0.25, 5.5, 1], [0.75, -1.5, 3], [1, 2]]),
    'head.ty': loop(D_NATH, [[0, 1.2, 1], [0.25, -0.4, 1], [0.5, 1.2, 1], [0.75, -0.4, 1], [1, 1.2]]),
    'hairBack.rot': loop(D_NATH, [[0, 2, 4], [0.25, 5.5, 1], [0.75, -1.5, 3], [1, 2]]),
    'hairBack.ty': loop(D_NATH, [[0, 1.2, 1], [0.25, -0.4, 1], [0.5, 1.2, 1], [0.75, -0.4, 1], [1, 1.2]]),
    'armL.rot': sway(D_NATH, 0, 4),
    'elbowL.rot': sway(D_NATH, -2, 4),
    'wristL.rot': sway(D_NATH, 0, 6),
    'armR.rot': sway(D_NATH, -4, 0),
    'elbowR.rot': sway(D_NATH, -4, 2),
    'wristR.rot': sway(D_NATH, -6, 0),
  },
};
const headBeat = (k: number): Track => [
  [0, 0, 2], [230, 5 * k, 1], [460, 0, 2], [690, -5 * k, 1], [920, 0, 2], [1150, 5 * k, 1], [1500, 0],
];
const nath: Partial<Record<MascotExpression, Clip>> = {
  idle: nathIdle,
  happy: happyClip({
    hop: 1,
    duration: 1600,
    add: {
      'head.rot': [[0, 0, 1], [400, 6, 1], [800, -5, 1], [1200, 4, 1], [1600, 0]],
      'hairBack.rot': [[0, 0, 1], [470, 6, 1], [870, -5, 1], [1270, 4, 1], [1600, 0]],
    },
  }),
};
// The wave rolls from the elbow into the fingers; the other arm swings along a little.
nath.encourage = {
  ...CLIPS.encourage,
  tracks: {
    ...CLIPS.encourage.tracks,
    'armR.rot': sway(2000, -112, -118),
    'elbowR.rot': [[0, -4, 1], [250, -36, 1], [500, -4, 1], [750, -36, 1], [1000, -4, 1], [1250, -36, 1], [1500, -4, 1], [1750, -36, 1], [2000, -4]],
    'wristR.rot': [[0, 12, 1], [70, 17, 1], [320, -15, 1], [570, 17, 1], [820, -15, 1], [1070, 17, 1], [1320, -15, 1], [1570, 17, 1], [1820, -15, 1], [2000, 12]],
    'armL.rot': sway(2000, 3, 9),
    'elbowL.rot': [[0, -2, 1], [1060, 5, 1], [2000, -2]],
    'wristL.rot': [[0, 0, 1], [1120, 7, 1], [2000, 0]],
  },
};
nath.streak = streakClip(1.25, { add: { 'fx.note': [[0, 0], [420, 0, 4], [1900, 1], [1901, 0], [3400, 0]] } });
const NATH_QUIRKS: readonly Quirk[] = [
  {
    id: 'beat',
    weight: 3,
    cooldown: 9000,
    duration: 1700,
    tracks: {
      'head.rot': headBeat(1),
      'head.ty': [[0, 0, 2], [115, 2, 1], [230, 0, 1], [460, 0, 2], [575, 2, 1], [690, 0, 1], [920, 0, 2], [1035, 2, 1], [1150, 0]],
      'upper.rot': headBeat(-0.35),
      'elbowR.rot': [[0, 0, 2], [230, -26, 1], [460, -12, 2], [690, -26, 1], [920, -12, 2], [1150, -26, 1], [1600, 0]],
      'elbowL.rot': [[0, 0, 2], [230, 10, 1], [460, 2, 2], [690, 10, 1], [920, 2, 2], [1150, 10, 1], [1600, 0]],
      'fx.note': [[0, 0, 4], [1650, 1], [1651, 0]],
    },
  },
  {
    id: 'tilt',
    weight: 2,
    cooldown: 6000,
    duration: 1500,
    tracks: {
      'head.rot': [[0, 0, 7], [320, -7, 1], [1050, -6, 1], [1500, 0]],
      'browR.ty': [[0, 0, 2], [260, -2.2], [1000, -2.2, 1], [1300, 0]],
      'gaze.x': [[0, 0, 5], [90, 2.4], [1000, 2.4, 5], [1090, 0]],
    },
  },
  {
    id: 'shoulder',
    weight: 2,
    cooldown: 5000,
    duration: 1100,
    tracks: {
      'upper.rot': [[0, 0, 2], [220, 2.4, 1], [520, -2.4, 1], [820, 1.2, 1], [1100, 0]],
      'armL.rot': [[0, 0, 2], [240, 9, 1], [560, 0, 1], [1100, 0]],
      'armR.rot': [[0, 0, 1], [280, 0, 2], [540, -9, 1], [900, 0], [1100, 0]],
    },
  },
];

// ---------- jejes: locked-in, measured ----------

const D_JEJES = BASE_IDLE_MS * Math.sqrt(1.3);
const jejesIdle: Clip = {
  ...CLIPS.idle,
  duration: D_JEJES,
  saccade: { rx: 1.6, ry: 0.3, every: [1600, 3400] },
  lag: { 'head.rot': 420, 'hairBack.rot': 500 },
  tracks: {
    'upper.ty': sway(D_JEJES, 0, -0.7),
    'upper.rot': sway(D_JEJES, 0.5, 0.7),
    'torso.sy': sway(D_JEJES, 1, 1.01),
    'head.ty': sway(D_JEJES, 1.4, 0.9),
    'head.rot': sway(D_JEJES, 0, 0.5),
    'hairBack.ty': sway(D_JEJES, 1.4, 0.9),
    'hairBack.rot': sway(D_JEJES, 0, 0.5),
    'armL.rot': sway(D_JEJES, 0, 0.8),
    'armR.rot': sway(D_JEJES, -0.8, 0),
    lid: [[0, 0.06]],
  },
};
const jejes: Partial<Record<MascotExpression, Clip>> = {
  idle: jejesIdle,
  // One disciplined hop, one firm nod, then the −14.6° smirk.
  happy: happyClip({
    hop: 0.72,
    duration: 3600,
    arms: 0.86,
    mouthSettle: 1900,
    after: {
      'armL.rot': [[1400, 101, 1], [1900, 6], [3150, 6, 1], [3600, 101.48]],
      'elbowL.rot': [[1400, 13.8, 1], [1950, 4], [3150, 4, 1], [3600, 13.76]],
      'wristL.rot': [[1400, 4.9, 1], [1950, 0], [3150, 0, 1], [3600, 4.902]],
      'armR.rot': [[1400, -101, 1], [1900, -6], [3150, -6, 1], [3600, -101.48]],
      'elbowR.rot': [[1400, -13.8, 1], [1950, -4], [3150, -4, 1], [3600, -13.76]],
      'wristR.rot': [[1400, -4.9, 1], [1950, 0], [3150, 0, 1], [3600, -4.902]],
    },
    add: {
      'head.ty': [[0, 0], [1950, 0, 2], [2070, 3.4, 1], [2300, 0], [3600, 0]],
      'hairBack.ty': [[0, 0], [2000, 0, 2], [2130, 3.4, 1], [2380, 0], [3600, 0]],
      'head.rot': [[0, 0], [2300, 0, 1], [2600, -3, 1], [3200, -3, 1], [3600, 0]],
      'hairBack.rot': [[0, 0], [2360, 0, 1], [2680, -3, 1], [3240, -3, 1], [3600, 0]],
    },
  }),
};
jejes.streak = streakClip(0.6, { lag: { 'head.rot': 40, 'hairBack.rot': 60 } });
const JEJES_QUIRKS: readonly Quirk[] = [
  {
    id: 'scan',
    weight: 3,
    cooldown: 12000,
    duration: 1500,
    tracks: {
      'gaze.x': [[0, 0, 5], [70, -3.4], [480, -3.4, 5], [560, 3.4], [1080, 3.4, 5], [1150, 0], [1500, 0]],
      lid: [[0, 0, 2], [160, 0.2], [1200, 0.2, 1], [1500, 0]],
      yaw: [[0, 0, 1], [260, -0.18, 1], [760, 0.18], [1080, 0.18, 1], [1500, 0]],
    },
  },
  {
    id: 'nod',
    weight: 2,
    cooldown: 9000,
    duration: 620,
    tracks: { 'head.ty': [[0, 0, 2], [130, 2.6], [230, 2.6, 1], [620, 0]], 'hairBack.ty': [[0, 0], [50, 0, 2], [190, 2.6, 1], [620, 0]] },
  },
  {
    id: 'squint',
    weight: 2,
    cooldown: 14000,
    duration: 1300,
    tracks: {
      lid: [[0, 0, 2], [200, 0.28], [1000, 0.28, 1], [1300, 0]],
      'browL.ty': [[0, 0, 2], [200, 1.1], [1000, 1.1, 1], [1300, 0]],
      'browR.ty': [[0, 0, 2], [200, 1.1], [1000, 1.1, 1], [1300, 0]],
      'head.ty': [[0, 0, 1], [300, 0.9], [1000, 0.9, 1], [1300, 0]],
    },
  },
];

// ---------- vanvan: cool builder ----------

const D_VANVAN = BASE_IDLE_MS / Math.sqrt(4 / 3);
const vanvanIdle: Clip = {
  ...CLIPS.idle,
  duration: D_VANVAN,
  saccade: { rx: 3, ry: 0.7, every: [1000, 2700] },
  lag: { 'head.rot': 260, 'hairBack.rot': 330, 'elbowL.rot': 150, 'elbowR.rot': 230, 'wristL.rot': 260, 'wristR.rot': 340 },
  tracks: {
    'upper.tx': loop(D_VANVAN, [[0, -1.4, 7], [0.42, 1.8, 1], [0.6, 1.8, 7], [1, -1.4]]),
    'upper.ty': sway(D_VANVAN, 0, -1.1),
    'upper.rot': loop(D_VANVAN, [[0, -0.9, 7], [0.42, 0.9], [0.6, 0.9, 7], [1, -0.9]]),
    'torso.sy': sway(D_VANVAN, 1, 1.012),
    'head.rot': sway(D_VANVAN, -2.8, -0.2),
    'head.ty': sway(D_VANVAN, 0, 0.9),
    'hairBack.rot': sway(D_VANVAN, -2.8, -0.2),
    'hairBack.ty': sway(D_VANVAN, 0, 0.9),
    'armL.rot': sway(D_VANVAN, 0, 2.6),
    'elbowL.rot': sway(D_VANVAN, -1, 4),
    'wristL.rot': sway(D_VANVAN, 0, 4),
    'armR.rot': sway(D_VANVAN, -2.2, 0),
    'elbowR.rot': sway(D_VANVAN, -4, 1),
    'wristR.rot': sway(D_VANVAN, -3, 0),
  },
};
const sideNod = (at: number): Tracks => ({
  'gaze.x': [[0, 0], [at, 0, 5], [at + 70, -3.2], [at + 760, -3.2, 5], [at + 840, 0]],
  'head.rot': [[0, 0], [at, 0, 1], [at + 220, -4, 1], [at + 700, -4, 1], [at + 980, 0]],
  'head.ty': [[0, 0], [at + 230, 0, 2], [at + 340, 2.8, 1], [at + 520, 0]],
});
const closeLoop = (tracks: Tracks, d: number): Tracks =>
  Object.fromEntries(Object.entries(tracks).map(([ch, t]) => [ch, [...t!, [d, t![0][1]] as Key]])) as Tracks;
const vanvan: Partial<Record<MascotExpression, Clip>> = {
  idle: vanvanIdle,
  happy: happyClip({
    hop: 1,
    duration: 2300,
    after: {
      'armL.rot': [[1033, 118, 1], [1350, 14], [2000, 14, 1], [2300, 118]],
      'elbowL.rot': [[1067, 16, 1], [1380, 6], [2000, 6, 1], [2300, 16]],
    },
    add: { ...closeLoop(sideNod(1050), 2300), 'fx.glint': [[0, 0], [1150, 0, 4], [1750, 1], [1751, 0], [2300, 0]] },
  }),
};
vanvan.streak = streakClip(1, { add: { 'fx.glint': [[0, 0], [520, 0, 4], [1120, 1], [1121, 0], [3400, 0]] } });
const VANVAN_QUIRKS: readonly Quirk[] = [
  { id: 'side-nod', weight: 3, cooldown: 7000, duration: 1000, tracks: sideNod(0) },
  {
    id: 'glint',
    weight: 2,
    cooldown: 12000,
    duration: 900,
    tracks: {
      'fx.glint': [[0, 0, 4], [700, 1], [701, 0]],
      'head.rot': [[0, 0, 1], [260, 3, 1], [900, 0]],
      'browR.ty': [[0, 0, 2], [180, -2.4], [560, -2.4, 1], [860, 0]],
    },
  },
  {
    id: 'lean',
    weight: 2,
    cooldown: 9000,
    duration: 1500,
    tracks: {
      'upper.rot': [[0, 0, 7], [380, -3, 1], [1000, -3, 7], [1500, 0]],
      'upper.tx': [[0, 0, 7], [380, -3, 1], [1000, -3, 7], [1500, 0]],
      'head.ty': [[0, 0, 7], [420, 1.4, 1], [1000, 1.4, 1], [1500, 0]],
      'browL.ty': [[0, 0, 2], [300, -2], [1000, -2, 1], [1300, 0]],
      'browR.ty': [[0, 0, 2], [340, -2], [1000, -2, 1], [1300, 0]],
    },
  },
];

// ---------- zazam: deep thinker ----------

const D_ZAZAM = BASE_IDLE_MS * Math.sqrt(2.1);
const zazamIdle: Clip = {
  ...CLIPS.idle,
  duration: D_ZAZAM,
  saccade: { rx: 1.8, ry: 0.7, oy: -0.9, every: [2000, 4400] },
  lag: { 'head.rot': 700, 'hairBack.rot': 800, 'armR.rot': 500 },
  tracks: {
    'upper.ty': sway(D_ZAZAM, 0, -1.4),
    'upper.rot': sway(D_ZAZAM, 0, 0.5),
    'torso.sy': sway(D_ZAZAM, 1, 1.018),
    'head.rot': loop(D_ZAZAM, [[0, 1, 7], [0.45, 3.6], [0.62, 3.6, 7], [1, 1]]),
    'head.ty': sway(D_ZAZAM, 0, 0.8),
    'hairBack.rot': loop(D_ZAZAM, [[0, 1, 7], [0.45, 3.6], [0.62, 3.6, 7], [1, 1]]),
    'hairBack.ty': sway(D_ZAZAM, 0, 0.8),
    'armL.rot': sway(D_ZAZAM, 0, 1.2),
    'armR.rot': sway(D_ZAZAM, -1.2, 0),
    lid: [[0, 0.04]],
  },
};
const zazam: Partial<Record<MascotExpression, Clip>> = {
  idle: zazamIdle,
  happy: happyClip({
    hop: 0.5,
    duration: 4200,
    arms: 0.34,
    mouthSettle: 1900,
    after: {
      'armL.rot': [[1200, 40, 1], [1800, 3], [3700, 3, 1], [4200, 40.12]],
      'elbowL.rot': [[1200, 6, 1], [1850, 2], [3700, 2, 1], [4200, 5.44]],
      'armR.rot': [[1200, -40, 1], [1800, -3], [3700, -3, 1], [4200, -40.12]],
      'elbowR.rot': [[1200, -6, 1], [1850, -2], [3700, -2, 1], [4200, -5.44]],
    },
    add: {
      'head.rot': [[0, 0], [1500, 0, 1], [2100, 3.4], [3500, 3.4, 1], [4200, 0]],
      'head.ty': [[0, 0], [2100, 0, 1], [2500, 2, 1], [3000, 0], [4200, 0]],
    },
  }),
};
zazam.streak = streakClip(0.35, { lag: { 'armL.rot': 60, 'elbowL.rot': 60, 'wristL.rot': 60 } });
const ZAZAM_QUIRKS: readonly Quirk[] = [
  {
    id: 'ponder',
    weight: 3,
    cooldown: 16000,
    duration: 3000,
    tracks: {
      'head.rot': [[0, 0, 7], [700, 4], [2300, 4, 1], [3000, 0]],
      'gaze.x': [[0, 0], [260, 0, 5], [340, 2.8], [2200, 2.8, 5], [2290, 0], [3000, 0]],
      'gaze.y': [[0, 0], [260, 0, 5], [340, -2.6], [2200, -2.6, 5], [2290, 0], [3000, 0]],
      'browL.ty': [[0, 0, 1], [500, -2.4], [2200, -2.4, 1], [2700, 0]],
      'armL.rot': [[0, 0, 1], [650, 9], [2200, 9, 1], [2900, 0]],
      'elbowL.rot': [[0, 0, 7], [760, -156], [2200, -156, 7], [3000, 0]],
    },
  },
  {
    id: 'aha',
    weight: 2,
    cooldown: 12000,
    duration: 1100,
    tracks: {
      'browL.ty': [[0, 0, 2], [140, -3.4], [600, -3.4, 1], [1000, 0]],
      'browR.ty': [[0, 0, 2], [170, -3.4], [600, -3.4, 1], [1000, 0]],
      'head.ty': [[0, 0], [300, 0, 2], [440, 2.4, 1], [800, 0], [1100, 0]],
    },
  },
  {
    id: 'sigh',
    weight: 2,
    cooldown: 15000,
    duration: 2400,
    tracks: {
      'torso.sy': [[0, 0, 1], [1000, 0.022, 1], [2400, 0]],
      'upper.ty': [[0, 0, 1], [1000, -1.6, 1], [1700, 0.8, 1], [2400, 0]],
      lid: [[0, 0, 1], [1100, 0.1, 1], [1600, 0.34, 1], [2400, 0]],
    },
  },
];

// ---------- dugong: buoyant host ----------

const D_DUGONG = BASE_IDLE_MS / INV_PHI;
const swimLag = (d: number): Partial<Record<Channel, number>> => ({
  'upper.rot': d * 0.25,
  'head.rot': d * 0.32,
  'tail.rot': d * 0.36,
  'armR.rot': d * 0.5,
  'shadow.sx': 0,
});
/** Floating base shared by every dugong clip: bob, delayed roll, alternating paddles, trailing tail. */
function swim(d: number, k: { bob: number; roll: number; tail: number; paddle: number; lift?: number }): Tracks {
  const lift = k.lift ?? 0;
  return {
    'body.ty': sway(d, -lift, -lift - k.bob),
    'upper.rot': sway(d, -k.roll, k.roll),
    'torso.sy': sway(d, 1, 1.012),
    'head.rot': sway(d, k.roll * 0.9, -k.roll * 0.9),
    'tail.rot': sway(d, -k.tail, k.tail),
    'armL.rot': sway(d, -k.paddle * 0.4, k.paddle * 0.6),
    'armR.rot': sway(d, k.paddle * 0.4, -k.paddle * 0.6),
    'shadow.sx': sway(d, 1 - lift * 0.009, 1 - (lift + k.bob) * 0.009),
    'shadow.opacity': sway(d, 1 - lift * 0.012, 1 - (lift + k.bob) * 0.012),
    lidLow: [[0, 0.25]],
  };
}
const D_CLAP = 1900;
const clap = (rest: number, open: number, shut: number): Track => [
  [0, rest, 2], [280, open], [520, open, 1], [760, shut, 2], [900, open * 0.35 + shut * 0.65, 3], [1040, shut, 2],
  [1180, open * 0.35 + shut * 0.65, 3], [1320, shut, 1], [1650, rest], [D_CLAP, rest],
];
const dugong: Record<MascotExpression, Clip> = {
  ...danceClips('dugong'),
  idle: {
    duration: D_DUGONG,
    mouth: 'Idle_Smile',
    eyes: 'Open',
    staticAt: 0,
    saccade: { rx: 2.4, ry: 1, every: [1200, 3000] },
    fidgets: true,
    blinkOnEnter: true,
    lag: swimLag(D_DUGONG),
    tracks: swim(D_DUGONG, { bob: 11, roll: 2.2, tail: 8, paddle: 9 }),
  },
  listening: {
    duration: 3600,
    mouth: 'Focus_Press',
    eyes: 'Open',
    staticAt: 0,
    saccade: { rx: 0.6, ry: 0.3, every: [900, 1700] },
    blinkOnEnter: true,
    lag: swimLag(3600),
    tracks: {
      ...swim(3600, { bob: 6, roll: 1, tail: 5, paddle: 6 }),
      'head.rot': sway(3600, -7, -9),
      'browL.ty': [[0, -4]],
      'browR.ty': [[0, -2.5]],
      yaw: [[0, -0.3]],
    },
  },
  speaking: {
    duration: 2300,
    mouth: 'visemes',
    eyes: 'Open',
    staticAt: 0,
    saccade: { rx: 1.4, ry: 0.6, every: [1500, 3000] },
    lag: swimLag(2300),
    tracks: {
      ...swim(2300, { bob: 5, roll: 1.4, tail: 7, paddle: 8 }),
      'armR.rot': [[0, -34, 1], [575, -50, 1], [1150, -36, 1], [1725, -52, 1], [2300, -34]],
      'browL.ty': [[0, -2, 1], [500, -4, 1], [1100, -2], [2300, -2]],
      'browR.ty': [[0, -2, 1], [560, -4, 1], [1160, -2], [2300, -2]],
    },
  },
  happy: {
    duration: D_CLAP,
    mouth: 'Happy_Open',
    mouthDelay: 110,
    eyes: 'Happy_Arc',
    staticAt: 520,
    saccade: null,
    tracks: {
      'body.ty': [[0, 0, 4], [110, 4, 2], [480, -30, 1], [980, -12, 1], [1400, -18, 1], [D_CLAP, 0]],
      'body.sx': [[0, 1, 1], [110, 1.03, 2], [300, 0.975, 1], [620, 1], [D_CLAP, 1]],
      'body.sy': [[0, 1, 1], [110, 0.965, 2], [300, 1.03, 1], [620, 1], [D_CLAP, 1]],
      'upper.rot': [[0, 0, 1], [420, -5, 1], [900, 4, 1], [1360, -2.5, 1], [D_CLAP, 0]],
      'head.rot': [[0, 0, 1], [460, 4, 1], [940, -4, 1], [1400, 2.5, 1], [D_CLAP, 0]],
      'tail.rot': [[0, 0, 1], [240, -15, 1], [520, 17, 1], [800, -16, 1], [1080, 15, 1], [1360, -11, 1], [1640, 7, 1], [D_CLAP, 0]],
      'armL.rot': clap(6, 58, -92),
      'armR.rot': clap(-6, -78, 82),
      'snout.ty': [[0, 0, 1], [420, -2, 1], [900, 0.6, 1], [1300, 0], [D_CLAP, 0]],
      'browL.ty': [[0, -4]],
      'browR.ty': [[0, -4]],
      'shadow.sx': [[0, 1, 1], [480, 0.72, 1], [980, 0.88, 1], [1400, 0.83, 1], [D_CLAP, 1]],
      'shadow.opacity': [[0, 1, 1], [480, 0.62, 1], [980, 0.84, 1], [1400, 0.78, 1], [D_CLAP, 1]],
      lidLow: [[0, 1]],
    },
  },
  encourage: {
    duration: 2400,
    mouth: 'Encourage_Warm',
    eyes: 'Open',
    staticAt: 300,
    saccade: { rx: 0.6, ry: 0.3, every: [900, 1800] },
    lag: { ...swimLag(2400), 'armR.rot': 0 },
    tracks: {
      ...swim(2400, { bob: 7, roll: 1.8, tail: 9, paddle: 8 }),
      'armR.rot': [[0, -84, 1], [300, -104, 1], [600, -80, 1], [900, -104, 1], [1200, -80, 1], [1500, -104, 1], [1800, -80, 1], [2100, -100, 1], [2400, -84]],
      'browL.ty': [[0, -3]],
      'browR.ty': [[0, -3]],
      lidLow: [[0, 0.7]],
    },
  },
  // Both flippers open in a shrug, held 500 ms, then a slow doubtful sway.
  retry: {
    duration: 3800,
    mouth: 'Retry_Hmm',
    eyes: 'Open',
    staticAt: 700,
    saccade: { rx: 0.6, ry: 0.3, every: [1000, 2000] },
    blinkOnEnter: true,
    tracks: {
      ...swim(3800, { bob: 6, roll: 1.2, tail: 5, paddle: 5 }),
      'body.ty': [[0, 0, 1], [130, 4, 2], [290, -11, 1], [380, -9], [860, -9, 1], [1120, 2, 1], [1400, 0, 1], [2600, -6, 1], [3800, 0]],
      'body.sx': [[0, 1, 1], [130, 1.02, 2], [290, 0.982, 1], [420, 1], [3800, 1]],
      'body.sy': [[0, 1, 1], [130, 0.978, 2], [290, 1.022, 1], [420, 1], [3800, 1]],
      'armL.rot': [[0, -2, 1], [140, -14, 2], [320, 48, 1], [420, 42], [900, 42, 3], [1120, -6, 1], [1320, -2, 1], [2600, 3, 1], [3800, -2]],
      'armR.rot': [[0, 2, 1], [160, 14, 2], [345, -50, 1], [445, -44], [925, -44, 3], [1150, 6, 1], [1350, 2, 1], [2600, -3, 1], [3800, 2]],
      'tail.rot': [[0, 0, 1], [190, -7, 2], [400, 15, 1], [950, 11, 1], [1300, -5, 1], [2400, 5, 1], [3800, 0]],
      'head.rot': [[0, -4, 1], [170, -1, 2], [360, -8, 1], [900, -6, 1], [1500, -5, 1], [2600, 3, 1], [3800, -4]],
      'browL.rot': [[0, -9]],
      'browR.rot': [[0, 9]],
      'browL.ty': [[0, -1, 1], [130, 0.6, 2], [290, -4, 1], [860, -3, 1], [1200, -1], [3800, -1]],
      'browR.ty': [[0, -1, 1], [145, 0.6, 2], [305, -4, 1], [860, -3, 1], [1200, -1], [3800, -1]],
      'gaze.y': [[0, 1]],
      lidLow: [[0, 0]],
    },
  },
  // Flipper to the snout, eyes up and away.
  thinking: {
    duration: 4600,
    mouth: 'Focus_Press',
    eyes: 'Open',
    staticAt: 1200,
    saccade: { rx: 0.5, ry: 0.3, every: [1400, 2800] },
    lag: { ...swimLag(4600), 'armR.rot': 0 },
    tracks: {
      ...swim(4600, { bob: 7, roll: 1.4, tail: 5, paddle: 6 }),
      'head.rot': sway(4600, -4.5, -7),
      'armR.rot': [[0, -139, 1], [500, -143, 1], [900, -139, 1], [1300, -143, 1], [1700, -139], [4600, -139]],
      'gaze.x': [[0, -3], [2300, -3, 5], [2400, 2.6], [4400, 2.6, 5], [4500, -3], [4600, -3]],
      'gaze.y': [[0, -3.2]],
      'browL.ty': [[0, -6]],
      'browL.rot': [[0, -5]],
      'browR.ty': [[0, 1]],
      lidLow: [[0, 0]],
    },
  },
  // Small warm startle: up, flippers out, tail curls, then an apologetic sway.
  oops: {
    duration: 3400,
    mouth: 'Oops',
    eyes: 'Open',
    staticAt: 700,
    saccade: { rx: 1, ry: 0.4, every: [700, 1500] },
    tracks: {
      'body.ty': [[0, 0, 2], [160, -17, 1], [620, 2, 1], [1200, -4, 1], [2300, -8, 1], [3400, 0]],
      'body.sx': [[0, 1, 2], [130, 0.97, 1], [420, 1.015, 1], [700, 1], [3400, 1]],
      'body.sy': [[0, 1, 2], [130, 1.035, 1], [420, 0.985, 1], [700, 1], [3400, 1]],
      'upper.rot': [[0, 0, 2], [180, 4, 1], [800, -2, 1], [2100, 2, 1], [3400, 0]],
      'head.rot': [[0, 0, 2], [200, -4, 1], [900, 4, 1], [2200, -3, 1], [3400, 0]],
      'tail.rot': [[0, 0, 2], [220, 20, 1], [900, 12, 1], [2200, 17, 1], [3400, 0]],
      'armL.rot': [[0, 0, 2], [180, 40, 1], [760, -52, 1], [2600, -56, 1], [3400, 0]],
      'armR.rot': [[0, 0, 2], [200, -42, 1], [800, 62, 1], [2600, 66, 1], [3400, 0]],
      'browL.ty': [[0, 0, 2], [120, -7, 1], [900, -4], [2800, -4, 1], [3400, 0]],
      'browR.ty': [[0, 0, 2], [140, -7, 1], [900, -4], [2800, -4, 1], [3400, 0]],
      'browL.rot': [[0, 0, 1], [700, -14], [2800, -14, 1], [3400, 0]],
      'browR.rot': [[0, 0, 1], [700, 14], [2800, 14, 1], [3400, 0]],
      'gaze.x': [[0, 0], [900, 0, 5], [980, -3.4], [1800, -3.4, 5], [1880, 2.6], [2600, 2.6, 5], [2680, 0], [3400, 0]],
      'shadow.sx': [[0, 1, 2], [160, 0.86, 1], [620, 1], [3400, 1]],
    },
  },
  // Dips, shoots up with both flippers wide, holds, then floats down with a ringing tail.
  streak: {
    duration: 3600,
    mouth: 'Wow_O',
    mouthDelay: 130,
    mouthSettle: 2500,
    eyes: 'Open',
    staticAt: 760,
    saccade: { rx: 1, ry: 0.4, every: [900, 1800] },
    tracks: {
      ...swim(3600, { bob: 7, roll: 1.4, tail: 6, paddle: 6 }),
      'body.ty': [[0, 0, 1], [170, 7, 2], [430, -23, 1], [560, -20], [1060, -20, 1], [1600, 2, 1], [1900, 0, 1], [2800, -7, 1], [3600, 0]],
      'body.sx': [[0, 1, 1], [170, 1.035, 2], [330, 0.965, 1], [600, 1], [3600, 1]],
      'body.sy': [[0, 1, 1], [170, 0.96, 2], [330, 1.04, 1], [600, 1], [3600, 1]],
      'upper.rot': [[0, 0, 1], [170, 3, 2], [450, -7, 1], [1060, -5, 1], [1600, 2, 1], [2000, 0], [3600, 0]],
      'head.rot': [[0, 0, 1], [200, -2, 2], [490, 7, 1], [1060, 5, 1], [1650, -2, 1], [2050, 0], [3600, 0]],
      'tail.rot': [[0, 0, 1], [230, -12, 2], [500, 20, 1], [780, -14, 1], [1060, 12, 1], [1600, -8, 1], [2100, 4, 1], [3600, 0]],
      'armL.rot': [[0, 0, 1], [180, -20, 2], [470, 66, 1], [590, 58], [1080, 58, 1], [1560, -4, 1], [1800, 0], [3600, 0]],
      'armR.rot': [[0, 0, 1], [200, 20, 2], [500, -92, 1], [620, -82], [1110, -82, 1], [1600, 4, 1], [1840, 0], [3600, 0]],
      'browL.ty': [[0, 0, 1], [170, 1, 2], [360, -6, 1], [1060, -4.5, 1], [1700, -1], [3300, -1, 1], [3600, 0]],
      'browR.ty': [[0, 0, 1], [185, 1, 2], [375, -6, 1], [1060, -4.5, 1], [1700, -1], [3300, -1, 1], [3600, 0]],
      'shadow.sx': [[0, 1, 1], [170, 1.03, 2], [430, 0.66, 1], [1060, 0.7, 1], [1600, 1], [3600, 1]],
      'shadow.opacity': [[0, 1, 1], [430, 0.56, 1], [1060, 0.6, 1], [1600, 1], [3600, 1]],
      lidLow: [[0, 0.6]],
    },
  },
};
dugong.listening = { ...dugong.listening, enter: ENTER_LEAN };
dugong.encourage = { ...dugong.encourage, enter: ENTER_LEAN };
dugong.thinking = { ...dugong.thinking, enter: ENTER_LEAN };
const wiggle = (amp: number, n: number, step: number): Track => {
  const keys: Key[] = [[0, 0, 1]];
  for (let i = 0; i < n; i += 1) keys.push([step * (i + 0.5), (i % 2 ? -amp : amp) * (1 - i / (n * 1.4)), 1]);
  return [...keys, [step * (n + 0.5), 0]];
};
const DUGONG_QUIRKS: readonly Quirk[] = [
  {
    id: 'tail-swish',
    weight: 3,
    cooldown: 7000,
    duration: 1700,
    tracks: { 'tail.rot': wiggle(13, 5, 300), 'upper.rot': shift(scaleValues(wiggle(13, 5, 300), -0.14), 0) },
  },
  {
    id: 'snout-wiggle',
    weight: 3,
    cooldown: 8000,
    duration: 900,
    tracks: {
      'snout.tx': wiggle(3.4, 5, 130),
      'snout.ty': [[0, 0, 2], [150, -1.8], [600, -1.8, 1], [880, 0]],
      lidLow: [[0, 0, 2], [160, 0.5], [560, 0.5, 1], [860, 0]],
    },
  },
  {
    id: 'flipper-paddle',
    weight: 2,
    cooldown: 9000,
    duration: 1900,
    tracks: {
      'armL.rot': wiggle(20, 5, 340),
      'armR.rot': scaleValues(wiggle(20, 5, 340), 0.9),
      'body.ty': [[0, 0, 1], [800, -6, 1], [1800, 0]],
    },
  },
];

// ---------- activities beside the learning path (v1.5 §2) ----------

/** Plays `count` times inside the loop, `at` as fractions; the track rests at `rest` in between. */
const beats = (d: number, rest: number, peak: number, at: readonly number[], len: number): Track => {
  const keys: Key[] = [[0, rest]];
  for (const f of at) keys.push([f * d, rest, 1], [f * d + len * 0.4, peak, 1], [f * d + len, rest]);
  return [...keys, [d, rest]];
};
const later = (track: Track, ms: number, d: number): Track => track.map(([t, v, e]) => [t === 0 || t === d ? t : Math.min(d - 1, t + ms), v, e] as Key);

const D_HUM = D_NATH * 2;
/** Hums and keeps time: hips left and right, a snap of the fingers on the beat, two notes per loop. */
const nathActivity: Clip = {
  ...nathIdle,
  duration: D_HUM,
  // Hums along on the beat, one bar out of two.
  mutter: [
    [0.06 * D_HUM, 'Speak_O', 250],
    [0.125 * D_HUM, 'Speak_MBP', 200],
    [0.188 * D_HUM, 'Speak_O', 250],
    [0.25 * D_HUM, 'Speak_E', 220],
    [0.56 * D_HUM, 'Speak_O', 420],
    [0.69 * D_HUM, 'Speak_MBP', 260],
  ],
  lag: { 'hairBack.rot': 60, 'hairBack.ty': 60 },
  tracks: {
    'upper.rot': loop(D_HUM, [[0, -2.2, 1], [0.125, 2.2, 1], [0.25, -2.2, 1], [0.375, 2.2, 1], [0.5, -2.2, 1], [0.625, 2.2, 1], [0.75, -2.2, 1], [0.875, 2.2, 1], [1, -2.2]]),
    'upper.ty': loop(D_HUM, Array.from({ length: 17 }, (_, i) => [i / 16, i % 2 ? -2.2 : 0.8, 1] as Key)),
    'torso.sy': sway(D_HUM, 1, 1.014),
    'head.rot': loop(D_HUM, [[0, 5, 1], [0.125, -3, 1], [0.25, 5, 1], [0.375, -3, 1], [0.5, 6, 1], [0.625, -2, 1], [0.75, 6, 1], [0.875, -3, 1], [1, 5]]),
    'hairBack.rot': loop(D_HUM, [[0, 5, 1], [0.125, -3, 1], [0.25, 5, 1], [0.375, -3, 1], [0.5, 6, 1], [0.625, -2, 1], [0.75, 6, 1], [0.875, -3, 1], [1, 5]]),
    'head.ty': loop(D_HUM, Array.from({ length: 17 }, (_, i) => [i / 16, i % 2 ? 1.6 : -0.4, 1] as Key)),
    'armR.rot': loop(D_HUM, [[0, -16, 1], [0.5, -20, 1], [1, -16]]),
    'elbowR.rot': loop(D_HUM, [[0, -92, 1], [0.125, -112, 1], [0.25, -92, 1], [0.375, -112, 1], [0.5, -92, 1], [0.625, -112, 1], [0.75, -92, 1], [0.875, -112, 1], [1, -92]]),
    'wristR.rot': loop(D_HUM, [[0, 8, 1], [0.14, -14, 1], [0.27, 8, 1], [0.39, -14, 1], [0.52, 8, 1], [0.64, -14, 1], [0.77, 8, 1], [0.89, -14, 1], [1, 8]]),
    'armL.rot': loop(D_HUM, [[0, 5, 1], [0.25, 10, 1], [0.5, 5, 1], [0.75, 10, 1], [1, 5]]),
    'elbowL.rot': loop(D_HUM, [[0, 6, 1], [0.27, 16, 1], [0.52, 6, 1], [0.77, 16, 1], [1, 6]]),
    'browL.ty': [[0, -1.4]],
    'browR.ty': [[0, -1.4]],
    'shoeR.rot': loop(D_HUM, Array.from({ length: 9 }, (_, i) => [i / 8, i % 2 ? -7 : 0, 1] as Key)),
    'fx.note': loop(D_HUM, [[0, 0], [0.06, 0], [0.061, 0.01, 4], [0.42, 1], [0.421, 0], [0.55, 0], [0.551, 0.01, 4], [0.93, 1], [0.931, 0], [1, 0]]),
  },
};

const D_FOCUS = D_JEJES * 1.7;
const NOD = [0.24, 0.29, 0.78] as const;
/** Hands on hips, eyes narrow, then a firm nod: once as a pair, once alone. */
const jejesActivity: Clip = {
  ...jejesIdle,
  duration: D_FOCUS,
  // Lips press together while the eyes narrow.
  mutter: [
    [0.14 * D_FOCUS, 'Focus_Press', 1900],
    [0.7 * D_FOCUS, 'Focus_Press', 1500],
  ],
  saccade: { rx: 2.4, ry: 0.4, every: [1200, 2600] },
  lag: {},
  tracks: {
    'upper.ty': sway(D_FOCUS, 0, -1),
    'upper.rot': loop(D_FOCUS, [[0, 1, 1], [0.45, 1], [0.55, -1.2, 1], [0.92, -1.2, 1], [1, 1]]),
    'torso.sy': loop(D_FOCUS, [[0, 1, 1], [0.25, 1.014, 1], [0.5, 1, 1], [0.75, 1.014, 1], [1, 1]]),
    'head.rot': loop(D_FOCUS, [[0, 1.4], [0.45, 1.4, 1], [0.55, -2.4], [0.92, -2.4, 1], [1, 1.4]]),
    'hairBack.rot': loop(D_FOCUS, [[0, 1.4], [0.46, 1.4, 1], [0.56, -2.4], [0.93, -2.4, 1], [1, 1.4]]),
    'head.ty': beats(D_FOCUS, 0.6, 4.6, NOD, 330),
    'hairBack.ty': later(beats(D_FOCUS, 0.6, 4.4, NOD, 330), 60, D_FOCUS),
    'armL.rot': sway(D_FOCUS, 39, 37),
    'elbowL.rot': sway(D_FOCUS, -87, -85),
    'wristL.rot': [[0, 18]],
    'armR.rot': sway(D_FOCUS, -39, -37),
    'elbowR.rot': sway(D_FOCUS, 87, 85),
    'wristR.rot': [[0, -18]],
    lid: loop(D_FOCUS, [[0, 0.1], [0.12, 0.1, 1], [0.18, 0.3], [0.4, 0.3, 1], [0.46, 0.1], [0.68, 0.1, 1], [0.73, 0.32], [0.92, 0.32, 1], [1, 0.1]]),
    'browL.ty': loop(D_FOCUS, [[0, 0], [0.12, 0, 1], [0.18, 1.6], [0.4, 1.6, 1], [0.46, 0], [0.68, 0, 1], [0.73, 1.6], [0.92, 1.6, 1], [1, 0]]),
    'browR.ty': loop(D_FOCUS, [[0, 0], [0.12, 0, 1], [0.18, 1.6], [0.4, 1.6, 1], [0.46, -1.6], [0.68, -1.6, 1], [0.73, 1.6], [0.92, 1.6, 1], [1, 0]]),
    'browL.rot': [[0, 4]],
    'browR.rot': [[0, -4]],
    'shoeL.rot': beats(D_FOCUS, 0, 6, [0.5, 0.54, 0.58], 240),
  },
};

const D_CHILL = D_VANVAN * 1.75;
/** Leans on one leg, a hand on the hip, nods at someone he knows; the glasses catch the light. */
const vanvanActivity: Clip = {
  ...vanvanIdle,
  duration: D_CHILL,
  mutter: [
    [0.4 * D_CHILL, 'Smirk', 1000],
    [0.8 * D_CHILL, 'Smirk', 1000],
  ],
  lag: { 'hairBack.rot': 60, 'hairBack.ty': 60 },
  tracks: {
    'upper.tx': loop(D_CHILL, [[0, -3.4, 1], [0.5, -2.2, 1], [1, -3.4]]),
    'upper.rot': loop(D_CHILL, [[0, -3.6, 1], [0.5, -2.6, 1], [1, -3.6]]),
    'upper.ty': sway(D_CHILL, 0, -1.2),
    'torso.sy': loop(D_CHILL, [[0, 1, 1], [0.25, 1.013, 1], [0.5, 1, 1], [0.75, 1.013, 1], [1, 1]]),
    'head.rot': loop(D_CHILL, [[0, 5, 1], [0.3, 6, 1], [0.38, -1, 1], [0.62, -1, 1], [0.72, 5, 1], [1, 5]]),
    'hairBack.rot': loop(D_CHILL, [[0, 5, 1], [0.3, 6, 1], [0.38, -1, 1], [0.62, -1, 1], [0.72, 5, 1], [1, 5]]),
    'head.ty': beats(D_CHILL, 0, -3.4, [0.42, 0.88], 420),
    'hairBack.ty': beats(D_CHILL, 0, -3.2, [0.42, 0.88], 420),
    'gaze.x': loop(D_CHILL, [[0, 0], [0.36, 0, 5], [0.375, -3], [0.64, -3, 5], [0.655, 0], [1, 0]]),
    'browR.ty': beats(D_CHILL, 0, -3, [0.41, 0.8], 560),
    'browL.ty': beats(D_CHILL, 0, -1.6, [0.42], 520),
    'armL.rot': sway(D_CHILL, 40, 38),
    'elbowL.rot': sway(D_CHILL, -88, -85),
    'wristL.rot': [[0, 18]],
    'armR.rot': sway(D_CHILL, -5, -2),
    'elbowR.rot': loop(D_CHILL, [[0, -8, 1], [0.4, -8, 1], [0.48, -26, 1], [0.6, -10, 1], [1, -8]]),
    'wristR.rot': loop(D_CHILL, [[0, -4, 1], [0.42, -4, 1], [0.5, -16, 1], [0.62, -4, 1], [1, -4]]),
    'shoeR.rot': beats(D_CHILL, 0, -8, [0.08, 0.14, 0.2], 300),
    'fx.glint': loop(D_CHILL, [[0, 0], [0.8, 0], [0.801, 0.01, 4], [0.95, 1], [0.951, 0], [1, 0]]),
  },
};

const D_READ = D_ZAZAM * 1.5;
/** Reads: eyes run along two lines, a slow nod, a page turn, then a long breath. */
const zazamActivity: Clip = {
  ...zazamIdle,
  duration: D_READ,
  // Reads a few words under his breath.
  mutter: [
    [0.08 * D_READ, 'Speak_MBP', 160],
    [0.1 * D_READ, 'Speak_E', 180],
    [0.135 * D_READ, 'Speak_MBP', 160],
    [0.3 * D_READ, 'Speak_E', 170],
    [0.33 * D_READ, 'Speak_O', 190],
    [0.68 * D_READ, 'Focus_Press', 900],
  ],
  saccade: null,
  lag: { 'hairBack.rot': 70, 'hairBack.ty': 70 },
  tracks: {
    prop: [[0, 1]],
    'upper.ty': loop(D_READ, [[0, 0, 1], [0.2, -0.8, 1], [0.4, 0, 1], [0.68, 0, 1], [0.8, -2.6, 1], [0.92, 0.8, 1], [1, 0]]),
    'upper.rot': sway(D_READ, 0.6, -0.6),
    'torso.sy': loop(D_READ, [[0, 1, 1], [0.2, 1.012, 1], [0.4, 1, 1], [0.68, 1, 1], [0.8, 1.028, 1], [0.94, 0.996, 1], [1, 1]]),
    'head.rot': loop(D_READ, [[0, 3, 1], [0.28, 5.4, 1], [0.56, 2.6, 1], [0.8, 5, 1], [1, 3]]),
    'hairBack.rot': loop(D_READ, [[0, 3, 1], [0.28, 5.4, 1], [0.56, 2.6, 1], [0.8, 5, 1], [1, 3]]),
    'head.ty': beats(D_READ, 2.4, 5.2, [0.3, 0.38, 0.9], 620),
    'hairBack.ty': beats(D_READ, 2.4, 5, [0.3, 0.38, 0.9], 620),
    pitch: [[0, 0.3]],
    'gaze.x': loop(D_READ, [[0, -2.6, 1], [0.22, 2.6, 5], [0.235, -2.6, 1], [0.46, 2.6, 5], [0.475, -1], [0.62, -1, 5], [0.635, -2.6, 1], [0.86, 2.4, 5], [0.875, -2.6], [1, -2.6]]),
    'gaze.y': [[0, 3.2]],
    lid: loop(D_READ, [[0, 0.24], [0.72, 0.24, 1], [0.86, 0.4, 1], [0.96, 0.24], [1, 0.24]]),
    'browL.ty': beats(D_READ, -0.6, -3, [0.29, 0.5], 900),
    'browR.ty': beats(D_READ, -0.4, -2, [0.3], 900),
    'armL.rot': sway(D_READ, 9, 7.5),
    'elbowL.rot': sway(D_READ, -50, -47),
    'wristL.rot': [[0, -8]],
    'armR.rot': loop(D_READ, [[0, -9, 1], [0.5, -8, 1], [0.545, -15, 1], [0.59, -9, 1], [1, -9]]),
    'elbowR.rot': loop(D_READ, [[0, 50, 1], [0.5, 48, 1], [0.54, 92, 1], [0.585, 74, 1], [0.63, 50, 1], [1, 50]]),
    'wristR.rot': loop(D_READ, [[0, 8, 1], [0.505, 8, 1], [0.55, 26, 1], [0.64, 8, 1], [1, 8]]),
  },
};

const D_SWIM = D_DUGONG;
/** Swims on the spot: wide tail strokes, one soft clap of the flippers, bubbles from the snout. */
const dugongActivity: Clip = {
  ...dugong.idle,
  duration: D_SWIM,
  // Every bubble leaves through a small round mouth.
  mutter: [
    [0.05 * D_SWIM, 'Speak_O', 420],
    [0.59 * D_SWIM, 'Speak_O', 420],
  ],
  lag: { 'head.rot': 300, 'shadow.sx': 0 },
  tracks: {
    ...swim(D_SWIM, { bob: 15, roll: 3, tail: 8, paddle: 9 }),
    'tail.rot': loop(D_SWIM, [[0, -14, 1], [0.125, 14, 1], [0.25, -14, 1], [0.375, 14, 1], [0.5, -14, 1], [0.625, 14, 1], [0.75, -14, 1], [0.875, 14, 1], [1, -14]]),
    'armL.rot': loop(D_SWIM, [[0, -4, 1], [0.16, 12, 1], [0.32, -4, 1], [0.42, 34, 1], [0.49, -84, 2], [0.53, -56, 3], [0.57, -84, 1], [0.68, 6, 1], [0.84, 14, 1], [1, -4]]),
    'armR.rot': loop(D_SWIM, [[0, 4, 1], [0.17, -14, 1], [0.32, 4, 1], [0.425, -40, 1], [0.493, 76, 2], [0.533, 50, 3], [0.573, 76, 1], [0.69, -6, 1], [0.85, -16, 1], [1, 4]]),
    'fx.bubble': loop(D_SWIM, [[0, 0], [0.08, 0], [0.081, 0.01, 1], [0.38, 1], [0.381, 0], [0.62, 0], [0.621, 0.01, 1], [0.95, 1], [0.951, 0], [1, 0]]),
    'snout.ty': beats(D_SWIM, 0, -1.8, [0.06, 0.6], 420),
    lidLow: loop(D_SWIM, [[0, 0.25, 1], [0.44, 0.25, 1], [0.5, 0.8], [0.6, 0.8, 1], [0.68, 0.25], [1, 0.25]]),
  },
};

// ---------- taps (v1.5 §3) ----------

const POKE_MS = 1100;
/** Wind-up at 90 ms, stretch at 250, overshoot at 450, a small echo at 680, still at 920. */
const spring = (dip: number, peak: number, over: number, lag = 0): Track => [
  [0, 0], [lag, 0, 1], [90 + lag, dip, 2], [250 + lag, peak, 1], [450 + lag, over, 1], [680 + lag, -over * 0.4, 1], [920 + lag, 0],
];
interface PokeSpec {
  /** Hop in units and squash-and-stretch strength. */
  hop: number;
  squash: number;
  /** Head turn in degrees. */
  turn: number;
  mouth: Poke['mouth'];
  smileEyes?: boolean;
  add?: Tracks;
}
function pokeOf({ hop, squash, turn, mouth, smileEyes, add }: PokeSpec): Poke {
  return {
    duration: POKE_MS,
    mouth,
    smileEyes,
    face: [110, 760],
    tracks: {
      'body.sy': spring(-0.06 * squash, 0.065 * squash, -0.03 * squash),
      'body.sx': spring(0.05 * squash, -0.045 * squash, 0.025 * squash),
      'body.ty': [[0, 0], [90, 0, 4], [250, -hop, 3], [450, 0], [POKE_MS, 0]],
      'upper.ty': spring(4 * squash, -2, 2.4),
      'head.rot': spring(-turn * 0.4, turn, -turn * 0.35, 35),
      'head.ty': spring(2.4, -2.4, 1.6, 35),
      'hairBack.rot': spring(-turn * 0.45, turn * 1.15, -turn * 0.5, 90),
      'hairBack.ty': spring(2.8, -3, 2, 90),
      'browL.ty': spring(0.8, -4.4, -0.8, 10),
      'browR.ty': spring(0.8, -4.4, -0.8, 25),
      'shadow.sx': [[0, 0, 1], [90, 0.04, 4], [250, -0.014 * hop, 3], [450, 0.03, 1], [680, 0]],
      ...add,
    },
  };
}
const POKES: Readonly<Record<MascotId, Poke>> = {
  // Both arms up and a note.
  nath: pokeOf({
    hop: 8, squash: 0.75, turn: 8, mouth: 'Happy_Open', smileEyes: true,
    add: {
      'armL.rot': spring(-8, 62, 20, 20), 'elbowL.rot': spring(6, 34, 10, 60), 'wristL.rot': spring(6, 18, -8, 90),
      'armR.rot': spring(8, -40, -12, 30), 'elbowR.rot': spring(-6, -22, -6, 70), 'wristR.rot': spring(-6, -16, 8, 100),
      'fx.note': [[0, 0], [200, 0, 4], [1040, 1], [1041, 0]],
    },
  }),
  // Short and firm: one nod with a raised brow.
  jejes: pokeOf({
    hop: 6, squash: 0.6, turn: -4, mouth: 'Smirk',
    add: {
      'head.ty': spring(-2.2, 5.4, -1.2, 35), 'hairBack.ty': spring(-2.4, 5.6, -1.6, 90),
      'armL.rot': spring(-3, 8, -2, 20), 'elbowL.rot': spring(3, -10, 3, 60),
      'armR.rot': spring(3, -8, 2, 25), 'elbowR.rot': spring(-3, 10, -3, 65),
    },
  }),
  // Points with the free hand while the glasses flash.
  vanvan: pokeOf({
    hop: 6, squash: 0.75, turn: -7, mouth: 'Smirk',
    add: {
      'armR.rot': spring(10, -58, -14, 20), 'elbowR.rot': spring(8, -48, -10, 60), 'wristR.rot': spring(6, -18, 8, 90),
      'fx.glint': [[0, 0], [260, 0, 4], [860, 1], [861, 0]],
    },
  }),
  // Looks up from the book, a little startled, then smiles.
  zazam: pokeOf({
    hop: 5, squash: 0.7, turn: -5, mouth: 'Encourage_Warm',
    add: {
      'head.ty': spring(1.6, -6, -1, 35), 'hairBack.ty': spring(1.8, -6.4, -1.4, 95),
      'gaze.y': [[0, 0, 5], [90, -3.4], [760, -3.4, 5], [860, 0]], 'gaze.x': [[0, 0], [840, 0]],
      lid: [[0, 0, 2], [110, -0.3], [760, -0.3, 1], [900, 0]],
      'armL.rot': spring(-2, 5, -1.5, 20), 'elbowL.rot': spring(2, -7, 2, 60),
      'armR.rot': spring(2, -5, 1.5, 20), 'elbowR.rot': spring(-2, 7, -2, 60),
    },
  }),
  // A roll in the water: flippers out, tail rings after the body, bubbles.
  dugong: pokeOf({
    hop: 17, squash: 1, turn: 6, mouth: 'Happy_Open', smileEyes: true,
    add: {
      'upper.rot': spring(2.5, -7, 2.4),
      'armL.rot': spring(-14, 46, -12, 35), 'armR.rot': spring(14, -50, 12, 50),
      'tail.rot': spring(-9, 18, -10, 70), 'snout.ty': spring(1.2, -3, 1, 40),
      'fx.bubble': [[0, 0], [180, 0, 1], [1080, 1], [1081, 0]],
    },
  }),
};

// ---------- registry ----------

const ACTIVITIES: Readonly<Record<MascotId, Clip>> = {
  nath: nathActivity, jejes: jejesActivity, vanvan: vanvanActivity, zazam: zazamActivity, dugong: dugongActivity,
};
const profile = (
  id: MascotId,
  n: number,
  period: number,
  clips: Partial<Record<MascotExpression, Clip>>,
  rest: Pick<MotionProfile, 'reactMs' | 'blink' | 'follow' | 'quirks' | 'bend'>
): MotionProfile => ({ tempo: BASE_IDLE_MS / period, phase: phaseOf(n), clips: { ...CLIPS, ...danceClips(id), ...clips }, activity: ACTIVITIES[id], poke: POKES[id], heart: heartGesture(id), ...rest });

export const MOTION_PROFILES: Readonly<Record<MascotId, MotionProfile>> = {
  nath: profile('nath', 1, D_NATH, nath, {
    reactMs: 0,
    blink: { every: [2000, 4200], double: 0.22, stretch: 1 },
    follow: 1.15,
    bend: 11,
    quirks: { every: [2800, 5600], pool: NATH_QUIRKS },
  }),
  jejes: profile('jejes', 2, D_JEJES, jejes, {
    reactMs: 110,
    blink: { every: [4200, 5600], double: 0.04, stretch: 1 },
    follow: 0.9,
    bend: 8,
    quirks: { every: [6500, 11000], pool: JEJES_QUIRKS },
  }),
  vanvan: profile('vanvan', 3, D_VANVAN, vanvan, {
    reactMs: 50,
    blink: { every: [2600, 4800], double: 0.12, stretch: 1 },
    follow: 1.25,
    bend: 12,
    quirks: { every: [3800, 7200], pool: VANVAN_QUIRKS },
  }),
  zazam: profile('zazam', 4, D_ZAZAM, zazam, {
    reactMs: 240,
    blink: { every: [3600, 7600], double: 0.08, stretch: 1.5 },
    follow: 0.8,
    bend: 9,
    quirks: { every: [7000, 12000], pool: ZAZAM_QUIRKS },
  }),
  dugong: profile('dugong', 5, D_DUGONG, dugong, {
    reactMs: 80,
    blink: { every: [3000, 6500], double: 0.12, stretch: 1.35 },
    follow: 0.7,
    bend: 0,
    quirks: { every: [4200, 8200], pool: DUGONG_QUIRKS },
  }),
};
