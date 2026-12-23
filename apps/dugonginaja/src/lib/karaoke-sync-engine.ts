import {
  MAX_SAVED_OFFSETS,
  OFFSET_LIMIT_MS,
  OFFSET_STEP_MS,
  TEMPO_SCALE_RANGE,
  type LyricsResult,
  type SongOffsetEntry,
  type SongOffsetMap,
  type SyncState,
} from './karaoke-contracts';

/*
 * Karaoke timing without React: a clock that runs at 60 fps between the player's rare position reports,
 * the active-line lookup, tap-to-sync for the offset and the speed of an upload, saved offsets, and a guard
 * that keeps answers for the previous song from landing on the current one. All times are milliseconds.
 */

// ── Clock ────────────────────────────────────────────────────────────────────────────────────────────

/** How often the clock is compared with the player. One report says little: it is up to 250 ms old. */
export const DRIFT_CHECK_MS = 1750;
/** Below this the difference is only polling jitter. */
export const DRIFT_LIMIT_MS = 80;
/** A drift is worked off over this long by running a little faster or slower, so no line flickers. */
const DRIFT_REPAIR_MS = 1000;
/** From here on the player really is somewhere else (seek inside the iframe, ad, tab was asleep). */
const JUMP_MS = 350;
/** The player says "playing" but its position has not moved for this long: it is buffering. */
const STALL_MS = 1200;
/** After a seek the player may keep reporting the old position for a moment. */
const SEEK_SETTLE_MS = 1000;

export interface PlayerReport {
  positionMs: number;
  playing: boolean;
  buffering?: boolean;
  playbackRate?: number;
}

/**
 * Position of the player at any moment: `anchorMedia + (now − anchorWall) × rate` while it plays.
 *
 * YouTube only refreshes its position a few times per second, so the same number twice in a row means
 * "no news", not "standing still".
 */
export class KaraokeClock {
  private anchorMediaMs = 0;
  private anchorWallMs: number;
  private rate = 1;
  private isPlaying = false;
  private isBuffering = false;
  private lastReportMs: number | null = null;
  private lastMoveWallMs: number;
  /** Highest position already shown; small corrections may slow the clock but never turn it back. */
  private floorMs = 0;
  /** Drift that is being worked off since `anchorWallMs`. */
  private repairMs = 0;
  /** Differences between the player and this clock since the last check. */
  private drifts: number[] = [];
  private checkedWallMs: number;
  private pendingSeek: { fromMs: number; untilWallMs: number } | null = null;

  constructor(private readonly now: () => number = () => performance.now()) {
    this.anchorWallMs = this.lastMoveWallMs = this.checkedWallMs = this.now();
  }

  get playing(): boolean {
    return this.isPlaying;
  }
  get buffering(): boolean {
    return this.isBuffering;
  }
  get playbackRate(): number {
    return this.rate;
  }

  private predict(at: number): number {
    if (!this.isPlaying || this.isBuffering) return this.anchorMediaMs;
    const passed = Math.max(0, at - this.anchorWallMs);
    return this.anchorMediaMs + passed * this.rate + this.repairMs * Math.min(1, passed / DRIFT_REPAIR_MS);
  }

  private anchor(mediaMs: number, at: number, repairMs = 0): void {
    this.anchorMediaMs = Math.max(0, mediaMs);
    this.anchorWallMs = at;
    this.repairMs = repairMs;
    this.drifts = [];
    this.checkedWallMs = at;
  }

  /** Hard move, backwards too. */
  private snapTo(mediaMs: number, at: number): void {
    this.anchor(mediaMs, at);
    this.floorMs = this.anchorMediaMs;
  }

  /** Current position. Safe to call every frame. */
  position(at: number = this.now()): number {
    this.floorMs = Math.max(this.floorMs, this.predict(at));
    return this.floorMs;
  }

  play(): void {
    const at = this.now();
    this.anchor(this.position(at), at);
    this.isPlaying = true;
    this.lastMoveWallMs = at;
  }

  pause(): void {
    const at = this.now();
    this.anchor(this.position(at), at);
    this.isPlaying = false;
    this.isBuffering = false;
  }

  setBuffering(buffering: boolean): void {
    if (buffering === this.isBuffering) return;
    const at = this.now();
    this.anchor(this.position(at), at);
    this.isBuffering = buffering;
    this.lastMoveWallMs = at;
  }

  setPlaybackRate(rate: number): void {
    if (!Number.isFinite(rate) || rate <= 0 || rate === this.rate) return;
    const at = this.now();
    this.anchor(this.position(at), at);
    this.rate = rate;
  }

  /** Jumps right away, before the player confirms. */
  seek(mediaMs: number): void {
    const at = this.now();
    this.pendingSeek = { fromMs: this.predict(at), untilWallMs: at + SEEK_SETTLE_MS };
    this.snapTo(mediaMs, at);
    this.lastReportMs = null;
    this.lastMoveWallMs = at;
  }

  /** New song: position 0, stopped, normal speed. */
  reset(): void {
    this.isPlaying = false;
    this.isBuffering = false;
    this.rate = 1;
    this.seek(0);
  }

  /** Feed every poll and every state change of the player in here. */
  report({ positionMs, playing, buffering = false, playbackRate = this.rate }: PlayerReport): void {
    if (!Number.isFinite(positionMs)) return;
    const at = this.now();
    if (this.pendingSeek) {
      const { fromMs, untilWallMs } = this.pendingSeek;
      const toTarget = Math.abs(positionMs - this.predict(at));
      if (at < untilWallMs && toTarget > JUMP_MS && Math.abs(positionMs - fromMs) < toTarget) return;
      this.pendingSeek = null;
    }
    this.setPlaybackRate(playbackRate);
    const started = playing && !this.isPlaying;
    if (started) this.play();
    else if (!playing && this.isPlaying) this.pause();

    const isNews = this.lastReportMs === null || positionMs !== this.lastReportMs;
    this.lastReportMs = positionMs;
    if (isNews) this.lastMoveWallMs = at;

    if (!playing) {
      // Standing still, the player's own number is the truth.
      this.snapTo(positionMs, at);
      return;
    }
    if (buffering || (!isNews && at - this.lastMoveWallMs >= STALL_MS)) {
      if (!this.isBuffering) {
        this.snapTo(positionMs, at);
        this.isBuffering = true;
      }
      return;
    }
    if (!isNews) return;

    if (this.isBuffering) {
      this.isBuffering = false;
      this.snapTo(positionMs, at);
      return;
    }
    const expected = this.predict(at);
    const drift = positionMs - expected;
    if (started || Math.abs(drift) >= JUMP_MS) {
      this.snapTo(positionMs, at);
      return;
    }
    // The first second after a repair still contains the old drift.
    if (this.repairMs !== 0 && at - this.anchorWallMs < DRIFT_REPAIR_MS) return;
    this.drifts.push(drift);
    if (at - this.checkedWallMs < DRIFT_CHECK_MS || this.drifts.length < 2) return;
    const typical = [...this.drifts].sort((a, b) => a - b)[this.drifts.length >> 1];
    this.drifts = [];
    this.checkedWallMs = at;
    // A stop of a few hundred milliseconds that the player never reported ends up here.
    if (Math.abs(typical) > DRIFT_LIMIT_MS) this.anchor(expected, at, typical);
  }
}

// ── Active line ──────────────────────────────────────────────────────────────────────────────────────

/** Clock corrections stay below this, so a line that has just lit up does not go dark again. */
export const LINE_TOLERANCE_MS = 120;

/** Index of the last line that has started, or −1. `starts` must be sorted. O(log n). */
export function findLineIndex(starts: ArrayLike<number>, atMs: number): number {
  let low = 0;
  let high = starts.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (starts[middle] <= atMs) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

/** Same lookup, but stays on `previous` while the clock is only a hair before that line. */
export function findStableLineIndex(
  starts: ArrayLike<number>,
  atMs: number,
  previous: number,
  toleranceMs = LINE_TOLERANCE_MS
): number {
  const index = findLineIndex(starts, atMs);
  const justBefore = index === previous - 1 && previous < starts.length && starts[previous] - atMs <= toleranceMs;
  return justBefore ? previous : index;
}

// ── Tap-to-sync ──────────────────────────────────────────────────────────────────────────────────────

/** "This line is being sung now": one tap of the user. `atMs` is the position of the player. */
export interface TapAnchor {
  lineIndex: number;
  atMs: number;
}

/** Two taps say something about the speed once they are this far apart, in lines or in time. */
export const MIN_TAP_LINES = 3;
export const MIN_TAP_GAP_MS = 15_000;
/** Nobody taps more precisely than this: a smaller difference between two taps is the finger, not the tempo. */
const TAP_JITTER_MS = 300;

export interface TapFit {
  /** `lyricMs = playerMs × tempoScale + shiftMs`. */
  shiftMs: number;
  tempoScale: number;
  taps: TapAnchor[];
  /** True once two taps have settled the speed as well. */
  locked: boolean;
}

export const clampTempoScale = (scale: number): number =>
  Number.isFinite(scale) ? Math.max(TEMPO_SCALE_RANGE[0], Math.min(TEMPO_SCALE_RANGE[1], scale)) : 1;

/**
 * Lines the lyrics up with one more tap. The first tap moves them; a second one far enough away also gives
 * the speed, so the rest of the song stays in place on an upload that runs a little faster or slower.
 * `starts` are the times of the lines in the lyrics.
 */
export function fitTaps(earlier: TapAnchor[], tap: TapAnchor, starts: ArrayLike<number>, tempoScale = 1): TapFit {
  const taps = addTap(earlier, tap);
  const gap = (other: TapAnchor) => Math.abs(other.atMs - tap.atMs);
  // The farthest one: a finger that is a quarter of a second late matters less over a longer stretch.
  const partner = taps
    .filter((t) => t !== tap && (Math.abs(t.lineIndex - tap.lineIndex) >= MIN_TAP_LINES || gap(t) >= MIN_TAP_GAP_MS))
    .sort((a, b) => gap(b) - gap(a))[0];
  const here = starts[tap.lineIndex];
  if (!partner) return { shiftMs: here - tap.atMs * tempoScale, tempoScale, taps: [tap], locked: false };

  const there = starts[partner.lineIndex];
  const sung = here - there;
  const played = tap.atMs - partner.atMs;
  if (Math.abs(sung - played) <= TAP_JITTER_MS) {
    return { shiftMs: (here - tap.atMs + there - partner.atMs) / 2, tempoScale: 1, taps, locked: true };
  }
  const scale = clampTempoScale(sung / played);
  // Where the limit cuts in, the line that is being sung right now is the one that has to fit. No video runs
  // that fast or slow, so one of the taps was wrong and nothing is settled yet.
  return { shiftMs: here - tap.atMs * scale, tempoScale: scale, taps, locked: scale === sung / played };
}

// ── Lyrics without timestamps ────────────────────────────────────────────────────────────────────────

/** Where singing usually starts and ends, as long as nobody has tapped yet. */
const INTRO_SHARE = 0.06;
const OUTRO_SHARE = 0.05;
const MAX_EDGE_MS = 15_000;
/** A short line still takes a breath to sing. */
const MIN_LINE_WEIGHT = 8;
/** Pace while the length of the song is unknown. */
const DEFAULT_LINE_MS = 4000;
/** Lines never pile up on one moment, even after a tap close to the end. */
const MIN_LINE_MS = 1000;

/** Adds a tap and drops earlier taps that contradict it (a later line sung before this one, or the reverse). */
export function addTap(taps: TapAnchor[], tap: TapAnchor): TapAnchor[] {
  return [
    ...taps.filter((t) => (t.lineIndex < tap.lineIndex ? t.atMs < tap.atMs : t.lineIndex > tap.lineIndex && t.atMs > tap.atMs)),
    tap,
  ].sort((a, b) => a.lineIndex - b.lineIndex);
}

/**
 * Start time for every line of plain lyrics: spread by text length between the taps, and from the last
 * tap over the rest of the song. Always sorted.
 */
export function spreadLines(texts: string[], durationMs: number, taps: TapAnchor[] = []): number[] {
  if (texts.length === 0) return [];
  const songMs = durationMs > 0 ? durationMs : texts.length * DEFAULT_LINE_MS;
  const edge = (share: number) => Math.min(MAX_EDGE_MS, songMs * share);
  const weights = texts.map((text) => Math.max(MIN_LINE_WEIGHT, [...text].length));
  const starts = new Array<number>(texts.length);

  const fill = (from: number, to: number, fromMs: number, toMs: number) => {
    const total = weights.slice(from, to).reduce((sum, w) => sum + w, 0);
    let passed = 0;
    for (let i = from; i < to; i++) {
      starts[i] = Math.round(fromMs + ((toMs - fromMs) * passed) / total);
      passed += weights[i];
    }
  };

  let line = 0;
  let time = Math.min(edge(INTRO_SHARE), taps[0]?.atMs ?? Infinity);
  for (const tap of taps) {
    fill(line, tap.lineIndex, time, tap.atMs);
    line = tap.lineIndex;
    time = tap.atMs;
  }
  const shortest = time + (texts.length - line) * MIN_LINE_MS;
  fill(line, texts.length, time, Math.max(shortest, songMs - edge(OUTRO_SHARE)));
  return starts;
}

// ── Offsets ──────────────────────────────────────────────────────────────────────────────────────────

/** Within the limit, on the 0.1 s grid. */
export function clampOffsetMs(offsetMs: number): number {
  if (!Number.isFinite(offsetMs)) return 0;
  const snapped = Math.round(offsetMs / OFFSET_STEP_MS) * OFFSET_STEP_MS;
  return Math.max(-OFFSET_LIMIT_MS, Math.min(OFFSET_LIMIT_MS, snapped)) || 0;
}

/** An offset belongs to a video: the same song on another upload starts at another moment. */
export const songOffsetKey = (videoId: string | null | undefined, trackKey: string): string =>
  videoId ? `yt:${videoId}` : trackKey;

const OFFSETS_KEY = 'dugongin-karaoke-offsets-v1';

type OffsetStorage = Pick<Storage, 'getItem' | 'setItem'>;

export type SavedSync = Omit<SongOffsetEntry, 'usedAt'>;

/** Saved offset and speed per song, the 200 most recently used ones. Works without storage (private mode, server). */
export class SongOffsetStore {
  constructor(
    private readonly storage: OffsetStorage | null = browserStorage(),
    private readonly now: () => number = Date.now
  ) {}

  read(): SongOffsetMap {
    try {
      const saved: unknown = JSON.parse(this.storage?.getItem(OFFSETS_KEY) ?? '{}');
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
      return Object.fromEntries(
        Object.entries(saved as SongOffsetMap).filter(
          ([, entry]) => Number.isFinite(entry?.offsetMs) && Number.isFinite(entry?.usedAt)
        )
      );
    } catch {
      return {};
    }
  }

  /** What the user set for this song, or `null`. Reading keeps it from being dropped. */
  get(key: string): SavedSync | null {
    const entry = this.read()[key];
    if (!entry) return null;
    const { usedAt: _, ...saved } = entry;
    this.set(key, saved);
    return { ...saved, tempoScale: clampTempoScale(saved.tempoScale ?? 1) };
  }

  /** No shift at normal speed needs no entry. */
  set(key: string, { offsetMs, tempoScale = 1, guessed }: SavedSync): void {
    const { [key]: _old, ...others } = this.read();
    const isDefault = offsetMs === 0 && tempoScale === 1;
    const newest = Object.entries(others)
      .sort(([, a], [, b]) => b.usedAt - a.usedAt)
      .slice(0, isDefault ? MAX_SAVED_OFFSETS : MAX_SAVED_OFFSETS - 1);
    const next: SongOffsetMap = Object.fromEntries(newest);
    if (!isDefault) {
      next[key] = {
        offsetMs,
        ...(tempoScale === 1 ? {} : { tempoScale }),
        ...(guessed ? { guessed } : {}),
        usedAt: this.now(),
      };
    }
    try {
      this.storage?.setItem(OFFSETS_KEY, JSON.stringify(next));
    } catch {
      // Storage full or blocked: the offset still counts for this session.
    }
  }
}

function browserStorage(): OffsetStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

// ── Engine ───────────────────────────────────────────────────────────────────────────────────────────

/** Clock, lyrics and offset of the song on stage. Call `state()` once per animation frame. */
export class KaraokeSyncEngine {
  readonly clock: KaraokeClock;
  private readonly offsets: SongOffsetStore;
  private lyrics: LyricsResult | null = null;
  /** Times of the lines before any tap: from the lyrics, or spread over the song. */
  private base: number[] = [];
  private starts: number[] = [];
  private taps: TapAnchor[] = [];
  /** Shift and speed the taps asked for, before any fine tuning by the user. */
  private tapped: Pick<TapFit, 'shiftMs' | 'tempoScale'> = { shiftMs: 0, tempoScale: 1 };
  private durationMs = 0;
  private songKey = '';
  private saved: SavedSync | null = null;
  private offsetMs = 0;
  private tempoScale = 1;
  private lineIndex = -1;

  constructor(options: { now?: () => number; offsets?: SongOffsetStore } = {}) {
    this.clock = new KaraokeClock(options.now);
    this.offsets = options.offsets ?? new SongOffsetStore();
  }

  /** Another song or another video: clock at 0, no lyrics, and the offset the user saved for it. */
  load(songKey: string, durationMs = 0): void {
    this.songKey = songKey;
    this.clock.reset();
    this.durationMs = durationMs;
    this.lyrics = null;
    this.saved = this.offsets.get(songKey);
    this.restore();
    this.rebuild();
  }

  /** Lyrics may arrive long after playback started; the clock and the user's offset carry on. */
  setLyrics(lyrics: LyricsResult | null): void {
    this.lyrics = lyrics;
    this.restore();
    this.rebuild();
  }

  /** Back to what was saved. Taps against guessed times say nothing about lyrics that have real ones. */
  private restore(): void {
    const usable = this.saved?.guessed && this.lyrics?.synced ? null : this.saved;
    this.taps = [];
    this.offsetMs = usable?.offsetMs ?? 0;
    this.tempoScale = usable?.tempoScale ?? 1;
  }

  private save(): void {
    this.saved = {
      offsetMs: this.offsetMs,
      tempoScale: this.tempoScale,
      ...(this.lyrics && !this.lyrics.synced ? { guessed: true } : {}),
    };
    if (this.songKey) this.offsets.set(this.songKey, this.saved);
  }

  /** The user's offset plus the measured one. */
  private get shiftMs(): number {
    return this.offsetMs + (this.lyrics?.offsetHintMs ?? 0);
  }

  setDuration(durationMs: number): void {
    if (!Number.isFinite(durationMs) || durationMs <= 0 || durationMs === this.durationMs) return;
    this.durationMs = durationMs;
    this.rebuild();
  }

  setOffset(offsetMs: number): void {
    this.offsetMs = clampOffsetMs(offsetMs);
    this.save();
  }

  nudgeOffset(deltaMs: number): void {
    this.setOffset(this.offsetMs + deltaMs);
  }

  /** Tap-to-sync: this line is being sung right now. `null` when there is no such line. */
  tapLine(lineIndex: number): { locked: boolean; tempoScale: number } | null {
    if (!this.lyrics || lineIndex < 0 || lineIndex >= this.base.length) return null;
    const tap = { lineIndex, atMs: this.clock.position() };
    const fit = fitTaps(this.taps, tap, this.base, this.tempoScale);
    // Guessed times bend to any two taps; real ones have to agree with them.
    const locked = fit.locked || (!this.lyrics.synced && fit.taps.length > 1);
    this.taps = locked ? fit.taps : [tap];
    this.tapped = fit;
    this.tempoScale = fit.tempoScale;
    const offsetMs = Math.round(fit.shiftMs - (this.lyrics.offsetHintMs ?? 0));
    this.offsetMs = Math.max(-OFFSET_LIMIT_MS, Math.min(OFFSET_LIMIT_MS, offsetMs)) || 0;
    this.save();
    this.rebuild();
    this.lineIndex = lineIndex;
    return { locked, tempoScale: fit.tempoScale };
  }

  /** Forgets the offset, the speed and the taps of this song. */
  resetSync(): void {
    this.taps = [];
    this.offsetMs = 0;
    this.tempoScale = 1;
    this.save();
    this.rebuild();
  }

  /** Player position at which a line starts, for "tap a line to jump there". */
  seekTargetFor(lineIndex: number): number | null {
    const start = this.starts[lineIndex];
    return start === undefined ? null : Math.max(0, (start - this.shiftMs) / this.tempoScale);
  }

  private rebuild(): void {
    const lines = this.lyrics?.lines ?? [];
    const texts = lines.map((line) => line.text);
    const isTimed = this.lyrics?.synced || (lines.length > 0 && lines.every((line) => line.startMs !== null));
    const songMs = this.durationMs || (this.lyrics?.durationSec ?? 0) * 1000;
    this.base = isTimed ? lines.map((line) => line.startMs ?? 0) : spreadLines(texts, songMs);
    // Spread lines are only a guess between two taps, so every tap may bend them; real times stay as they are.
    const toLyrics = (atMs: number) => atMs * this.tapped.tempoScale + this.tapped.shiftMs;
    this.starts =
      isTimed || this.taps.length === 0
        ? this.base
        : spreadLines(
            texts,
            songMs > 0 ? Math.max(0, toLyrics(songMs)) : 0,
            this.taps.map((tap) => ({ ...tap, atMs: Math.max(0, toLyrics(tap.atMs)) }))
          );
    this.lineIndex = -1;
  }

  state(): SyncState {
    const mediaMs = this.clock.position();
    const lyricMs = mediaMs * this.tempoScale + this.shiftMs;
    this.lineIndex = findStableLineIndex(this.starts, lyricMs, this.lineIndex);
    const start = this.starts[this.lineIndex];
    const end = this.starts[this.lineIndex + 1] ?? Math.max(this.durationMs, (start ?? 0) + 4000);
    return {
      mode: this.lyrics && !this.lyrics.synced ? 'proportional' : 'synced',
      mediaMs,
      lyricMs,
      offsetMs: this.offsetMs,
      tempoScale: this.tempoScale,
      playbackRate: this.clock.playbackRate,
      playing: this.clock.playing,
      buffering: this.clock.buffering,
      activeLineIndex: this.lineIndex,
      lineProgress: start === undefined || end <= start ? 0 : Math.max(0, Math.min(1, (lyricMs - start) / (end - start))),
    };
  }
}

/** Runs `onFrame` before every repaint until the returned function is called. */
export function startFrameLoop(onFrame: () => void): () => void {
  let id = requestAnimationFrame(function tick() {
    onFrame();
    id = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(id);
}

// ── Stale answers ────────────────────────────────────────────────────────────────────────────────────

export type LatestResult<T> = { stale: false; value: T } | { stale: true };

/**
 * One slot for "the song being loaded". Starting a new request aborts the previous one, and an answer
 * that slips through anyway is reported as stale, so it can never overwrite the newer song:
 *
 *   const result = await songRequest.run((signal) => fetch(url, { signal }).then((r) => r.json()));
 *   if (result.stale) return;
 */
export class LatestRequest {
  private sequence = 0;
  private controller: AbortController | null = null;

  async run<T>(task: (signal: AbortSignal) => Promise<T>): Promise<LatestResult<T>> {
    this.cancel();
    const id = this.sequence;
    const controller = new AbortController();
    this.controller = controller;
    try {
      const value = await task(controller.signal);
      return id === this.sequence ? { stale: false, value } : { stale: true };
    } catch (err) {
      if (id !== this.sequence) return { stale: true };
      throw err;
    } finally {
      if (this.controller === controller) this.controller = null;
    }
  }

  /** Drops whatever is running, e.g. when the player closes. */
  cancel(): void {
    this.sequence += 1;
    this.controller?.abort();
    this.controller = null;
  }
}
