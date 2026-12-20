import {
  EngineUnavailableError,
  configurePhoneticWorkerClient,
  resetEngine as resetEngineBase,
  runPhoneticPipelineViaWorker as runPhoneticPipelineViaWorkerBase,
  runSoramimiPipelineViaWorker as runSoramimiPipelineViaWorkerBase,
  warmPipelineViaWorker as warmPipelineViaWorkerBase,
  type PipelineOptions,
  type SoramimiPipelineOptions,
} from '@dugongin/phonetic-engine';
import type {
  EngineStatus,
  PipelineResult,
  SoramimiBatchResult,
  SoramimiTargetLang,
  SourceLanguageSelection,
  TargetReaderEngineProfile,
} from '@dugongin/phonetic-engine/types';

let configured = false;

function ensureWorkerConfigured(): void {
  if (configured) return;
  configured = true;
  // Literal URL keeps Next.js 15 webpack worker bundling stable.
  configurePhoneticWorkerClient({
    workerFactory: () =>
      new Worker(new URL('../workers/phonetic.worker.ts', import.meta.url), {
        type: 'module',
      }),
  });
}

export function warmPipelineViaWorker(
  lang: SourceLanguageSelection,
  onStatus: (patch: Partial<EngineStatus>) => void,
  profile?: TargetReaderEngineProfile
): Promise<void> {
  ensureWorkerConfigured();
  return warmPipelineViaWorkerBase(lang, onStatus, profile);
}

export function runPhoneticPipelineViaWorker(
  text: string,
  lang: SourceLanguageSelection,
  options: PipelineOptions = {}
): Promise<PipelineResult> {
  ensureWorkerConfigured();
  return runPhoneticPipelineViaWorkerBase(text, lang, options);
}

export function runSoramimiPipelineViaWorker(
  lines: string[],
  sourceLang: SourceLanguageSelection,
  targetLang: SoramimiTargetLang,
  options: SoramimiPipelineOptions = {}
): Promise<SoramimiBatchResult> {
  ensureWorkerConfigured();
  return runSoramimiPipelineViaWorkerBase(lines, sourceLang, targetLang, options);
}

export function resetEngine(): void {
  ensureWorkerConfigured();
  resetEngineBase();
}

export { EngineUnavailableError };
