import type { MascotId } from '@dugongin/mascot';
import { DANCE_BPM } from '@dugongin/mascot/tempo';

/**
 * Every sound of the app, made on the spot with the Web Audio API: no file to download, works offline.
 * Triggers, melodies and levels are listed in docs/AUDIO_SFX_SPEC.md.
 */
export type SoundEvent =
  | 'tap'
  | 'node'
  | 'tile'
  | 'correct'
  | 'wrong'
  | 'combo'
  | 'skip'
  | 'slow'
  | 'chest'
  | 'league'
  | 'finish';
export type SoundLevel = 'off' | 'soft' | 'normal';

export interface Note {
  /** Seconds after the start of the sound. */
  readonly at: number;
  /** Hz. For `noise`: the centre of the band. */
  readonly freq: number;
  /** Glides here by the end of the note. */
  readonly to?: number;
  readonly dur: number;
  readonly gain: number;
  readonly wave: 'sine' | 'triangle' | 'square' | 'sawtooth' | 'noise';
  /** Low-pass in Hz. Keeps bright waves warm. */
  readonly cutoff?: number;
}

/** MIDI note → Hz. */
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** A bell: the note, and a quiet octave above it. */
const bell = (at: number, midi: number, dur: number, gain: number): Note[] => [
  { at, freq: hz(midi), dur, gain, wave: 'triangle', cutoff: 5200 },
  { at, freq: hz(midi + 12), dur: dur * 0.6, gain: gain * 0.28, wave: 'sine' },
];

/** Steps up at 3, 5 and 10 right answers in a row. */
export function comboTier(row: number): 0 | 1 | 2 | 3 {
  return row >= 10 ? 3 : row >= 5 ? 2 : row >= 3 ? 1 : 0;
}
/** The moments that get the combo sound instead of the plain one. After ten: every fifth. */
export const isComboMoment = (row: number) => row === 3 || row === 5 || (row >= 10 && row % 5 === 0);

const COMBO_RAISE = [0, 0, 3, 7] as const;

/** What a sound is made of. `row` is the number of right answers in a row. */
export function scoreOf(event: SoundEvent, row = 0): readonly Note[] {
  switch (event) {
    case 'tap':
      return [{ at: 0, freq: 520, to: 400, dur: 0.055, gain: 0.07, wave: 'sine' }];
    case 'node':
      return [
        { at: 0, freq: 330, to: 440, dur: 0.09, gain: 0.1, wave: 'triangle', cutoff: 2400 },
        { at: 0.05, freq: 660, dur: 0.1, gain: 0.05, wave: 'sine' },
      ];
    case 'tile':
      return [
        { at: 0, freq: 1500, dur: 0.018, gain: 0.05, wave: 'noise' },
        { at: 0, freq: 740, to: 620, dur: 0.05, gain: 0.06, wave: 'sine' },
      ];
    case 'correct':
      // A major sixth up, then the octave.
      return [...bell(0, 76, 0.2, 0.13), ...bell(0.09, 81, 0.24, 0.14), ...bell(0.18, 88, 0.4, 0.12)];
    case 'combo': {
      const tier = Math.max(1, comboTier(row));
      const root = 76 + COMBO_RAISE[tier];
      const steps = [0, 4, 7, 12, 16].slice(0, tier + 2);
      return steps.flatMap((step, i) => bell(i * 0.075, root + step, i === steps.length - 1 ? 0.5 : 0.2, 0.12));
    }
    case 'wrong':
      return [
        { at: 0, freq: 196, to: 174, dur: 0.17, gain: 0.17, wave: 'triangle', cutoff: 800 },
        { at: 0.14, freq: 147, to: 131, dur: 0.28, gain: 0.17, wave: 'triangle', cutoff: 650 },
      ];
    case 'skip':
      return [{ at: 0, freq: 480, to: 300, dur: 0.16, gain: 0.08, wave: 'triangle', cutoff: 1600 }];
    case 'slow':
      return [
        { at: 0, freq: 294, to: 247, dur: 0.14, gain: 0.09, wave: 'sine' },
        { at: 0.16, freq: 247, to: 196, dur: 0.18, gain: 0.09, wave: 'sine' },
      ];
    case 'chest':
      return [
        { at: 0, freq: 700, dur: 0.09, gain: 0.08, wave: 'noise' },
        { at: 0, freq: 140, to: 90, dur: 0.12, gain: 0.16, wave: 'sine' },
        ...[79, 83, 86, 91, 95].flatMap((midi, i) => bell(0.12 + i * 0.06, midi, 0.32, 0.09)),
      ];
    case 'league':
      return [
        ...[67, 72, 76].flatMap((midi, i) => bell(i * 0.13, midi, 0.26, 0.13)),
        ...[72, 76, 79, 84].flatMap((midi) => bell(0.42, midi, 0.95, 0.09)),
      ];
    case 'finish':
      return [
        ...[72, 76, 79].flatMap((midi, i) => bell(i * 0.1, midi, 0.2, 0.13)),
        ...[76, 79, 84].flatMap((midi) => bell(0.32, midi, 0.85, 0.1)),
        { at: 0.32, freq: 6000, dur: 0.35, gain: 0.03, wave: 'noise' },
      ];
  }
}

/* ---------- A tune per character, for when the song cannot play ---------- */

interface Tune {
  bpm: number;
  /** One lead note per eighth, 0 = rest; semitones above `root`. */
  lead: readonly (number | null)[];
  /** One bass note per beat. */
  bass: readonly number[];
  /** Which eighths of a bar get the drum and the shaker. */
  kick: readonly number[];
  shaker: readonly number[];
  root: number;
  wave: Note['wave'];
}
const _ = null;
/** Written for this app. They share the tempo of the song, not its melody. */
export const TUNES: Readonly<Record<MascotId, Tune>> = {
  // Bouncy, with the drum on the off-beats.
  nath: {
    bpm: DANCE_BPM.nath, root: 72, wave: 'triangle',
    lead: [0, _, 4, 7, 9, 7, 4, _, 5, _, 9, 12, 9, 7, 5, _, 4, 4, 7, _, 9, 12, 9, 7, 5, 4, 2, 4, 0, _, _, _],
    bass: [0, 0, 7, 0, 5, 5, 0, 5, 0, 0, 7, 0, 7, 7, 0, 0],
    kick: [0, 3, 4, 7], shaker: [1, 2, 5, 6],
  },
  // Short phrases that stop on purpose.
  jejes: {
    bpm: DANCE_BPM.jejes, root: 69, wave: 'square',
    lead: [0, 0, _, 3, _, 5, _, _, 7, 7, _, 5, _, 3, _, _, 0, 0, _, 3, _, 7, _, 10, 12, _, 10, _, 7, _, _, _],
    bass: [0, 0, 0, 0, 3, 3, 3, 3, 0, 0, 0, 0, 7, 7, 5, 5],
    kick: [0, 2, 4, 6], shaker: [1, 3, 5, 7],
  },
  // Four on the floor, climbing.
  vanvan: {
    bpm: DANCE_BPM.vanvan, root: 67, wave: 'sawtooth',
    lead: [0, _, 7, _, 12, _, 7, 10, 0, _, 7, _, 12, _, 14, 15, 3, _, 10, _, 15, _, 14, 12, 10, _, 7, _, 12, _, _, _],
    bass: [0, 0, 0, 0, 0, 0, 0, 0, 3, 3, 3, 3, 5, 5, 0, 0],
    kick: [0, 2, 4, 6], shaker: [1, 3, 5, 7],
  },
  // Lazy and low.
  zazam: {
    bpm: DANCE_BPM.zazam, root: 64, wave: 'triangle',
    lead: [_, 0, 3, _, 5, _, 7, _, _, 7, 5, _, 3, _, 0, _, _, 0, 3, _, 5, _, 10, _, 7, _, 5, 3, 0, _, _, _],
    bass: [0, 0, 5, 5, 3, 3, 0, 0, 0, 0, 5, 5, 7, 5, 0, 0],
    kick: [0, 4], shaker: [2, 3, 6, 7],
  },
  // A little march.
  dugong: {
    bpm: DANCE_BPM.dugong, root: 72, wave: 'triangle',
    lead: [0, _, 0, 2, 4, _, 7, _, 5, _, 5, 4, 2, _, _, _, 4, _, 4, 5, 7, _, 12, _, 9, 7, 5, 2, 0, _, _, _],
    bass: [0, 7, 0, 7, 5, 0, 7, 7, 0, 7, 0, 7, 5, 7, 0, 0],
    kick: [0, 4], shaker: [2, 5, 6, 7],
  },
};

/** Four bars at the tempo of the character's song. */
export function fanfareOf(id: MascotId, bars = 4): readonly Note[] {
  const { bpm, lead, bass, kick, shaker, root, wave } = TUNES[id];
  const eighth = 30 / bpm;
  const notes: Note[] = [];
  for (let i = 0; i < bars * 8; i += 1) {
    const at = i * eighth;
    const step = lead[i % lead.length];
    if (step !== null) notes.push({ at, freq: hz(root + step), dur: eighth * 1.25, gain: wave === 'triangle' ? 0.12 : 0.05, wave, cutoff: 2600 });
    if (i % 2 === 0) notes.push({ at, freq: hz(root - 24 + bass[(i / 2) % bass.length]), dur: eighth * 1.7, gain: 0.13, wave: 'triangle', cutoff: 600 });
    if (kick.includes(i % 8)) notes.push({ at, freq: 150, to: 48, dur: 0.13, gain: 0.24, wave: 'sine' });
    if (shaker.includes(i % 8)) notes.push({ at, freq: 7000, dur: 0.045, gain: 0.035, wave: 'noise' });
  }
  return notes;
}
export const lengthOf = (notes: readonly Note[]) => Math.max(0, ...notes.map((n) => n.at + n.dur));

/* ---------- Playing them ---------- */

/** The same sound again within this time is dropped, so quick taps never pile up. */
export const COOLDOWN_MS = 50;
/** What is left of the music and the effects while a mascot talks. */
export const DUCKED = 0.22;
const LEVEL: Readonly<Record<SoundLevel, number>> = { off: 0, soft: 0.45, normal: 1 };
const DUCK_TAU = 0.09;
const LEAD_IN = 0.008;

export interface EngineOptions {
  /** Makes the audio context; null where the browser has none. */
  create?: () => AudioContext | null;
  now?: () => number;
}

const createContext = () => {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
};

export class SoundEngine {
  private readonly create: () => AudioContext | null;
  private readonly now: () => number;
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private hiss: AudioBuffer | null = null;
  private unlocked = false;
  private level: SoundLevel = 'normal';
  private ducked = false;
  private readonly lastAt = new Map<string, number>();
  private readonly waiting: (() => void)[] = [];

  constructor({ create = createContext, now = () => performance.now() }: EngineOptions = {}) {
    this.create = create;
    this.now = now;
  }

  get ready(): boolean {
    return this.unlocked;
  }

  /** For the recorded voices, which measure their volume here. Null before the first tap. */
  get audio(): AudioContext | null {
    return this.context;
  }

  /** Has to run inside a tap or key press. Browsers keep audio silent until then. */
  unlock(): void {
    this.unlocked = true;
    this.waiting.splice(0).forEach((fn) => fn());
    try {
      if (!this.context) {
        this.context = this.create();
        if (!this.context) return;
        this.master = this.context.createGain();
        this.master.gain.value = this.loudness();
        this.master.connect(this.context.destination);
      }
      // iOS also stops the context after a call or a switch to another app.
      if (this.context.state !== 'running') void this.context.resume().catch(() => {});
    } catch {
      // No sound is fine.
    }
  }

  /** Runs now, or right after the first tap. For downloads that a visitor who only looks should not pay for. */
  whenUnlocked(fn: () => void): void {
    if (this.unlocked) fn();
    else this.waiting.push(fn);
  }

  setLevel(level: SoundLevel): void {
    this.level = level;
    this.glide();
  }

  duck(on: boolean): void {
    if (this.ducked === on) return;
    this.ducked = on;
    this.glide();
  }

  /** Returns false when nothing was played: muted, locked, or the same sound a moment ago. */
  play(event: SoundEvent, row = 0): boolean {
    if (this.level === 'off' || !this.unlocked || !this.context || !this.master) return false;
    const now = this.now();
    if (now - (this.lastAt.get(event) ?? -Infinity) < COOLDOWN_MS) return false;
    this.lastAt.set(event, now);
    this.schedule(scoreOf(event, row), this.master);
    return true;
  }

  /** The tune of a character. The returned function fades it out. */
  playFanfare(id: MascotId): (() => void) | null {
    const { context, master } = this;
    if (this.level === 'off' || !this.unlocked || !context || !master) return null;
    try {
      const bus = context.createGain();
      bus.connect(master);
      this.schedule(fanfareOf(id), bus);
      return () => {
        bus.gain.setTargetAtTime(0, context.currentTime, 0.12);
        setTimeout(() => bus.disconnect(), 900);
      };
    } catch {
      return null;
    }
  }

  private loudness(): number {
    return LEVEL[this.level] * (this.ducked ? DUCKED : 1);
  }

  private glide(): void {
    if (this.context && this.master) this.master.gain.setTargetAtTime(this.loudness(), this.context.currentTime, DUCK_TAU);
  }

  private schedule(notes: readonly Note[], out: AudioNode): void {
    const context = this.context!;
    const start = context.currentTime + LEAD_IN;
    try {
      for (const note of notes) this.voice(context, note, start + note.at, out);
    } catch {
      // No sound is fine.
    }
  }

  /** One note: attack, decay to a softer body, release. */
  private voice(context: AudioContext, { freq, to, dur, gain, wave, cutoff }: Note, at: number, out: AudioNode): void {
    const amp = context.createGain();
    const attack = Math.min(0.012, dur * 0.25);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(gain, at + attack);
    amp.gain.exponentialRampToValueAtTime(gain * 0.55, at + dur * 0.45);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    amp.connect(out);

    let source: OscillatorNode | AudioBufferSourceNode;
    let filter: BiquadFilterNode | null = null;
    if (wave === 'noise') {
      source = context.createBufferSource();
      source.buffer = this.noise(context);
      filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = 0.9;
    } else {
      source = context.createOscillator();
      source.type = wave;
      source.frequency.setValueAtTime(freq, at);
      if (to) source.frequency.exponentialRampToValueAtTime(to, at + dur);
      if (cutoff) {
        filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = cutoff;
      }
    }
    if (filter) source.connect(filter).connect(amp);
    else source.connect(amp);
    source.onended = () => amp.disconnect();
    source.start(at);
    source.stop(at + dur + 0.02);
  }

  private noise(context: AudioContext): AudioBuffer {
    if (!this.hiss) {
      this.hiss = context.createBuffer(1, Math.round(context.sampleRate * 0.5), context.sampleRate);
      const data = this.hiss.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    return this.hiss;
  }
}

export const soundEngine = new SoundEngine();

/** Listens for the first tap or key, and for every one after an interruption. */
export function installSoundUnlock(engine: SoundEngine = soundEngine): () => void {
  const unlock = () => {
    // A finger only counts once it lifts; opening audio earlier makes the browser complain.
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    engine.unlock();
  };
  const options = { capture: true, passive: true } as const;
  const events = ['pointerdown', 'pointerup', 'keydown'] as const;
  events.forEach((name) => window.addEventListener(name, unlock, options));
  return () => events.forEach((name) => window.removeEventListener(name, unlock, options));
}
