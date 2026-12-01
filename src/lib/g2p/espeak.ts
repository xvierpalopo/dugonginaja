import type { ESpeakWorkerInstance } from '@echogarden/espeak-ng-emscripten';
import { resolveRuntimeUrl } from '../asset-url';
import type { DetectedLanguageId, G2PWord, SourceToken } from '../types';

let workerPromise: Promise<ESpeakWorkerInstance> | null = null;
let cachedDataBuffer: ArrayBuffer | null = null;
let espeakQueue: Promise<unknown> = Promise.resolve();

const VOICE_SWITCH_TAG_RE = /\([a-zA-Z0-9_-]{1,12}\)/g;

/**
 * Serializes access to the singleton eSpeak-NG WASM worker so concurrent or
 * mixed-language calls never interleave `set_voice` and `synthesize_ipa`.
 */
function enqueueEspeak<T>(task: () => Promise<T>): Promise<T> {
  const next = espeakQueue.then(task, task);
  espeakQueue = next.catch(() => {});
  return next;
}

async function getEspeakDataBuffer(): Promise<ArrayBuffer | null> {
  if (cachedDataBuffer) return cachedDataBuffer;
  if (typeof fetch === 'undefined') return null;

  const response = await fetch(resolveRuntimeUrl('/espeak/espeak-ng.data'));
  if (!response.ok) {
    throw new Error(`Gagal memuat espeak-ng.data (${response.status})`);
  }
  cachedDataBuffer = await response.arrayBuffer();
  return cachedDataBuffer;
}

async function loadEspeakFactory() {
  if (typeof self === 'undefined') {
    throw new Error('eSpeak-NG WASM hanya berjalan di peramban.');
  }
  const espeakUrl = resolveRuntimeUrl('/espeak/espeak-ng.js');
  const mod = (await import(/* webpackIgnore: true */ espeakUrl)) as {
    default: typeof import('@echogarden/espeak-ng-emscripten').default;
  };
  return mod.default;
}

async function getEspeakWorker(): Promise<ESpeakWorkerInstance> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const [ESpeakNg, dataBuf] = await Promise.all([
        loadEspeakFactory(),
        getEspeakDataBuffer(),
      ]);

      const mod = await ESpeakNg({
        ...(dataBuf ? { getPreloadedPackage: () => dataBuf } : {}),
        print: () => {},
        printErr: () => {},
      });
      return new mod.eSpeakNGWorker();
    })();
  }
  return workerPromise;
}

export async function warmEspeak(): Promise<void> {
  await getEspeakWorker();
}

export function stripEspeakTags(raw: string): string {
  return raw
    .replace(VOICE_SWITCH_TAG_RE, '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeApostrophes(text: string): string {
  return text.replace(/[’‘`]/g, "'");
}

function synthesizeWordSync(worker: ESpeakWorkerInstance, word: string): string {
  const { ipa } = worker.synthesize_ipa(normalizeApostrophes(word));
  return stripEspeakTags(ipa).replace(/\s+/g, '_');
}

/**
 * Phonemizes a list of tokens using a single eSpeak voice inside a serialized queue,
 * guaranteeing exact 1-to-1 alignment with source word tokens and stripping any `(xx)` tags.
 */
export async function phonemizeWithEspeak(
  tokens: SourceToken[],
  espeakVoice: string,
  langTag: DetectedLanguageId
): Promise<G2PWord[]> {
  return enqueueEspeak(async () => {
    const worker = await getEspeakWorker();
    worker.set_voice(espeakVoice, 0);

    const results: G2PWord[] = [];
    let clauseWords: SourceToken[] = [];

    const flushClause = () => {
      if (clauseWords.length === 0) return;

      const clauseText = normalizeApostrophes(clauseWords.map((t) => t.text).join(' '));
      const { ipa } = worker.synthesize_ipa(clauseText);
      const cleaned = stripEspeakTags(ipa);
      const ipaTokens = cleaned.length > 0 ? cleaned.split(' ') : [];

      if (ipaTokens.length === clauseWords.length) {
        for (let i = 0; i < clauseWords.length; i++) {
          const tok = clauseWords[i];
          results.push({
            wordIndex: tok.wordIndex!,
            surface: tok.text,
            ipa: ipaTokens[i],
            lang: langTag,
          });
        }
      } else {
        for (const tok of clauseWords) {
          results.push({
            wordIndex: tok.wordIndex!,
            surface: tok.text,
            ipa: synthesizeWordSync(worker, tok.text),
            lang: langTag,
          });
        }
      }

      clauseWords = [];
    };

    for (const tok of tokens) {
      if (tok.kind === 'word') {
        clauseWords.push(tok);
      } else if (tok.kind === 'punct') {
        flushClause();
      }
    }
    flushClause();

    return results;
  });
}

export async function phonemizeSingleEspeakWord(
  word: string,
  espeakVoice: string
): Promise<string> {
  return enqueueEspeak(async () => {
    const worker = await getEspeakWorker();
    worker.set_voice(espeakVoice, 0);
    return synthesizeWordSync(worker, word);
  });
}
