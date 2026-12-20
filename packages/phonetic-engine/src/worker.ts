import {
  AssetDownloadError,
  configureAssetCache,
  type AssetCacheConfig,
} from './asset-cache';
import { getAssetProgressSnapshot, setAssetProgressListener } from './asset-progress';
import { configureAssetUrls, type AssetUrlConfig } from './asset-url';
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
  TargetScript,
} from './types';

export type PhoneticWorkerRequest =
  | {
      id: number;
      type: 'configure';
      assetUrls?: AssetUrlConfig;
      assetCache?: AssetCacheConfig;
    }
  | {
      id: number;
      type: 'warm';
      lang: SourceLanguageSelection;
      profile?: TargetReaderEngineProfile;
    }
  | {
      id: number;
      type: 'infer';
      text: string;
      lang: SourceLanguageSelection;
      targetScript?: TargetScript;
      mode?: 'santai' | 'rapi' | 'presisi';
      options?: PipelineOptions;
    }
  | {
      id: number;
      type: 'soramimi';
      lines: string[];
      sourceLang: SourceLanguageSelection;
      targetLang: SoramimiTargetLang;
      options?: SoramimiPipelineOptions;
    };

/** What the worker is busy with. `ready` = nothing queued. */
export type WorkerPhase = 'downloading' | 'initializing' | 'inferring' | 'ready';

/**
 * - `download`: a static asset could not be fetched (offline / HTTP error / dropped connection).
 * - `init`:     the engine failed to start for any other reason.
 * - `pipeline`: one request failed on its own input; the engine itself is fine.
 */
export type WorkerErrorKind = 'download' | 'init' | 'pipeline';

export type PhoneticWorkerResponse =
  | {
      id: number;
      type: 'boot';
    }
  | {
      id: number;
      type: 'progress';
      phase: WorkerPhase;
      assetName: string | null;
      loadedBytes: number;
      totalBytes: number;
    }
  | {
      id: number;
      type: 'status';
      patch: Partial<EngineStatus>;
    }
  | {
      id: number;
      type: 'warm_done';
    }
  | {
      id: number;
      type: 'infer_done';
      result: PipelineResult;
    }
  | {
      id: number;
      type: 'soramimi_done';
      result: SoramimiBatchResult;
    }
  | {
      id: number;
      type: 'error';
      message: string;
      kind: WorkerErrorKind;
      asset?: string;
    };

export interface PhoneticWorkerScope {
  postMessage(message: PhoneticWorkerResponse): void;
  onmessage: ((event: MessageEvent<PhoneticWorkerRequest>) => void) | null;
}

const registeredScopes = new WeakSet<PhoneticWorkerScope>();

/**
 * Registers the pure phonetic engine message handler inside a Web Worker global scope.
 * Host apps wrap this in a thin worker entry file so Next.js/Vite can statically bundle
 * `new Worker(new URL('./phonetic.worker.ts', import.meta.url), { type: 'module' })`.
 */
export function registerPhoneticWorker(
  scope: PhoneticWorkerScope = self as unknown as PhoneticWorkerScope
): void {
  if (registeredScopes.has(scope)) return;
  registeredScopes.add(scope);

  const post = (msg: PhoneticWorkerResponse) => {
    scope.postMessage(msg);
  };

  let activeRequest: { id: number; type: PhoneticWorkerRequest['type'] } | null = null;
  let queuedCount = 0;

  /** Downloads in flight win; otherwise the phase is whatever the active request is doing. */
  const currentPhase = (): WorkerPhase => {
    if (getAssetProgressSnapshot().active > 0) return 'downloading';
    if (!activeRequest) return 'ready';
    return activeRequest.type === 'warm' ? 'initializing' : 'inferring';
  };

  const reportProgress = () => {
    const snapshot = getAssetProgressSnapshot();
    post({
      id: activeRequest?.id ?? 0,
      type: 'progress',
      phase: currentPhase(),
      assetName: snapshot.assetName,
      loadedBytes: snapshot.loadedBytes,
      totalBytes: snapshot.totalBytes,
    });
  };

  setAssetProgressListener(reportProgress);

  // Queue requests inside the worker so heavy WASM initialization never races
  let queue: Promise<void> = Promise.resolve();

  scope.onmessage = (event: MessageEvent<PhoneticWorkerRequest>) => {
    const msg = event.data;
    if (msg.type === 'configure') {
      if (msg.assetUrls) configureAssetUrls(msg.assetUrls);
      if (msg.assetCache) configureAssetCache(msg.assetCache);
      return;
    }
    queuedCount += 1;
    queue = queue.then(async () => {
      activeRequest = { id: msg.id, type: msg.type };
      reportProgress();
      try {
        if (msg.type === 'warm') {
          await warmPipeline(
            msg.lang,
            (patch) => {
              post({ id: msg.id, type: 'status', patch });
            },
            msg.profile
          );
          post({ id: msg.id, type: 'warm_done' });
          return;
        }

        if (msg.type === 'infer') {
          const mergedOptions: PipelineOptions = {
            ...msg.options,
            ...(msg.targetScript ? { targetScript: msg.targetScript } : {}),
            ...(msg.mode
              ? { readingStyle: msg.mode === 'presisi' ? 'rapi' : msg.mode }
              : {}),
          };
          const result = await runPhoneticPipeline(msg.text, msg.lang, mergedOptions);
          post({ id: msg.id, type: 'infer_done', result });
          return;
        }

        if (msg.type === 'soramimi') {
          const result = await runSoramimiPipeline(
            msg.lines,
            msg.sourceLang,
            msg.targetLang,
            msg.options
          );
          post({ id: msg.id, type: 'soramimi_done', result });
        }
      } catch (err) {
        const isDownload = err instanceof AssetDownloadError;
        post({
          id: msg.id,
          type: 'error',
          message: err instanceof Error ? err.message : 'Gagal memproses fonetik di worker.',
          kind: isDownload ? 'download' : msg.type === 'warm' ? 'init' : 'pipeline',
          ...(isDownload ? { asset: err.asset } : {}),
        });
      } finally {
        activeRequest = null;
        queuedCount -= 1;
        // Stay quiet while more work is queued: the next request announces its own phase.
        if (queuedCount === 0) reportProgress();
      }
    });
  };

  // Lets the main thread tell "script still loading" apart from "script is up but busy".
  post({ id: 0, type: 'boot' });
}
