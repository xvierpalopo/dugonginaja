import type { MascotId } from '@dugongin/mascot';
import { DANCE_BPM } from '@dugongin/mascot/tempo';
import { type SoundEvent, soundEngine, type SoundEngine, type SoundLevel } from './sound-engine';

/**
 * Half a minute of a character's own song after a lesson. The song plays in a YouTube player that is cued
 * early and stands on the finish screen; until it plays, a tune made on the device fills in.
 */
export interface VictorySong {
  readonly title: string;
  readonly artist: string;
  /** Language of the lyrics, for the karaoke. */
  readonly lang: 'id' | 'vi';
  readonly videoId: string;
  /** Where the show joins the song, in seconds: a moment before the drop. */
  readonly start: number;
  /** Seconds from `start` to the drop. Beat 0 of the dance falls here. */
  readonly beat: number;
  readonly bpm: number;
}

/** Measured from the recordings: docs/AUDIO_SFX_SPEC.md §4. */
export const VICTORY_SONGS: Readonly<Record<MascotId, VictorySong>> = {
  vanvan: { title: 'Anak Kampung (Thailand Edit)', artist: 'Bulan Triana', lang: 'id', videoId: 'putCWm1pff4', start: 16.9, beat: 0.11, bpm: DANCE_BPM.vanvan },
  zazam: { title: 'DJ Kasih Tau Mama', artist: 'Elart Remix', lang: 'id', videoId: '7DWGyMbNoGw', start: 41, beat: 0.35, bpm: DANCE_BPM.zazam },
  nath: { title: 'Body Pata Pata (Thailand Edit)', artist: 'Copacabana', lang: 'id', videoId: 'k7Nns3-L-9I', start: 30.3, beat: 0.35, bpm: DANCE_BPM.nath },
  jejes: { title: 'Ai Đưa Em Về (Cukak Remix)', artist: 'TIA & Lê Thiện Hiếu', lang: 'vi', videoId: '9s4u7Jg3WCw', start: 24.1, beat: 0.33, bpm: DANCE_BPM.jejes },
  dugong: { title: 'Genderang UI', artist: 'Universitas Indonesia', lang: 'id', videoId: '2NvinfnNd1c', start: 3.5, beat: 0.07, bpm: DANCE_BPM.dugong },
};

export const watchUrlOf = ({ videoId, start }: VictorySong) => `https://www.youtube.com/watch?v=${videoId}&t=${Math.floor(start)}s`;

/** ms after the last tap of a lesson. A song that starts later still gets its full length. */
export const SHOW = { dance: 300, outro: 25_500, end: 28_000 } as const;
export type ShowPhase = 'intro' | 'dance' | 'outro' | 'done';
/** YouTube has this long to start before the tune takes over. */
export const SONG_WAIT_MS = 1200;
const STEP_MS = 50;
/** While the song plays its clock is read this often; a dance that is off by more than this moves over. */
const FOLLOW_MS = 1000;
const OFF_BEAT_MS = 45;
/** Four bars. */
const TUNE_BEATS = 16;

const PLAYER_ORIGIN = 'https://www.youtube-nocookie.com';
const API_SRC = 'https://www.youtube.com/iframe_api';
const [ENDED, PLAYING, PAUSED, CUED] = [0, 1, 2, 5];
/** “Invalid parameter”: a command that came before the video was there, not a refusal. */
const TOO_EARLY = 2;

/** The part of the YouTube player this file uses. */
export interface SongPlayer {
  cueVideoById(options: { videoId: string; startSeconds: number }): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  /** Seconds; missing in tests. */
  getCurrentTime?(): number;
  destroy(): void;
}
export interface PlayerEvents {
  onReady: () => void;
  onState: (state: number) => void;
  onError: (code?: number) => void;
}
export type MakePlayer = (host: HTMLElement, events: PlayerEvents) => SongPlayer | Promise<SongPlayer>;

export interface VictoryState {
  id: MascotId | null;
  /** Counts shows, so a replay restarts the dance. */
  run: number;
  phase: ShowPhase;
  /** `off`: music is switched off, or there is no sound at all. */
  source: 'off' | 'waiting' | 'song' | 'tune';
  /** When beat 0 of the dance falls, on the clock of `performance.now()`. */
  beatAt: number | null;
  muted: boolean;
  /** Held by the learner, with our button or with the one of YouTube. */
  paused: boolean;
  /** The YouTube player holds a video that may be shown. */
  video: boolean;
}
export const QUIET_SHOW: VictoryState = { id: null, run: 0, phase: 'done', source: 'off', beatAt: null, muted: false, paused: false, video: false };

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
  /** YouTube says the video is in place. Commands before that end in an error. */
  private inPlace = false;
  /** Songs that YouTube refused in this visit. */
  private readonly refused = new Set<MascotId>();

  private enabled = true;
  private level: SoundLevel = 'normal';
  private volume = 0;
  private ramp: ReturnType<typeof setInterval> | null = null;
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** When the show is over; with a pause, how much of it was left. */
  private endAt = 0;
  private left = 0;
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
    else this.rampTo(LEVEL[level], 120);
  }

  /** Where the player lives. Without a place there is only the tune. */
  mount(host: HTMLElement): () => void {
    this.host = host;
    if (this.wanted) this.prepare(this.wanted);
    return () => {
      this.stop();
      this.loaded?.destroy();
      this.host = this.loaded = this.cued = null;
      this.making = this.playable = this.inPlace = false;
      this.set({ video: false });
    };
  }

  /** Cues the song of a character. Called when a lesson starts, a character is picked or a gold chest is ready. */
  prepare(id: MascotId): void {
    this.wanted = id;
    this.engine.whenUnlocked(() => this.cue());
  }

  /**
   * Starts the show. Has to run inside the tap itself: Safari only lets a song play from there,
   * so nothing here may wait. `withSong: false` leaves YouTube out, for a finish screen without its video.
   */
  play(id: MascotId, chime: SoundEvent = 'finish', withSong = true): void {
    this.clear();
    this.wanted = id;
    this.engine.play(chime);
    const musical = this.enabled && this.level !== 'off';
    const { player } = this;
    const song = withSong && musical && player && !this.refused.has(id) && this.online();
    this.set({ id, run: this.state.run + 1, phase: 'intro', source: musical ? 'waiting' : 'off', beatAt: this.now() + SHOW.dance, muted: false, paused: false });
    if (song) {
      if (this.cued !== id) this.load(player, id);
      this.volume = LEVEL[this.level];
      player.unMute();
      player.setVolume(this.volume);
      if (this.inPlace) {
        player.seekTo(VICTORY_SONGS[id].start, true);
        player.playVideo();
      }
      this.after('tune', SONG_WAIT_MS, () => this.playTune());
    } else if (musical) {
      // The opening chime first, then the tune.
      this.after('tune', SHOW.dance, () => this.playTune());
    }
    if (withSong && musical && !player) this.engine.whenUnlocked(() => this.cue());
    this.after('dance', SHOW.dance, () => this.set({ phase: 'dance' }));
    this.arm(SHOW.end);
  }

  setPaused(paused: boolean): void {
    const { id, source, phase } = this.state;
    if (!id) return;
    // Over: the play button starts the whole show again.
    if (phase === 'done') return void this.play(id, 'tap');
    if (paused === this.state.paused) return;
    if (source === 'song') return void (paused ? this.player?.pauseVideo() : this.player?.playVideo());
    if (paused) {
      this.hold();
      // A song that is still loading would start in the middle of the pause.
      if (this.inPlace) this.player?.pauseVideo();
    } else {
      this.set({ paused: false });
      if (source !== 'off' && this.inPlace) this.player?.playVideo();
      this.arm(this.left);
      if (source === 'waiting' || source === 'tune') this.playTune();
    }
  }

  setMuted(muted: boolean): void {
    this.set({ muted });
    if (muted) {
      this.hushTune();
      this.player?.mute();
    } else {
      this.player?.unMute();
      if (this.state.source === 'tune' && !this.state.paused) this.playTune();
    }
  }

  /** The learner leaves the screen. */
  stop(): void {
    this.clear();
    if (this.state.id) this.set({ id: null, phase: 'done', source: 'off', beatAt: null, paused: false });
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

  /** One timer per purpose; a new one replaces the old one. */
  private after(name: 'tune' | 'dance' | 'outro' | 'fade' | 'end' | 'follow', ms: number, fn: () => void): void {
    clearTimeout(this.timers.get(name));
    this.timers.set(name, setTimeout(fn, ms));
  }

  private clear(): void {
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
    this.silence();
  }

  /** The show lasts this much longer: calmer near the end, then a fade. */
  private arm(ms: number): void {
    const tail = SHOW.end - SHOW.outro;
    this.endAt = this.now() + ms;
    this.after('outro', Math.max(0, ms - tail), () => this.set({ phase: 'outro' }));
    this.after('fade', Math.max(0, ms - tail + 200), () => this.rampTo(0, Math.min(ms, tail) - 400));
    this.after('end', ms, () => this.finish());
  }

  private finish(): void {
    this.clear();
    this.set({ phase: 'done', paused: false });
  }

  /** Everything waits, the clock of the show included. */
  private hold(): void {
    this.left = Math.max(SHOW.end - SHOW.outro, this.endAt - this.now());
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
    if (this.ramp) clearInterval(this.ramp);
    this.ramp = null;
    this.hushTune();
    // Held during the first moment: the wind-up is over by the time it goes on.
    this.set({ paused: true, phase: 'dance' });
  }

  private hushTune(): void {
    clearTimeout(this.timers.get('tune'));
    this.stopTune?.();
    this.stopTune = null;
  }

  /** Stops the sound and leaves the dance alone. */
  private silence(): void {
    if (this.ramp) clearInterval(this.ramp);
    this.ramp = null;
    this.hushTune();
    const { source } = this.state;
    if (source === 'off') return;
    this.set({ source: 'off' });
    // Paused, not stopped: what was loaded makes the replay start at once.
    if (this.inPlace) this.player?.pauseVideo();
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

  /** Plays the tune again and again until the song or the end of the show takes over. */
  private playTune(again = false): void {
    const { id, source, muted, paused } = this.state;
    if (!id || paused || (source !== 'waiting' && source !== 'tune')) return;
    this.hushTune();
    // The next time round goes on with the same count.
    if (!again) this.set({ source: 'tune', beatAt: this.now() });
    if (muted) return;
    this.stopTune = this.engine.playFanfare(id);
    this.after('tune', (TUNE_BEATS * 60_000) / VICTORY_SONGS[id].bpm, () => this.playTune(true));
  }

  private load(player: SongPlayer, id: MascotId): void {
    this.cued = id;
    this.inPlace = false;
    player.cueVideoById({ videoId: VICTORY_SONGS[id].videoId, startSeconds: VICTORY_SONGS[id].start });
    this.set({ video: true });
  }

  private cue(): void {
    const id = this.wanted;
    if (!id || !this.enabled || this.level === 'off' || !this.host || this.cued === id || this.refused.has(id) || !this.online()) return;
    // Another character is on stage right now.
    if (this.state.source !== 'off' && this.state.id !== id) return;
    if (!this.player) {
      void this.create();
      return;
    }
    this.load(this.player, id);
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
        onError: (code) => this.onError(code),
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
    const { id, source, muted, phase, paused } = this.state;
    // It left the starting line, so the video is there, whatever it does next.
    if (state !== -1) this.inPlace = true;
    // Ready after the show began: the song may still take over from the tune.
    if (state === CUED && this.cued === id && source !== 'off' && source !== 'song' && !paused) return this.player?.playVideo();
    if (state === ENDED && source === 'song') return this.finish();
    if (state === PAUSED && source === 'song' && !paused) return this.hold();
    if (state !== PLAYING) return;
    if (!id) return void this.player?.pauseVideo();

    // Read from the song itself: it may go on from the middle.
    const beatAt = this.beatOf(VICTORY_SONGS[id]) ?? this.now() + VICTORY_SONGS[id].beat * 1000;
    this.after('follow', FOLLOW_MS, () => this.follow());
    if (source === 'song') {
      this.set({ beatAt, paused: false });
      if (paused) this.arm(this.left);
      return;
    }
    // On time, late after an advertisement, or started by the learner on the player itself.
    this.hushTune();
    this.volume = LEVEL[this.level];
    this.player?.setVolume(this.volume);
    if (muted) this.player?.mute();
    this.set({ source: 'song', beatAt, paused: false, phase: phase === 'intro' ? 'intro' : 'dance' });
    this.arm(SHOW.end - SHOW.dance);
  }

  private beatOf({ start, beat }: VictorySong): number | null {
    const at = this.player?.getCurrentTime?.();
    return at === undefined ? null : this.now() + (start + beat - at) * 1000;
  }

  /** The player says “playing” a little before or after the sound; its clock tells which. */
  private follow(): void {
    const { id, source, beatAt, paused } = this.state;
    if (!id || source !== 'song' || paused) return;
    const next = this.beatOf(VICTORY_SONGS[id]);
    if (next !== null && beatAt !== null && Math.abs(next - beatAt) > OFF_BEAT_MS) this.set({ beatAt: next });
    this.after('follow', FOLLOW_MS, () => this.follow());
  }

  private onError(code?: number): void {
    if (code === TOO_EARLY) return;
    const failed = this.cued ?? this.wanted;
    if (failed) this.refused.add(failed);
    this.cued = null;
    const { source } = this.state;
    this.set({ video: false, ...(source === 'song' ? { source: 'waiting' as const } : {}) });
    if (source === 'song' || source === 'waiting') this.playTune();
  }
}

/* ---------- YouTube ---------- */

interface YouTubeApi {
  Player: new (
    host: HTMLElement,
    options: {
      width: string;
      height: string;
      host: string;
      videoId?: string;
      playerVars: Record<string, string | number>;
      events: { onReady: () => void; onStateChange: (e: { data: number }) => void; onError: (e: { data: number }) => void };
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

/** `song`: a player for one video of its own, with the full controls; otherwise the one of the finish screen. */
export const makeYouTubePlayer = async (host: HTMLElement, events: PlayerEvents, song?: { title: string; videoId: string }): Promise<SongPlayer> => {
  const yt = await loadApi();
  const slot = document.createElement('div');
  host.replaceChildren(slot);
  const player = new yt.Player(slot, {
    width: '100%',
    height: '100%',
    host: PLAYER_ORIGIN,
    ...(song ? { videoId: song.videoId } : {}),
    playerVars: { playsinline: 1, controls: 1, rel: 0, origin: window.location.origin, ...(song ? {} : { fs: 0 }) },
    events: {
      onReady: () => {
        player.getIframe().title = song?.title ?? 'Video lagu kemenangan';
        events.onReady();
      },
      onStateChange: ({ data }) => events.onState(data),
      onError: ({ data }) => events.onError(data),
    },
  });
  return player;
};

export const victoryMusic = new VictoryMusic();
