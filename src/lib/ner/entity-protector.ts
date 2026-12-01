import type { InferenceSession } from 'onnxruntime-web';
import { cachedFetchArrayBuffer } from '../asset-cache';
import { resolveRuntimeUrl } from '../asset-url';
import { isAcronymCandidate } from '../ml/acronym-classifier';
import entitiesJson from '../protected-entities.json';
import type { SourceToken } from '../types';

const CURATED_ENTITIES = new Set<string>([
  ...entitiesJson.brands_objects,
  ...entitiesJson.artists_groups,
  ...entitiesJson.places,
  ...entitiesJson.person_names,
  ...entitiesJson.acronyms,
]);

const HONORIFIC_PREV = new Set([
  'mr', 'mr.', 'mrs', 'mrs.', 'ms', 'ms.', 'miss', 'dr', 'dr.', 'prof', 'prof.',
  'sir', 'madam', 'pak', 'bapak', 'bu', 'ibu', 'mas', 'mbak', 'kak', 'kakak',
  'bang', 'abang', 'om', 'tante', 'koh', 'ci', 'cece', 'koko', 'bung', 'nona',
]);

const HONORIFIC_NEXT = new Set([
  'san', 'chan', 'kun', 'sama', 'ssi', 'nim', 'oppa', 'hyung', 'unnie', 'noona',
  'jr', 'jr.', 'sr', 'sr.',
]);

const PREP_LOC_MEDIA = new Set([
  'in', 'at', 'from', 'to', 'on', 'via', 'with', 'by', 'for', 'near',
  'di', 'ke', 'dari', 'sama', 'dengan', 'pakai', 'pake', 'lewat', 'melalui',
  'nonton', 'dengar', 'dengerin', 'listen', 'listening', 'watch', 'watching', 'use', 'using',
]);

const COMMON_SENTENCE_STARTERS = new Set([
  'the', 'a', 'an', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'my', 'your',
  'his', 'her', 'our', 'their', 'this', 'that', 'these', 'those', 'there', 'here',
  'give', 'take', 'make', 'let', 'just', 'because', 'if', 'when', 'while', 'where',
  'what', 'who', 'why', 'how', 'and', 'but', 'or', 'so', 'for', 'to', 'in', 'on',
  'at', 'by', 'with', 'from', 'of', 'promise', 'know', 'treat', 'hold', 'stay',
  'don\'t', 'won\'t', 'we\'ll', 'i\'m', 'you\'re', 'it\'s', 'can\'t', 'never', 'always',
  'bonjour', 'bonsoir', 'merci', 'je', 'tu', 'il', 'elle', 'nous', 'vous', 'dans',
  'chaque', 'un', 'une', 'le', 'la', 'les', 'buenos', 'buenas', 'hola', 'gracias',
  'por', 'para', 'con', 'sobre', 'uber', 'über', 'ich', 'du', 'wir', 'der', 'die', 'das',
  'buongiorno', 'ciao', 'oggi', 'la', 'il', 'gue', 'gua', 'aku', 'saya', 'kamu',
  'mau', 'jangan', 'kalau', 'kalo', 'sudah', 'udah', 'tidak', 'gak', 'nggak',
]);

let nerSessionPromise: Promise<InferenceSession> | null = null;

async function getNerSession(): Promise<InferenceSession> {
  if (!nerSessionPromise) {
    nerSessionPromise = (async () => {
      const [modelBuffer, ort] = await Promise.all([
        cachedFetchArrayBuffer('/models/entity_ner.onnx'),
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
  return nerSessionPromise;
}

const CONTRACTION_SUFFIX_RE = /(?:'s|n't|'t|'re|'ve|'ll|'d|'m)$/i;

function normalizeEntityLookup(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/'s$/i, '')
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

/**
 * 2-layer local Entity Protection (Curated Dictionary + ONNX Token NER Classifier).
 * Returns the set of `wordIndex` values that should keep their original spelling.
 */
export async function detectProtectedWordIndices(
  paragraphs: SourceToken[][]
): Promise<Set<number>> {
  const protectedIndices = new Set<number>();

  interface CandidateWord {
    wordIndex: number;
    features: Float32Array;
    forceProtect: boolean;
    neverProtect: boolean;
  }

  const candidates: CandidateWord[] = [];

  for (const tokens of paragraphs) {
    const wordTokens = tokens.filter((t) => t.kind === 'word' && t.wordIndex !== null);
    if (wordTokens.length === 0) continue;

    // Detect if the line is >60% ALL-CAPS shouting or >=65% Title-Case song lyrics
    // so we don't freeze shouting/title-cased English lyrics halfway via NER
    const alphaWords = wordTokens.filter((w) => /[A-Za-z]/.test(w.text));
    const allCapsCount = alphaWords.filter(
      (w) => w.text.length >= 2 && !/[a-z]/.test(w.text)
    ).length;
    const lineIsAllCaps = alphaWords.length >= 2 && allCapsCount / alphaWords.length > 0.6;
    const titleCapCount = alphaWords.filter((w) =>
      /^[A-Z]/.test(w.text.replace(/^[^A-Za-z]+/, ''))
    ).length;
    const lineIsTitleCase = alphaWords.length >= 2 && titleCapCount / alphaWords.length >= 0.65;

    // Map each wordIndex to its position in the line + whether it follows a clause break or non-Latin script
    const afterBreakByWord = new Map<number, boolean>();
    let afterSentenceBreak = true;
    let prevWasNonLatin = false;
    for (const tok of tokens) {
      if (tok.kind === 'word' && tok.wordIndex !== null) {
        const isLatinWord = /[A-Za-z]/.test(tok.text) && !/[\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF\u0E00-\u0E7F]/.test(tok.text);
        afterBreakByWord.set(tok.wordIndex, afterSentenceBreak || (prevWasNonLatin && isLatinWord));
        afterSentenceBreak = false;
        prevWasNonLatin = !isLatinWord;
      } else if (tok.kind === 'punct' && /[.!?。！？("「『\[“‘]/.test(tok.text)) {
        afterSentenceBreak = true;
        prevWasNonLatin = false;
      }
    }

    for (let i = 0; i < wordTokens.length; i++) {
      const tok = wordTokens[i];
      const idx = tok.wordIndex!;
      const text = tok.text;
      const cleanLower = normalizeEntityLookup(text);

      // Non-Latin scripts (Hangul/Kanji/Kana) are phonemized unless mixed Latin brand
      if (!/[a-zA-Z]/.test(text)) continue;

      const isPronounI = text === 'I' || /^i('[md]|'ll|'ve)?$/i.test(text.replace(/[’‘`]/g, "'"));
      if (isPronounI) continue;
      const normText = text.replace(/[’‘`]/g, "'");
      const isContraction = CONTRACTION_SUFFIX_RE.test(normText);

      const prevTok = i > 0 ? wordTokens[i - 1] : null;
      const nextTok = i + 1 < wordTokens.length ? wordTokens[i + 1] : null;
      const prevLower = prevTok ? normalizeEntityLookup(prevTok.text) : '';
      const nextLower = nextTok ? normalizeEntityLookup(nextTok.text) : '';

      const isCapitalized = /^[A-Z]/.test(text);
      const isMidSentence = !(afterBreakByWord.get(idx) ?? true);
      const isCamelCase = /[a-z][A-Z]/.test(text);
      const isAllCapsAcronym =
        !lineIsAllCaps &&
        isAcronymCandidate(text) &&
        !COMMON_SENTENCE_STARTERS.has(cleanLower);
      const hasDigit = /\d/.test(text);
      const prevIsHonorific = HONORIFIC_PREV.has(prevLower);
      const nextIsHonorificSuffix = HONORIFIC_NEXT.has(nextLower);
      const prevIsPrep = PREP_LOC_MEDIA.has(prevLower);
      const nextIsCap = nextTok ? /^[A-Z]/.test(nextTok.text) && !COMMON_SENTENCE_STARTERS.has(nextLower) : false;
      const prevIsCap =
        prevTok && i > 0
          ? /^[A-Z]/.test(prevTok.text) &&
            !(afterBreakByWord.get(prevTok.wordIndex!) ?? true) &&
            !COMMON_SENTENCE_STARTERS.has(prevLower)
          : false;
      const inCuratedDict = CURATED_ENTITIES.has(cleanLower);
      const wordLenNorm = Math.min(cleanLower.length, 15) / 15.0;
      const endsWithIndoSuffix =
        isCapitalized &&
        isMidSentence &&
        /(wan|wati|man|to|no|di|ni|ti|ri|ka|ra)$/i.test(cleanLower);
      const hasDotOrApos = /['’.]/.test(text);
      const isCommonCap = isCapitalized && COMMON_SENTENCE_STARTERS.has(cleanLower);

      const feats = new Float32Array([
        isCapitalized ? 1 : 0,
        isMidSentence ? 1 : 0,
        isCamelCase ? 1 : 0,
        isAllCapsAcronym ? 1 : 0,
        hasDigit ? 1 : 0,
        prevIsHonorific ? 1 : 0,
        nextIsHonorificSuffix ? 1 : 0,
        prevIsPrep ? 1 : 0,
        nextIsCap ? 1 : 0,
        prevIsCap ? 1 : 0,
        inCuratedDict ? 1 : 0,
        wordLenNorm,
        endsWithIndoSuffix ? 1 : 0,
        0, // pronoun I handled above
        hasDotOrApos ? 1 : 0,
        isCommonCap ? 1 : 0,
      ]);

      const forceProtect =
        inCuratedDict ||
        isCamelCase ||
        (isCapitalized && (prevIsHonorific || nextIsHonorificSuffix));

      const neverProtect =
        (!isCapitalized && !isCamelCase && !inCuratedDict) ||
        (lineIsAllCaps && !inCuratedDict) ||
        (lineIsTitleCase && !inCuratedDict) ||
        (isAcronymCandidate(text) && !inCuratedDict) ||
        (isContraction && !inCuratedDict);

      if (forceProtect) {
        protectedIndices.add(idx);
      } else if (!neverProtect) {
        candidates.push({
          wordIndex: idx,
          features: feats,
          forceProtect: false,
          neverProtect: false,
        });
      }
    }
  }

  if (candidates.length === 0) {
    return protectedIndices;
  }

  try {
    const [session, ort] = await Promise.all([getNerSession(), import('onnxruntime-web')]);
    const n = candidates.length;
    const flat = new Float32Array(n * 16);
    for (let i = 0; i < n; i++) {
      flat.set(candidates[i].features, i * 16);
    }
    const outputs = await session.run({
      token_features: new ort.Tensor('float32', flat, [n, 16]),
    });
    const probs = outputs.entity_prob.data as Float32Array;
    for (let i = 0; i < n; i++) {
      if ((probs[i] ?? 0) >= 0.55) {
        protectedIndices.add(candidates[i].wordIndex);
      }
    }
  } catch {
    // Graceful heuristic fallback if entity_ner.onnx is still warming
    for (const c of candidates) {
      const isCap = c.features[0] === 1;
      const isMid = c.features[1] === 1;
      const isCommon = c.features[15] === 1;
      if (isCap && isMid && !isCommon) {
        protectedIndices.add(c.wordIndex);
      }
    }
  }

  return protectedIndices;
}
