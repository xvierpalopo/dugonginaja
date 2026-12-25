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

/** A line of every script the everyday path reads, so its word lists are loaded too. */
const FIRST_LINE = 'Hold my hand 사랑해';
let warmed = false;

/**
 * Gets the reading ready before anybody asks for it, once the page has nothing better to do. The Japanese
 * dictionary stays out: it is 7 MB and only comes with a Japanese song. Returns a way to call it off.
 */
export function warmWhenIdle(profile?: TargetReaderEngineProfile): () => void {
  const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (warmed || saving) return () => {};
  const start = () => {
    warmed = true;
    warmPipelineViaWorker('auto', () => {}, profile)
      .then(() => runPhoneticPipelineViaWorker(FIRST_LINE, 'auto', { targetScript: 'id' }))
      .catch(() => {
        warmed = false;
      });
  };
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(start, { timeout: 4000 });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(start, 1500);
  return () => clearTimeout(id);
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
