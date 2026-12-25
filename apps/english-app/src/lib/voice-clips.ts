import type { MascotId } from '@dugongin/mascot';
import { CHARACTER_VOICES } from './character-voice';
import { soundEngine } from './sound-engine';

/**
 * Recorded voices: English in both accents, Korean and Japanese sentences, and the mascots' Indonesian lines,
 * made by scripts/generate-tts.py.
 * A file is fetched the first time it is played and kept in Cache Storage. Whatever has no recording is read
 * by the browser instead (see speech.ts).
 */
export const AUDIO_CACHE = 'englishapp-audio-v1';
export const MANIFEST_URL = '/audio/manifest.json';
/** The slow button plays the same file at this speed. */
export const SLOW_PLAYBACK = 0.72;

type AccentClips = Readonly<Record<string, readonly [female: string, male: string]>>;
export interface AudioManifest {
  version: number;
  /** Sentences as they are written, single words in lower case. */
  'en-us': AccentClips;
  'en-gb': AccentClips;
  'ko-kr': AccentClips;
  'ja-jp': AccentClips;
  mascot: Readonly<Partial<Record<MascotId, Readonly<Record<string, string>>>>>;
}

/** One spelling of the key for the generator, the player and the tests. */
export function clipKey(text: string): string {
  const clean = text.normalize('NFC').replace(/’/g, "'").replace(/\s+/g, ' ').trim();
  return clean.includes(' ') ? clean : clean.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase();
}

/** Address of the recording, or null when there is none. */
export function clipUrl(manifest: AudioManifest, character: MascotId, text: string, locale: string): string | null {
  const lang = locale.toLowerCase();
  if (lang === 'id-id') {
    const hash = own(manifest.mascot[character], text.trim());
    return hash ? `/audio/mascot/${character}-${hash}.mp3` : null;
  }
  if (lang !== 'en-us' && lang !== 'en-gb' && lang !== 'ko-kr' && lang !== 'ja-jp') return null;
  const pair = own(manifest[lang], clipKey(text));
  return pair ? `/audio/${lang}/${pair[CHARACTER_VOICES[character].gender === 'female' ? 0 : 1]}.mp3` : null;
}
function own<T>(table: Readonly<Record<string, T>> | undefined, key: string): T | undefined {
  return table && Object.hasOwn(table, key) ? table[key] : undefined;
}

/** Could there be a recording for this language at all? */
export const hasClips = (locale: string): boolean => /^(en-us|en-gb|ko-kr|ja-jp|id-id)$/i.test(locale);

export interface ClipCalls {
  /** `ms`: how long it will take at this speed. */
  onStart(ms: number): void;
  /** Loudness from 0 to 1, many times a second. Never called where the browser cannot measure it. */
  onLevel(level: number): void;
  onEnd(): void;
  /** `blocked`: the browser wants a tap first. Anything else: no recording to be had. */
  onError(blocked: boolean): void;
}

/** A tenth of a second of nothing. Playing it inside a tap lets the same element play later without one. */
const SILENCE = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==';
/** Speech at −16 LUFS peaks around here. */
const LOUD_RMS = 0.2;
const RESUME_WAIT_MS = 250;

class VoiceClips {
  private manifest: AudioManifest | null = null;
  private loading: Promise<AudioManifest | null> | null = null;
  private element: HTMLAudioElement | null = null;
  private analyser: AnalyserNode | null = null;
  private url: string | null = null;
  private frame = 0;
  /** Every request has a number; an older one that arrives late is dropped. */
  private turn = 0;

  /** The list of recordings. Undefined while it is not here yet. */
  find(character: MascotId, text: string, locale: string): string | null | undefined {
    if (!hasClips(locale)) return null;
    return this.manifest ? clipUrl(this.manifest, character, text, locale) : undefined;
  }

  prepare(): Promise<AudioManifest | null> {
    this.loading ??= this.fetchManifest().then((manifest) => {
      this.manifest = manifest;
      // Offline on the first try: ask again next time.
      if (!manifest) this.loading = null;
      return manifest;
    });
    return this.loading;
  }

  /** Has to run inside a tap. iOS lets an element play on its own only after that. */
  unlock(): void {
    const element = this.player();
    if (!element.paused) return;
    element.src = SILENCE;
    void element.play()?.catch(() => {});
  }

  play(url: string, slow: boolean, calls: ClipCalls): void {
    this.stop();
    const turn = this.turn;
    const mine = () => turn === this.turn;
    void (async () => {
      try {
        const blob = await this.load(url);
        if (!mine()) return;
        await this.connect();
        if (!mine()) return;
        const element = this.player();
        if (this.url) URL.revokeObjectURL(this.url);
        this.url = URL.createObjectURL(blob);
        const rate = slow ? SLOW_PLAYBACK : 1;
        element.onended = () => {
          if (!mine()) return;
          this.stop();
          calls.onEnd();
        };
        element.onerror = () => {
          if (!mine()) return;
          this.stop();
          calls.onError(false);
        };
        element.src = this.url;
        // Loading a source sets the speed back to the default one.
        element.defaultPlaybackRate = rate;
        element.playbackRate = rate;
        element.preservesPitch = true;
        await element.play();
        if (!mine()) return;
        const { duration } = element;
        calls.onStart(Number.isFinite(duration) ? (duration * 1000) / rate : 0);
        this.follow(calls.onLevel);
      } catch (error) {
        if (!mine()) return;
        this.stop();
        calls.onError(error instanceof DOMException && error.name === 'NotAllowedError');
      }
    })();
  }

  stop(): void {
    this.turn += 1;
    cancelAnimationFrame(this.frame);
    if (this.element && !this.element.paused) this.element.pause();
  }

  // ---------- internals ----------

  private player(): HTMLAudioElement {
    if (!this.element) {
      this.element = new Audio();
      this.element.preload = 'auto';
    }
    return this.element;
  }

  private async fetchManifest(): Promise<AudioManifest | null> {
    try {
      const response = await fetch(MANIFEST_URL);
      if (!response.ok) throw new Error(String(response.status));
      void this.keep(MANIFEST_URL, response.clone());
      return (await response.json()) as AudioManifest;
    } catch {
      const kept = await this.kept(MANIFEST_URL);
      return kept ? ((await kept.json()) as AudioManifest) : null;
    }
  }

  private async load(url: string): Promise<Blob> {
    const kept = await this.kept(url);
    if (kept) return kept.blob();
    const response = await fetch(url);
    if (!response.ok) throw new Error(String(response.status));
    void this.keep(url, response.clone());
    return response.blob();
  }

  /** Cache Storage is missing on plain http and in some private windows; the browser's own cache remains. */
  private async kept(url: string): Promise<Response | undefined> {
    try {
      return await (await caches.open(AUDIO_CACHE)).match(url);
    } catch {
      return undefined;
    }
  }
  private async keep(url: string, response: Response): Promise<void> {
    try {
      await (await caches.open(AUDIO_CACHE)).put(url, response);
    } catch {
      // It is fetched again next time.
    }
  }

  /** Sends the element through an analyser, as long as the audio context really runs: a sleeping one would mute it. */
  private async connect(): Promise<void> {
    const context = soundEngine.audio;
    if (context && context.state !== 'running') {
      await Promise.race([context.resume().catch(() => {}), new Promise((done) => setTimeout(done, RESUME_WAIT_MS))]);
    }
    const running = context?.state === 'running';
    if (this.analyser && !running) {
      // Once connected an element stays connected, so a new one takes over.
      this.element = null;
      this.analyser = null;
    }
    if (!context || !running || this.analyser) return;
    try {
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      analyser.connect(context.destination);
      context.createMediaElementSource(this.player()).connect(analyser);
      this.analyser = analyser;
    } catch {
      // Plays without moving the mouth to the volume.
    }
  }

  private follow(onLevel: (level: number) => void): void {
    const { analyser } = this;
    if (!analyser) return;
    const wave = new Float32Array(analyser.fftSize);
    const step = () => {
      analyser.getFloatTimeDomainData(wave);
      let sum = 0;
      for (const v of wave) sum += v * v;
      onLevel(Math.min(1, Math.sqrt(sum / wave.length) / LOUD_RMS));
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }
}

export const voiceClips = new VoiceClips();
if (typeof window !== 'undefined') soundEngine.whenUnlocked(() => voiceClips.unlock());
