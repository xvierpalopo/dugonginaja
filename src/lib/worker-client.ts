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
      workerInstance.onerror = () => {
        workerFailed = true;
        workerInstance?.terminate();
        workerInstance = null;
        for (const [, entry] of pendingCalls) {
          entry.reject(new Error('Worker fallback'));
        }
        pendingCalls.clear();
      };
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
      pendingCalls.set(id, {
        resolve: (val) => resolve(val as PipelineResult),
        reject,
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
