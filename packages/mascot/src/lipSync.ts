import type { SpeechTiming, Viseme, VisemeKey } from './rig/engine/types';

/** Where a word starts: its place in the text and in the track. */
interface LipWord {
  readonly char: number;
  readonly t: number;
}
export interface LipTrack {
  readonly keys: readonly VisemeKey[];
  readonly words: readonly LipWord[];
  readonly duration: number;
}
export interface LipOptions {
  /** Speech rate of the voice: 1 normal, 0.75 slow. */
  readonly rate?: number;
  /** How the text sounds in Latin letters, for scripts whose letters say nothing about the mouth. */
  readonly reading?: string;
  /** The words of the text, when spaces do not separate them. */
  readonly words?: readonly string[];
  /** How long the voice takes, in ms, when that is known: sets the tempo instead of `rate`. */
  readonly duration?: number;
  /** ms before the first sound. */
  readonly delay?: number;
}

/** Track times at rate 1, in ms. Mouth shapes shorter than 70 ms read as flicker. */
const VOWEL_MS = 130;
const LIPS_MS = 75;
const TONGUE_MS = 70;
const WORD_GAP_MS = 70;
const PAUSE_MS = { short: 190, long: 320 };

const SOUNDS: readonly (readonly [Viseme, string])[] = [
  ['A', 'aаяæ'],
  ['E', 'eiyеиыіэjəɪ'],
  ['O', 'ouwоуёюøœ'],
  ['MBP', 'mbpмбп'],
  ['FV', 'fvфв'],
];
const SOUND_OF = new Map(SOUNDS.flatMap(([v, letters]) => [...letters].map((l) => [l, v] as const)));
const OTHER_VOWELS: readonly Viseme[] = ['A', 'E', 'O'];

/** Mouth shapes of one word, in order; `null` is a sound made behind the lips (t, k, s…). */
function soundsOf(word: string): (Viseme | null)[] {
  const out: (Viseme | null)[] = [];
  // ö and ü round the lips; other accents do not change the shape.
  for (const c of word.toLowerCase().replace(/[öü]/g, 'o').normalize('NFD')) {
    if (!/\p{L}/u.test(c)) continue;
    const latin = /[\p{Script=Latin}\p{Script=Cyrillic}]/u.test(c);
    // Letters we cannot read still open the mouth once each, always the same way.
    out.push(SOUND_OF.get(c) ?? (latin ? null : OTHER_VOWELS[c.codePointAt(0)! % 3]));
  }
  return out;
}

/** Text → mouth shapes over time. Works without a voice, so speech bubbles use it too. */
export function lipTrack(text: string, { reading, words }: LipOptions = {}): LipTrack {
  const spoken = words ?? text.split(/\s+/).filter(Boolean);
  const heard = reading?.trim() ? reading.trim().split(/\s+/) : [...spoken];
  let from = 0;
  const chars = spoken.map((word) => {
    const at = Math.max(from, text.indexOf(word, from));
    from = at + word.length;
    return at;
  });
  const keys: VisemeKey[] = [];
  const marks: LipWord[] = [];
  let t = 0;
  const put = (v: Viseme, ms: number) => {
    if (keys[keys.length - 1]?.v !== v) keys.push({ t, v });
    t += ms;
  };
  heard.forEach((word, i) => {
    const char = heard.length === chars.length ? chars[i] : Math.round((i / heard.length) * text.length);
    marks.push({ char, t });
    let closedBefore = true;
    for (const sound of soundsOf(word)) {
      const last = keys[keys.length - 1]?.v;
      if (sound === 'MBP' || sound === 'FV') put(sound, LIPS_MS);
      else if (sound) put(sound, last === sound && !closedBefore ? VOWEL_MS * 0.45 : VOWEL_MS);
      // A consonant between two open vowels nearly closes the mouth.
      else if (last === 'A' || last === 'O') put('E', TONGUE_MS);
      closedBefore = !sound;
    }
    if (/[.!?…。！？؟]["”’)]*$/.test(word)) put('rest', PAUSE_MS.long);
    else if (/[,;:،、，]["”’)]*$/.test(word)) put('rest', PAUSE_MS.short);
    else put('rest', WORD_GAP_MS);
  });
  if (keys.length > 0 && keys[keys.length - 1].v !== 'rest') keys.push({ t, v: 'rest' });
  return { keys, words: marks, duration: t };
}

/** What a mascot's rig has to do with its mouth. */
export interface LipListener {
  speak(track: readonly VisemeKey[], timing: SpeechTiming): void;
  syncSpeech(timing: SpeechTiming): void;
  hush(): void;
  /** Loudness of a recorded voice, 0 to 1. The mouth opens as far as the voice is loud. */
  loudness?(level: number): void;
}

const now = () => performance.now();
const TEMPO_RANGE = [0.45, 1.9] as const;
const clampTempo = (tempo: number) => Math.min(TEMPO_RANGE[1], Math.max(TEMPO_RANGE[0], tempo));

/**
 * Keeps mouths in step with a voice or a speech bubble, outside React.
 * Voices that report words correct the clock at every word; the others follow the estimated rhythm.
 */
export class LipSync {
  private readonly listeners = new Set<LipListener>();
  private cue: { id: number; track: LipTrack; tempo: number; at: number; since: number } | null = null;
  private heard: { t: number; when: number } | null = null;
  private last = 0;

  get talking(): boolean {
    return this.cue !== null && this.position() < this.cue.track.duration;
  }

  /** Returns a ticket for `stop`, so an old bubble never silences a newer sentence. */
  play(text: string, options: LipOptions = {}): number {
    const track = lipTrack(text, options);
    const tempo = options.duration ? clampTempo(track.duration / options.duration) : (options.rate ?? 1);
    this.cue = { id: ++this.last, track, tempo, at: -(options.delay ?? 0) * tempo, since: now() };
    this.heard = null;
    this.listeners.forEach((l) => this.start(l));
    return this.last;
  }

  /** `SpeechSynthesisUtterance.onboundary`: the voice begins the word at this character now. */
  boundary(char: number): void {
    const cue = this.cue;
    if (!cue) return;
    const word = cue.track.words.reduce((best, w) => (w.char <= char ? w : best), cue.track.words[0]);
    if (!word) return;
    const when = now();
    if (this.heard && word.t > this.heard.t && when > this.heard.when) {
      const seen = (word.t - this.heard.t) / (when - this.heard.when);
      cue.tempo = clampTempo((cue.tempo + seen) / 2);
    }
    this.heard = { t: word.t, when };
    cue.at = word.t;
    cue.since = when;
    this.listeners.forEach((l) => l.syncSpeech({ at: cue.at, tempo: cue.tempo }));
  }

  /** Called for every frame of a recorded voice. */
  loudness(level: number): void {
    if (this.cue) this.listeners.forEach((l) => l.loudness?.(level));
  }

  stop(ticket?: number): void {
    if (!this.cue || (ticket !== undefined && ticket !== this.cue.id)) return;
    this.cue = null;
    this.listeners.forEach((l) => l.hush());
  }

  subscribe(listener: LipListener): () => void {
    this.listeners.add(listener);
    if (this.talking) this.start(listener);
    return () => this.listeners.delete(listener);
  }

  private position(): number {
    return this.cue ? this.cue.at + (now() - this.cue.since) * this.cue.tempo : 0;
  }

  private start(listener: LipListener): void {
    if (this.cue) listener.speak(this.cue.track.keys, { at: this.position(), tempo: this.cue.tempo });
  }
}
