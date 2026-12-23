/**
 * Rig driver (MOTION_SPEC_V1_2 §3, personalities and aquatic bodies in MOTION_SPEC_V1_3 §3): samples the expression clip, blends state changes by
 * inertialization, layers look, parallax, micro-behaviours and follow-through, then writes SVG
 * `transform="matrix(…)"` attributes (pivots baked in JS, no CSS transform-origin) and Solo
 * `display` toggles. Every layer is optional: missing nodes or joints are skipped.
 */
import type { MascotExpression } from '../../types';
import { MOUTH_SIZE, MOUTH_VARIANTS } from '../faceShapes';
import { writeAquaticBody } from './aquatic';
import { ARM_LIMITS, RELAX_OUT, hanging, limitJoint, sleevePath, sleeveRings, type ArmShape } from './arm';
import { CLIPS } from './clips';
import { PANT_POINTS, creasePath, kneeBow, pantPath, type PantShape } from './leg';
import {
  EASES,
  apply,
  chain,
  clamp,
  decayCritical,
  followCritical,
  followSpring,
  invert,
  matStr,
  rng,
  rotateAt,
  sampleTrack,
  scaleAt,
  softClamp,
  translate,
  type Mat,
  type SpringState,
} from './math';
import type { Track } from './types';
import {
  ACCENT,
  Blinker,
  Fidgets,
  QuirkScheduler,
  Saccades,
  Shots,
  VISEME_SHAPE,
  VisemeGenerator,
  trackViseme,
} from './micro';
import { rigScheduler } from './scheduler';
import {
  CHANNELS,
  CHANNEL_REST,
  lodForSize,
  type Channel,
  type CharacterRig,
  type Clip,
  type DriverOptions,
  type DriverStats,
  type EyeShape,
  type Gesture,
  type Lod,
  type MouthShape,
  type Point,
  type Poke,
  type RigDriver,
  type RigElement,
  type RigRoot,
  type SpeechTiming,
  type Viseme,
  type VisemeKey,
} from './types';

type Pose = Record<Channel, number>;

/** Inertialization half-lives in seconds (spec §6.1). */
const HALF_LIFE: Pose = Object.fromEntries(
  CHANNELS.map((ch) => {
    if (/^(arm|elbow|wrist)/.test(ch)) return [ch, 0.12];
    if (/^(brow|gaze|lid)/.test(ch)) return [ch, 0.06];
    return [ch, 0.08];
  })
) as Pose;

/** Channels that keep playing the happy jump until it lands (spec §6.10 airborne guard). */
const AIRBORNE: readonly Channel[] = [
  'body.ty',
  'body.sx',
  'body.sy',
  'upper.tx',
  'upper.ty',
  'upper.rot',
  'torso.sy',
  'spreadL',
  'spreadR',
  'shoeL.rot',
  'shoeR.rot',
  'shadow.sx',
  'shadow.opacity',
];
const AIR_COMPRESS_MS = 180;
/** A second tap restarts the reaction only after this long, so drumming on the mascot never jams it. */
const POKE_GAP_MS = 320;
/** A talking mascot shows its tap face this long, then goes on talking. */
const POKE_FACE_TALKING_MS = 420;
/** States that leave a running sentence alone. */
const TALKATIVE: readonly MascotExpression[] = ['idle', 'speaking', 'listening', 'encourage', 'thinking'];
/** After a swap the new mouth springs from the size of the old one. */
const JAW_TAU_MS = 38;
const JAW_PERIOD_MS = 190;
/** Below this the recorded voice is between two words. */
const QUIET = 0.07;
/** Height of the open mouth for a soft and for a loud voice. */
const JAW_SOFT = 0.62;
const JAW_LOUD = 1.18;
const JAW_SETTLED_MS = 240;
/** Units the goatee follows the jaw at full opening (about 1.4 px on a 188 px mascot). */
const GOATEE_DROP = 4;
const ACCENT_GAP_MS = 520;
/** An idle mascot makes a heart by itself about this often, and the first one comes a little sooner. */
const HEART_EVERY_MS = [17_000, 29_000] as const;
const HEART_STALE_MS = 1000;
/** After a dance the hands are down again before the head goes back on top. */
const ARMS_BACK_MS = 420;
/** Channels a heart takes over from the tap reaction. */
const HANDS = /^(arm|elbow|wrist|fx\.)/;

/** Sub-layer parallax ratios relative to Head_Group, × p (x) and × q (y) (spec §5). */
const PARALLAX = {
  eye: [1, 1],
  brow: [0.95, 1.1],
  nose: [1.1, 1.05],
  mouth: [0.85, 0.9],
  blush: [0.75, 0.9],
  mole: [0.95, 1],
  goatee: [0.8, 0.8],
  glasses: [1, 1],
  hairFront: [0.45, 0.5],
} as const;

const rest = (ch: Channel) => CHANNEL_REST[ch] ?? 0;

function sampleClip(clip: Clip, t: number, out: Pose): Pose {
  for (const ch of CHANNELS) {
    const track = clip.tracks[ch];
    const lag = clip.lag?.[ch];
    out[ch] = track ? sampleTrack(track, lag ? mod(t - lag, clip.duration) : t) : rest(ch);
  }
  return out;
}

/** Effect channels switch off with their quirk; they never blend. */
const isFx = (ch: Channel) => ch.startsWith('fx.');
/** States that loop at a softened personal tempo; the others keep their authored timing. */
const PACED: readonly MascotExpression[] = ['listening', 'speaking', 'encourage', 'thinking'];

const emptyPose = (): Pose => Object.fromEntries(CHANNELS.map((ch) => [ch, rest(ch)])) as Pose;
const mod = (t: number, d: number) => ((t % d) + d) % d;
const normLook = (v: number | undefined) =>
  v === undefined || !Number.isFinite(v) ? 0 : (clamp(v, 0, 100) - 50) / 50;

interface Bound {
  el: RigElement;
  /** Last written value per attribute (null = removed), to skip unchanged writes. */
  attrs: Map<string, string | null>;
}

function parseNums(v: string | null, n: number): number[] | null {
  if (!v) return null;
  const out = v.trim().split(/[\s,]+/).map(Number);
  return out.length === n && out.every(Number.isFinite) ? out : null;
}

class Driver implements RigDriver {
  readonly stats: DriverStats = { updates: 0, writes: 0 };
  lod: Lod;

  private readonly root: RigRoot;
  private readonly rig: CharacterRig;
  private readonly clock: () => number;
  private readonly schedule: boolean;
  private readonly nodes = new Map<string, Bound | null>();
  private readonly clips: Readonly<Record<MascotExpression, Clip>>;
  private readonly aquatic: boolean;
  private readonly follow: number;

  private state: MascotExpression;
  private clip: Clip;
  private stateStart: number;
  private beatAt: number | null = null;
  private reduced: boolean;
  private visible = true;
  private disposed = false;
  private scheduled = false;
  private last = 0;

  private pose: Pose;
  private readonly raw: Pose = emptyPose();
  private readonly vel: Pose = Object.fromEntries(CHANNELS.map((ch) => [ch, 0])) as Pose;
  private readonly off = Object.fromEntries(CHANNELS.map((ch) => [ch, { x: 0, v: 0 }])) as Record<
    Channel,
    SpringState
  >;
  private guard: { t0: number; start: number } | null = null;

  private look = { x: 0, y: 0 };
  private headTarget = { x: 0, y: 0 };
  private headPending: { x: number; y: number; at: number } | null = null;
  private readonly gazeLook = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 } };
  private readonly headLook = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 } };
  private readonly hairFollow = { tx: { x: 0, v: 0 }, ty: { x: 0, v: 0 }, rot: { x: 0, v: 0 } };
  private readonly frontFollow: SpringState = { x: 0, v: 0 };
  /** Height of the head: glasses and fringe arrive a moment later (v1.4 §3). */
  private readonly faceFollow: SpringState = { x: 0, v: 0 };
  private readonly tailFollow: SpringState = { x: 0, v: 0 };
  private readonly wristFollow = { L: { x: 0, v: 0 }, R: { x: 0, v: 0 } };
  private wristPrimed = false;

  private readonly blinker: Blinker;
  private readonly saccades: Saccades;
  private readonly fidgets: Fidgets | QuirkScheduler | null;
  private readonly shots = new Shots();
  private added: Partial<Record<Channel, number>> = {};
  private readonly pokeMotion: Poke | null;
  private poking: { start: number; heart: boolean } | null = null;
  private pokes = 0;
  private readonly heart: Gesture | null;
  private heartStart: number | null = null;
  /** When the next heart comes by itself; null: never. */
  private heartNext: number | null = null;
  private readonly heartRand: () => number;
  private readonly visemes: VisemeGenerator;
  /** Loudness of a recorded voice; null for voices that cannot be measured. */
  private loud: number | null = null;
  private speech: { track: readonly VisemeKey[]; at: number; tempo: number; start: number } | null = null;

  /** Markup default: the original Mouth (Idle_Smile) shows, every variant is display="none". */
  private mouth: MouthShape = 'Idle_Smile';
  private jaw: SpringState = { x: 0, v: 0 };
  private jawFrom: readonly [number, number] = [1, 1];
  private silent = false;
  private lastSaid: Viseme = 'rest';
  private accentAt = -Infinity;
  private eyes: EyeShape | null = null;
  private popStart = -Infinity;
  private armsFront = false;

  // Geometry read once from the normalized markup.
  private readonly scl: number;
  private readonly pupilMax: [number, number];
  private readonly arms: { L: ArmShape | null; R: ArmShape | null };
  private readonly pants: { L: PantShape | null; R: PantShape | null };
  private readonly bend: number;
  private readonly torsoH: number;
  private readonly lidTravel: { L: number; R: number };
  private readonly pivots: Record<string, Point | null>;
  private readonly browDown: number;

  constructor(root: RigRoot, rig: CharacterRig, opts: DriverOptions) {
    this.root = root;
    this.rig = rig;
    this.clock = opts.clock ?? (() => performance.now());
    this.schedule = opts.schedule !== false;
    this.state = opts.state ?? 'idle';
    const motion = rig.motion;
    const clips = motion?.clips ?? CLIPS;
    this.clips = opts.activity && motion ? { ...clips, idle: motion.activity } : clips;
    this.pokeMotion = motion?.poke ?? null;
    this.heart = motion?.heart ?? null;
    this.clip = this.clips[this.state];
    this.aquatic = rig.kind === 'aquatic';
    this.follow = motion?.follow ?? 1;
    this.reduced = Boolean(opts.reduced);
    this.lod = lodForSize(opts.size);
    const seed = (opts.seed ?? 1) >>> 0;
    this.blinker = new Blinker(rng(seed ^ 0x1b873593), motion?.blink);
    this.saccades = new Saccades(rng(seed ^ 0x85ebca6b));
    const quirkRand = rng(seed ^ 0xc2b2ae35);
    this.fidgets =
      opts.quirks === false ? null : motion ? new QuirkScheduler(quirkRand, motion.quirks) : new Fidgets(quirkRand);
    this.visemes = new VisemeGenerator(rng(seed ^ 0x27d4eb2f));
    // The start phase keeps mascots with the same seed from making a heart together.
    this.heartRand = rng(seed ^ 0x165667b1 ^ Math.floor((motion?.phase ?? 0) * 2 ** 32));

    const box = (name: string) => parseNums(this.node(name)?.el.getAttribute('data-box') ?? null, 4);
    const center = (b: number[] | null): Point | null => (b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : null);
    const pivotAttr = (name: string): Point | null => {
      const p = parseNums(this.node(name)?.el.getAttribute('data-pivot') ?? null, 2);
      return p ? [p[0], p[1]] : null;
    };
    const sclera = box('Sclera_L');
    const pupil = box('Pupil_L');
    const scleraW = sclera ? sclera[2] - sclera[0] : 30;
    this.scl = scleraW / 30;
    this.pupilMax = [pupil ? 0.8 * (scleraW / 2 - (pupil[2] - pupil[0]) / 2 + 2) : 6, 3.5];
    const torso = box('Torso');
    const torsoP = rig.joints.torso;
    this.torsoH = torso && torsoP ? torsoP[1] - torso[1] : 0;
    const arm = (side: 'L' | 'R'): ArmShape | null => {
      const a = parseNums(this.node(`Sleeve_${side}`)?.el.getAttribute('data-arm') ?? null, 5);
      return a && { radii: [a[0], a[1], a[2]], cuff: [a[3], a[4]] };
    };
    this.arms = { L: arm('L'), R: arm('R') };
    const pant = (side: 'L' | 'R'): PantShape | null => {
      const a = parseNums(this.node(`Pant_${side}`)?.el.getAttribute('data-pant') ?? null, PANT_POINTS * 2);
      return a && Array.from({ length: PANT_POINTS }, (_, i): Point => [a[2 * i], a[2 * i + 1]]);
    };
    this.pants = { L: pant('L'), R: pant('R') };
    this.bend = motion?.bend ?? 0;
    const lid = (side: 'L' | 'R') => Number(this.node(`Eye_${side}`)?.el.getAttribute('data-lid') ?? 0) || 0;
    this.lidTravel = { L: lid('L'), R: lid('R') };
    this.pivots = {
      eyeL: pivotAttr('Eye_L_Solo') ?? center(sclera),
      eyeR: pivotAttr('Eye_R_Solo') ?? center(box('Sclera_R')),
      browL: center(box('Eyebrow_L')),
      browR: center(box('Eyebrow_R')),
      blushL: center(box('Blush_L')),
      blushR: center(box('Blush_R')),
      mouth: pivotAttr('Mouth_Solo'),
      glint: pivotAttr('FX_Glint'),
      heart: pivotAttr('FX_Heart'),
    };
    this.browDown = this.node('Glasses') ? 0.75 : 1;

    // Same DOM may outlive an earlier driver (React StrictMode remount): start from the markup's Solo state.
    this.setAttr('Mouth', 'display', null);
    for (const v of MOUTH_VARIANTS) this.setAttr(`Mouth_${v}`, 'display', 'none');

    const now = this.clock();
    this.stateStart = now;
    this.pose = sampleClip(this.clip, this.clipTime(now), emptyPose());
    this.setLookTargets(opts.lookX, opts.lookY, now, true);
    this.blinker.reset(now);
    this.saccades.reset(now);
    this.fidgets?.reset(now);
    this.visemes.reset(now);
    if (this.heart && (opts.activity || opts.quirks !== false)) this.heartNext = now + this.heartGap() * 0.6;
    root.setAttribute('data-lod', this.lod);

    if (this.reduced) this.renderStatic();
    else {
      this.evaluate(now, 0, false);
      this.join();
    }
  }

  // ---------- public API ----------

  setState(next: MascotExpression): void {
    if (this.disposed || next === this.state || !this.clips[next]) return;
    const now = this.clock();
    const prev = this.state;
    const prevClip = this.clip;
    const nextClip = this.clips[next];
    if (!this.reduced) {
      // Happy exit while airborne: let the jump land first (§6.10).
      const airborne = prev === 'happy' && prevClip.airborne && this.pose['body.ty'] < -2;
      if (airborne && !this.guard) {
        this.guard = { t0: mod(now - this.stateStart, prevClip.duration), start: now };
      } else if (next === 'happy') {
        this.guard = null;
      }
      const start = this.startOf(nextClip, now);
      const at0 = sampleClip(nextClip, this.clipTime(now, next, start), emptyPose());
      const at1 = sampleClip(nextClip, this.clipTime(now + 1, next, start), emptyPose());
      // A running quirk hands its pose to the blend, so it never stacks on the next state's gesture.
      for (const ch of CHANNELS) if (!isFx(ch)) this.pose[ch] += this.added[ch] ?? 0;
      this.added = {};
      this.shots.clear();
      this.heartStart = null;
      for (const ch of CHANNELS) {
        if (isFx(ch)) continue;
        if (this.guard && AIRBORNE.includes(ch)) continue;
        this.off[ch].x = this.pose[ch] - at0[ch];
        this.off[ch].v = this.vel[ch] - (at1[ch] - at0[ch]) / 0.001;
      }
      if (nextClip.enter) this.shots.play(nextClip.enter, now);
      if (nextClip.blinkOnEnter) this.blinker.onEnter(now);
      if (next === 'speaking') this.visemes.reset(now);
    }
    // A feeling interrupts the sentence; talking, listening or resting does not.
    if (!TALKATIVE.includes(next)) this.speech = null;
    if (next !== 'idle') this.silent = false;
    this.state = next;
    this.clip = nextClip;
    this.stateStart = this.startOf(nextClip, now);
    if (this.reduced) this.renderStatic();
  }

  alignBeat(at: number | null): void {
    this.beatAt = at;
    const { beat, anchored, duration } = this.clip;
    if (this.disposed || this.reduced || at === null || !beat) return;
    const now = this.clock();
    // Over to the nearest beat, or to the very same one; the pose glides across instead of jumping.
    const unit = anchored ? duration : beat;
    const late = mod(at - this.stateStart, unit);
    const from = sampleClip(this.clip, this.clipTime(now), emptyPose());
    this.stateStart += late > unit / 2 ? late - unit : late;
    const to = sampleClip(this.clip, this.clipTime(now), emptyPose());
    for (const ch of CHANNELS) if (!isFx(ch)) this.off[ch].x += from[ch] - to[ch];
  }

  poke(): void {
    const motion = this.pokeMotion;
    if (this.disposed || this.reduced || !motion) return;
    const now = this.clock();
    if (this.poking) {
      const t = now - this.poking.start;
      if (t < POKE_GAP_MS) return;
      // The new reaction starts from where the old one is.
      for (const [ch, track] of Object.entries(motion.tracks) as [Channel, Track][]) {
        if (!isFx(ch) && t < motion.duration && !(this.poking.heart && HANDS.test(ch))) this.off[ch].x += sampleTrack(track, t);
      }
    }
    // The first tap gets a heart, the next one the character's own gesture, and so on.
    const open = this.heartStart !== null;
    if (this.heart && !open && this.pokes % 2 === 0 && TALKATIVE.includes(this.state)) this.makeHeart(now);
    if (!open) this.pokes += 1;
    this.poking = { start: now, heart: this.heartStart !== null };
    this.blinker.twice(now + motion.face[1] + 40);
  }

  setLook(x?: number, y?: number): void {
    if (this.disposed) return;
    this.setLookTargets(x, y, this.clock(), this.reduced);
    if (this.reduced) this.renderStatic();
  }

  setReduced(reduced: boolean): void {
    if (this.disposed || reduced === this.reduced) return;
    this.reduced = reduced;
    if (reduced) {
      this.leave();
      this.guard = null;
      this.renderStatic();
      return;
    }
    // Blend from the static pose into the running clip.
    const now = this.clock();
    const at = sampleClip(this.clip, this.clipTime(now), emptyPose());
    for (const ch of CHANNELS) {
      this.off[ch].x = this.pose[ch] - at[ch];
      this.off[ch].v = 0;
    }
    this.last = 0;
    this.join();
  }

  setVisible(visible: boolean): void {
    if (this.disposed || visible === this.visible) return;
    this.visible = visible;
    if (visible) {
      this.last = 0;
      this.join();
    } else this.leave();
  }

  setSize(px: number | undefined): void {
    const lod = lodForSize(px);
    if (lod === this.lod) return;
    this.lod = lod;
    this.root.setAttribute('data-lod', lod);
  }

  speak(track?: readonly VisemeKey[], timing: SpeechTiming = {}): void {
    if (this.disposed) return;
    this.silent = false;
    this.loud = null;
    // With reduced motion the mouth keeps the pose of the state instead of flickering along.
    this.speech = track && track.length > 0 && !this.reduced ? { track, at: 0, tempo: 1, start: 0 } : null;
    this.syncSpeech({ at: 0, tempo: 1, ...timing });
  }

  syncSpeech({ at, tempo }: SpeechTiming): void {
    if (!this.speech) return;
    const now = this.clock();
    this.speech.at = at ?? this.speechTime(now);
    this.speech.tempo = tempo ?? this.speech.tempo;
    this.speech.start = now;
  }

  /** The recording decides how far the mouth opens, and closes it in every pause. */
  loudness(level: number): void {
    // Opens fast and closes softly, so single waves do not show.
    this.loud = this.loud === null ? level : this.loud + (level - this.loud) * (level > this.loud ? 0.6 : 0.25);
  }

  hush(): void {
    this.loud = null;
    this.speech = null;
    this.silent = true;
  }

  tick(now: number): void {
    if (this.disposed || this.reduced || !this.visible) return;
    if (this.last === 0) this.last = now - 16;
    const dtMs = now - this.last;
    if (this.lod === 'S' && dtMs < 30) return;
    this.last = now;
    this.evaluate(now, clamp(dtMs, 0, 50) / 1000, false);
  }

  dispose(): void {
    this.leave();
    this.disposed = true;
  }

  // ---------- internals ----------

  private heartGap(): number {
    return HEART_EVERY_MS[0] + (HEART_EVERY_MS[1] - HEART_EVERY_MS[0]) * this.heartRand();
  }

  private makeHeart(now: number): void {
    this.heartStart = now;
    if (this.heartNext !== null) this.heartNext = now + this.heartGap();
  }

  private join(): void {
    if (!this.schedule || this.scheduled || this.reduced || !this.visible || this.disposed) return;
    this.scheduled = true;
    rigScheduler.add(this);
  }

  private leave(): void {
    if (!this.scheduled) return;
    this.scheduled = false;
    rigScheduler.remove(this);
  }

  private node(name: string): Bound | null {
    if (!this.nodes.has(name)) {
      const el = this.root.querySelector(`[data-rig="${this.rig.alias?.[name] ?? name}"]`);
      this.nodes.set(name, el ? { el, attrs: new Map() } : null);
    }
    return this.nodes.get(name) ?? null;
  }

  private setAttr(name: string, attr: string, value: string | null): void {
    const n = this.node(name);
    if (!n || n.attrs.get(attr) === value) return;
    n.attrs.set(attr, value);
    if (value === null) n.el.removeAttribute(attr);
    else n.el.setAttribute(attr, value);
    this.stats.writes += 1;
  }

  private write(name: string, m: Mat): void {
    this.setAttr(name, 'transform', matStr(m));
  }

  /** One-shot decoration: hidden outside 0 < p < 1, faded in and out by opacity. */
  private writeFx(name: string, p: number, at: (p: number) => Mat): void {
    if (!this.node(name)) return;
    const on = p > 0 && p < 1;
    this.setAttr(name, 'display', on ? null : 'none');
    if (!on) return;
    this.write(name, at(p));
    this.setAttr(name, 'opacity', String(Math.round(Math.min(1, Math.sin(p * Math.PI) * 2.2) * 100) / 100));
  }

  private setLookTargets(x: number | undefined, y: number | undefined, now: number, instant: boolean): void {
    this.look = { x: normLook(x), y: normLook(y) };
    if (instant) {
      this.headTarget = { ...this.look };
      this.headPending = null;
    } else {
      this.headPending = { ...this.look, at: now + 60 };
    }
  }

  /** Blends the heart into `add`; returns the face that goes with it. */
  private addHeart(add: Partial<Record<Channel, number>>, now: number): Gesture | null {
    const { heart } = this;
    if (!heart) return null;
    if (this.heartNext !== null && now >= this.heartNext) {
      const late = now - this.heartNext > HEART_STALE_MS;
      if (this.state === 'idle' && !late && !this.speech && !this.poking && this.heartStart === null) this.makeHeart(now);
      else this.heartNext = now + this.heartGap();
    }
    if (this.heartStart === null) return null;
    const t = now - this.heartStart;
    if (t >= heart.duration) {
      this.heartStart = null;
      return null;
    }
    const w = sampleTrack(heart.weight, t);
    for (const [ch, track] of Object.entries(heart.tracks) as [Channel, Track][]) {
      const target = sampleTrack(track, t);
      add[ch] = isFx(ch) ? target : w * target + (1 - w) * (this.pose[ch] + (add[ch] ?? 0)) - this.pose[ch];
    }
    return w > 0.5 ? heart : null;
  }

  /** Position inside the looping clip: idle starts at the character's own phase (v1.3 §3). */
  private clipTime(now: number, state = this.state, start = this.stateStart): number {
    const clip = this.clips[state];
    const motion = this.rig.motion;
    const rate = motion && PACED.includes(state) ? motion.tempo ** 0.35 : 1;
    const offset = motion && state === 'idle' ? motion.phase * clip.duration : 0;
    return mod((now - start) * rate + offset, clip.duration);
  }

  /** A dance starts on the beat that is under way, everything else right now. */
  private startOf(clip: Clip, now: number): number {
    return clip.beat && this.beatAt !== null ? now - mod(now - this.beatAt, clip.anchored ? clip.duration : clip.beat) : now;
  }

  /** Puts the arms over the head or back under it. A move in the DOM, so only when it changes. */
  private layerArms(front: boolean): void {
    if (front === this.armsFront) return;
    const [head, left, right] = ['Head_Group', 'Arm_L', 'Arm_R'].map((name) => this.node(name)?.el);
    const [shade, neck] = [this.node('Arm_Shade_R')?.el, this.node('Neck')?.el];
    if (!head?.after || !shade?.before || !neck?.before || !left || !right) return;
    this.armsFront = front;
    if (front) {
      head.after(left, right);
      this.root.setAttribute('data-arms', 'front');
    } else {
      this.root.removeAttribute('data-arms');
      shade.before(left);
      neck.before(right);
    }
  }

  private speechTime(now: number): number {
    return this.speech ? this.speech.at + (now - this.speech.start) * this.speech.tempo : 0;
  }

  /** 1 at rest; right after a swap, the size of the previous mouth, then a small overshoot. */
  private jawScale(now: number): readonly [number, number] {
    const t = now - this.popStart;
    if (t >= JAW_SETTLED_MS) return [1, 1];
    const k = Math.exp(-t / JAW_TAU_MS) * Math.cos((2 * Math.PI * t) / JAW_PERIOD_MS);
    return [1 + (this.jawFrom[0] - 1) * k, 1 + (this.jawFrom[1] - 1) * k];
  }

  private renderStatic(): void {
    this.evaluate(this.clock(), 0, true);
  }

  private evaluate(now: number, dt: number, still: boolean): void {
    const clip = this.clip;
    const raw = sampleClip(clip, still ? clip.staticAt : this.clipTime(now), this.raw);
    if (clip.armsFront || still || now - this.stateStart > ARMS_BACK_MS) this.layerArms(Boolean(clip.armsFront));

    if (!still && this.guard) {
      const happy = this.clips.happy;
      const air = happy.airborne!;
      const elapsed = now - this.guard.start;
      const airLeft = Math.max(0, air.land - this.guard.t0);
      const rate = Math.max(1, airLeft / AIR_COMPRESS_MS);
      const airWall = airLeft / rate;
      const ht = elapsed < airWall ? this.guard.t0 + elapsed * rate : Math.max(air.land, this.guard.t0) + (elapsed - airWall);
      if (ht >= air.settle) {
        for (const ch of AIRBORNE) {
          this.off[ch].x = this.pose[ch] - raw[ch];
          this.off[ch].v = this.vel[ch];
        }
        this.guard = null;
      } else {
        for (const ch of AIRBORNE) {
          const track = happy.tracks[ch];
          raw[ch] = track ? sampleTrack(track, ht) : rest(ch);
        }
      }
    }

    for (const ch of CHANNELS) {
      const o = this.off[ch];
      if (still) {
        o.x = 0;
        o.v = 0;
      } else if (o.x !== 0 || o.v !== 0) {
        decayCritical(o, HALF_LIFE[ch], dt);
        if (Math.abs(o.x) < 1e-4 && Math.abs(o.v) < 1e-3) o.x = o.v = 0;
      }
      const p = raw[ch] + o.x;
      if (dt > 0) this.vel[ch] = (p - this.pose[ch]) / dt;
      else if (still) this.vel[ch] = 0;
      this.pose[ch] = p;
    }

    // Additive one-shots (idle fidgets, speech accents) and discrete face state.
    const add: Partial<Record<Channel, number>> = {};
    let said: Viseme | null = null;
    let mouth: MouthShape = clip.mouth === 'visemes' ? 'Idle_Smile' : clip.mouth;
    if (!still) {
      if (clip.fidgets) this.fidgets?.update(now, this.shots);
      if (this.speech) {
        const t = this.speechTime(now);
        said = t < 0 ? 'rest' : trackViseme(this.speech.track, t);
        if (said === null) this.speech = null;
        else if (this.loud !== null && this.loud < QUIET) said = 'rest';
      }
      if (clip.mouth === 'visemes') {
        if (!said && !this.silent) {
          const g = this.visemes.at(now);
          mouth = VISEME_SHAPE[g.v];
          if (g.accent) this.shots.play(ACCENT, now);
        }
      } else if (clip.mutter) {
        const t = this.clipTime(now);
        mouth = clip.mutter.find(([from, , len]) => t >= from && t < from + len)?.[1] ?? mouth;
      } else if (clip.mouthDelay && now - this.stateStart < clip.mouthDelay) {
        mouth = 'Idle_Smile';
      } else if (clip.mouthSettle && now - this.stateStart >= clip.mouthSettle) {
        mouth = 'Idle_Smile';
      }
      // Between words the face goes back to what the state shows.
      if (said && said !== 'rest') {
        mouth = VISEME_SHAPE[said];
        if (this.lastSaid === 'rest' && now - this.accentAt > ACCENT_GAP_MS) {
          this.accentAt = now;
          this.shots.play(ACCENT, now);
        }
      }
      this.lastSaid = said ?? 'rest';
      this.shots.addInto(add, now);
    } else {
      this.shots.clear();
      this.poking = null;
      this.heartStart = null;
    }
    let eyes: EyeShape = clip.eyes;
    if (!still) {
      const face = this.addHeart(add, now);
      if (face) {
        if (!said || said === 'rest') mouth = face.mouth;
        eyes = face.eyes;
      }
    }
    this.added = { ...add };
    if (this.poking && this.pokeMotion) {
      const { tracks, duration, face, mouth: shape, smileEyes } = this.pokeMotion;
      const t = now - this.poking.start;
      if (t >= duration) this.poking = null;
      else {
        for (const [ch, track] of Object.entries(tracks) as [Channel, Track][]) {
          if (!(this.poking.heart && HANDS.test(ch))) add[ch] = (add[ch] ?? 0) + sampleTrack(track, t);
        }
        if (!this.poking.heart && t >= face[0] && t < face[1]) {
          if (!said || t < POKE_FACE_TALKING_MS) mouth = shape;
          if (smileEyes) eyes = 'Happy_Arc';
        }
      }
    }
    const c = (ch: Channel) => this.pose[ch] + (add[ch] ?? 0);

    // Look: pupils lead (35 ms), head and parallax follow 60 ms later (140 ms).
    if (this.headPending && (still || now >= this.headPending.at)) {
      this.headTarget = { x: this.headPending.x, y: this.headPending.y };
      this.headPending = null;
    }
    const gazeGoalX = this.look.x * 4.5 * this.scl;
    const gazeGoalY = this.look.y * (this.look.y < 0 ? 3.5 : 3);
    if (still) {
      this.gazeLook.x = { x: gazeGoalX, v: 0 };
      this.gazeLook.y = { x: gazeGoalY, v: 0 };
      this.headLook.x = { x: this.headTarget.x, v: 0 };
      this.headLook.y = { x: this.headTarget.y, v: 0 };
    } else {
      followCritical(this.gazeLook.x, gazeGoalX, 0.035, dt);
      followCritical(this.gazeLook.y, gazeGoalY, 0.035, dt);
      followCritical(this.headLook.x, this.headTarget.x, 0.14, dt);
      followCritical(this.headLook.y, this.headTarget.y, 0.14, dt);
    }

    const { p: pAmp, qUp, qDown } = this.rig.parallax;
    const u = clamp(0.8 * this.headLook.x.x + c('yaw'), -1, 1);
    const v = clamp(0.8 * this.headLook.y.x + c('pitch'), -1, 1);
    const px = pAmp * u;
    const py = (v < 0 ? qUp : qDown) * v;
    const subLayers = this.lod !== 'S';
    const sx = subLayers ? px : 0;
    const sy = subLayers ? py : 0;

    // Head and its follow-through.
    const headTx = c('head.tx') + 0.6 * px;
    const headTy = c('head.ty') + 0.6 * py;
    const headRot = c('head.rot') + 3 * u;
    const hb = this.hairFollow;
    const hairIn = { tx: 0.25 * px + (add['head.tx'] ?? 0), ty: 0.3 * py + (add['head.ty'] ?? 0), rot: 3 * u + (add['head.rot'] ?? 0) };
    if (still) {
      hb.tx = { x: hairIn.tx, v: 0 };
      hb.ty = { x: hairIn.ty, v: 0 };
      hb.rot = { x: hairIn.rot, v: 0 };
      this.frontFollow.x = headRot;
      this.frontFollow.v = 0;
    } else {
      followSpring(hb.tx, hairIn.tx, 2.4 * this.follow, 0.45, dt);
      followSpring(hb.ty, hairIn.ty, 2.4 * this.follow, 0.45, dt);
      followSpring(hb.rot, hairIn.rot, 2.4 * this.follow, 0.45, dt);
      if (this.stats.updates === 0) this.frontFollow.x = headRot;
      followSpring(this.frontFollow, headRot, 4 * this.follow, 0.6, dt);
    }
    const headY = headTy + c('upper.ty') + c('body.ty');
    if (still || this.stats.updates === 0) {
      this.faceFollow.x = headY;
      this.faceFollow.v = 0;
    } else followSpring(this.faceFollow, headY, 5 * this.follow, 0.55, dt);
    const faceLag = subLayers && !still ? this.faceFollow.x - headY : 0;
    const frontDrag = subLayers && !still ? softClamp(0.25 * (this.frontFollow.x - headRot), 3) : 0;

    // ---------- body ----------
    const J = this.rig.joints;
    const ground = J.ground ?? [256, 480];
    const B = chain(translate(0, c('body.ty')), scaleAt(c('body.sx'), c('body.sy'), ground[0], ground[1]));
    const Binv = invert(B);
    this.write('Body', B);
    this.write('Ground_Shadow', scaleAt(c('shadow.sx'), 1, ground[0], ground[1]));
    const opacity = clamp(c('shadow.opacity'), 0, 1);
    this.setAttr('Ground_Shadow', 'opacity', opacity >= 0.999 ? null : String(Math.round(opacity * 1000) / 1000));

    const upperP = J.upper ?? J.torso ?? ground;
    const U = chain(translate(c('upper.tx'), c('upper.ty')), rotateAt(c('upper.rot'), upperP[0], upperP[1]));
    const torsoSy = c('torso.sy');
    const Uup = chain(U, translate(0, -(torsoSy - 1) * this.torsoH));
    this.write('Pelvis', U);
    this.write('Torso', J.torso ? chain(U, scaleAt(1, torsoSy, J.torso[0], J.torso[1])) : U);
    this.write('Neck', Uup);

    const bodySx = Math.max(0.5, c('body.sx'));
    const bodySy = Math.max(0.5, c('body.sy'));
    for (const side of ['L', 'R'] as const) {
      // Legs: solve length + angle from the moved hip to the planted foot; spread only while airborne.
      const hip = J[`hip${side}`];
      if (hip && this.rig.footPlantY !== undefined) {
        const plantY = this.rig.footPlantY;
        const L = plantY - hip[1];
        // Foot target in Body space with the body squash undone, so soles never slide on the floor.
        const footX = ground[0] + (hip[0] + c(`foot${side}.tx`) - ground[0]) / bodySx;
        const footY = ground[1] + (plantY + c(`foot${side}.ty`) - ground[1]) / bodySy;
        const [hx, hy] = apply(U, hip[0], hip[1]);
        const rot = (Math.atan2(hx - footX, footY - hy) * 180) / Math.PI + c(`spread${side}`);
        const sy2 = Math.hypot(footX - hx, footY - hy) / L;
        const leg = chain(translate(hx - hip[0], hy - hip[1]), rotateAt(rot, hip[0], hip[1]), scaleAt(1, sy2, hip[0], hip[1]));
        this.write(`Leg_${side}`, leg);
        const pant = this.pants[side];
        if (pant) {
          const bow = (side === 'L' ? -1 : 1) * c(`knee${side}`) * kneeBow(L, L * sy2);
          const bent = Math.abs(bow) > 0.3;
          this.setAttr(`Pant_${side}`, 'd', pantPath(pant, bent ? bow : 0));
          const fold = clamp((Math.abs(bow) - 6) / 16, 0, 1) * 0.55;
          this.setAttr(`Knee_Fold_${side}`, 'display', fold > 0.02 ? null : 'none');
          if (fold > 0.02) {
            this.setAttr(`Knee_Fold_${side}`, 'd', creasePath(pant, bow));
            this.setAttr(`Knee_Fold_${side}`, 'stroke-opacity', fold.toFixed(2));
          }
        }
        // Shoes live in world space: rigid (no body squash), hung on the leg's foot, toes about the heel.
        const [fx, fy] = apply(B, ...apply(leg, hip[0], plantY));
        const heel = J[`heel${side}`];
        const shoeRot = c(`shoe${side}.rot`);
        this.write(
          `Shoe_${side}`,
          chain(Binv, translate(fx - hip[0], fy - plantY), heel ? rotateAt(shoeRot, heel[0], heel[1]) : translate(0, 0))
        );
      }

      // Arms: one flexible sleeve per arm, the hand drags behind fast swings (engine/arm.ts).
      const shoulder = J[`shoulder${side}`];
      if (shoulder && this.aquatic) {
        this.write(`Arm_${side}`, chain(Uup, rotateAt(c(`arm${side}.rot`), shoulder[0], shoulder[1])));
      } else if (shoulder) {
        const out = side === 'L' ? 1 : -1;
        const armKey = out * c(`arm${side}.rot`);
        const elbowKey = out * c(`elbow${side}.rot`);
        // A hanging arm is never a plank: the elbow gives a little and the forearm falls inwards.
        const relaxed = hanging(armKey, elbowKey);
        const armOut = limitJoint(armKey + RELAX_OUT * this.bend * relaxed, ARM_LIMITS.shoulder);
        const elbowOut = limitJoint(elbowKey - this.bend * relaxed, ARM_LIMITS.elbow);
        const swingArm = rotateAt(out * armOut, shoulder[0], shoulder[1]);
        this.write(`Arm_${side}`, chain(Uup, swingArm));
        const elbow = J[`elbow${side}`];
        const wrist = J[`wrist${side}`];
        if (elbow && wrist) {
          const fore = rotateAt(out * elbowOut, elbow[0], elbow[1]);
          const wf = this.wristFollow[side];
          const swing = armOut + elbowOut;
          if (still || !this.wristPrimed) {
            wf.x = swing;
            wf.v = 0;
          } else followSpring(wf, swing, 3.5 * this.follow, 0.5, dt);
          const drag = subLayers && !still ? softClamp(0.5 * (wf.x - swing), this.lod === 'L' ? 20 : 12) : 0;
          const wristOut = limitJoint(out * c(`wrist${side}.rot`) + drag, ARM_LIMITS.wrist);
          this.write(`Hand_Mitten_${side}`, chain(fore, rotateAt(out * wristOut, wrist[0], wrist[1])));

          const shape = this.arms[side];
          if (shape) {
            const d = sleevePath(sleeveRings(shoulder, elbow, apply(fore, ...shape.cuff), shape.radii));
            this.setAttr(`Sleeve_${side}`, 'd', d);
            // Sleeve and jacket are the same yellow: a soft edge keeps the arm readable in front of it.
            const shade = Math.max(0.1 * relaxed, clamp((-elbowOut - 45) / 35, 0, 1) * 0.2);
            this.setAttr(`Arm_Shade_${side}`, 'display', shade > 0.01 ? null : 'none');
            if (shade > 0.01) {
              this.write(`Arm_Shade_${side}`, Uup);
              this.write(`Arm_Shade_Line_${side}`, swingArm);
              this.setAttr(`Arm_Shade_Line_${side}`, 'd', d);
              this.setAttr(`Arm_Shade_Line_${side}`, 'stroke-opacity', shade.toFixed(2));
            }
          }
        }
      }
    }
    this.wristPrimed = true;

    const head = J.head;
    const headM = head
      ? chain(Uup, translate(headTx, headTy), rotateAt(headRot, head[0], head[1]))
      : chain(Uup, translate(headTx, headTy));
    this.write('Head_Group', headM);
    if (this.aquatic) {
      // The fluke trails the body: it bends against vertical speed and rings out on a soft spring.
      const goal = c('tail.rot') - softClamp(0.12 * this.vel['body.ty'], 12);
      if (still || this.stats.updates === 0) {
        this.tailFollow.x = c('tail.rot');
        this.tailFollow.v = 0;
      } else followSpring(this.tailFollow, goal, 1.6 * this.follow, 0.38, dt);
      writeAquaticBody({
        c,
        write: (name, m) => this.write(name, m),
        rig: this.rig,
        tail: softClamp(this.tailFollow.x, 26),
        sx,
        sy,
        head: headM,
        upper: U,
      });
    }
    const hairM = chain(Uup, translate(c('hairBack.tx') + hb.tx.x, c('hairBack.ty') + hb.ty.x));
    this.write('Hair_Back', head ? chain(hairM, rotateAt(c('hairBack.rot') + hb.rot.x, head[0], head[1])) : hairM);

    // ---------- face (children of Head_Group) ----------
    const absU = Math.abs(u);
    const near = 1 + 0.03 * absU;
    const far = 1 - 0.04 * absU;
    const P = this.pivots;
    for (const side of ['L', 'R'] as const) {
      const isFar = (side === 'L' && u < 0) || (side === 'R' && u > 0);
      const eyeP = P[`eye${side}`];
      const eyeScale = subLayers ? (u === 0 ? 1 : isFar ? far : near) : 1;
      const eyeT = translate(sx * PARALLAX.eye[0], sy * PARALLAX.eye[1]);
      const eyeM = eyeP ? chain(eyeT, scaleAt(eyeScale, 1, eyeP[0], eyeP[1])) : eyeT;
      if (this.node(`Eye_${side}_Solo`)) this.write(`Eye_${side}_Solo`, eyeM);
      else {
        this.write(`Eye_${side}`, eyeM);
        this.write(`Eye_${side}_Happy`, eyeM);
      }

      const browP = P[`brow${side}`];
      let browRot = c(`brow${side}.rot`);
      if ((side === 'L' && browRot < 0) || (side === 'R' && browRot > 0)) browRot *= this.browDown;
      const browT = translate(sx * PARALLAX.brow[0], sy * PARALLAX.brow[1] + c(`brow${side}.ty`));
      this.write(`Eyebrow_${side}`, browP ? chain(browT, rotateAt(browRot, browP[0], browP[1])) : browT);

      const blushP = P[`blush${side}`];
      const blushT = translate(sx * PARALLAX.blush[0], sy * PARALLAX.blush[1]);
      this.write(
        `Blush_${side}`,
        blushP && isFar && subLayers ? chain(blushT, scaleAt(1 - 0.1 * absU, 1, blushP[0], blushP[1])) : blushT
      );

      this.write(`Ear_${side}`, translate(sx * (isFar ? -0.25 : -0.15), sy * -0.35));
    }
    this.write('Nose', translate(sx * PARALLAX.nose[0], sy * PARALLAX.nose[1]));
    this.write('Mole_L', translate(sx * PARALLAX.mole[0], sy * PARALLAX.mole[1]));
    const jawGoal = clamp((MOUTH_SIZE[mouth][1] - 0.35) / 0.65, 0, 1);
    if (still) this.jaw = { x: jawGoal, v: 0 };
    else followCritical(this.jaw, jawGoal, 0.03, dt);
    this.write('Chin_Goatee', translate(sx * PARALLAX.goatee[0], sy * PARALLAX.goatee[1] + GOATEE_DROP * this.jaw.x));
    this.write('Glasses', translate(sx * PARALLAX.glasses[0], sy * PARALLAX.glasses[1] + softClamp(0.12 * faceLag, 1.2)));
    this.write(
      'Hair_Front',
      head
        ? chain(translate(sx * PARALLAX.hairFront[0], sy * PARALLAX.hairFront[1] + softClamp(0.14 * faceLag, 2)), rotateAt(frontDrag, head[0], head[1]))
        : translate(sx * PARALLAX.hairFront[0], sy * PARALLAX.hairFront[1])
    );

    this.writeFx('FX_Note', still ? 0 : c('fx.note'), (p) => translate(7 * Math.sin(p * Math.PI * 3), -34 * p));
    this.writeFx('FX_Glint', still ? 0 : c('fx.glint'), (p) => {
      const [gx0, gy0] = P.glint ?? [0, 0];
      const k = Math.max(0.05, Math.sin(p * Math.PI));
      return chain(translate(sx, sy), rotateAt(70 * p, gx0, gy0), scaleAt(k, k, gx0, gy0));
    });

    // Three bubbles share one play: each starts a little later and drifts its own way.
    for (const [i, drift] of [6, -9, 4].entries()) {
      this.writeFx(`FX_Bubble_${i + 1}`, still ? 0 : (c('fx.bubble') - i * 0.17) / 0.66, (p) => translate(drift * Math.sin(p * Math.PI * 2), -74 * p));
    }
    // The heart is a pose, not a play: it also shows in the still picture.
    const heart = Math.max(0, c('fx.heart'));
    if (this.node('FX_Heart')) {
      this.setAttr('FX_Heart', 'display', heart > 0.04 ? null : 'none');
      const [hx, hy] = P.heart ?? [256, 236];
      if (heart > 0.04) this.write('FX_Heart', chain(this.aquatic ? headM : Uup, scaleAt(heart, heart, hx, hy)));
    }
    const prop = clamp(c('prop'), 0, 1);
    if (this.node('Prop_Book')) {
      this.setAttr('Prop_Book', 'display', prop > 0.03 ? null : 'none');
      if (prop > 0.03) {
        this.write('Prop_Book', chain(Uup, translate(0, 14 * (1 - prop)), rotateAt(0.6 * c('upper.rot') + 0.35 * c('head.rot'), 256, 300), scaleAt(prop, prop, 256, 300)));
        this.setAttr('Prop_Book', 'opacity', prop >= 0.98 ? null : String(Math.round(prop * 100) / 100));
      }
    }

    // Eyes: Solo swap, pupils, lids.
    if (eyes !== this.eyes) {
      const happyOk = Boolean(this.node('Eye_L_Happy') && this.node('Eye_R_Happy'));
      const showHappy = eyes === 'Happy_Arc' && happyOk;
      for (const side of ['L', 'R'] as const) {
        this.setAttr(`Eye_${side}`, 'display', showHappy ? 'none' : null);
        this.setAttr(`Eye_${side}_Happy`, 'display', showHappy ? null : 'none');
      }
      this.eyes = eyes;
    }
    // Fixational micro-saccades (< 1 unit) only at LOD L; bigger idle darts at every size.
    const sac = clip.saccade && (this.lod === 'L' || clip.saccade.rx >= 1) && eyes === 'Open' ? clip.saccade : null;
    if (!still) this.saccades.update(now, sac);
    const sacX = still ? 0 : this.saccades.x * this.scl;
    const sacY = still ? 0 : this.saccades.y;
    const gx = clamp(c('gaze.x') * this.scl + sacX + this.gazeLook.x.x, -this.pupilMax[0], this.pupilMax[0]);
    const gy = clamp(c('gaze.y') + sacY + this.gazeLook.y.x, -this.pupilMax[1], this.pupilMax[1]);
    const blink = !still && eyes === 'Open' ? this.blinker.value(now) : 0;
    const lidBase = clamp(c('lid'), 0, 1);
    const lidV = clamp(lidBase + blink * (1 - lidBase), 0, 1);
    for (const side of ['L', 'R'] as const) {
      this.write(`Pupil_${side}_Look`, translate(gx, gy));
      const drop = translate(0, lidV * this.lidTravel[side]);
      this.write(`Lid_${side}`, drop);
      this.write(`Eyelid_${side}`, drop);
    }

    // Mouth: Solo swap with a 50 ms pop (§9.2).
    const target = this.node(mouth === 'Idle_Smile' ? 'Mouth' : `Mouth_${mouth}`) ? mouth : 'Idle_Smile';
    if (target !== this.mouth) {
      this.setAttr(this.mouth === 'Idle_Smile' ? 'Mouth' : `Mouth_${this.mouth}`, 'display', 'none');
      this.setAttr(target === 'Idle_Smile' ? 'Mouth' : `Mouth_${target}`, 'display', null);
      if (this.stats.updates > 0 && !still) {
        const [kx, ky] = this.jawScale(now);
        const [w0, o0] = MOUTH_SIZE[this.mouth];
        const [w1, o1] = MOUTH_SIZE[target];
        this.jawFrom = [clamp((w0 * kx) / w1, 0.78, 1.25), clamp((o0 * ky) / o1, 0.45, 1.4)];
        this.popStart = now;
      }
      this.mouth = target;
    }
    const [jawX, settled] = still ? [1, 1] : this.jawScale(now);
    const jawY = said && said !== 'rest' && this.loud !== null ? settled * (JAW_SOFT + (JAW_LOUD - JAW_SOFT) * this.loud) : settled;
    const popY = still ? 1 : 0.88 + 0.12 * EASES[2](clamp((now - this.popStart) / 50, 0, 1));
    if (this.aquatic) {
      // Mouth layers already ride on the snout.
      this.write(this.mouth === 'Idle_Smile' ? 'Mouth' : `Mouth_${this.mouth}`, scaleAt(jawX, popY * jawY, 324, 204));
      this.stats.updates += 1;
      return;
    }
    const mouthP = P.mouth;
    if (mouthP) this.write('Mouth_Jaw', scaleAt(jawX, jawY, mouthP[0], mouthP[1]));
    const mouthT = translate(sx * PARALLAX.mouth[0], sy * PARALLAX.mouth[1]);
    this.write(
      this.node('Mouth_Solo') ? 'Mouth_Solo' : 'Mouth',
      mouthP ? chain(mouthT, scaleAt(subLayers ? 1 - 0.03 * absU : 1, popY, mouthP[0], mouthP[1])) : mouthT
    );

    this.stats.updates += 1;
  }
}

/** Binds a driver to normalized rig markup inside `root` (the inline `<svg>`). */
export function createRigDriver(root: RigRoot, rig: CharacterRig, opts: DriverOptions = {}): RigDriver {
  return new Driver(root, rig, opts);
}
