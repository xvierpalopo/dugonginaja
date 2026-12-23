/** Rig engine contracts (MOTION_SPEC_V1_2 §3.3, MOTION_SPEC_V1_3 §3). */
import type { MascotExpression } from '../../types';
import type { EyeShape, MouthShape } from '../faceShapes';

export type { EyeShape, MouthShape };

/** 0 = hold; 1–7 = E1–E7 (spec §6.1) towards the next key. */
export type EaseId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** [time ms, value, easing to the next key]. */
export type Key = readonly [number, number, EaseId?];
export type Track = readonly Key[];

/** Continuous channels. Degrees for `.rot`, user units for translations, factors for scales. */
export const CHANNELS = [
  'body.ty',
  'body.sx',
  'body.sy',
  'upper.tx',
  'upper.ty',
  'upper.rot',
  'torso.sy',
  'head.tx',
  'head.ty',
  'head.rot',
  'hairBack.tx',
  'hairBack.ty',
  'hairBack.rot',
  'armL.rot',
  'elbowL.rot',
  'wristL.rot',
  'armR.rot',
  'elbowR.rot',
  'wristR.rot',
  'spreadL',
  'spreadR',
  // Real knees: 1 bends the leg as much as the hip came down, 0 squeezes it like before
  'kneeL',
  'kneeR',
  'footL.tx',
  'footL.ty',
  'footR.tx',
  'footR.ty',
  'shoeL.rot',
  'shoeR.rot',
  'browL.ty',
  'browL.rot',
  'browR.ty',
  'browR.rot',
  'gaze.x',
  'gaze.y',
  'lid',
  'yaw',
  'pitch',
  'shadow.sx',
  'shadow.opacity',
  // Aquatic rigs
  'tail.rot',
  'snout.tx',
  'snout.ty',
  'lidLow',
  // Effects: 0 = hidden, 0..1 = progress of one play
  'fx.note',
  'fx.glint',
  'fx.bubble',
  // Heart between the hands: its size
  'fx.heart',
  // Book held in both hands: 0 = put away, 1 = open
  'prop',
] as const;
export type Channel = (typeof CHANNELS)[number];

/** Rest value of channels that are not 0 at rest. */
export const CHANNEL_REST: Partial<Record<Channel, number>> = {
  'body.sx': 1,
  'body.sy': 1,
  'torso.sy': 1,
  'shadow.sx': 1,
  'shadow.opacity': 1,
};

/** Inertialization half-life group (spec §6.1). */
export type BlendGroup = 'face' | 'body' | 'limb' | 'leg';

export type Viseme = 'A' | 'E' | 'O' | 'MBP' | 'FV' | 'rest';
export interface VisemeKey {
  /** ms after speak() was called */
  readonly t: number;
  readonly v: Viseme;
}

/** Plays a viseme track against a clock that can run slower or faster than written. */
export interface SpeechTiming {
  /** Track ms per real ms: 0.75 for the slow button. */
  readonly tempo?: number;
  /** Track position at the moment of the call; negative waits. */
  readonly at?: number;
}

export interface Clip {
  readonly duration: number;
  /** ms per beat, for clips that follow a song. */
  readonly beat?: number;
  /** The song decides which beat of the loop is on, not only when beats fall. */
  readonly anchored?: boolean;
  /** Arms are drawn over the face, for a hand on the mouth. Everywhere else the head is on top. */
  readonly armsFront?: boolean;
  readonly tracks: Partial<Record<Channel, Track>>;
  readonly mouth: MouthShape | 'visemes';
  /** ms after entering the state before the mouth swaps (happy: crouch keeps the closed smile). */
  readonly mouthDelay?: number;
  /** ms after entering the state when the mouth returns to the resting smile (jejes' smirk). */
  readonly mouthSettle?: number;
  /** Per-channel delay in ms inside the loop: overlapping action without re-keying. */
  readonly lag?: Partial<Record<Channel, number>>;
  /** Small mouth movements inside the loop: [ms, shape, how long]. */
  readonly mutter?: readonly (readonly [number, MouthShape, number])[];
  readonly eyes: EyeShape;
  /** Body leaves the ground in [from, land]; squash settles by `settle` (spec §6.10 airborne guard). */
  readonly airborne?: { readonly from: number; readonly land: number; readonly settle: number };
  /** Clip time used for the single reduced-motion write. */
  readonly staticAt: number;
  /** Saccade ellipse (nath units) or 0 for none. */
  readonly saccade: { readonly rx: number; readonly ry: number; readonly oy?: number; readonly every: readonly [number, number] } | null;
  /** Played once on top of the clip when the state starts: wind-up, overshoot, settle. */
  readonly enter?: Shot;
  readonly fidgets?: boolean;
  readonly blinkOnEnter?: boolean;
}

/** Additive one-shot; every track starts and ends at 0. */
export interface Shot {
  readonly duration: number;
  readonly tracks: Partial<Record<Channel, Track>>;
}
export interface Quirk extends Shot {
  readonly id: string;
  readonly weight: number;
  /** ms before the same quirk may play again. */
  readonly cooldown: number;
}
/** Answer to a tap: wind-up, stretch, overshoot, settle, on top of whatever is playing (v1.5 §3). */
export interface Poke extends Shot {
  readonly mouth: MouthShape;
  /** The mouth and the happy eyes show inside this window, in ms. */
  readonly face: readonly [number, number];
  readonly smileEyes?: boolean;
}
/** A pose of its own that fades in over the running clip and out again. `weight` runs from 0 to 1. */
export interface Gesture extends Shot {
  readonly weight: Track;
  readonly mouth: MouthShape;
  readonly eyes: EyeShape;
}
export interface BlinkConfig {
  readonly every: readonly [number, number];
  /** Chance of a double blink. */
  readonly double: number;
  /** Blink length factor (1 = 150 ms). */
  readonly stretch: number;
}
/** Personality of one character (MOTION_SPEC_V1_3 §3). */
export interface MotionProfile {
  /** Idle speed relative to the 4000 ms base; pairwise irrational across characters. */
  readonly tempo: number;
  /** Idle start phase, 0..1 of a loop. */
  readonly phase: number;
  /** Delay before reacting to a new state (applied by RigSvg, not by the driver). */
  readonly reactMs: number;
  readonly clips: Readonly<Record<MascotExpression, Clip>>;
  /** What the character is busy with beside the path; replaces `idle` when `activity` is on. */
  readonly activity: Clip;
  readonly poke: Poke;
  /** Hands to a heart: every other tap, and now and then while idle (v1.9 §3). */
  readonly heart: Gesture;
  readonly blink: BlinkConfig;
  /** How far the elbow of a hanging arm bends, in degrees. */
  readonly bend: number;
  /** Frequency factor of hair, wrist and tail springs. */
  readonly follow: number;
  readonly quirks: { readonly every: readonly [number, number]; readonly pool: readonly Quirk[] };
}

export type Point = readonly [number, number];

export type JointId =
  | 'ground'
  | 'upper'
  | 'head'
  | 'torso'
  | 'shoulderL'
  | 'shoulderR'
  | 'elbowL'
  | 'elbowR'
  | 'wristL'
  | 'wristR'
  | 'hipL'
  | 'hipR'
  | 'heelL'
  | 'heelR'
  | 'tail';

/**
 * Per-character rig profile. Every joint is optional: a layer whose joint is missing keeps its
 * rest pose (or only inherits its parent), so a non-humanoid mascot can ship a partial profile.
 */
export interface CharacterRig {
  /** Body physics; default 'humanoid'. */
  readonly kind?: 'humanoid' | 'aquatic';
  /** Engine layer name → layer name in this character's SVG. */
  readonly alias?: Readonly<Record<string, string>>;
  /** Personality; without it the rig plays the shared v1.2 clips. */
  readonly motion?: MotionProfile;
  readonly joints: Readonly<Partial<Record<JointId, Point>>>;
  /** Shoe top + 8.4 in the export (460 for all four). Legs solve their length to keep feet here. */
  readonly footPlantY?: number;
  /** Head turn parallax amplitudes in user units (spec §5). */
  readonly parallax: { readonly p: number; readonly qUp: number; readonly qDown: number };
}

/** Level of detail from the rendered size (spec §3.5). */
export type Lod = 'L' | 'M' | 'S';

export function lodForSize(px: number | undefined): Lod {
  if (px === undefined || !Number.isFinite(px)) return 'M';
  return px >= 160 ? 'L' : px >= 96 ? 'M' : 'S';
}

/** The subset of DOM the driver touches; an SVGSVGElement satisfies it. */
export interface RigElement {
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  getAttribute(name: string): string | null;
  /** Moves nodes to right after or before this one, as in the DOM (whose own node type does not fit here). */
  after?(...nodes: any[]): void;
  before?(...nodes: any[]): void;
}
export interface RigRoot extends RigElement {
  querySelector(selector: string): RigElement | null;
}

export interface DriverOptions {
  readonly state?: MascotExpression;
  readonly reduced?: boolean;
  /** FNV-1a of character + instance id: blink, saccades, fidgets and visemes. */
  readonly seed?: number;
  /** Rendered size in px, for the LOD tier. */
  readonly size?: number;
  readonly lookX?: number;
  readonly lookY?: number;
  /** ms clock; default performance.now. Tests and the filmstrip inject a manual one. */
  readonly clock?: () => number;
  /** false = never join the shared rAF scheduler (caller drives tick()). */
  readonly schedule?: boolean;
  /** Idle shows the character's own activity instead of just standing there. */
  readonly activity?: boolean;
  /** false = no spontaneous idle quirks. */
  readonly quirks?: boolean;
}

export interface DriverStats {
  /** Frames evaluated (tick calls that did work). */
  updates: number;
  /** setAttribute/removeAttribute calls. */
  writes: number;
}

export interface RigDriver {
  setState(next: MascotExpression): void;
  /** Reacts to a tap right away; the state stays as it is. Nothing happens with reduced motion. */
  poke(): void;
  /** 0..100 like the Rive inputs; undefined = centre. */
  setLook(x?: number, y?: number): void;
  /** Beat 0 of the dance falls at this time (same clock as `clock`), or fell; the dance moves over to it. */
  alignBeat(at: number | null): void;
  setReduced(reduced: boolean): void;
  setVisible(visible: boolean): void;
  setSize(px: number | undefined): void;
  /** External viseme timing; without a track the procedural generator runs while speaking. */
  speak(track?: readonly VisemeKey[], timing?: SpeechTiming): void;
  /** Moves the running track to `at`, for example when the voice reports a word. */
  syncSpeech(timing: SpeechTiming): void;
  /** The voice stopped: close the mouth now, even if the state still says `speaking`. */
  hush(): void;
  /** One frame at `now` (ms, same clock as `clock`). Called by the shared scheduler. */
  tick(now: number): void;
  readonly stats: Readonly<DriverStats>;
  readonly lod: Lod;
  dispose(): void;
}
