import {
  EngineUnavailableError,
  configurePhoneticWorkerClient,
  resetEngine as resetEngineBase,
  runPhoneticPipelineViaWorker as runPhoneticPipelineViaWorkerBase,
  warmPipelineViaWorker as warmPipelineViaWorkerBase,
  type PipelineOptions,
} from '@dugongin/phonetic-engine';
import { cleanupLegacyAssetStores } from '@dugongin/phonetic-engine/asset-cache';
import type {
  EngineStatus,
  PipelineResult,
  SourceLanguageSelection,
  TargetReaderEngineProfile,
} from '@dugongin/phonetic-engine/types';

export const ENGLISH_APP_ASSET_CACHE = 'englishapp-assets-v1';
export const ENGLISH_APP_ASSET_HEADER = 'X-EnglishApp-Asset';

const ASSET_CACHE_CONFIG = {
  cacheName: ENGLISH_APP_ASSET_CACHE,
  fetchHeader: ENGLISH_APP_ASSET_HEADER,
  legacyCacheNames: [] as const,
  legacyIdbName: null,
};

let configured = false;

export function ensureEnglishWorkerConfigured(): void {
  if (configured) return;
  configured = true;
  // Literal URL keeps Next.js 15 webpack worker bundling predictable.
  configurePhoneticWorkerClient({
    workerFactory: () =>
      new Worker(new URL('../workers/phonetic.worker.ts', import.meta.url), {
        type: 'module',
      }),
    assetCache: ASSET_CACHE_CONFIG,
  });
}

export function cleanupEnglishLegacyCaches(): void {
  ensureEnglishWorkerConfigured();
  cleanupLegacyAssetStores({
    legacyCacheNames: [],
    legacyIdbName: null,
  });
}

export function warmEnglishPipeline(
  lang: SourceLanguageSelection,
  onStatus: (patch: Partial<EngineStatus>) => void = () => {},
  profile?: TargetReaderEngineProfile
): Promise<void> {
  ensureEnglishWorkerConfigured();
  return warmPipelineViaWorkerBase(lang, onStatus, profile);
}

export function runEnglishPhoneticPipeline(
  text: string,
  lang: SourceLanguageSelection,
  options: PipelineOptions = {}
): Promise<PipelineResult> {
  ensureEnglishWorkerConfigured();
  return runPhoneticPipelineViaWorkerBase(text, lang, options);
}

export function resetEnglishEngine(): void {
  ensureEnglishWorkerConfigured();
  resetEngineBase();
}

export { EngineUnavailableError };
