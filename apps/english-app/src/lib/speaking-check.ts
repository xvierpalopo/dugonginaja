import { getSpeechRecognitionCtor, type SpeechRecognitionLike } from './speech';
import { computeWordMatchScore, joinHeard, matchWords } from './word-match';

/**
 * Checks what the learner says. Where the browser can listen it compares the words; everywhere else the
 * learner records a sentence, plays it back next to the example and judges for themselves. A recording stays
 * in the memory of this tab and is gone with the next question.
 */
export type SpeakingMode = 'listen' | 'record' | 'none';
export type SpeakingPhase = 'idle' | 'asking' | 'live' | 'checking' | 'done';
/**
 * `denied`: no permission. `missing`: no microphone. `silent`: nothing was heard.
 * `switched`: this browser cannot listen after all, recording takes over with the next tap.
 */
export type SpeakingIssue = 'denied' | 'missing' | 'silent' | 'switched' | 'failed';

export interface SpeakingState {
  mode: SpeakingMode;
  phase: SpeakingPhase;
  /** While the microphone is open: everything heard so far, and which words of the sentence it covers. */
  live: { text: string; matched: boolean[] } | null;
  heard: { text: string; percent: number; missed: string[] } | null;
  /** Address of the recording. */
  clip: string | null;
  playing: boolean;
  issue: SpeakingIssue | null;
}

interface Recorder {
  readonly state: string;
  readonly mimeType: string;
  ondataavailable: ((event: { data: Blob }) => void) | null;
  onstop: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}
interface Stream {
  getTracks(): { stop(): void }[];
}
interface Clip {
  onended: (() => void) | null;
  onerror: (() => void) | null;
  play(): Promise<void> | void;
  pause(): void;
}
/** What the browser offers; tests bring their own. */
export interface SpeakingDevices {
  recognition(): (new () => SpeechRecognitionLike) | null;
  canRecord(): boolean;
  openMicrophone(): Promise<Stream>;
  createRecorder(stream: Stream): Recorder;
  createClip(url: string): Clip;
  toUrl(blob: Blob): string;
  dropUrl(url: string): void;
}

/** No answer at all from the listener, not even “started”: some in-app browsers never reply. */
export const START_WAIT_MS = 12_000;
/** A recording stops by itself after this time. */
export const LONGEST_MS = 12_000;
/** After “done” the last words have to come within this time; what was heard before counts anyway. */
export const RESULT_WAIT_MS = 1500;
/** Quiet for this long after the last word: the learner is finished. */
export const SILENCE_MS = 2500;
/** Nobody said anything at all. */
export const NOTHING_HEARD_MS = 20_000;
/** The last word lights up before the microphone closes. */
export const ALL_HEARD_MS = 450;
/** A listener that closes right after it opened, this many times in a row, is broken. */
const SHORTEST_SESSION_MS = 400;
const MOST_FALSE_STARTS = 3;
const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];

export const browserDevices: SpeakingDevices = {
  recognition: getSpeechRecognitionCtor,
  canRecord: () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined',
  openMicrophone: () => navigator.mediaDevices.getUserMedia({ audio: true }),
  createRecorder: (stream) => {
    const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported?.(type));
    return new MediaRecorder(stream as MediaStream, mimeType ? { mimeType } : undefined) as unknown as Recorder;
  },
  createClip: (url) => new Audio(url) as unknown as Clip,
  toUrl: (blob) => URL.createObjectURL(blob),
  dropUrl: (url) => URL.revokeObjectURL(url),
};

/** Browsers that show a listener but refuse to run it are remembered until the page is loaded again. */
const refused = new WeakSet<SpeakingDevices>();

export const EMPTY_CHECK: SpeakingState = { mode: 'listen', phase: 'idle', live: null, heard: null, clip: null, playing: false, issue: null };

export class SpeakingCheck {
  private state: SpeakingState = EMPTY_CHECK;
  private readonly listeners = new Set<() => void>();
  private readonly devices: SpeakingDevices;
  private readonly onHeard: (percent: number) => void;
  /** Every try has a number; answers to an older one are ignored. */
  private turn = 0;
  private recognition: SpeechRecognitionLike | null = null;
  private recorder: Recorder | null = null;
  private stream: Stream | null = null;
  private player: Clip | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private target: { text: string; words: readonly string[] } = { text: '', words: [] };
  /** Finished pieces from listeners that closed by themselves; browsers do that after a pause. */
  private kept: string[] = [];
  private falseStarts = 0;

  constructor({ devices = browserDevices, onHeard = () => {} }: { devices?: SpeakingDevices; onHeard?: (percent: number) => void } = {}) {
    this.devices = devices;
    this.onHeard = onHeard;
  }

  readonly subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  readonly getState = () => this.state;

  /** Asks the browser what it can do. Not during server rendering. */
  detect(): SpeakingMode {
    const mode = this.devices.recognition() && !refused.has(this.devices) ? 'listen' : this.recordMode();
    if (mode !== this.state.mode) this.set({ mode });
    return mode;
  }

  /** The big button: starts, or finishes what is running. Has to be called from the tap itself. */
  toggle(target: string, locale: string, words: readonly string[] = target.split(/\s+/)): void {
    const { phase, mode } = this.state;
    if (phase === 'live') return this.finish();
    if (phase === 'asking' || phase === 'checking') return this.cancel();
    this.forget();
    this.target = { text: target, words };
    if (mode === 'listen') this.listen(locale);
    else if (mode === 'record') void this.record();
    else this.set({ issue: 'missing' });
  }

  /** Plays the recording, or stops it. */
  playBack(): void {
    if (this.state.playing) return this.stopClip();
    const { clip } = this.state;
    if (!clip) return;
    const player = this.devices.createClip(clip);
    this.player = player;
    const over = () => {
      if (this.player === player) this.stopClip();
    };
    player.onended = over;
    player.onerror = over;
    this.set({ playing: true });
    void Promise.resolve(player.play()).catch(over);
  }

  stopClip(): void {
    this.player?.pause();
    this.player = null;
    if (this.state.playing) this.set({ playing: false });
  }

  /** Lets the microphone go and forgets everything, for the next sentence or on the way out. */
  reset(): void {
    this.forget();
    if (this.state.issue) this.set({ issue: null });
  }

  // ---------- internals ----------

  private set(change: Partial<SpeakingState>): void {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((fn) => fn());
  }

  private wait(ms: number, fn: () => void): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(fn, ms);
  }

  private recordMode(): SpeakingMode {
    return this.devices.canRecord() ? 'record' : 'none';
  }

  /** Stops whatever runs without waiting for its answer. */
  private release(): void {
    this.turn += 1;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const { recognition, recorder } = this;
    this.recognition = null;
    this.recorder = null;
    recognition?.abort();
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    this.closeMicrophone();
  }

  private closeMicrophone(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }

  private forget(): void {
    this.release();
    this.stopClip();
    if (this.state.clip) this.devices.dropUrl(this.state.clip);
    this.kept = [];
    this.falseStarts = 0;
    const { phase, live, heard, clip } = this.state;
    if (phase !== 'idle' || live || heard || clip) this.set({ phase: 'idle', live: null, heard: null, clip: null });
  }

  private cancel(): void {
    this.release();
    this.set({ phase: 'idle', live: null });
  }

  private fail(issue: SpeakingIssue, mode?: SpeakingMode): void {
    this.release();
    this.set({ phase: 'idle', live: null, issue, ...(mode ? { mode } : {}) });
  }

  /** The browser has a listener, but it does not work here. */
  private giveUpListening(): void {
    refused.add(this.devices);
    const mode = this.recordMode();
    this.fail(mode === 'record' ? 'switched' : 'missing', mode);
  }

  private finish(): void {
    this.set({ phase: 'checking' });
    if (this.recognition) {
      this.wait(RESULT_WAIT_MS, () => this.grade());
      this.recognition.stop();
    } else if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    else this.grade();
  }

  /** Closes the microphone and judges everything that was heard. */
  private grade(): void {
    const text = this.state.live?.text ?? '';
    if (!text) return this.fail('silent');
    const { percent, missedWords } = computeWordMatchScore(this.target.text, text);
    const whole = this.state.live?.matched.every(Boolean) ?? false;
    this.release();
    this.set({ phase: 'done', heard: { text, percent: whole ? 100 : percent, missed: whole ? [] : missedWords } });
    this.onHeard(whole ? 100 : percent);
  }

  /** Never closes the microphone on a first word: only on “done”, a complete sentence, or a long pause. */
  private hear(pieces: readonly string[]): void {
    const text = joinHeard([...this.kept, ...pieces]);
    if (!text || text === this.state.live?.text) return;
    const matched = matchWords(this.target.words, text);
    this.set({ live: { text, matched } });
    if (this.state.phase !== 'live') return;
    if (matched.every(Boolean)) this.wait(ALL_HEARD_MS, () => this.grade());
    else this.wait(SILENCE_MS, () => this.finish());
  }

  private listen(locale: string): void {
    const Listener = this.devices.recognition();
    if (!Listener) return this.giveUpListening();
    const turn = this.turn;
    const resumed = this.state.phase === 'live';
    if (!resumed) this.set({ phase: 'asking', issue: null });
    try {
      const rec = new Listener();
      const mine = () => turn === this.turn && rec === this.recognition;
      let pieces: string[] = [];
      let openedAt = Date.now();
      this.recognition = rec;
      rec.lang = locale;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onstart = () => {
        if (!mine()) return;
        openedAt = Date.now();
        if (resumed) return;
        this.set({ phase: 'live', live: { text: '', matched: this.target.words.map(() => false) } });
        this.wait(NOTHING_HEARD_MS, () => this.fail('silent'));
      };
      rec.onresult = (event) => {
        if (!mine()) return;
        // The list holds the whole session: finished pieces first, then the guess for what is being said.
        pieces = Array.from(event.results, (result) => result[0]?.transcript ?? '');
        this.hear(pieces);
      };
      rec.onerror = ({ error }) => {
        // A pause is not a mistake: the listener closes and is opened again.
        if (!mine() || error === 'aborted' || error === 'no-speech') return;
        // A refused permission also shows up when only the listener is blocked; recording asks once more.
        if (error === 'not-allowed') return this.fail('denied', this.recordMode() === 'record' ? 'record' : undefined);
        if (error === 'audio-capture') return this.fail('missing');
        if (this.state.live?.text) return this.grade();
        this.giveUpListening();
      };
      rec.onend = () => {
        if (!mine()) return;
        if (this.state.phase !== 'live') return this.state.phase === 'checking' ? this.grade() : this.fail('silent');
        // Closed by the browser, not by the learner. What was said stays, and the microphone opens again.
        this.kept = [...this.kept, ...pieces];
        this.falseStarts = Date.now() - openedAt < SHORTEST_SESSION_MS ? this.falseStarts + 1 : 0;
        if (this.falseStarts >= MOST_FALSE_STARTS) return this.grade();
        this.listen(locale);
      };
      if (!resumed) this.wait(START_WAIT_MS, () => this.giveUpListening());
      rec.start();
    } catch {
      if (this.state.live?.text) this.grade();
      else this.giveUpListening();
    }
  }

  private async record(): Promise<void> {
    const turn = this.turn;
    this.set({ phase: 'asking', issue: null });
    try {
      const stream = await this.devices.openMicrophone();
      if (turn !== this.turn) {
        // Skipped while the browser was still asking.
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      const recorder = this.devices.createRecorder(stream);
      this.recorder = recorder;
      const parts: Blob[] = [];
      recorder.ondataavailable = ({ data }) => {
        if (data.size > 0) parts.push(data);
      };
      recorder.onerror = () => {
        if (turn === this.turn) this.fail('failed');
      };
      recorder.onstop = () => {
        if (turn !== this.turn) return;
        if (parts.length === 0) return this.fail('silent');
        const clip = this.devices.toUrl(new Blob(parts, { type: recorder.mimeType || parts[0].type }));
        this.release();
        this.set({ phase: 'done', clip });
      };
      recorder.start();
      this.set({ phase: 'live' });
      this.wait(LONGEST_MS, () => this.finish());
    } catch (error) {
      if (turn !== this.turn) return;
      const name = error instanceof Error || (typeof DOMException !== 'undefined' && error instanceof DOMException) ? (error as Error).name : '';
      this.fail(/NotAllowed|Security|Permission/.test(name) ? 'denied' : /NotFound|Overconstrained|DevicesNotFound/.test(name) ? 'missing' : 'failed');
    }
  }
}
