/**
 * Observable state of the phonetic engine (worker lifecycle + asset downloads).
 *
 * A tiny external store instead of a React context: worker-client.ts (plain TS, no React) writes to it and
 * any component reads it through `useEngineState()` (useSyncExternalStore). That keeps the engine usable
 * from lib code and avoids re-rendering the whole provider tree on every download tick.
 */

export type EnginePhase = 'idle' | 'downloading' | 'initializing' | 'inferring' | 'ready' | 'error';

export type EngineErrorCode =
  /** An asset could not be downloaded (offline, HTTP error, connection dropped). */
  | 'download'
  /** The download made no progress for too long. */
  | 'stalled'
  /** The worker stopped answering while initializing or inferring. */
  | 'hang'
  /** The worker script died (uncaught error, out-of-memory kill). */
  | 'crashed'
  /** Model / WASM initialization failed for a reason other than the network. */
  | 'init'
  /** The engine was reset on purpose; pending calls are dropped. */
  | 'reset';

export interface EngineErrorInfo {
  code: EngineErrorCode;
  message: string;
  asset: string | null;
}

export interface EngineState {
  phase: EnginePhase;
  /** Asset currently downloading (or last downloaded), e.g. `espeak-core-v1.data`. */
  assetName: string | null;
  loadedBytes: number;
  /** 0 when the total is not known. */
  totalBytes: number;
  error: EngineErrorInfo | null;
  /** Bumps every time the engine is reset after a failure, so consumers can re-run work that was dropped. */
  epoch: number;
}

/** Thrown to callers when the engine is in the recoverable error state or was reset underneath them. */
export class EngineUnavailableError extends Error {
  readonly code: EngineErrorCode;
  readonly asset: string | null;

  constructor(code: EngineErrorCode, message: string, asset: string | null = null) {
    super(message);
    this.name = 'EngineUnavailableError';
    this.code = code;
    this.asset = asset;
  }
}

const INITIAL_STATE: EngineState = {
  phase: 'idle',
  assetName: null,
  loadedBytes: 0,
  totalBytes: 0,
  error: null,
  epoch: 0,
};

let state: EngineState = INITIAL_STATE;
const listeners = new Set<() => void>();

export function getEngineState(): EngineState {
  return state;
}

export function getServerEngineState(): EngineState {
  return INITIAL_STATE;
}

export function subscribeEngineState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Shallow-merges a patch and notifies subscribers only when something actually changed. */
export function patchEngineState(patch: Partial<EngineState>): void {
  const next = { ...state, ...patch };
  const changed = (Object.keys(next) as (keyof EngineState)[]).some((k) => next[k] !== state[k]);
  if (!changed) return;
  state = next;
  for (const listener of [...listeners]) listener();
}

/** Decimal megabytes, matching how download sizes are quoted ("44 MB"). */
export function formatBytes(bytes: number): string {
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  return `${(bytes / 1_000_000).toFixed(1).replace('.', ',')} MB`;
}
