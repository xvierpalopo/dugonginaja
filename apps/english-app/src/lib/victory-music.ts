import type { MascotId } from '@dugongin/mascot';
import { DANCE_BPM } from '@dugongin/mascot/tempo';
import { DUCKED, type SoundEvent, soundEngine, type SoundEngine, type SoundLevel } from './sound-engine';

/**
 * Ten seconds of a character's own song after a lesson. The song streams from YouTube in a tiny player
 * that is cued early; when it is not playing within 1.2 s, a tune made on the device takes over.
 */
export interface VictorySong {
  readonly title: string;
  readonly artist: string;
  readonly videoId: string;
  /** Where the chorus starts, in seconds. */
  readonly start: number;
  /** Seconds from `start` to the next beat. */
  readonly beat: number;
  readonly bpm: number;
}

export const VICTORY_SONGS: Readonly<Record<MascotId, VictorySong>> = {
  vanvan: { title: 'Anak Kampung (Thailand Edit)', artist: 'Bulan Triana', videoId: 'putCWm1pff4', start: 16.9, beat: 0.11, bpm: DANCE_BPM.vanvan },
  zazam: { title: 'Kasih Tau Mama', artist: 'Rombongan Bodonk Koplo', videoId: 'E7hC5hWAL90', start: 40, beat: 0.1, bpm: DANCE_BPM.zazam },
  nath: { title: 'Konco Mesra', artist: 'Nella Kharisma', videoId: '7j3xw0ytlcY', start: 46.5, beat: 0.43, bpm: DANCE_BPM.nath },
  jejes: { title: 'Ngga Dulu', artist: 'Akbar Chalay, Ciloqciliq & Zynakal', videoId: 'uX7sposDAzc', start: 30.9, beat: 0.06, bpm: DANCE_BPM.jejes },
  dugong: { title: 'Genderang UI', artist: 'Universitas Indonesia', videoId: '2NvinfnNd1c', start: 3.5, beat: 0.07, bpm: DANCE_BPM.dugong },
};

export const watchUrlOf = ({ videoId, start }: VictorySong) => `https://www.youtube.com/watch?v=${videoId}&t=${Math.floor(start)}s`;

/** ms after the last tap of a lesson. */
export const SHOW = { dance: 300, talk: 5000, outro: 7500, end: 10_500 } as const;
export type ShowPhase = 'intro' | 'dance' | 'talk' | 'outro' | 'done';
/** YouTube has this long to start before the tune takes over. */
export const SONG_WAIT_MS = 1200;
/** The song comes back a little after the talking, then fades. */
const OUTRO_LEVEL = 0.6;
const FADE_FROM_MS = 1300;
const STEP_MS = 50;

const PLAYER_ORIGIN = 'https://www.youtube-nocookie.com';
const API_SRC = 'https://www.youtube.com/iframe_api';
const PLAYING = 1;

/** The part of the YouTube player this file uses. */
export interface SongPlayer {
  cueVideoById(options: { videoId: string; startSeconds: number }): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  destroy(): void;
}
export interface PlayerEvents {
  onReady: () => void;
  onState: (state: number) => void;
  onError: () => void;
}
export type MakePlayer = (host: HTMLElement, events: PlayerEvents) => SongPlayer | Promise<SongPlayer>;

export interface VictoryState {
  id: MascotId | null;
  /** Counts shows, so a replay restarts the dance. */
  run: number;
  phase: ShowPhase;
  /** `off`: music is switched off, or there is no sound at all. */
  source: 'off' | 'waiting' | 'song' | 'tune';
  /** When a beat falls, on the clock of `performance.now()`. */
  beatAt: number | null;
  muted: boolean;
}
export const QUIET_SHOW: VictoryState = { id: null, run: 0, phase: 'done', source: 'off', beatAt: null, muted: false };

interface Options {
  engine?: SoundEngine;
  makePlayer?: MakePlayer;
  now?: () => number;
  online?: () => boolean;
}

const LEVEL: Readonly<Record<SoundLevel, number>> = { off: 0, soft: 45, normal: 100 };

export class VictoryMusic {
  private readonly engine: SoundEngine;
  private readonly makePlayer: MakePlayer;
  private readonly now: () => number;
  private readonly online: () => boolean;

  private host: HTMLElement | null = null;
  private loaded: SongPlayer | null = null;
  private making = false;
  private playable = false;
  /** Asked for, and the video the player holds. */
  private wanted: MascotId | null = null;
  private cued: MascotId | null = null;
  /** Songs that YouTube refused in this visit. */
  private readonly refused = new Set<MascotId>();

  private enabled = true;
  private level: SoundLevel = 'normal';
  /** A voice is speaking right now. */
  private voice = false;
  private volume = 0;
  private ramp: ReturnType<typeof setInterval> | null = null;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private stopTune: (() => void) | null = null;

  private state: VictoryState = QUIET_SHOW;
  private readonly listeners = new Set<() => void>();

  constructor({ engine = soundEngine, makePlayer = makeYouTubePlayer, now = () => performance.now(), online = () => navigator.onLine !== false }: Options = {}) {
    this.engine = engine;
    this.makePlayer = makePlayer;
    this.now = now;
    this.online = online;
  }

  readonly subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  readonly getState = () => this.state;

  configure(level: SoundLevel, enabled: boolean): void {
    this.level = level;
    this.enabled = enabled;
    if (level === 'off' || !enabled) this.silence();
    else this.rampTo(this.target(), 120);
  }

  /** Where the player lives. Without a place there is only the tune. */
  mount(host: HTMLElement): () => void {
    this.host = host;
    if (this.wanted) this.prepare(this.wanted);
    return () => {
      this.stop();
      this.loaded?.destroy();
      this.host = this.loaded = this.cued = null;
      this.making = this.playable = false;
    };
  }

  /** Cues the song of a character. Called when a lesson starts, a character is picked or a gold chest is ready. */
  prepare(id: MascotId): void {
    this.wanted = id;
    this.engine.whenUnlocked(() => this.cue());
  }

  /**
   * Starts the show. Has to run inside the tap itself: Safari only lets a song play from there,
   * so nothing here may wait.
   */
  play(id: MascotId, chime: SoundEvent = 'finish'): void {
    this.clear();
    this.wanted = id;
    this.engine.play(chime);
    const musical = this.enabled && this.level !== 'off';
    const { player } = this;
    const song = musical && player && this.cued === id && !this.refused.has(id) && this.online();
    this.set({ id, run: this.state.run + 1, phase: 'intro', source: musical ? 'waiting' : 'off', beatAt: this.now() + SHOW.dance, muted: false });
    if (song) {
      this.volume = this.target();
      player.unMute();
      player.setVolume(this.volume);
      player.seekTo(VICTORY_SONGS[id].start, true);
      player.playVideo();
      this.after(SONG_WAIT_MS, () => {
        if (this.state.source === 'waiting') this.playTune(id);
      });
    } else if (musical) {
      // The opening chime first, then the tune.
      this.after(SHOW.dance, () => this.playTune(id));
    }
    this.after(SHOW.dance, () => this.set({ phase: 'dance' }));
    this.after(SHOW.talk, () => {
      this.set({ phase: 'talk' });
      this.rampTo(this.target(), 350);
    });
    this.after(SHOW.outro, () => {
      this.set({ phase: 'outro' });
      this.rampTo(this.target(), 500);
      this.after(SHOW.end - SHOW.outro - FADE_FROM_MS, () => this.rampTo(0, FADE_FROM_MS - 100));
    });
    this.after(SHOW.end, () => {
      this.silence();
      this.set({ phase: 'done' });
    });
  }

  /** A mascot starts or stops talking. */
  duck(on: boolean): void {
    if (this.voice === on) return;
    this.voice = on;
    this.rampTo(this.target(), on ? 260 : 420);
  }

  setMuted(muted: boolean): void {
    this.set({ muted });
    if (!muted) return void this.player?.unMute();
    this.stopTune?.();
    this.stopTune = null;
    this.player?.mute();
  }

  /** The learner leaves the screen. */
  stop(): void {
    this.clear();
    if (this.state.id) this.set({ id: null, phase: 'done', source: 'off', beatAt: null });
  }

  // ---------- internals ----------

  /** YouTube's methods exist only once it says it is ready. */
  private get player(): SongPlayer | null {
    return this.playable ? this.loaded : null;
  }

  private set(change: Partial<VictoryState>): void {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((fn) => fn());
  }

  private after(ms: number, fn: () => void): void {
    this.timers.push(setTimeout(fn, ms));
  }

  private clear(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.silence();
  }

  /** Stops the sound and leaves the dance alone. */
  private silence(): void {
    if (this.ramp) clearInterval(this.ramp);
    this.ramp = null;
    this.stopTune?.();
    this.stopTune = null;
    // Paused, not stopped: what was loaded makes the replay start at once.
    if (this.state.source === 'song' || this.state.source === 'waiting') this.player?.pauseVideo();
    if (this.state.source !== 'off') this.set({ source: 'off' });
  }

  private target(): number {
    const { phase } = this.state;
    return LEVEL[this.level] * (this.voice || phase === 'talk' ? DUCKED : phase === 'outro' ? OUTRO_LEVEL : 1);
  }

  private rampTo(to: number, ms: number): void {
    if (this.ramp) clearInterval(this.ramp);
    this.ramp = null;
    if (this.state.source !== 'song') return;
    const from = this.volume;
    const steps = Math.max(1, Math.round(ms / STEP_MS));
    let i = 0;
    this.ramp = setInterval(() => {
      i += 1;
      const p = i / steps;
      this.volume = from + (to - from) * p * p * (3 - 2 * p);
      this.player?.setVolume(Math.round(this.volume));
      if (i >= steps && this.ramp) {
        clearInterval(this.ramp);
        this.ramp = null;
      }
    }, STEP_MS);
  }

  private playTune(id: MascotId): void {
    if (this.state.source !== 'waiting') return;
    this.player?.pauseVideo();
    this.stopTune = this.state.muted ? null : this.engine.playFanfare(id);
    this.set({ source: 'tune', beatAt: this.now() });
  }

  private cue(): void {
    const id = this.wanted;
    if (!id || !this.enabled || this.level === 'off' || !this.host || this.cued === id || this.refused.has(id) || !this.online()) return;
    if (this.state.source === 'song' || this.state.source === 'waiting') return;
    if (!this.player) {
      void this.create();
      return;
    }
    this.cued = id;
    this.player.cueVideoById({ videoId: VICTORY_SONGS[id].videoId, startSeconds: VICTORY_SONGS[id].start });
  }

  private async create(): Promise<void> {
    if (this.making || !this.host) return;
    this.making = true;
    const { host } = this;
    try {
      const player = await this.makePlayer(host, {
        onReady: () => {
          this.playable = true;
          this.cue();
        },
        onState: (state) => this.onState(state),
        onError: () => this.onError(),
      });
      if (this.host !== host) player.destroy();
      else {
        this.loaded = player;
        if (this.playable) this.cue();
      }
    } catch {
      // Blocked or offline: the tune is there. The next lesson tries again.
      if (this.host === host) this.making = false;
    }
  }

  private onState(state: number): void {
    const { id, source, muted } = this.state;
    if (state !== PLAYING || !id) return;
    if (source !== 'waiting') {
      // Too late: the tune is playing, or the show is over.
      if (source !== 'song') this.player?.pauseVideo();
      return;
    }
    if (muted) this.player?.mute();
    this.set({ source: 'song', beatAt: this.now() + VICTORY_SONGS[id].beat * 1000 });
    if (this.voice) this.rampTo(this.target(), 200);
  }

  private onError(): void {
    const failed = this.cued ?? this.wanted;
    if (failed) this.refused.add(failed);
    this.cued = null;
    if (this.state.source === 'waiting' && this.state.id) this.playTune(this.state.id);
  }
}

/* ---------- YouTube ---------- */

interface YouTubeApi {
  Player: new (
    host: HTMLElement,
    options: {
      width: number;
      height: number;
      host: string;
      playerVars: Record<string, string | number>;
      events: { onReady: () => void; onStateChange: (e: { data: number }) => void; onError: () => void };
    }
  ) => SongPlayer & { getIframe(): HTMLIFrameElement };
}
type YouTubeWindow = Window & { YT?: Partial<YouTubeApi>; onYouTubeIframeAPIReady?: () => void };

let api: Promise<YouTubeApi> | null = null;
function loadApi(): Promise<YouTubeApi> {
  api ??= new Promise<YouTubeApi>((resolve, reject) => {
    const win = window as YouTubeWindow;
    if (win.YT?.Player) return resolve(win.YT as YouTubeApi);
    for (const href of [PLAYER_ORIGIN, 'https://www.youtube.com']) {
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = href;
      document.head.append(link);
    }
    const before = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      before?.();
      resolve(win.YT as YouTubeApi);
    };
    const script = document.createElement('script');
    script.src = API_SRC;
    script.async = true;
    script.onerror = () => {
      api = null;
      script.remove();
      reject(new Error('youtube'));
    };
    document.head.append(script);
  });
  return api;
}

const makeYouTubePlayer: MakePlayer = async (host, events) => {
  const yt = await loadApi();
  const slot = document.createElement('div');
  host.replaceChildren(slot);
  const player = new yt.Player(slot, {
    width: 1,
    height: 1,
    host: PLAYER_ORIGIN,
    playerVars: { playsinline: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, origin: window.location.origin },
    events: {
      onReady: () => {
        const frame = player.getIframe();
        frame.tabIndex = -1;
        frame.title = 'Pemutar lagu kemenangan';
        events.onReady();
      },
      onStateChange: ({ data }) => events.onState(data),
      onError: events.onError,
    },
  });
  return player;
};

export const victoryMusic = new VictoryMusic();
