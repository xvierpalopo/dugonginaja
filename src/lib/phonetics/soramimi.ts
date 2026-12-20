import { cachedFetchJson } from '../asset-cache';
import { soramimiLexiconPath } from '../asset-url';
import type {
  SoramimiCandidate,
  SoramimiLineResult,
  SoramimiTargetLang,
  SoramimiWordMatch,
} from '../types';

export interface SoramimiTargetOption {
  id: SoramimiTargetLang;
  flag: string;
  label: string;
  shortLabel: string;
  nonLatin: boolean;
  /** Runtime voice or G2P backend used to build the dictionary */
  g2pSource: string;
}

/** Compact on-disk tuple: `[surface, compactPhonemes]` or `[surface, compactPhonemes, latinReading]` */
export type SoramimiWordTuple = [string, string] | [string, string, string];

export interface SoramimiLexiconFile {
  l: SoramimiTargetLang;
  v: number;
  n: number;
  w: SoramimiWordTuple[];
  /** Optional compact frequency string: one digit ('0'-'9') per entry in `w` */
  f?: string;
}

export interface IndexedSoramimiEntry {
  surface: string;
  phonemes: string;
  reading?: string;
  ids: Uint8Array;
  /** Frequency bucket 0 (rarest) to 9 (most common everyday word); defaults to 5 if absent */
  freq: number;
}

export interface IndexedSoramimiLexicon {
  lang: SoramimiTargetLang;
  entries: IndexedSoramimiEntry[];
  /** Buckets indexed by core phoneme ID of `entry.ids[0]` for fast candidate pruning */
  byFirstId: number[][];
  maxWordLen: number;
}

export const SORAMIMI_STORAGE_KEY_MODE = 'dugongin-display-mode';
export const SORAMIMI_STORAGE_KEY_TARGET = 'dugongin-soramimi-target';
export const DEFAULT_SORAMIMI_TARGET_LANG: SoramimiTargetLang = 'en';

export const SORAMIMI_TARGET_CHOICES: SoramimiTargetOption[] = [
  { id: 'en', flag: '🇬🇧', label: 'Inggris', shortLabel: 'EN', nonLatin: false, g2pSource: 'espeak:en-us' },
  { id: 'id', flag: '🇮🇩', label: 'Indonesia', shortLabel: 'ID', nonLatin: false, g2pSource: 'espeak:id' },
  { id: 'ko', flag: '🇰🇷', label: 'Korea (한글)', shortLabel: 'KO', nonLatin: true, g2pSource: 'g2p:ko' },
  { id: 'ja', flag: '🇯🇵', label: 'Jepang (日本語)', shortLabel: 'JA', nonLatin: true, g2pSource: 'g2p:ja' },
  { id: 'zh', flag: '🇨🇳', label: 'Mandarin (中文)', shortLabel: 'ZH', nonLatin: true, g2pSource: 'g2p:zh' },
  { id: 'th', flag: '🇹🇭', label: 'Thailand (ไทย)', shortLabel: 'TH', nonLatin: true, g2pSource: 'g2p:th' },
  { id: 'tl', flag: '🇵🇭', label: 'Filipina (Tagalog)', shortLabel: 'TL', nonLatin: false, g2pSource: 'g2p:tl' },
  { id: 'es', flag: '🇪🇸', label: 'Spanyol', shortLabel: 'ES', nonLatin: false, g2pSource: 'espeak:es' },
  { id: 'fr', flag: '🇫🇷', label: 'Prancis', shortLabel: 'FR', nonLatin: false, g2pSource: 'espeak:fr' },
  { id: 'de', flag: '🇩🇪', label: 'Jerman', shortLabel: 'DE', nonLatin: false, g2pSource: 'espeak:de' },
  { id: 'it', flag: '🇮🇹', label: 'Italia', shortLabel: 'IT', nonLatin: false, g2pSource: 'espeak:it' },
];

const SORAMIMI_OPTION_BY_ID = new Map<SoramimiTargetLang, SoramimiTargetOption>(
  SORAMIMI_TARGET_CHOICES.map((opt) => [opt.id, opt])
);

export function isValidSoramimiLang(value: unknown): value is SoramimiTargetLang {
  return typeof value === 'string' && SORAMIMI_OPTION_BY_ID.has(value as SoramimiTargetLang);
}

export function normalizeSoramimiLang(raw: string | null | undefined): SoramimiTargetLang {
  if (!raw) return DEFAULT_SORAMIMI_TARGET_LANG;
  const lower = raw.toLowerCase();
  if (lower === 'en-us' || lower === 'en-gb' || lower === 'en') return 'en';
  if (lower === 'fr-fr' || lower === 'fr') return 'fr';
  if (lower === 'cmn' || lower === 'zh') return 'zh';
  return isValidSoramimiLang(lower) ? lower : DEFAULT_SORAMIMI_TARGET_LANG;
}

export function getSoramimiTargetOption(lang: SoramimiTargetLang): SoramimiTargetOption {
  return SORAMIMI_OPTION_BY_ID.get(lang) ?? SORAMIMI_TARGET_CHOICES[0];
}

export function isSoramimiNonLatin(lang: SoramimiTargetLang): boolean {
  return getSoramimiTargetOption(lang).nonLatin;
}

// ---------------------------------------------------------------------------
// Core 1-char articulatory phoneme alphabet & substitution cost matrix
// ---------------------------------------------------------------------------

/**
 * Vowels (8): a (low), E (ae), e (e/open-e), V (schwa/caret/mid-central),
 *             i (high front), y (front rounded), u (high back/unrounded), o (back mid/round)
 * Consonants (23): p b t d k g | C (tʃ/tɕ) J (dʒ/dʑ) | f v T (θ) D (ð) s z S (ʃ/ɕ) Z (ʒ/ʑ) h | m n N (ŋ) | l r j w
 */
export const CORE_PHONEMES = [
  'a', 'E', 'e', 'V', 'i', 'y', 'u', 'o',
  'p', 'b', 't', 'd', 'k', 'g',
  'C', 'J',
  'f', 'v', 'T', 'D', 's', 'z', 'S', 'Z', 'h',
  'm', 'n', 'N',
  'l', 'r', 'j', 'w',
] as const;

const NUM_PHONEMES = CORE_PHONEMES.length;
const PHONE_TO_ID = new Map<string, number>(
  CORE_PHONEMES.map((ch, idx) => [ch, idx])
);

const VOWEL_CHARS = new Set(['a', 'E', 'e', 'V', 'i', 'y', 'u', 'o']);
const STOP_CHARS = new Set(['p', 'b', 't', 'd', 'k', 'g']);

const SUB_COST = new Float32Array(NUM_PHONEMES * NUM_PHONEMES);
const INDEL_COST = new Float32Array(NUM_PHONEMES);

function setSymCost(a: string, b: string, cost: number): void {
  const ia = PHONE_TO_ID.get(a);
  const ib = PHONE_TO_ID.get(b);
  if (ia === undefined || ib === undefined) return;
  SUB_COST[ia * NUM_PHONEMES + ib] = cost;
  SUB_COST[ib * NUM_PHONEMES + ia] = cost;
}

// Initialize default articulatory class distances
for (let i = 0; i < NUM_PHONEMES; i++) {
  const ci = CORE_PHONEMES[i];
  const vi = VOWEL_CHARS.has(ci);
  const si = STOP_CHARS.has(ci);

  if (ci === 'h') INDEL_COST[i] = 0.56;
  else if (ci === 'V') INDEL_COST[i] = 0.55;
  else if (ci === 'j' || ci === 'w' || ci === 'r') INDEL_COST[i] = 0.72;
  else if (vi) INDEL_COST[i] = 0.86;
  else if (si) INDEL_COST[i] = 1.05;
  else INDEL_COST[i] = 0.94;

  for (let j = 0; j < NUM_PHONEMES; j++) {
    if (i === j) {
      SUB_COST[i * NUM_PHONEMES + j] = 0;
      continue;
    }
    const cj = CORE_PHONEMES[j];
    const vj = VOWEL_CHARS.has(cj);
    const sj = STOP_CHARS.has(cj);
    if (vi && vj) {
      SUB_COST[i * NUM_PHONEMES + j] = 0.84;
    } else if (vi !== vj) {
      // Heavy penalty between a vowel and a stop consonant (prevents unnatural matches)
      SUB_COST[i * NUM_PHONEMES + j] = si || sj ? 2.2 : 1.75;
    } else {
      SUB_COST[i * NUM_PHONEMES + j] = 1.18;
    }
  }
}

// Vowel neighborhood costs
setSymCost('a', 'E', 0.22);
setSymCost('e', 'E', 0.26);
setSymCost('a', 'V', 0.28);
setSymCost('E', 'V', 0.30);
setSymCost('e', 'V', 0.34);
setSymCost('o', 'V', 0.38);
setSymCost('u', 'V', 0.46);
setSymCost('y', 'V', 0.50);
setSymCost('i', 'e', 0.42);
setSymCost('a', 'e', 0.36);
setSymCost('u', 'o', 0.34);
setSymCost('a', 'o', 0.52);
setSymCost('i', 'y', 0.26);
setSymCost('u', 'y', 0.28);
setSymCost('e', 'y', 0.42);
setSymCost('o', 'y', 0.46);
setSymCost('a', 'i', 0.88);
setSymCost('a', 'u', 0.82);
setSymCost('i', 'u', 0.78);
setSymCost('i', 'o', 0.92);
setSymCost('e', 'u', 0.74);
setSymCost('e', 'o', 0.70);

// Voicing & place/manner consonant pairs
setSymCost('p', 'b', 0.28);
setSymCost('t', 'd', 0.28);
setSymCost('k', 'g', 0.28);
setSymCost('s', 'z', 0.25);
setSymCost('f', 'v', 0.25);
setSymCost('S', 'Z', 0.28);
setSymCost('C', 'J', 0.30);
setSymCost('T', 'D', 0.25);

// Close fricatives/stops/affricates
setSymCost('f', 'p', 0.40);
setSymCost('v', 'b', 0.40);
setSymCost('f', 'b', 0.56);
setSymCost('v', 'p', 0.56);
setSymCost('v', 'w', 0.44);
setSymCost('f', 'h', 0.52);
setSymCost('T', 's', 0.34);
setSymCost('T', 't', 0.44);
setSymCost('T', 'f', 0.50);
setSymCost('D', 'd', 0.34);
setSymCost('D', 'z', 0.40);
setSymCost('s', 'S', 0.30);
setSymCost('z', 'Z', 0.30);
setSymCost('s', 'Z', 0.46);
setSymCost('z', 'S', 0.46);
setSymCost('S', 'C', 0.32);
setSymCost('Z', 'J', 0.32);
setSymCost('s', 'C', 0.48);
setSymCost('z', 'J', 0.48);
setSymCost('C', 't', 0.56);
setSymCost('J', 'd', 0.56);
setSymCost('h', 'k', 0.64);
setSymCost('h', 'g', 0.72);
setSymCost('p', 't', 0.86);
setSymCost('t', 'k', 0.84);
setSymCost('p', 'k', 0.88);
setSymCost('b', 'd', 0.84);
setSymCost('d', 'g', 0.84);
setSymCost('b', 'g', 0.86);

// Nasals
setSymCost('m', 'n', 0.30);
setSymCost('n', 'N', 0.30);
setSymCost('m', 'N', 0.42);
setSymCost('n', 'l', 0.56);
setSymCost('m', 'b', 0.62);
setSymCost('n', 'd', 0.62);
setSymCost('N', 'g', 0.66);

// Liquids & glides (including glide-vowel bridges so diphthongs match cleanly)
setSymCost('l', 'r', 0.24);
setSymCost('r', 'd', 0.52);
setSymCost('r', 't', 0.58);
setSymCost('l', 'd', 0.66);
setSymCost('w', 'u', 0.32);
setSymCost('w', 'o', 0.54);
setSymCost('j', 'i', 0.30);
setSymCost('j', 'e', 0.56);
setSymCost('j', 'y', 0.48);
setSymCost('j', 'J', 0.52);
setSymCost('j', 'Z', 0.58);

export function phonemeSubCost(a: string, b: string): number {
  const ia = PHONE_TO_ID.get(a);
  const ib = PHONE_TO_ID.get(b);
  if (ia === undefined || ib === undefined) return a === b ? 0 : 1.2;
  return SUB_COST[ia * NUM_PHONEMES + ib];
}

export function phonemeIndelCost(ch: string): number {
  const id = PHONE_TO_ID.get(ch);
  return id === undefined ? 0.95 : INDEL_COST[id];
}

const VOICE_TAG_RE = /\([a-zA-Z0-9_-]{1,12}\)/g;
const STRIP_MARKS_RE = /[\u0361\u035C\u031Aˈˌ.|_\-\s˥˦˧˨˩0-9ʔː:ᵝʰ͈]/g;

/** Ordered longest-first IPA -> compact core phoneme mapping shared by build script & runtime. */
const IPA_TO_CORE_RULES: Array<[string, string]> = [
  // Multi-codepoint affricates, nasal vowels, diphthongs
  ['tɕʰ', 'C'], ['tʂʰ', 'C'], ['tɕ͈', 'C'], ['tɕː', 'C'], ['tʃː', 'C'], ['dʒː', 'J'],
  ['tsː', 'ts'], ['dzː', 'dz'], ['tsʰ', 'ts'],
  ['tɕ', 'C'], ['dʑ', 'J'], ['tʂ', 'C'], ['tʃ', 'C'], ['dʒ', 'J'], ['ts', 'ts'], ['dz', 'dz'], ['pf', 'pf'],
  ['ɑ̃', 'aN'], ['ɛ̃', 'eN'], ['ɔ̃', 'oN'], ['œ̃', 'VN'],
  ['aɪ', 'aj'], ['ɑɪ', 'aj'], ['eɪ', 'ej'], ['ɔɪ', 'oj'], ['aʊ', 'aw'],
  ['oʊ', 'ow'], ['əʊ', 'ow'], ['ɪə', 'iV'], ['eə', 'eV'], ['ʊə', 'uV'],
  ['ɔʏ', 'oj'], ['ɔø', 'oj'], ['ɯi', 'uj'], ['iə', 'iV'], ['uə', 'uV'], ['ɯə', 'uV'],
  ['e̞', 'e'], ['o̞', 'o'],
  ['l\u0329', 'Vl'], ['n\u0329', 'Vn'], ['m\u0329', 'Vm'],
  ['rɾ', 'r'],
  // Palatalized consonants
  ['kʲ', 'kj'], ['ɡʲ', 'gj'], ['gʲ', 'gj'], ['pʲ', 'pj'], ['bʲ', 'bj'], ['mʲ', 'mj'], ['nʲ', 'nj'], ['ɾʲ', 'rj'],
  // Rhotic vowels
  ['ɚ', 'Vr'], ['ɝ', 'Vr'],
  // Syllabic / base vowels
  ['a', 'a'], ['ɐ', 'a'], ['ɑ', 'a'], ['ä', 'a'],
  ['æ', 'E'],
  ['e', 'e'], ['ɛ', 'e'],
  ['V', 'V'], ['ə', 'V'], ['ʌ', 'V'], ['ɜ', 'V'], ['ɤ', 'V'],
  ['i', 'i'], ['ɪ', 'i'], ['ᵻ', 'i'],
  ['y', 'y'], ['ʏ', 'y'], ['ø', 'y'], ['œ', 'y'],
  ['u', 'u'], ['ʊ', 'u'], ['ɯ', 'u'],
  ['o', 'o'], ['ɔ', 'o'], ['ɒ', 'o'],
  // Consonants
  ['p', 'p'], ['b', 'b'], ['t', 't'], ['d', 'd'], ['k', 'k'], ['ɡ', 'g'], ['g', 'g'],
  ['f', 'f'], ['ɸ', 'f'], ['v', 'v'], ['β', 'v'],
  ['θ', 'T'], ['ð', 'D'],
  ['s', 's'], ['z', 'z'],
  ['ʃ', 'S'], ['ɕ', 'S'], ['ʂ', 'S'], ['ç', 'S'],
  ['ʒ', 'Z'], ['ʑ', 'Z'], ['ʐ', 'Z'],
  ['h', 'h'], ['ɦ', 'h'], ['x', 'h'], ['χ', 'h'],
  ['m', 'm'], ['n', 'n'], ['ɲ', 'nj'], ['ŋ', 'N'], ['ɴ', 'N'],
  ['l', 'l'], ['ɫ', 'l'], ['ʎ', 'lj'],
  ['r', 'r'], ['ɾ', 'r'], ['ɹ', 'r'], ['ɻ', 'r'], ['ʀ', 'r'], ['ʁ', 'r'], ['ɽ', 'r'],
  ['j', 'j'], ['w', 'w'], ['ɥ', 'w'], ['ʍ', 'w'],
];

/**
 * Normalizes any raw IPA string (from eSpeak-NG, Korean, Japanese, Mandarin, Thai, or Filipino G2P)
 * into a compact 1-char-per-phoneme core ASCII sequence.
 */
export function normalizeIpaToCorePhonemes(rawIpa: string): string {
  if (!rawIpa) return '';
  const cleaned = rawIpa
    .replace(VOICE_TAG_RE, '')
    .replace(/r_ɾ/g, 'r')
    // Preserve US English rhotic NURSE vowel (`sir`, `her`, `bird` -> `Vr`) before length stripping
    .replace(/ɜː/g, 'Vr')
    .replace(STRIP_MARKS_RE, '');
  if (!cleaned) return '';

  let out = '';
  let i = 0;
  while (i < cleaned.length) {
    let matched = false;
    for (let r = 0; r < IPA_TO_CORE_RULES.length; r++) {
      const [pat, rep] = IPA_TO_CORE_RULES[r];
      if (cleaned.startsWith(pat, i)) {
        out += rep;
        i += pat.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      i += 1;
    }
  }
  return out;
}

function encodeCoreIds(phonemes: string): Uint8Array {
  const arr = new Uint8Array(phonemes.length);
  let write = 0;
  for (let i = 0; i < phonemes.length; i++) {
    const id = PHONE_TO_ID.get(phonemes[i]);
    if (id !== undefined) {
      arr[write++] = id;
    }
  }
  return write === phonemes.length ? arr : arr.subarray(0, write);
}

// ---------------------------------------------------------------------------
// Lexicon indexing & lazy Cache Storage loader
// ---------------------------------------------------------------------------

const DEFAULT_FREQ_BUCKET = 5;

export function indexSoramimiLexicon(data: SoramimiLexiconFile): IndexedSoramimiLexicon {
  const entries: IndexedSoramimiEntry[] = [];
  const byFirstId: number[][] = Array.from({ length: NUM_PHONEMES }, () => []);
  const freqStr = typeof data.f === 'string' ? data.f : '';
  let maxWordLen = 1;

  for (let i = 0; i < data.w.length; i++) {
    const tuple = data.w[i];
    const surface = tuple[0];
    const phonemes = tuple[1];
    const reading = tuple[2];
    if (!surface || !phonemes) continue;
    const ids = encodeCoreIds(phonemes);
    if (ids.length === 0) continue;
    if (ids.length > maxWordLen) maxWordLen = ids.length;
    const rawCode = i < freqStr.length ? freqStr.charCodeAt(i) - 48 : -1;
    const freq = rawCode >= 0 && rawCode <= 9 ? rawCode : DEFAULT_FREQ_BUCKET;
    const idx = entries.length;
    entries.push(
      reading
        ? { surface, phonemes, reading, ids, freq }
        : { surface, phonemes, ids, freq }
    );
    byFirstId[ids[0]].push(idx);
  }

  return { lang: data.l, entries, byFirstId, maxWordLen };
}

const lexiconCache = new Map<SoramimiTargetLang, IndexedSoramimiLexicon>();
const lexiconInflight = new Map<SoramimiTargetLang, Promise<IndexedSoramimiLexicon>>();

export function clearSoramimiLexiconCache(): void {
  lexiconCache.clear();
  lexiconInflight.clear();
}

export async function loadSoramimiLexicon(
  lang: SoramimiTargetLang
): Promise<IndexedSoramimiLexicon> {
  const cached = lexiconCache.get(lang);
  if (cached) return cached;

  const inflight = lexiconInflight.get(lang);
  if (inflight) return inflight;

  const task = cachedFetchJson<SoramimiLexiconFile>(soramimiLexiconPath(lang))
    .then((raw) => {
      if (!raw || !Array.isArray(raw.w) || raw.w.length === 0) {
        throw new Error(`Kamus plesetan untuk bahasa ${lang} tidak valid.`);
      }
      const indexed = indexSoramimiLexicon(raw);
      lexiconCache.set(lang, indexed);
      lexiconInflight.delete(lang);
      return indexed;
    })
    .catch((err) => {
      lexiconInflight.delete(lang);
      throw err;
    });

  lexiconInflight.set(lang, task);
  return task;
}

// ---------------------------------------------------------------------------
// Fast K-Best Beam Search / Semi-Global Banded Viterbi Segmenter
// ---------------------------------------------------------------------------

interface BeamState {
  cost: number;
  freqSum: number;
  wordIndices: number[];
  phonemeSig: string;
  lastLen: number;
  lastWordIdx: number;
}

const WORD_BOUNDARY_COST = 0.28;
const SINGLE_PHONE_PENALTY = 0.42;
const CONSECUTIVE_SINGLE_PHONE_PENALTY = 1.25;
const REPEAT_WORD_PENALTY = 0.95;
const BOUNDARY_DUP_MERGE_COST = 0.08;
// Calibrated rarity penalty indexed by frequency bucket 0..9 (lower bucket = rarer word).
// Everyday words (6-9) pay minimal cost so acoustic similarity stays dominant.
export const RARITY_PENALTY: readonly number[] = [
  0.62, 0.50, 0.38, 0.26, 0.17, 0.11, 0.07, 0.04, 0.02, 0.0,
];
const MAX_CHUNK_PHONEMES = 28;
const MAX_WORD_DP_LEN = 16;

function wordRarityPenalty(freq: number): number {
  const clamped = Math.max(0, Math.min(9, freq | 0));
  return RARITY_PENALTY[clamped];
}

// Reusable DP scratch buffers to avoid allocations inside the inner search loop
const DP_STRIDE = MAX_WORD_DP_LEN + 4;
const dpBuf = new Float32Array((MAX_WORD_DP_LEN + 1) * DP_STRIDE);

function fillWordAlignmentRow(
  inputIds: Uint8Array,
  pos: number,
  inputRem: number,
  wordIds: Uint8Array,
  maxSpan: number
): number {
  const m = Math.min(wordIds.length, MAX_WORD_DP_LEN);
  const cols = Math.min(inputRem, maxSpan);
  if (m === 0 || cols === 0) return 0;

  dpBuf[0] = 0;
  for (let j = 1; j <= cols; j++) {
    dpBuf[j] = dpBuf[j - 1] + INDEL_COST[inputIds[pos + j - 1]];
  }
  for (let i = 1; i <= m; i++) {
    const rowOff = i * DP_STRIDE;
    const prevOff = (i - 1) * DP_STRIDE;
    const wi = wordIds[i - 1];
    const wiDel = INDEL_COST[wi];
    dpBuf[rowOff] = dpBuf[prevOff] + wiDel;

    for (let j = 1; j <= cols; j++) {
      const sj = inputIds[pos + j - 1];
      const sub = dpBuf[prevOff + j - 1] + SUB_COST[wi * NUM_PHONEMES + sj];
      const delW = dpBuf[prevOff + j] + wiDel;
      const insS = dpBuf[rowOff + j - 1] + INDEL_COST[sj];
      let best = sub;
      if (delW < best) best = delW;
      if (insS < best) best = insS;
      dpBuf[rowOff + j] = best;
    }
  }
  return cols;
}

function buildCandidateFromState(
  state: BeamState,
  lexicon: IndexedSoramimiLexicon,
  inputLen: number
): SoramimiCandidate {
  const words: SoramimiWordMatch[] = state.wordIndices.map((idx) => {
    const e = lexicon.entries[idx];
    return e.reading
      ? { surface: e.surface, reading: e.reading, phonemes: e.phonemes }
      : { surface: e.surface, phonemes: e.phonemes };
  });
  const text = words.map((w) => w.surface).join(' ');
  const hasReading = words.some((w) => Boolean(w.reading));
  const reading = hasReading
    ? words.map((w) => w.reading ?? w.surface).join(' ')
    : undefined;
  const denom = Math.max(1, inputLen * 1.15);
  const score = Number(Math.max(0, Math.min(1, 1 - state.cost / denom)).toFixed(3));
  return reading ? { text, reading, words, score } : { text, words, score };
}

function compareBeamStates(
  a: BeamState,
  b: BeamState,
  lexicon?: IndexedSoramimiLexicon
): number {
  const diff = a.cost - b.cost;
  if (Math.abs(diff) > 1e-4) return diff;
  // Tie-break by higher combined word frequency BEFORE alphabetical order
  if (b.freqSum !== a.freqSum) return b.freqSum - a.freqSum;
  if (lexicon) {
    const ta = a.wordIndices.map((idx) => lexicon.entries[idx].surface).join(' ');
    const tb = b.wordIndices.map((idx) => lexicon.entries[idx].surface).join(' ');
    return ta.localeCompare(tb);
  }
  return a.lastWordIdx - b.lastWordIdx;
}

function pruneBeam(states: BeamState[], width: number): BeamState[] {
  if (states.length === 0) return states;
  states.sort((a, b) => compareBeamStates(a, b));
  const out: BeamState[] = [];
  const seenText = new Set<string>();
  const sigCount = new Map<string, number>();

  for (let i = 0; i < states.length; i++) {
    const st = states[i];
    const key = st.wordIndices.join(',');
    if (seenText.has(key)) continue;
    const sc = sigCount.get(st.phonemeSig) ?? 0;
    // Allow up to 2 homophone variants per identical phoneme sequence during search
    if (sc >= 2 && out.length >= Math.floor(width / 2)) continue;
    seenText.add(key);
    sigCount.set(st.phonemeSig, sc + 1);
    out.push(st);
    if (out.length >= width) break;
  }
  return out;
}

function selectDiverseTopCandidates(
  states: BeamState[],
  lexicon: IndexedSoramimiLexicon,
  inputLen: number,
  maxCandidates: number
): SoramimiCandidate[] {
  states.sort((a, b) => compareBeamStates(a, b, lexicon));
  const picked: SoramimiCandidate[] = [];
  const seenTexts = new Set<string>();
  const sigCounts = new Map<string, number>();
  const deferred: BeamState[] = [];

  for (let i = 0; i < states.length; i++) {
    const st = states[i];
    const text = st.wordIndices.map((idx) => lexicon.entries[idx].surface).join(' ');
    if (seenTexts.has(text)) continue;
    const sc = sigCounts.get(st.phonemeSig) ?? 0;
    // Prefer distinct phonetic segmentations first; defer exact homophone swaps (e.g. eye/I)
    if (sc >= 1) {
      deferred.push(st);
      continue;
    }
    seenTexts.add(text);
    sigCounts.set(st.phonemeSig, sc + 1);
    picked.push(buildCandidateFromState(st, lexicon, inputLen));
    if (picked.length >= maxCandidates) return picked;
  }

  for (let i = 0; i < deferred.length && picked.length < maxCandidates; i++) {
    const st = deferred[i];
    const text = st.wordIndices.map((idx) => lexicon.entries[idx].surface).join(' ');
    if (seenTexts.has(text)) continue;
    seenTexts.add(text);
    picked.push(buildCandidateFromState(st, lexicon, inputLen));
  }

  return picked;
}

function runBeamChunk(
  inputPhonemes: string,
  lexicon: IndexedSoramimiLexicon,
  maxCandidates: number,
  beamWidth: number
): SoramimiCandidate[] {
  const inputIds = encodeCoreIds(inputPhonemes);
  const L = inputIds.length;
  if (L === 0 || lexicon.entries.length === 0) return [];

  // Precompute neighbor buckets sorted once per phoneme id
  const beams: BeamState[][] = Array.from({ length: L + 1 }, () => []);
  beams[0] = [
    { cost: 0, freqSum: 0, wordIndices: [], phonemeSig: '', lastLen: 0, lastWordIdx: -1 },
  ];

  // Collect candidate first-phoneme IDs close to inputIds[pos]
  const nearBuckets: number[] = [];

  for (let pos = 0; pos < L; pos++) {
    const curBeam = pruneBeam(beams[pos], beamWidth);
    beams[pos] = curBeam;
    if (curBeam.length === 0) continue;

    const firstId = inputIds[pos];
    const rem = L - pos;
    nearBuckets.length = 0;

    for (let ph = 0; ph < NUM_PHONEMES; ph++) {
      if (SUB_COST[ph * NUM_PHONEMES + firstId] <= 0.78) {
        nearBuckets.push(ph);
      }
    }
    // Never silently drop the opening phoneme of a phrase; allow 1-phoneme skip only mid-phrase
    const allowSkip = pos > 0 && pos + 1 < L;
    if (allowSkip) {
      const nextId = inputIds[pos + 1];
      for (let ph = 0; ph < NUM_PHONEMES; ph++) {
        if (SUB_COST[ph * NUM_PHONEMES + nextId] <= 0.36 && !nearBuckets.includes(ph)) {
          nearBuckets.push(ph);
        }
      }
    }

    const bestBaseCost = curBeam[0].cost;

    // Limit candidate expansion per bucket when vocabulary is very large
    for (let b = 0; b < nearBuckets.length; b++) {
      const bucket = lexicon.byFirstId[nearBuckets[b]];
      for (let k = 0; k < bucket.length; k++) {
        const entryIdx = bucket[k];
        const entry = lexicon.entries[entryIdx];
        const m = entry.ids.length;
        if (m === 0 || m > MAX_WORD_DP_LEN) continue;
        const rarity = wordRarityPenalty(entry.freq);

        const maxSpan = Math.min(rem, m + 2);
        const minSpan = Math.max(1, m - 2);
        const cols = fillWordAlignmentRow(inputIds, pos, rem, entry.ids, maxSpan);
        const rowOff = m * DP_STRIDE;

        // Also check 1-char boundary geminate merge (e.g. "say" [sej] + "your" [jur] -> "sayur" [sajur])
        let bestEndLocalCost = Infinity;
        for (let span = minSpan; span <= cols; span++) {
          const c = dpBuf[rowOff + span];
          if (c < bestEndLocalCost) bestEndLocalCost = c;
        }
        // Quick prune if even the best span is far worse than a plausible word cost
        if (bestEndLocalCost > m * 0.92 + 0.85) continue;

        for (let span = minSpan; span <= cols; span++) {
          const localCost = dpBuf[rowOff + span];
          if (localCost > bestEndLocalCost + 0.85) continue;
          if (localCost > span * 0.96 + 0.9) continue;

          const nextPos = pos + span;
          const nextBeam = beams[nextPos];
          const worstAllowed =
            nextBeam.length >= beamWidth * 2
              ? nextBeam[nextBeam.length - 1].cost
              : bestBaseCost + span * 1.15 + 2.6;

          if (bestBaseCost + localCost + rarity > worstAllowed) continue;

          for (let s = 0; s < curBeam.length; s++) {
            const st = curBeam[s];
            let penalty = WORD_BOUNDARY_COST + rarity;
            if (m === 1) {
              penalty += SINGLE_PHONE_PENALTY;
              if (st.lastLen === 1) penalty += CONSECUTIVE_SINGLE_PHONE_PENALTY;
            }
            if (st.lastWordIdx === entryIdx) {
              penalty += REPEAT_WORD_PENALTY;
            }

            const newCost = st.cost + localCost + penalty;
            if (newCost > worstAllowed) continue;

            nextBeam.push({
              cost: newCost,
              freqSum: st.freqSum + entry.freq,
              wordIndices: [...st.wordIndices, entryIdx],
              phonemeSig: st.phonemeSig ? `${st.phonemeSig}|${entry.phonemes}` : entry.phonemes,
              lastLen: m,
              lastWordIdx: entryIdx,
            });
          }
        }

        // Cross-word boundary consonant/glide collapse: skip leading duplicate phoneme of next word
        if (m >= 2 && curBeam.length > 0) {
          const w0 = entry.ids[0];
          const matchesPrevEnd =
            curBeam.some((st) => {
              if (st.lastWordIdx < 0) return false;
              const prevIds = lexicon.entries[st.lastWordIdx].ids;
              return prevIds[prevIds.length - 1] === w0;
            });
          if (matchesPrevEnd) {
            const tailIds = entry.ids.subarray(1);
            const tm = tailIds.length;
            const tMaxSpan = Math.min(rem, tm + 1);
            const tMinSpan = Math.max(1, tm - 1);
            const tCols = fillWordAlignmentRow(inputIds, pos, rem, tailIds, tMaxSpan);
            const tRowOff = tm * DP_STRIDE;

            for (let span = tMinSpan; span <= tCols; span++) {
              const localCost = dpBuf[tRowOff + span] + BOUNDARY_DUP_MERGE_COST;
              if (localCost > span * 0.92 + 0.75) continue;
              const nextPos = pos + span;
              const nextBeam = beams[nextPos];
              for (let s = 0; s < curBeam.length; s++) {
                const st = curBeam[s];
                if (st.lastWordIdx < 0) continue;
                const prevIds = lexicon.entries[st.lastWordIdx].ids;
                if (prevIds[prevIds.length - 1] !== w0) continue;
                let penalty = WORD_BOUNDARY_COST + rarity;
                if (st.lastWordIdx === entryIdx) penalty += REPEAT_WORD_PENALTY;
                nextBeam.push({
                  cost: st.cost + localCost + penalty,
                  freqSum: st.freqSum + entry.freq,
                  wordIndices: [...st.wordIndices, entryIdx],
                  phonemeSig: st.phonemeSig ? `${st.phonemeSig}|${entry.phonemes}` : entry.phonemes,
                  lastLen: m,
                  lastWordIdx: entryIdx,
                });
              }
            }
          }
        }
      }
    }

    // Keep per-destination beam bounded so memory stays tiny even on noisy inputs
    for (let nextPos = pos + 1; nextPos <= Math.min(L, pos + MAX_WORD_DP_LEN + 2); nextPos++) {
      if (beams[nextPos].length > beamWidth * 3) {
        beams[nextPos] = pruneBeam(beams[nextPos], beamWidth * 2);
      }
    }
  }

  const finalStates = beams[L];
  if (finalStates.length === 0) {
    // Graceful fallback: take the furthest reached state so output is never silently blank
    for (let p = L - 1; p >= 1; p--) {
      if (beams[p].length > 0) {
        return selectDiverseTopCandidates(beams[p], lexicon, L, maxCandidates);
      }
    }
    return [];
  }

  return selectDiverseTopCandidates(finalStates, lexicon, L, maxCandidates);
}

/**
 * Splits a long word phoneme sequence safely at word boundaries so each chunk
 * stays within MAX_CHUNK_PHONEMES (guarantees sub-10ms execution per line).
 */
export function chunkWordPhonemesForSoramimi(wordPhonemes: string[]): string[] {
  const chunks: string[] = [];
  let current = '';

  for (const wp of wordPhonemes) {
    if (!wp) continue;
    if (current && current.length + wp.length > MAX_CHUNK_PHONEMES) {
      chunks.push(current);
      current = wp.slice(0, MAX_CHUNK_PHONEMES);
      if (wp.length > MAX_CHUNK_PHONEMES) {
        for (let i = MAX_CHUNK_PHONEMES; i < wp.length; i += MAX_CHUNK_PHONEMES) {
          chunks.push(current);
          current = wp.slice(i, i + MAX_CHUNK_PHONEMES);
        }
      }
    } else if (wp.length > MAX_CHUNK_PHONEMES) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      for (let i = 0; i < wp.length; i += MAX_CHUNK_PHONEMES) {
        chunks.push(wp.slice(i, i + MAX_CHUNK_PHONEMES));
      }
    } else {
      current += wp;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Finds the top K unique soramimi pun sequences for a single normalized/raw IPA phrase.
 */
export function findSoramimiCandidates(
  rawOrCoreIpa: string,
  lexicon: IndexedSoramimiLexicon,
  options?: { maxCandidates?: number; beamWidth?: number }
): SoramimiCandidate[] {
  const maxCandidates = Math.max(1, Math.min(8, options?.maxCandidates ?? 5));
  const beamWidth = Math.max(6, Math.min(20, options?.beamWidth ?? 12));
  const core = normalizeIpaToCorePhonemes(rawOrCoreIpa);
  if (!core) return [];

  if (core.length <= MAX_CHUNK_PHONEMES) {
    return runBeamChunk(core, lexicon, maxCandidates, beamWidth);
  }

  const parts: string[] = [];
  for (let i = 0; i < core.length; i += MAX_CHUNK_PHONEMES) {
    parts.push(core.slice(i, i + MAX_CHUNK_PHONEMES));
  }
  return mergeChunkCandidates(parts, lexicon, maxCandidates, beamWidth);
}

function mergeChunkCandidates(
  chunks: string[],
  lexicon: IndexedSoramimiLexicon,
  maxCandidates: number,
  beamWidth: number
): SoramimiCandidate[] {
  const perChunk = chunks.map((ch) => runBeamChunk(ch, lexicon, maxCandidates, beamWidth));
  if (perChunk.length === 0) return [];
  if (perChunk.length === 1) return perChunk[0];

  const merged: SoramimiCandidate[] = [];
  const primary = perChunk.map((list) => list[0]).filter(Boolean);
  if (primary.length === 0) return [];

  const combine = (picks: SoramimiCandidate[]): SoramimiCandidate => {
    const words = picks.flatMap((c) => c.words);
    const text = picks.map((c) => c.text).join(' ');
    const hasReading = picks.some((c) => Boolean(c.reading));
    const reading = hasReading
      ? picks.map((c) => c.reading ?? c.text).join(' ')
      : undefined;
    const score = Number(
      (picks.reduce((acc, c) => acc + c.score, 0) / picks.length).toFixed(3)
    );
    return reading ? { text, reading, words, score } : { text, words, score };
  };

  merged.push(combine(primary));
  const seen = new Set<string>([merged[0].text]);

  // Build alternate line variations by swapping one chunk at a time to its next-best pun
  for (let altRank = 1; altRank < maxCandidates && merged.length < maxCandidates; altRank++) {
    for (let ci = 0; ci < perChunk.length && merged.length < maxCandidates; ci++) {
      const alt = perChunk[ci][altRank];
      if (!alt) continue;
      const copy = primary.slice();
      copy[ci] = alt;
      const cand = combine(copy);
      if (seen.has(cand.text)) continue;
      seen.add(cand.text);
      merged.push(cand);
    }
  }

  return merged;
}

/**
 * Converts a line's array of raw word IPA strings into a SoramimiLineResult,
 * allowing matches to cross input word boundaries while safely chunking long lines.
 */
export function convertWordIpasToSoramimi(
  wordIpas: string[],
  lexicon: IndexedSoramimiLexicon,
  options?: { maxCandidates?: number; beamWidth?: number }
): SoramimiLineResult {
  const maxCandidates = Math.max(1, Math.min(8, options?.maxCandidates ?? 5));
  const beamWidth = Math.max(6, Math.min(20, options?.beamWidth ?? 12));
  const coreWords = wordIpas
    .map((ipa) => normalizeIpaToCorePhonemes(ipa))
    .filter(Boolean);
  const inputPhonemes = coreWords.join('');

  if (!inputPhonemes) {
    return { targetLang: lexicon.lang, inputPhonemes: '', candidates: [] };
  }

  const chunks = chunkWordPhonemesForSoramimi(coreWords);
  const candidates =
    chunks.length === 1
      ? runBeamChunk(chunks[0], lexicon, maxCandidates, beamWidth)
      : mergeChunkCandidates(chunks, lexicon, maxCandidates, beamWidth);

  return {
    targetLang: lexicon.lang,
    inputPhonemes,
    candidates,
  };
}
