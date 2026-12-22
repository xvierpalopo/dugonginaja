/** Seeded micro-behaviours (MOTION_SPEC_V1_2 §6.9, §9.3): blink, saccades, idle fidgets, visemes. */
import { EASES, sampleTrack } from './math';
import type { BlinkConfig, Channel, MouthShape, Quirk, Shot, Track, Viseme, VisemeKey } from './types';

type Rand = () => number;
const between = (rand: Rand, lo: number, hi: number) => lo + (hi - lo) * rand();

// ---------- blink ----------

/** Close 50 ms (E3), hold 17 ms, open 83 ms (E2): 150 ms like scene.rml. */
export function blinkCurve(t: number): number {
  if (t < 0 || t >= 150) return 0;
  if (t < 50) return EASES[3](t / 50);
  if (t < 67) return 1;
  return 1 - EASES[2]((t - 67) / 83);
}

const DEFAULT_BLINK: BlinkConfig = { every: [2800, 5200], double: 0.12, stretch: 1 };

export class Blinker {
  private next = 0;
  private starts: number[] = [];
  private readonly rand: Rand;
  private readonly cfg: BlinkConfig;
  constructor(rand: Rand, cfg: BlinkConfig = DEFAULT_BLINK) {
    this.rand = rand;
    this.cfg = cfg;
  }

  reset(now: number): void {
    this.starts = [];
    this.next = now + between(this.rand, 600, 2600);
  }

  /** 40% chance of a blink 60 ms after a state change (hides the face swap). */
  onEnter(now: number): void {
    if (this.rand() < 0.4) this.starts.push(now + 60);
  }

  /** Two blinks in a row, starting at `at`. */
  twice(at: number): void {
    this.starts.push(at, at + 270 * this.cfg.stretch);
  }

  value(now: number): number {
    if (now >= this.next) {
      this.starts.push(now);
      if (this.rand() < this.cfg.double) this.starts.push(now + 270 * this.cfg.stretch);
      this.next = now + between(this.rand, this.cfg.every[0], this.cfg.every[1]);
    }
    let v = 0;
    const k = this.cfg.stretch;
    this.starts = this.starts.filter((s) => now - s < 150 * k);
    for (const s of this.starts) v = Math.max(v, blinkCurve((now - s) / k));
    return v;
  }
}

// ---------- saccades ----------

export class Saccades {
  x = 0;
  y = 0;
  private fromX = 0;
  private fromY = 0;
  private toX = 0;
  private toY = 0;
  private start = 0;
  private dur = 1;
  private next = 0;
  private readonly rand: Rand;
  constructor(rand: Rand) {
    this.rand = rand;
  }

  reset(now: number): void {
    this.x = this.y = this.fromX = this.fromY = this.toX = this.toY = 0;
    this.next = now + between(this.rand, 400, 1200);
  }

  /** Eyes dart (E5, 50 ms + 8 ms per unit), then fixate; 35% of darts return to centre. */
  update(now: number, cfg: { rx: number; ry: number; oy?: number; every: readonly [number, number] } | null): void {
    if (cfg && now >= this.next) {
      this.fromX = this.x;
      this.fromY = this.y;
      const back = this.rand() < 0.35;
      const a = this.rand() * Math.PI * 2;
      const r = Math.sqrt(this.rand());
      this.toX = back ? 0 : Math.cos(a) * r * cfg.rx;
      this.toY = back ? 0 : Math.sin(a) * r * cfg.ry + (cfg.oy ?? 0);
      this.dur = 50 + 8 * Math.hypot(this.toX - this.fromX, this.toY - this.fromY);
      this.start = now;
      this.next = now + this.dur + between(this.rand, cfg.every[0], cfg.every[1]);
    } else if (!cfg && (this.toX !== 0 || this.toY !== 0) && now >= this.start + this.dur) {
      this.fromX = this.x;
      this.fromY = this.y;
      this.toX = this.toY = 0;
      this.start = now;
      this.dur = 120;
    }
    const p = Math.min(1, (now - this.start) / this.dur);
    const k = EASES[5](p);
    this.x = this.fromX + (this.toX - this.fromX) * k;
    this.y = this.fromY + (this.toY - this.fromY) * k;
  }
}

// ---------- additive one-shots (fidgets, speech accents) ----------

export type { Shot };

/** Idle fidget pool (inspired by Lily's head × body random combos, spec R2). Tracks start and end at 0. */
export const HEAD_FIDGETS: readonly Shot[] = [
  {
    duration: 1200,
    tracks: {
      'gaze.x': [[0, 0, 5], [83, 3], [900, 3, 5], [983, 0]],
      yaw: [[0, 0, 1], [300, 0.3], [900, 0.3, 1], [1200, 0]],
    },
  },
  { duration: 700, tracks: { 'head.ty': [[0, 0, 1], [175, 1.5, 1], [350, 0, 1], [525, 1.5, 1], [700, 0]] } },
  {
    duration: 500,
    tracks: {
      'browL.ty': [[0, 0, 2], [117, -2.2], [333, -2.2, 1], [500, 0]],
      'browR.ty': [[0, 0, 2], [100, -1.6], [300, -1.6, 1], [483, 0]],
    },
  },
  { duration: 1200, tracks: { 'head.rot': [[0, 0, 1], [400, 2], [800, 2, 1], [1200, 0]] } },
];

export const BODY_FIDGETS: readonly Shot[] = [
  { duration: 333, tracks: { 'shoeR.rot': [[0, 0, 2], [83, -6, 3], [167, 0, 2], [250, -4, 3], [333, 0]] } },
  { duration: 1200, tracks: { 'upper.tx': [[0, 0, 1], [400, -2.5], [800, -2.5, 1], [1200, 0]] } },
  { duration: 1500, tracks: { 'torso.sy': [[0, 0, 1], [700, 0.02], [800, 0.02, 1], [1500, 0]] } },
];

/** Head nod + brow lift on the first syllable of a word. */
export const ACCENT: Shot = {
  duration: 333,
  tracks: {
    'head.ty': [[0, 0, 2], [83, -1.2, 1], [333, 0]],
    'browL.ty': [[0, 0, 2], [83, -1, 1], [333, 0]],
    'browR.ty': [[0, 0, 2], [83, -1, 1], [333, 0]],
  },
};

export class Shots {
  private active: { shot: Shot; start: number }[] = [];
  play(shot: Shot, now: number): void {
    this.active.push({ shot, start: now });
  }
  clear(): void {
    this.active = [];
  }
  /** Adds every running shot into `out`; finished shots are dropped. */
  addInto(out: Partial<Record<Channel, number>>, now: number): void {
    this.active = this.active.filter((a) => now - a.start < a.shot.duration);
    for (const { shot, start } of this.active) {
      for (const [ch, track] of Object.entries(shot.tracks) as [Channel, Track][]) {
        out[ch] = (out[ch] ?? 0) + sampleTrack(track, now - start);
      }
    }
  }
}

export class Fidgets {
  private next = 0;
  private readonly rand: Rand;
  constructor(rand: Rand) {
    this.rand = rand;
  }
  reset(now: number): void {
    this.next = now + between(this.rand, 2500, 5000);
  }
  update(now: number, shots: Shots): void {
    if (now < this.next) return;
    shots.play(HEAD_FIDGETS[Math.floor(this.rand() * HEAD_FIDGETS.length)], now);
    if (this.rand() < 0.5) shots.play(BODY_FIDGETS[Math.floor(this.rand() * BODY_FIDGETS.length)], now);
    this.next = now + between(this.rand, 4000, 7000);
  }
}

/** A schedule missed by more than this (hidden tab, off-screen) is redrawn instead of played late. */
const STALE_MS = 1000;

/** Weighted idle quirks with per-quirk cooldown and no immediate repeat (MOTION_SPEC_V1_3 §3). */
export class QuirkScheduler {
  /** Last quirk played, for tests and QA. */
  last: string | null = null;
  private next = 0;
  private readonly played = new Map<string, number>();
  private readonly rand: Rand;
  private readonly cfg: { every: readonly [number, number]; pool: readonly Quirk[] };
  constructor(rand: Rand, cfg: { every: readonly [number, number]; pool: readonly Quirk[] }) {
    this.rand = rand;
    this.cfg = cfg;
  }
  reset(now: number): void {
    this.next = now + between(this.rand, this.cfg.every[0] * 0.6, this.cfg.every[1]);
  }
  update(now: number, shots: Shots): void {
    if (now < this.next) return;
    const late = now - this.next > STALE_MS;
    this.next = now + between(this.rand, this.cfg.every[0], this.cfg.every[1]);
    if (late) return;
    const ready = this.cfg.pool.filter(
      (q) => q.id !== this.last && now - (this.played.get(q.id) ?? -Infinity) >= q.cooldown
    );
    if (ready.length === 0) return;
    let pick = this.rand() * ready.reduce((sum, q) => sum + q.weight, 0);
    const quirk = ready.find((q) => (pick -= q.weight) < 0) ?? ready[ready.length - 1];
    this.last = quirk.id;
    this.played.set(quirk.id, now);
    shots.play(quirk, now);
    this.next += quirk.duration;
  }
}

// ---------- visemes ----------

export const VISEME_SHAPE: Readonly<Record<Viseme, MouthShape>> = {
  A: 'Speak_A',
  E: 'Speak_E',
  O: 'Speak_O',
  MBP: 'Speak_MBP',
  FV: 'Speak_FV',
  rest: 'Idle_Smile',
};

/** Shortest hold per mouth shape. */
export const MIN_HOLD = 67;

interface Segment {
  until: number;
  v: Viseme;
  accent: boolean;
}

/**
 * Procedural speech (§9.3): words of 3–6 syllables, 140–220 ms each, vowel A/E/O for 60–70%, the rest a
 * consonant onset (M/B/P 20%, F/V 15%, rest 25%) or a longer vowel; 120–200 ms rest between words.
 */
export class VisemeGenerator {
  private queue: Segment[] = [];
  private cursor = 0;
  private last: Viseme[] = [];
  private readonly rand: Rand;
  constructor(rand: Rand) {
    this.rand = rand;
  }

  reset(now: number): void {
    this.queue = [];
    this.cursor = now;
    this.last = [];
  }

  private vowel(): Viseme {
    for (;;) {
      const r = this.rand();
      const v: Viseme = r < 0.45 ? 'A' : r < 0.75 ? 'E' : 'O';
      if (!(this.last.length >= 2 && this.last.every((x) => x === v))) {
        this.last = [...this.last.slice(-1), v];
        return v;
      }
    }
  }

  private push(dur: number, v: Viseme, accent = false): void {
    this.cursor += Math.max(MIN_HOLD, dur);
    this.queue.push({ until: this.cursor, v, accent });
  }

  private word(): void {
    const syllables = 3 + Math.floor(this.rand() * 4);
    for (let i = 0; i < syllables; i += 1) {
      const dur = between(this.rand, 140, 220);
      const vowelDur = dur * between(this.rand, 0.6, 0.7);
      const tail = dur - vowelDur;
      const last = i === syllables - 1;
      const r = this.rand();
      const onset: Viseme | null = last ? null : r < 0.2 ? 'MBP' : r < 0.35 ? 'FV' : r < 0.6 ? 'rest' : null;
      this.push(onset ? vowelDur : dur, this.vowel(), i === 0);
      if (onset) this.push(tail, onset);
    }
    this.push(between(this.rand, 120, 200), 'rest');
  }

  /** Current viseme; `accent` is true once, on the frame a word starts. */
  at(now: number): { v: Viseme; accent: boolean } {
    while (this.queue.length === 0 || this.queue[this.queue.length - 1].until <= now) this.word();
    let accent = false;
    while (this.queue[0].until <= now) this.queue.shift();
    const seg = this.queue[0];
    if (seg.accent) {
      accent = true;
      seg.accent = false;
    }
    return { v: seg.v, accent };
  }
}

/** Viseme of an external track `elapsed` ms after speak(); null once the track is over. */
export function trackViseme(track: readonly VisemeKey[], elapsed: number): Viseme | null {
  if (track.length === 0 || elapsed < 0) return null;
  const lastKey = track[track.length - 1];
  if (elapsed > lastKey.t + MIN_HOLD) return null;
  let v: Viseme = track[0].v;
  for (const k of track) if (k.t <= elapsed) v = k.v;
  return v;
}
