import type { InferenceSession } from 'onnxruntime-web';
import acronymDict from '../acronym-dict.json';
import { cachedFetchArrayBuffer } from '../asset-cache';
import { resolveRuntimeUrl } from '../asset-url';
import type { DetectedLanguageId } from '../types';

const INITIALISM_SET = new Set<string>(acronymDict.initialisms);
const ACRONYM_SET = new Set<string>(acronymDict.acronyms);
const ACRONYM_READINGS: Record<string, string> = acronymDict.acronym_readings;
const ID_NATIVE_SET = new Set<string>(acronymDict.id_native_abbreviations);
const ID_UNAMBIGUOUS_SET = new Set<string>(acronymDict.id_unambiguous_abbreviations);

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);

const VALID_ONSETS = new Set([
  'bl', 'br', 'ch', 'cl', 'cr', 'dr', 'dw', 'fl', 'fr', 'gh', 'gl', 'gr',
  'kn', 'ph', 'pl', 'pr', 'qu', 'sc', 'sh', 'sk', 'sl', 'sm', 'sn', 'sp',
  'st', 'sw', 'th', 'tr', 'tw', 'wh', 'wr',
]);

const VALID_CODAS = new Set([
  'ch', 'ck', 'ct', 'ft', 'gh', 'lb', 'ld', 'lf', 'lk', 'lm', 'ln', 'lp',
  'lt', 'mp', 'nd', 'ng', 'nk', 'nt', 'ph', 'pt', 'rb', 'rc', 'rd', 'rf',
  'rk', 'rl', 'rm', 'rn', 'rp', 'rs', 'rt', 'sh', 'sk', 'sp', 'ss', 'st',
  'th', 'll', 'ff', 'zz',
]);

const COMMON_BIGRAMS = new Set([
  'th', 'he', 'in', 'er', 'an', 're', 'on', 'at', 'en', 'nd', 'ti', 'es',
  'or', 'te', 'of', 'ed', 'is', 'it', 'al', 'ar', 'st', 'to', 'nt', 'ng',
  'se', 'ha', 'as', 'ou', 'io', 'le', 've', 'co', 'me', 'de', 'hi', 'ri',
  'ro', 'ic', 'ne', 'ea', 'ra', 'ce', 'li', 'ch', 'll', 'be', 'ma', 'si',
  'om', 'ur', 'na', 'sa', 'ta', 'la', 'fo', 'mo', 'pi', 'da', 'su', 'sc',
  'ba', 'ca', 'fa', 'ga', 'ja', 'ka', 'pa', 'va', 'wa', 'za', 'lo', 'so',
  'no', 'go', 'do', 'po', 'bo', 'mi', 'ni', 'fi', 'vi', 'wi', 'di', 'ki',
  'bi', 'gi', 'ci', 'un', 'op', 'ec', 'pe', 'ke', 'ge', 'fe', 'we', 'ye',
  'ze', 'am', 'im', 'em', 'um', 'ol', 'el', 'il', 'ul', 'ac', 'ad', 'ag',
  'ak', 'ap', 'et', 'ot', 'ut', 'if', 'ef', 'uf', 'us', 'os', 'cu', 'bu',
  'lu', 'mu', 'nu', 'pu', 'ru', 'tu', 'sh', 'tr', 'pr', 'br', 'cr', 'fr',
  'gr', 'dr', 'pl', 'bl', 'cl', 'fl', 'gl', 'sl', 'sp', 'sw', 'sk', 'sm',
  'sn', 'ck', 'rt', 'ns', 'rs', 'ts',
]);

const LETTER_EN: Record<string, string> = {
  A: 'Ei', B: 'Bi', C: 'Si', D: 'Di', E: 'I', F: 'Ef', G: 'Ji', H: 'Eic',
  I: 'Ai', J: 'Jei', K: 'Kei', L: 'El', M: 'Em', N: 'En', O: 'O', P: 'Pi',
  Q: 'Kyu', R: 'Ar', S: 'Es', T: 'Ti', U: 'Yu', V: 'Vi', W: 'Dabelyu',
  X: 'Eks', Y: 'Wai', Z: 'Zi',
};

const LETTER_DE: Record<string, string> = {
  A: 'A', B: 'Be', C: 'Tse', D: 'De', E: 'E', F: 'Ef', G: 'Ge', H: 'Ha',
  I: 'I', J: 'Yot', K: 'Ka', L: 'El', M: 'Em', N: 'En', O: 'O', P: 'Pe',
  Q: 'Ku', R: 'Er', S: 'Es', T: 'Te', U: 'U', V: 'Fau', W: 'Ve',
  X: 'Iks', Y: 'Ipsilon', Z: 'Tset',
};

const LETTER_FR: Record<string, string> = {
  A: 'A', B: 'Be', C: 'Se', D: 'De', E: 'Eu', F: 'Ef', G: 'Ze', H: 'Asy',
  I: 'I', J: 'Zi', K: 'Ka', L: 'El', M: 'Em', N: 'En', O: 'O', P: 'Pe',
  Q: 'Kyu', R: 'Er', S: 'Es', T: 'Te', U: 'Yu', V: 'Ve', W: 'Dubleve',
  X: 'Iks', Y: 'Igrek', Z: 'Zed',
};

const LETTER_ES: Record<string, string> = {
  A: 'A', B: 'Be', C: 'Se', D: 'De', E: 'E', F: 'Efe', G: 'He', H: 'Ace',
  I: 'I', J: 'Hota', K: 'Ka', L: 'Ele', M: 'Eme', N: 'Ene', O: 'O', P: 'Pe',
  Q: 'Ku', R: 'Ere', S: 'Ese', T: 'Te', U: 'U', V: 'Uve', W: 'Dobleuve',
  X: 'Ekis', Y: 'I', Z: 'Seta',
};

const LETTER_IT: Record<string, string> = {
  A: 'A', B: 'Bi', C: 'Ci', D: 'Di', E: 'E', F: 'Efe', G: 'Ji', H: 'Aka',
  I: 'I', J: 'I', K: 'Kapa', L: 'Ele', M: 'Eme', N: 'Ene', O: 'O', P: 'Pi',
  Q: 'Ku', R: 'Ere', S: 'Ese', T: 'Ti', U: 'U', V: 'Vu', W: 'Dopyavu',
  X: 'Iks', Y: 'Ipsilon', Z: 'Tseta',
};

const DIGIT_EN: Record<string, string> = {
  '0': 'Ziro', '1': 'Wan', '2': 'Tu', '3': 'Tri', '4': 'For',
  '5': 'Faiv', '6': 'Siks', '7': 'Seven', '8': 'Eit', '9': 'Nain',
};

const DOTTED_INITIALISM_RE = /^(?:[A-Z]\.){2,}[A-Z]?\.?$/;
const ALL_CAPS_ACRONYM_RE = /^[A-Z0-9]{2,8}$/;

export function cleanAcronymKey(raw: string): string {
  return raw.replace(/[.]/g, '').toLowerCase();
}

export function isAcronymCandidate(rawToken: string): boolean {
  if (DOTTED_INITIALISM_RE.test(rawToken)) {
    return true;
  }
  return ALL_CAPS_ACRONYM_RE.test(rawToken) && /[A-Z]/.test(rawToken);
}

export function isVerifiedInitialism(rawToken: string): boolean {
  if (DOTTED_INITIALISM_RE.test(rawToken)) return true;
  return INITIALISM_SET.has(cleanAcronymKey(rawToken));
}

export function formatInitialismReading(
  rawToken: string,
  lang: DetectedLanguageId
): string {
  const table =
    lang === 'de'
      ? LETTER_DE
      : lang === 'fr-fr'
        ? LETTER_FR
        : lang === 'es'
          ? LETTER_ES
          : lang === 'it'
            ? LETTER_IT
            : LETTER_EN;

  const cleaned = rawToken.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const parts: string[] = [];
  for (const ch of cleaned) {
    if (table[ch]) {
      parts.push(table[ch]);
    } else if (DIGIT_EN[ch]) {
      parts.push(DIGIT_EN[ch]);
    }
  }
  return parts.join(' ') || rawToken;
}

/**
 * Extracts 32 deterministic phonotactic and character-ngram features
 * matching ml-training/train_acronym.py 1-to-1.
 */
export function extractAcronymFeatures(token: string): Float32Array {
  const letters = token.replace(/[^A-Za-z]/g, '').toLowerCase();
  const n = letters.length;
  const denom = Math.max(n, 1);

  let vowelCount = 0;
  let yCount = 0;
  let maxConsRun = 0;
  let curCons = 0;
  let maxVowelRun = 0;
  let curVowel = 0;
  let vowelGroups = 0;
  let inVowelGroup = false;

  for (let i = 0; i < n; i++) {
    const c = letters[i];
    if (c === 'y') yCount += 1;
    if (VOWELS.has(c)) {
      vowelCount += 1;
      curVowel += 1;
      curCons = 0;
      if (curVowel > maxVowelRun) maxVowelRun = curVowel;
      if (!inVowelGroup) {
        vowelGroups += 1;
        inVowelGroup = true;
      }
    } else {
      curCons += 1;
      curVowel = 0;
      inVowelGroup = false;
      if (curCons > maxConsRun) maxConsRun = curCons;
    }
  }

  let cvTransitions = 0;
  let validBigrams = 0;
  let hasDoubleCons = false;
  for (let i = 0; i < Math.max(0, n - 1); i++) {
    const aV = VOWELS.has(letters[i]);
    const bV = VOWELS.has(letters[i + 1]);
    if (aV !== bV) cvTransitions += 1;
    if (COMMON_BIGRAMS.has(letters.slice(i, i + 2))) validBigrams += 1;
    if (!aV && letters[i] === letters[i + 1]) hasDoubleCons = true;
  }

  const invalidOnset =
    n >= 2 &&
    !VOWELS.has(letters[0]) &&
    !VOWELS.has(letters[1]) &&
    !VALID_ONSETS.has(letters.slice(0, 2))
      ? 1.0
      : 0.0;

  const invalidCoda =
    n >= 2 &&
    !VOWELS.has(letters[n - 1]) &&
    !VOWELS.has(letters[n - 2]) &&
    !VALID_CODAS.has(letters.slice(n - 2))
      ? 1.0
      : 0.0;

  const feats = new Float32Array(32);
  feats[0] = Math.min(n, 8) / 8.0;
  feats[1] = n === 2 ? 1.0 : 0.0;
  feats[2] = n === 3 ? 1.0 : 0.0;
  feats[3] = n >= 4 ? 1.0 : 0.0;
  feats[4] = vowelCount / denom;
  feats[5] = (vowelCount + yCount) / denom;
  feats[6] = vowelCount === 0 ? 1.0 : 0.0;
  feats[7] = vowelCount === 1 ? 1.0 : 0.0;
  feats[8] = Math.min(maxConsRun, 6) / 6.0;
  feats[9] = maxConsRun >= 3 ? 1.0 : 0.0;
  feats[10] = Math.min(maxVowelRun, 4) / 4.0;
  feats[11] = token.includes('.') ? 1.0 : 0.0;
  feats[12] = /\d/.test(token) ? 1.0 : 0.0;
  feats[13] = n > 0 && VOWELS.has(letters[0]) ? 1.0 : 0.0;
  feats[14] = n > 0 && VOWELS.has(letters[n - 1]) ? 1.0 : 0.0;
  feats[15] = cvTransitions / Math.max(n - 1, 1);
  feats[16] = /[qxzjvw]/.test(letters) ? 1.0 : 0.0;
  feats[17] = invalidOnset;
  feats[18] = invalidCoda;
  feats[19] = validBigrams / Math.max(n - 1, 1);
  feats[20] = hasDoubleCons ? 1.0 : 0.0;
  feats[21] = n > 0 && /[xvcjq]/.test(letters[n - 1]) ? 1.0 : 0.0;
  feats[22] = Math.min(vowelGroups, 4) / 4.0;
  feats[23] = (n - vowelCount) / denom;

  const buckets = new Float32Array(8);
  let totalGrams = 0;
  for (const size of [2, 3]) {
    if (n >= size) {
      for (let i = 0; i <= n - size; i++) {
        let h = 0;
        for (let k = 0; k < size; k++) {
          h = (h * 31 + letters.charCodeAt(i + k)) % 8;
        }
        buckets[h] += 1.0;
        totalGrams += 1;
      }
    }
  }
  const normGrams = Math.max(totalGrams, 1);
  for (let b = 0; b < 8; b++) {
    feats[24 + b] = buckets[b] / normGrams;
  }

  return feats;
}

let acronymSessionPromise: Promise<InferenceSession> | null = null;

async function getAcronymSession(): Promise<InferenceSession> {
  if (!acronymSessionPromise) {
    acronymSessionPromise = (async () => {
      const [modelBuffer, ort] = await Promise.all([
        cachedFetchArrayBuffer('/models/acronym_clf.onnx'),
        import('onnxruntime-web'),
      ]);
      ort.env.wasm.wasmPaths = resolveRuntimeUrl('/ort/');
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      return ort.InferenceSession.create(new Uint8Array(modelBuffer), {
        executionProviders: ['wasm'],
      });
    })();
  }
  return acronymSessionPromise;
}

export async function warmAcronymClassifier(): Promise<void> {
  await getAcronymSession();
}

export interface AcronymCandidateInput {
  wordIndex: number;
  text: string;
  lang: DetectedLanguageId;
}

export interface AcronymClassification {
  kind: 'INITIALISM' | 'ACRONYM' | 'ID_NATIVE';
  formattedReading?: string;
}

/**
 * Classifies ALL-CAPS acronym/initialism candidates via:
 *   1. Native Indonesian abbreviation check
 *   2. Curated gray-area exception dictionary (src/lib/acronym-dict.json)
 *   3. Compact ONNX phonotactic classifier (public/models/acronym_clf.onnx) for unseen tokens
 */
export async function classifyAcronymsBatch(
  items: AcronymCandidateInput[]
): Promise<Map<number, AcronymClassification>> {
  const results = new Map<number, AcronymClassification>();
  if (items.length === 0) return results;

  const mlQueue: { item: AcronymCandidateInput; features: Float32Array }[] = [];

  for (const item of items) {
    const cleanKey = cleanAcronymKey(item.text);

    if (
      (item.lang === 'id' && ID_NATIVE_SET.has(cleanKey)) ||
      ID_UNAMBIGUOUS_SET.has(cleanKey)
    ) {
      results.set(item.wordIndex, {
        kind: 'ID_NATIVE',
        formattedReading: item.text,
      });
      continue;
    }

    if (DOTTED_INITIALISM_RE.test(item.text) || INITIALISM_SET.has(cleanKey)) {
      results.set(item.wordIndex, {
        kind: 'INITIALISM',
        formattedReading: formatInitialismReading(item.text, item.lang),
      });
      continue;
    }

    if (ACRONYM_SET.has(cleanKey)) {
      results.set(item.wordIndex, {
        kind: 'ACRONYM',
        formattedReading: ACRONYM_READINGS[cleanKey],
      });
      continue;
    }

    mlQueue.push({
      item,
      features: extractAcronymFeatures(item.text),
    });
  }

  if (mlQueue.length === 0) {
    return results;
  }

  try {
    const [session, ort] = await Promise.all([
      getAcronymSession(),
      import('onnxruntime-web'),
    ]);
    const n = mlQueue.length;
    const flat = new Float32Array(n * 32);
    for (let i = 0; i < n; i++) {
      flat.set(mlQueue[i].features, i * 32);
    }
    const outputs = await session.run({
      token_features: new ort.Tensor('float32', flat, [n, 32]),
    });
    const probs = outputs.initialism_prob.data as Float32Array;
    for (let i = 0; i < n; i++) {
      const { item } = mlQueue[i];
      const isInitialism = (probs[i] ?? 0.5) >= 0.5;
      if (isInitialism) {
        results.set(item.wordIndex, {
          kind: 'INITIALISM',
          formattedReading: formatInitialismReading(item.text, item.lang),
        });
      } else {
        results.set(item.wordIndex, { kind: 'ACRONYM' });
      }
    }
  } catch {
    // Heuristic fallback if acronym_clf.onnx fails to initialize
    for (const { item, features } of mlQueue) {
      const noVowels = features[6] === 1.0;
      const longCons = features[9] === 1.0;
      const hasDotOrDigit = features[11] === 1.0 || features[12] === 1.0;
      if (noVowels || longCons || hasDotOrDigit) {
        results.set(item.wordIndex, {
          kind: 'INITIALISM',
          formattedReading: formatInitialismReading(item.text, item.lang),
        });
      } else {
        results.set(item.wordIndex, { kind: 'ACRONYM' });
      }
    }
  }

  return results;
}
