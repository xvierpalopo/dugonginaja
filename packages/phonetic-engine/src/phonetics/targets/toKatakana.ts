import { toKatakana } from '../../g2p/japanese';
import type { DetectedLanguageId } from '../../types';
import { syllabifyIpa, type PhoneticSyllable } from './ipa-syllables';
import { buildSingleSpanSyllables, type TargetWordRenderResult } from './toIndonesian';

type KanaRow = [string, string, string, string, string]; // [a, i, u, e, o]

const KANA_GRID: Record<string, KanaRow> = {
  '': ['ア', 'イ', 'ウ', 'エ', 'オ'],
  k: ['カ', 'キ', 'ク', 'ケ', 'コ'],
  ɡ: ['ガ', 'ギ', 'グ', 'ゲ', 'ゴ'],
  s: ['サ', 'シ', 'ス', 'セ', 'ソ'],
  z: ['ザ', 'ジ', 'ズ', 'ゼ', 'ゾ'],
  t: ['タ', 'ティ', 'トゥ', 'テ', 'ト'],
  d: ['ダ', 'ディ', 'ドゥ', 'デ', 'ド'],
  ts: ['ツァ', 'ツィ', 'ツ', 'ツェ', 'ツォ'],
  dz: ['ザ', 'ジ', 'ズ', 'ゼ', 'ゾ'],
  ʃ: ['シャ', 'シ', 'シュ', 'シェ', 'ショ'],
  ɕ: ['シャ', 'シ', 'シュ', 'シェ', 'ショ'],
  tʃ: ['チャ', 'チ', 'チュ', 'チェ', 'チョ'],
  tɕ: ['チャ', 'チ', 'チュ', 'チェ', 'チョ'],
  dʒ: ['ジャ', 'ジ', 'ジュ', 'ジェ', 'ジョ'],
  dʑ: ['ジャ', 'ジ', 'ジュ', 'ジェ', 'ジョ'],
  n: ['ナ', 'ニ', 'ヌ', 'ネ', 'ノ'],
  ŋ: ['ンガ', 'ンギ', 'ング', 'ンゲ', 'ンゴ'],
  ɲ: ['ニャ', 'ニ', 'ニュ', 'ニェ', 'ニョ'],
  h: ['ハ', 'ヒ', 'フ', 'ヘ', 'ホ'],
  f: ['ファ', 'フィ', 'フ', 'フェ', 'フォ'],
  ɸ: ['ファ', 'フィ', 'フ', 'フェ', 'フォ'],
  b: ['バ', 'ビ', 'ブ', 'ベ', 'ボ'],
  p: ['パ', 'ピ', 'プ', 'ペ', 'ポ'],
  m: ['マ', 'ミ', 'ム', 'メ', 'モ'],
  j: ['ヤ', 'イ', 'ユ', 'イェ', 'ヨ'],
  r: ['ラ', 'リ', 'ル', 'レ', 'ロ'],
  w: ['ワ', 'ウィ', 'ウ', 'ウェ', 'ウォ'],
  v: ['ヴァ', 'ヴィ', 'ヴ', 'ヴェ', 'ヴォ'],
};

const CODA_TO_KANA: Record<string, string> = {
  n: 'ン',
  ɲ: 'ン',
  ŋ: 'ン',
  ɴ: 'ン',
  m: 'ム',
  k: 'ク',
  k̚: 'ク',
  ɡ: 'グ',
  t: 'ト',
  t̚: 'ト',
  d: 'ド',
  p: 'プ',
  p̚: 'プ',
  b: 'ブ',
  v: 'ブ',
  f: 'フ',
  ɸ: 'フ',
  s: 'ス',
  θ: 'ス',
  z: 'ズ',
  ð: 'ズ',
  ʃ: 'シュ',
  ɕ: 'シュ',
  ʒ: 'ジュ',
  tʃ: 'チ',
  tɕ: 'チ',
  dʒ: 'ジ',
  dʑ: 'ジ',
  l: 'ル',
  ɫ: 'ル',
  h: '',
  ɦ: '',
  r: 'ー',
  ɹ: 'ー',
  ɻ: 'ー',
};

function normalizeOnsetKey(phone: string, lang: DetectedLanguageId): string {
  // American English alveolar flap `t`/`d` (`better`) maps to Japanese `t` row (`ベター`)
  if (lang.startsWith('en') && phone === 'ɾ') return 't';
  // Korean lenis `ㅈ` (`tɕ` word-initially) transcribes to Japanese `ジャ/ジ/ジュ/ジェ/ジョ`,
  // distinguishing it from aspirated `ㅊ` (`tɕʰ` -> `チャ/...`)
  if (lang === 'ko' && phone === 'tɕ') return 'dʑ';
  if (phone === 'l' || phone === 'ɫ' || phone === 'ʎ' || phone === 'ɾ' || phone === 'ɹ' || phone === 'ɻ' || phone === 'ʀ') {
    return 'r';
  }
  if (phone === 'tɕʰ' || phone === 'tʂ' || phone === 'tʂʰ' || phone === 'tɕ͈') return 'tɕ';
  if (phone === 'tsʰ') return 'ts';
  if (phone === 'ɕ͈' || phone === 'ʂ') return 'ʃ';
  if (phone === 'ʑ' || phone === 'ʐ' || phone === 'ʒ') return 'z';
  if (phone === 'pʰ' || phone === 'p͈' || phone === 'pʲ') return 'p';
  if (phone === 'bʲ') return 'b';
  if (phone === 'mʲ') return 'm';
  if (phone === 'nʲ') return 'ɲ';
  if (phone === 'kʰ' || phone === 'k͈' || phone === 'kʲ') return 'k';
  if (phone === 'ɡʲ') return 'ɡ';
  if (phone === 'tʰ' || phone === 't͈') return 't';
  if (phone === 'ð') return 'z';
  if (phone === 'θ') return 's';
  if (phone === 'x' || phone === 'χ' || phone === 'ɦ') return 'h';
  if (phone === 'ɥ' || phone === 'ʍ') return 'w';
  return KANA_GRID[phone] ? phone : '';
}

function vowelIndex(
  vowel: string,
  lang: DetectedLanguageId
): { idx: 0 | 1 | 2 | 3 | 4; long: boolean; trail?: string } {
  switch (vowel) {
    case 'iː':
      return { idx: 1, long: true };
    case 'i':
    case 'ɪ':
    case 'ᵻ':
      return { idx: 1, long: false };
    case 'eː':
    case 'ɛː':
      return { idx: 3, long: true };
    case 'e':
    case 'ɛ':
      return { idx: 3, long: false };
    case 'aː':
    case 'ɑː':
      return { idx: 0, long: true };
    case 'a':
    case 'ɑ':
    case 'ɐ':
    case 'æ':
      return { idx: 0, long: false };
    case 'ʌ':
      // Korean 'ㅓ' (`ʌ`) -> Japanese 'オ'-row (`ジャヨンスロプケ`), whereas English `ʌ` -> 'ア'-row
      return { idx: lang === 'ko' ? 4 : 0, long: false };
    case 'ə':
    case 'ɤ':
      return {
        idx: lang === 'ko' ? 4 : lang === 'id' ? 3 : 0,
        long: false,
      };
    case 'ɚ':
    case 'ɜː':
    case 'ɜ':
    case 'ɤː':
      return { idx: 0, long: true };
    case 'oː':
    case 'ɔː':
      return { idx: 4, long: true };
    case 'o':
    case 'ɔ':
    case 'ɒ':
      return { idx: 4, long: false };
    case 'uː':
      return { idx: 2, long: true };
    case 'u':
    case 'ʊ':
    case 'ɯ':
    case 'ɯː':
      return { idx: 2, long: vowel === 'ɯː' };
    case 'y':
    case 'yː':
    case 'ʏ':
      return { idx: 2, long: vowel === 'yː' };
    case 'ø':
    case 'øː':
    case 'œ':
    case 'œː':
      return { idx: 3, long: vowel.endsWith('ː') };
    case 'aɪ':
      return { idx: 0, long: false, trail: 'イ' };
    case 'eɪ':
      return { idx: 3, long: false, trail: 'イ' };
    case 'ɔɪ':
      return { idx: 4, long: false, trail: 'イ' };
    case 'aʊ':
      return { idx: 0, long: false, trail: lang === 'zh' ? 'オ' : 'ウ' };
    case 'oʊ':
    case 'əʊ':
      return { idx: 4, long: false, trail: 'ウ' };
    case 'ɪə':
      return { idx: 1, long: false, trail: 'ア' };
    case 'eə':
      return { idx: 3, long: false, trail: 'ア' };
    case 'ʊə':
      return { idx: 2, long: false, trail: 'ア' };
    case 'ɯi':
      return { idx: 2, long: false, trail: 'イ' };
    case 'ɑ̃':
      return { idx: 0, long: false, trail: 'ン' };
    case 'ɛ̃':
      return { idx: 0, long: false, trail: 'ン' };
    case 'ɔ̃':
      return { idx: 4, long: false, trail: 'ン' };
    default:
      return { idx: 0, long: false };
  }
}

function renderSingleSyllableToKatakana(
  syll: PhoneticSyllable,
  lang: DetectedLanguageId
): string {
  const parts: string[] = [];

  let onsetPhones = [...syll.onset];
  let hasYGlide = false;
  let hasWGlide = false;

  const tailOnset = onsetPhones[onsetPhones.length - 1];
  if (tailOnset === 'j') {
    if (onsetPhones.length > 1) {
      hasYGlide = true;
      onsetPhones.pop();
    }
  } else if (tailOnset === 'w' || tailOnset === 'ɥ') {
    if (onsetPhones.length > 1) {
      hasWGlide = true;
      onsetPhones.pop();
    }
  } else if (tailOnset?.endsWith('ʲ')) {
    hasYGlide = true;
  }

  // Preceding onset cluster consonants (`tr` -> `ト` + `r...`, `st` -> `ス` + `t...`)
  while (onsetPhones.length > 1) {
    const c = onsetPhones.shift()!;
    const key = normalizeOnsetKey(c, lang);
    if (key === 't' || key === 'd') parts.push(key === 't' ? 'ト' : 'ド');
    else if (key === 's' || key === 'z') parts.push(key === 's' ? 'ス' : 'ズ');
    else if (key === 'p' || key === 'b' || key === 'k' || key === 'ɡ' || key === 'f') {
      parts.push(KANA_GRID[key][2]);
    } else if (KANA_GRID[key]) {
      parts.push(KANA_GRID[key][2]);
    }
  }

  if (!syll.nucleus) {
    for (const c of onsetPhones) {
      parts.push(CODA_TO_KANA[c] ?? 'ス');
    }
    return parts.join('');
  }

  const mainOnset = onsetPhones[0] ? normalizeOnsetKey(onsetPhones[0], lang) : '';
  const vInfo = vowelIndex(syll.nucleus, lang);

  if (hasYGlide && mainOnset) {
    const ySmall = vInfo.idx === 0 ? 'ャ' : vInfo.idx === 2 ? 'ュ' : vInfo.idx === 4 ? 'ョ' : vInfo.idx === 3 ? 'ェ' : '';
    const baseI = KANA_GRID[mainOnset]?.[1] ?? 'イ';
    parts.push(`${baseI}${ySmall}`);
  } else if (hasWGlide && mainOnset) {
    const wSmall = vInfo.idx === 0 ? 'ァ' : vInfo.idx === 1 ? 'ィ' : vInfo.idx === 3 ? 'ェ' : vInfo.idx === 4 ? 'ォ' : '';
    const baseU = KANA_GRID[mainOnset]?.[2] ?? 'ウ';
    parts.push(`${baseU}${wSmall}`);
  } else {
    const row = KANA_GRID[mainOnset] ?? KANA_GRID[''];
    parts.push(row[vInfo.idx]);
  }

  if (vInfo.long) parts.push('ー');
  if (vInfo.trail) parts.push(vInfo.trail);

  for (const c of syll.coda) {
    // Indonesian coda /r/ is a tapped/trilled rhotic (`sayur` -> `サユル`, `terlalu` -> `テルラル`), not vowel lengthening
    const codaKana =
      lang === 'id' && (c === 'r' || c === 'ɾ' || c === 'ɹ' || c === 'ɻ')
        ? 'ル'
        : CODA_TO_KANA[c] !== undefined
          ? CODA_TO_KANA[c]
          : 'ス';
    if (!codaKana) continue;
    // Avoid doubling 'ー' right after an already elongated vowel
    if (codaKana === 'ー' && parts[parts.length - 1] === 'ー') continue;
    parts.push(codaKana);
  }

  return parts.join('');
}

const EN_KATAKANA_EXCEPTIONS: Record<string, string> = {
  a: 'ア',
  i: 'アイ',
  the: 'ザ',
  give: 'ギブ',
  me: 'ミー',
  sign: 'サイン',
  treat: 'トリート',
  you: 'ユー',
  better: 'ベター',
  than: 'ザン',
  he: 'ヒー',
  can: 'キャン',
  love: 'ラブ',
  hand: 'ハンド',
  fine: 'ファイン',
  be: 'ビー',
};

/**
 * Renders any source word into Japanese Katakana (`カタカナ`).
 * Preserves native Japanese Katakana readings and converts foreign IPA deterministically.
 */
export function renderToKatakana(
  ipa: string,
  lang: DetectedLanguageId,
  surface: string,
  nativeJapaneseReading?: string
): TargetWordRenderResult {
  if (lang === 'ja') {
    const kana = nativeJapaneseReading ? toKatakana(nativeJapaneseReading) : toKatakana(surface);
    if (kana && /[\u30A0-\u30FF]/.test(kana)) {
      return {
        readingText: kana,
        syllables: buildSingleSpanSyllables(kana),
      };
    }
  }

  const lower = surface.toLowerCase();
  if (lang.startsWith('en') && EN_KATAKANA_EXCEPTIONS[lower]) {
    const hit = EN_KATAKANA_EXCEPTIONS[lower];
    return {
      readingText: hit,
      syllables: buildSingleSpanSyllables(hit),
    };
  }

  const syllables = syllabifyIpa(ipa);
  if (syllables.length === 0) {
    const fallback = toKatakana(surface);
    return {
      readingText: fallback,
      syllables: buildSingleSpanSyllables(fallback),
    };
  }

  const kata = syllables
    .map((s) => renderSingleSyllableToKatakana(s, lang))
    .join('');

  const finalReading = kata || surface;
  return {
    readingText: finalReading,
    syllables: buildSingleSpanSyllables(finalReading),
  };
}
