export interface ESpeakVoiceInfo {
  name: string;
  identifier: string;
  languages: { name: string; priority: number }[];
}

export interface ESpeakWorkerInstance {
  set_voice(voice: string, gender?: number): void;
  synthesize_ipa(text: string): { code: number; ipa: string };
  list_voices(): ESpeakVoiceInfo[];
  __destroy__?(): void;
}

export interface ESpeakModule {
  eSpeakNGWorker: new () => ESpeakWorkerInstance;
  FS: {
    createDataFile(
      parent: string,
      name: string | null,
      data: Uint8Array,
      canRead: boolean,
      canWrite: boolean,
      canOwn: boolean
    ): void;
  };
}

export interface ESpeakInitOptions {
  getPreloadedPackage?: (name: string, size: number) => ArrayBuffer | null;
  print?: (text: string) => void;
  printErr?: (text: string) => void;
}

type ESpeakNgFactory = (options?: ESpeakInitOptions) => Promise<ESpeakModule>;
import { cachedFetchArrayBuffer } from '../asset-cache';
import { trackAssetTask } from '../asset-progress';
import { ENGINE_ASSET_PATHS, resolveRuntimeUrl } from '../asset-url';
import type { DetectedLanguageId, G2PWord, SourceToken } from '../types';

let modulePromise: Promise<ESpeakModule> | null = null;
let workerPromise: Promise<ESpeakWorkerInstance> | null = null;
let mandarinPromise: Promise<void> | null = null;
let cachedDataBuffer: ArrayBuffer | null = null;
let espeakQueue: Promise<unknown> = Promise.resolve();

const VOICE_SWITCH_TAG_RE = /\([a-zA-Z0-9_-]{1,12}\)/g;

/**
 * Maps app voice codes to verified identifiers present in the bundled voice data.
 * Note: 'en-gb' returns error code 2 in the bundled WASM data and silently
 * keeps the previous voice (often en-us), so route it to 'en-gb-x-rp' (code 0).
 */
export function resolveEspeakVoice(voice: string): string {
  if (voice === 'en-gb') return 'en-gb-x-rp';
  return voice;
}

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

  cachedDataBuffer = await cachedFetchArrayBuffer(ENGINE_ASSET_PATHS.espeakData);
  return cachedDataBuffer;
}

async function loadEspeakFactory() {
  if (typeof self === 'undefined') {
    throw new Error('eSpeak-NG WASM hanya berjalan di peramban.');
  }
  const espeakUrl = resolveRuntimeUrl(ENGINE_ASSET_PATHS.espeakJs);
  const mod = (await trackAssetTask(
    espeakUrl,
    import(/* webpackIgnore: true */ espeakUrl)
  )) as {
    default: ESpeakNgFactory;
  };
  return mod.default;
}

function getEspeakModule(): Promise<ESpeakModule> {
  if (!modulePromise) {
    modulePromise = (async () => {
      const [ESpeakNg, dataBuf] = await Promise.all([
        loadEspeakFactory(),
        getEspeakDataBuffer(),
      ]);

      return ESpeakNg({
        ...(dataBuf ? { getPreloadedPackage: () => dataBuf } : {}),
        print: () => {},
        printErr: () => {},
      });
    })();
  }
  return modulePromise;
}

async function getEspeakWorker(): Promise<ESpeakWorkerInstance> {
  if (!workerPromise) {
    workerPromise = getEspeakModule().then((mod) => new mod.eSpeakNGWorker());
  }
  return workerPromise;
}

/** The Mandarin dictionary is left out of the core package; add it the first time a lyric needs it. */
function addMandarinDictionary(): Promise<void> {
  if (!mandarinPromise) {
    mandarinPromise = Promise.all([
      getEspeakModule(),
      cachedFetchArrayBuffer(ENGINE_ASSET_PATHS.espeakMandarinDict),
    ])
      .then(([mod, dict]) => {
        const path = '/usr/share/espeak-ng-data/cmn_dict';
        mod.FS.createDataFile(path, null, new Uint8Array(dict), true, true, true);
      })
      .catch((err) => {
        mandarinPromise = null;
        throw err;
      });
  }
  return mandarinPromise;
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
    worker.set_voice(resolveEspeakVoice(espeakVoice), 0);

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
    if (espeakVoice === 'cmn') await addMandarinDictionary();
    worker.set_voice(resolveEspeakVoice(espeakVoice), 0);
    return synthesizeWordSync(worker, word);
  });
}
