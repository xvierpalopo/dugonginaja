import {
  ASSET_CACHE_NAME,
  ASSET_FETCH_HEADER,
  configureAssetCache,
  getAssetCacheConfig,
  resetAssetCacheConfig,
  type AssetCacheConfig,
} from './asset-cache';
import { setAssetProgressListener } from './asset-progress';
import {
  configureAssetUrls,
  getAssetUrlConfig,
  resetAssetUrlConfig,
  type AssetUrlConfig,
} from './asset-url';
import {
  EngineUnavailableError,
  getEngineState,
  patchEngineState,
  type EngineErrorCode,
  type EnginePhase,
} from './engine-state';
import { ACTIVE_TARGET_PROFILE } from './language-profiles';
import {
  runPhoneticPipeline,
  runSoramimiPipeline,
  warmPipeline,
  type PipelineOptions,
  type SoramimiPipelineOptions,
} from './pipeline';
import type {
  EngineStatus,
  PipelineResult,
  SoramimiBatchResult,
  SoramimiTargetLang,
  SourceLanguageSelection,
  TargetReaderEngineProfile,
} from './types';
import type {
  PhoneticWorkerRequest,
  PhoneticWorkerResponse,
  WorkerPhase,
} from './worker';

export { EngineUnavailableError } from './engine-state';

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  onStatus?: (patch: Partial<EngineStatus>) => void;
}

/*
 * Watchdog. The main thread only trusts what the worker reports; the rules differ per phase:
 *  - downloading: a *stall* rule. Every chunk that arrives is a progress event, so a 44 MB first download on a
 *    slow phone is fine for as long as bytes keep coming. Only silence kills it, never total duration.
 *  - inferring: a strict *hang* rule measured from the moment the run started. Each request is milliseconds
 *    of work; if it is not answered within seconds the worker is stuck or was OOM-killed.
 *  - initializing (compiling WASM, creating sessions): a looser hang rule, slow phones need seconds there.
 * A request that waits in the worker's queue behind a download is never timed: the clock starts when the
 * worker announces that phase.
 */
/** Download phase: no new bytes for this long = connection stalled. */
const DOWNLOAD_STALL_MS = 25_000;
/** Inference phase: strict. */
const INFER_HANG_MS = 10_000;
/** Model/WASM initialization phase. */
const INIT_HANG_MS = 30_000;
/** Before the worker's first message: its own script chunk may still be downloading. */
const BOOT_STALL_MS = 30_000;
const WATCHDOG_TICK_MS = 1000;

export interface PhoneticWorkerClientConfig {
  /** Custom Worker factory for host apps bundling the engine worker separately. */
  workerFactory?: () => Worker;
  /** Custom Worker module URL used when `workerFactory` is not provided. */
  workerUrl?: URL | string;
  /** Optional asset base URL configuration forwarded into the worker realm. */
  assetUrls?: AssetUrlConfig;
  /** Optional cache bucket/header/legacy cleanup configuration forwarded into the worker realm. */
  assetCache?: AssetCacheConfig;
}

let workerClientConfig: PhoneticWorkerClientConfig = {};
let workerInstance: Worker | null = null;
let workerBooted = false;
let reportedPhase: WorkerPhase = 'initializing';
let reportedRequestId = 0;
/** Last worker message of any kind (progress, status, answer). Drives the download stall rule. */
let lastActivityAt = 0;
/** When the current (phase, request) began. Drives the init/inference hang rules. */
let phaseStartedAt = 0;
let watchdogTimer: ReturnType<typeof setInterval> | null = null;
let nextRequestId = 1;
let lastWarm: { lang: SourceLanguageSelection; profile: TargetReaderEngineProfile } | null = null;
const pendingCalls = new Map<number, PendingCall>();

function syncConfigToWorker(worker: Worker): void {
  const assetUrls = workerClientConfig.assetUrls ?? getAssetUrlConfig();
  const cacheCfg = workerClientConfig.assetCache ?? getAssetCacheConfig();
  worker.postMessage({
    id: 0,
    type: 'configure',
    assetUrls,
    assetCache: {
      cacheName: cacheCfg.cacheName,
      fetchHeader: cacheCfg.fetchHeader,
      legacyCacheNames: cacheCfg.legacyCacheNames ? [...cacheCfg.legacyCacheNames] : undefined,
      legacyIdbName: cacheCfg.legacyIdbName,
    },
  } satisfies PhoneticWorkerRequest);
}

export function configurePhoneticWorkerClient(config: PhoneticWorkerClientConfig): void {
  workerClientConfig = {
    ...workerClientConfig,
    ...config,
    ...(config.assetUrls
      ? { assetUrls: { ...workerClientConfig.assetUrls, ...config.assetUrls } }
      : {}),
    ...(config.assetCache
      ? { assetCache: { ...workerClientConfig.assetCache, ...config.assetCache } }
      : {}),
  };
  if (config.assetUrls) configureAssetUrls(config.assetUrls);
  if (config.assetCache) configureAssetCache(config.assetCache);
  if (workerInstance && (config.assetUrls || config.assetCache)) {
    syncConfigToWorker(workerInstance);
  }
}

export function getPhoneticWorkerClientConfig(): Readonly<PhoneticWorkerClientConfig> {
  return workerClientConfig;
}

export function resetPhoneticWorkerClientConfig(): void {
  workerClientConfig = {};
  resetAssetUrlConfig();
  resetAssetCacheConfig();
}

let moduleWorkerSupport: boolean | null = null;

/**
 * Main-thread fallback exists ONLY for browsers that cannot run a module Worker at all.
 * Network failures and hangs never end up here: running ONNX/eSpeak on the UI thread freezes phones.
 */
function supportsModuleWorker(): boolean {
  if (moduleWorkerSupport !== null) return moduleWorkerSupport;
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    moduleWorkerSupport = false;
    return false;
  }
  // The `type` getter is only read by browsers that understand module workers; the invalid URL aborts
  // construction right after option parsing, so no worker is ever spawned.
  let supported = false;
  const probe = {
    get type() {
      supported = true;
      return 'module' as WorkerType;
    },
  } satisfies WorkerOptions;
  try {
    new Worker('blob://', probe).terminate();
  } catch {
    // expected: invalid URL
  }
  moduleWorkerSupport = supported;
  return supported;
}

function markAlive(newPhase = false) {
  const now = performance.now();
  lastActivityAt = now;
  if (newPhase) phaseStartedAt = now;
}

function terminateWorker() {
  workerInstance?.terminate();
  workerInstance = null;
  workerBooted = false;
  stopWatchdog();
}

function rejectAllPending(err: Error) {
  const calls = [...pendingCalls.values()];
  pendingCalls.clear();
  for (const call of calls) call.reject(err);
}

/** Puts the engine in the recoverable error state. The user brings it back with `resetEngine()`. */
function failEngine(code: EngineErrorCode, message: string, asset: string | null = null) {
  if (getEngineState().phase === 'error') return;
  terminateWorker();
  patchEngineState({
    phase: 'error',
    error: { code, message, asset },
    loadedBytes: 0,
    totalBytes: 0,
  });
  rejectAllPending(new EngineUnavailableError(code, message, asset));
}

function stopWatchdog() {
  if (watchdogTimer !== null) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}

function startWatchdog() {
  if (watchdogTimer !== null) return;
  watchdogTimer = setInterval(checkWatchdog, WATCHDOG_TICK_MS);
}

function checkWatchdog() {
  if (pendingCalls.size === 0) {
    stopWatchdog();
    return;
  }
  const now = performance.now();

  if (!workerBooted) {
    if (now - lastActivityAt > BOOT_STALL_MS) {
      failEngine('stalled', 'Cara baca terlalu lama disiapkan. Cek internetmu, lalu coba lagi.');
    }
    return;
  }

  if (reportedPhase === 'downloading') {
    if (now - lastActivityAt > DOWNLOAD_STALL_MS) {
      const { assetName } = getEngineState();
      failEngine(
        'stalled',
        'Unduhan terhenti karena internet lambat atau terputus. Coba lagi, ya.',
        assetName
      );
    }
    return;
  }

  const limit = reportedPhase === 'inferring' ? INFER_HANG_MS : INIT_HANG_MS;
  if (now - phaseStartedAt > limit) {
    failEngine('hang', 'Cara baca berhenti di tengah jalan. Coba lagi, ya.');
  }
}

function handleWorkerMessage(event: MessageEvent<PhoneticWorkerResponse>) {
  const msg = event.data;

  switch (msg.type) {
    case 'boot':
      workerBooted = true;
      markAlive(true);
      return;
    case 'progress': {
      markAlive(msg.phase !== reportedPhase || msg.id !== reportedRequestId);
      reportedPhase = msg.phase;
      reportedRequestId = msg.id;
      if (getEngineState().phase === 'error') return;
      patchEngineState({
        phase: msg.phase as EnginePhase,
        assetName: msg.assetName,
        loadedBytes: msg.phase === 'downloading' ? msg.loadedBytes : 0,
        totalBytes: msg.phase === 'downloading' ? msg.totalBytes : 0,
      });
      return;
    }
    case 'status':
      markAlive();
      pendingCalls.get(msg.id)?.onStatus?.(msg.patch);
      return;
  }
  markAlive();

  const entry = pendingCalls.get(msg.id);
  if (msg.type === 'error' && (msg.kind === 'download' || msg.kind === 'init')) {
    // The engine itself is broken: surface the recoverable error state instead of failing quietly.
    console.warn('[phonetic-engine]', msg.kind, msg.asset ?? '', msg.message);
    failEngine(
      msg.kind,
      msg.kind === 'download' ? msg.message : 'Cara baca belum bisa disiapkan. Coba lagi, ya.',
      msg.asset ?? null
    );
    return;
  }
  if (!entry) return;
  pendingCalls.delete(msg.id);

  if (msg.type === 'warm_done') entry.resolve(undefined);
  else if (msg.type === 'infer_done') entry.resolve(msg.result);
  else if (msg.type === 'soramimi_done') entry.resolve(msg.result);
  else if (msg.type === 'error') entry.reject(new Error(msg.message));
}

function shouldSyncWorkerConfig(): boolean {
  if (workerClientConfig.assetUrls || workerClientConfig.assetCache) return true;
  if (getAssetUrlConfig().assetBaseUrl !== '') return true;
  const cacheCfg = getAssetCacheConfig();
  return cacheCfg.cacheName !== ASSET_CACHE_NAME || cacheCfg.fetchHeader !== ASSET_FETCH_HEADER;
}

function ensureWorker(): Worker {
  if (workerInstance) return workerInstance;

  const worker = workerClientConfig.workerFactory
    ? workerClientConfig.workerFactory()
    : workerClientConfig.workerUrl
      ? new Worker(workerClientConfig.workerUrl, { type: 'module' })
      : (() => {
          throw new Error(
            'Phonetic worker belum dikonfigurasi. Panggil configurePhoneticWorkerClient({ workerFactory }) dari host app.'
          );
        })();
  worker.onmessage = handleWorkerMessage;
  worker.onerror = (event) => {
    event.preventDefault();
    failEngine('crashed', 'Cara baca berhenti di tengah jalan. Coba lagi, ya.');
  };
  worker.onmessageerror = () => {
    failEngine('crashed', 'Cara baca berhenti di tengah jalan. Coba lagi, ya.');
  };

  workerInstance = worker;
  workerBooted = false;
  reportedPhase = 'initializing';
  reportedRequestId = 0;
  markAlive(true);
  patchEngineState({ phase: 'initializing', assetName: null, loadedBytes: 0, totalBytes: 0 });
  if (shouldSyncWorkerConfig()) {
    syncConfigToWorker(worker);
  }
  return worker;
}

function engineUnavailable(): EngineUnavailableError | null {
  const { phase, error } = getEngineState();
  return phase === 'error' && error
    ? new EngineUnavailableError(error.code, error.message, error.asset)
    : null;
}

/** Sends one request and settles with the worker's answer. Rejects with EngineUnavailableError if the engine fails. */
function callWorker<T>(
  build: (id: number) => PhoneticWorkerRequest,
  onStatus?: (patch: Partial<EngineStatus>) => void
): Promise<T> {
  const blocked = engineUnavailable();
  if (blocked) return Promise.reject(blocked);

  let worker: Worker;
  try {
    worker = ensureWorker();
  } catch (err) {
    failEngine('crashed', 'Browser ini belum bisa menampilkan cara baca. Coba perbarui browsermu.');
    return Promise.reject(err instanceof Error ? err : new Error('Worker gagal dibuat.'));
  }

  const id = nextRequestId++;
  return new Promise<T>((resolve, reject) => {
    // An idle worker's old timestamps say nothing about this request: start both clocks fresh.
    if (pendingCalls.size === 0) {
      reportedPhase = 'initializing';
      markAlive(true);
    }
    pendingCalls.set(id, { resolve: resolve as (value: unknown) => void, reject, onStatus });
    startWatchdog();
    worker.postMessage(build(id));
  });
}

/** Main-thread path (browsers without module Workers): mirror download progress into the shared state. */
function bindMainThreadProgress() {
  setAssetProgressListener((snapshot) => {
    patchEngineState({
      phase: snapshot.active > 0 ? 'downloading' : 'initializing',
      assetName: snapshot.assetName,
      loadedBytes: snapshot.loadedBytes,
      totalBytes: snapshot.totalBytes,
    });
  });
}

export async function warmPipelineViaWorker(
  lang: SourceLanguageSelection,
  onStatus: (patch: Partial<EngineStatus>) => void,
  profile: TargetReaderEngineProfile = ACTIVE_TARGET_PROFILE
): Promise<void> {
  lastWarm = { lang, profile };

  if (!supportsModuleWorker()) {
    bindMainThreadProgress();
    patchEngineState({ phase: 'initializing' });
    try {
      await warmPipeline(lang, onStatus, profile);
    } finally {
      patchEngineState({ phase: 'ready', loadedBytes: 0, totalBytes: 0 });
    }
    return;
  }

  await callWorker<void>(
    (id) => ({ id, type: 'warm', lang, profile }) satisfies PhoneticWorkerRequest,
    onStatus
  );
}

export async function runPhoneticPipelineViaWorker(
  text: string,
  lang: SourceLanguageSelection,
  options: PipelineOptions = {}
): Promise<PipelineResult> {
  if (!supportsModuleWorker()) {
    return runPhoneticPipeline(text, lang, options);
  }

  return callWorker<PipelineResult>(
    (id) =>
      ({
        id,
        type: 'infer',
        text,
        lang,
        ...(options.targetScript ? { targetScript: options.targetScript } : {}),
        options,
      }) satisfies PhoneticWorkerRequest
  );
}

export async function runSoramimiPipelineViaWorker(
  lines: string[],
  sourceLang: SourceLanguageSelection,
  targetLang: SoramimiTargetLang,
  options: SoramimiPipelineOptions = {}
): Promise<SoramimiBatchResult> {
  if (!supportsModuleWorker()) {
    return runSoramimiPipeline(lines, sourceLang, targetLang, options);
  }

  return callWorker<SoramimiBatchResult>(
    (id) =>
      ({
        id,
        type: 'soramimi',
        lines,
        sourceLang,
        targetLang,
        options,
      }) satisfies PhoneticWorkerRequest
  );
}

/**
 * "Coba Muat Ulang Engine": throws away the current worker (and everything it half-loaded),
 * clears the error, bumps `epoch` so consumers re-run dropped work, and warms a fresh worker.
 */
export function resetEngine(): void {
  terminateWorker();
  rejectAllPending(new EngineUnavailableError('reset', 'Cara baca disiapkan ulang.'));
  patchEngineState({
    phase: 'idle',
    error: null,
    assetName: null,
    loadedBytes: 0,
    totalBytes: 0,
    epoch: getEngineState().epoch + 1,
  });
  if (lastWarm) {
    void warmPipelineViaWorker(lastWarm.lang, () => {}, lastWarm.profile).catch(() => {});
  }
}
