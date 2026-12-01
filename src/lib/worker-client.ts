import { ACTIVE_TARGET_PROFILE } from './languages';
import { runPhoneticPipeline, warmPipeline, type PipelineOptions } from './pipeline';
import type {
  EngineStatus,
  PipelineResult,
  SourceLanguageSelection,
  TargetReaderProfile,
} from './types';
import type { PhoneticWorkerRequest, PhoneticWorkerResponse } from '../workers/phonetic.worker';

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  onStatus?: (patch: Partial<EngineStatus>) => void;
}

let workerInstance: Worker | null = null;
let workerFailed = false;
let nextRequestId = 1;
const pendingCalls = new Map<number, PendingCall>();

function failWorker() {
  workerFailed = true;
  workerInstance?.terminate();
  workerInstance = null;
  for (const [, entry] of pendingCalls) {
    entry.reject(new Error('Worker fallback'));
  }
  pendingCalls.clear();
}

// A worker that is OOM-killed or stuck loading WASM on a low-end phone never replies; give up and use the main thread.
// shortcut: fixed 20s ceiling (covers cold model load), tune if first-batch loads on slow phones need longer.
const WORKER_HANG_MS = 20000;

function getWorker(): Worker | null {
  if (workerFailed || typeof window === 'undefined' || typeof Worker === 'undefined') {
    return null;
  }
  if (!workerInstance) {
    try {
      workerInstance = new Worker(
        new URL('../workers/phonetic.worker.ts', import.meta.url),
        { type: 'module' }
      );
      workerInstance.onmessage = (event: MessageEvent<PhoneticWorkerResponse>) => {
        const msg = event.data;
        const entry = pendingCalls.get(msg.id);
        if (!entry) return;

        if (msg.type === 'status') {
          entry.onStatus?.(msg.patch);
          return;
        }
        pendingCalls.delete(msg.id);
        if (msg.type === 'warm_done') {
          entry.resolve(undefined);
        } else if (msg.type === 'infer_done') {
          entry.resolve(msg.result);
        } else if (msg.type === 'error') {
          entry.reject(new Error(msg.message));
        }
      };
      workerInstance.onerror = failWorker;
    } catch {
      workerFailed = true;
      return null;
    }
  }
  return workerInstance;
}

export async function warmPipelineViaWorker(
  lang: SourceLanguageSelection,
  onStatus: (patch: Partial<EngineStatus>) => void,
  profile: TargetReaderProfile = ACTIVE_TARGET_PROFILE
): Promise<void> {
  const worker = getWorker();
  if (!worker) {
    return warmPipeline(lang, onStatus, profile);
  }

  const id = nextRequestId++;
  try {
    await new Promise<void>((resolve, reject) => {
      pendingCalls.set(id, {
        resolve: () => resolve(),
        reject,
        onStatus,
      });
      worker.postMessage({
        id,
        type: 'warm',
        lang,
        profile,
      } satisfies PhoneticWorkerRequest);
    });
  } catch {
    // Transparent main-thread fallback if worker bundle is blocked in an older environment
    return warmPipeline(lang, onStatus, profile);
  }
}

export async function runPhoneticPipelineViaWorker(
  text: string,
  lang: SourceLanguageSelection,
  options: PipelineOptions = {}
): Promise<PipelineResult> {
  const worker = getWorker();
  if (!worker) {
    return runPhoneticPipeline(text, lang, options);
  }

  const id = nextRequestId++;
  try {
    return await new Promise<PipelineResult>((resolve, reject) => {
      const hangTimer = setTimeout(failWorker, WORKER_HANG_MS);
      pendingCalls.set(id, {
        resolve: (val) => {
          clearTimeout(hangTimer);
          resolve(val as PipelineResult);
        },
        reject: (err) => {
          clearTimeout(hangTimer);
          reject(err);
        },
      });
      worker.postMessage({
        id,
        type: 'infer',
        text,
        lang,
        ...(options.targetScript ? { targetScript: options.targetScript } : {}),
        options,
      } satisfies PhoneticWorkerRequest);
    });
  } catch {
    return runPhoneticPipeline(text, lang, options);
  }
}
