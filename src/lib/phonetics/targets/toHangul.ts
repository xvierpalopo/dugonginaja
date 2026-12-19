import {
  HANGUL_BASE,
  HANGUL_FINALS,
  HANGUL_INITIALS,
  HANGUL_MEDIALS,
  hasHangul,
} from '../../g2p/korean';
import type { DetectedLanguageId } from '../../types';
import { syllabifyIpa, type PhoneticSyllable } from './ipa-syllables';
import { buildSingleSpanSyllables, type TargetWordRenderResult } from './toIndonesian';

const INI_INDEX = new Map(HANGUL_INITIALS.map((c, idx) => [c, idx]));
const MED_INDEX = new Map(HANGUL_MEDIALS.map((c, idx) => [c, idx]));
const FIN_INDEX = new Map(HANGUL_FINALS.map((c, idx) => [c, idx]));

function composeHangul(ini: string, med: string, fin = ''): string {
  const i = INI_INDEX.get(ini);
  const m = MED_INDEX.get(med);
  const f = FIN_INDEX.get(fin) ?? 0;
  if (i === undefined || m === undefined) return '';
  return String.fromCharCode(HANGUL_BASE + (i * 21 + m) * 28 + f);
}

const SHORT_VOWELS = new Set(['ɪ', 'ɛ', 'æ', 'ʌ', 'ɒ', 'ʊ', 'e', 'i', 'iː', 'a', 'ə']);
const STOP_BATCHIM_VOWELS = new Set(['ɪ', 'ɛ', 'æ', 'ʌ', 'ɒ', 'ʊ', 'iː', 'a', 'e', 'o', 'u', 'ɯ']);
const JAPANESE_U_DENTAL = new Set(['s', 's͈', 'z', 'ɕ', 'ɕ͈', 'ʑ', 'ts', 'tsʰ', 'dz', 'tɕ', 'dʑ']);

function mapIpaOnsetToJamo(phone: string, lang: DetectedLanguageId): string {
  if (lang.startsWith('en') && phone === 'ɾ') return 'ㄷ';
  switch (phone) {
    case 'p':
    case 'pʰ':
    case 'pʲ':
    case 'f':
    case 'ɸ':
      return 'ㅍ';
    case 'p͈':
      return 'ㅃ';
    case 'b':
    case 'bʲ':
    case 'v':
    case 'β':
      return 'ㅂ';
    case 't':
    case 'tʰ':
      return 'ㅌ';
    case 't͈':
      return 'ㄸ';
    case 'd':
    case 'ð':
      return 'ㄷ';
    case 'k':
    case 'kʰ':
    case 'kʲ':
      return 'ㅋ';
    case 'k͈':
      return 'ㄲ';
    case 'ɡ':
    case 'ɡʲ':
      return 'ㄱ';
    case 'tʃ':
    case 'tɕ':
    case 'tɕʰ':
    case 'tʂ':
    case 'tʂʰ':
    case 'ts':
    case 'tsʰ':
      return 'ㅊ';
    case 'tɕ͈':
      return 'ㅉ';
    case 'dʒ':
    case 'dʑ':
    case 'dz':
    case 'z':
    case 'ʑ':
    case 'ʒ':
    case 'ʐ':
      return 'ㅈ';
    case 's':
    case 's͈':
    case 'ɕ':
    case 'ɕ͈':
    case 'ʃ':
    case 'ʂ':
    case 'θ':
    case 'ç':
      return 'ㅅ';
    case 'h':
    case 'ɦ':
    case 'x':
    case 'χ':
      return 'ㅎ';
    case 'm':
    case 'mʲ':
      return 'ㅁ';
    case 'n':
    case 'ɲ':
    case 'nʲ':
      return 'ㄴ';
    case 'ŋ':
    case 'ɴ':
      return 'ㅇ';
    case 'l':
    case 'ɫ':
    case 'ʎ':
    case 'r':
    case 'ɾ':
    case 'ɾʲ':
    case 'ɹ':
    case 'ɻ':
    case 'ʀ':
      return 'ㄹ';
    default:
      return 'ㅇ';
  }
}

function mapGlideAndVowelToJamo(
  glide: string | null,
  vowel: string,
  onsetPhone: string | null,
  lang: DetectedLanguageId,
  hasFollowingCoda: boolean
): { med: string; trailingMed?: string; forceBatchim?: string } {
  const isJa = lang === 'ja';
  const isPalatalOnset =
    onsetPhone === 'tʃ' ||
    onsetPhone === 'dʒ' ||
    onsetPhone === 'tɕ' ||
    onsetPhone === 'tɕʰ' ||
    onsetPhone === 'dʑ' ||
    onsetPhone === 'ɕ' ||
    onsetPhone === 'ʃ';

  if (glide === 'j') {
    if (isPalatalOnset) {
      // Korean already palatalizes ㅈ/ㅊ/ㅅ; keep simple vowel except ㅕ/ㅠ/ㅛ
      if (vowel === 'u' || vowel === 'uː' || vowel === 'ʊ') return { med: 'ㅠ' };
      if (vowel === 'o' || vowel === 'oː' || vowel === 'ɔ' || vowel === 'ɔː') return { med: 'ㅛ' };
      if (vowel === 'ʌ' || vowel === 'ə' || vowel === 'ɜ' || vowel === 'ɚ') return { med: 'ㅕ' };
    }
    switch (vowel) {
      case 'a':
      case 'aː':
      case 'ɑ':
      case 'ɑː':
      case 'ɐ':
        return { med: 'ㅑ' };
      case 'ɛ':
      case 'ɛː':
      case 'e':
      case 'eː':
        return { med: 'ㅖ' };
      case 'æ':
        return { med: 'ㅒ' };
      case 'ʌ':
      case 'ə':
      case 'ɜ':
      case 'ɜː':
      case 'ɚ':
        return { med: 'ㅕ' };
      case 'o':
      case 'oː':
      case 'ɔ':
      case 'ɔː':
      case 'ɒ':
        return { med: 'ㅛ' };
      case 'u':
      case 'uː':
      case 'ʊ':
      case 'ɯ':
      case 'ɯː':
        return { med: 'ㅠ' };
      case 'i':
      case 'iː':
      case 'ɪ':
        return { med: 'ㅣ' };
      default:
        return { med: 'ㅕ' };
    }
  }

  if (glide === 'w') {
    switch (vowel) {
      case 'a':
      case 'aː':
      case 'ɑ':
      case 'ɑː':
      case 'ɐ':
        return { med: 'ㅘ' };
      case 'æ':
        return { med: 'ㅙ' };
      case 'e':
      case 'ɛ':
      case 'eː':
      case 'ɛː':
        return { med: 'ㅞ' };
      case 'i':
      case 'iː':
      case 'ɪ':
      case 'ᵻ':
        return { med: 'ㅟ' };
      case 'o':
      case 'oː':
      case 'ɔ':
      case 'ɔː':
      case 'ɒ':
      case 'ə':
      case 'ʌ':
      case 'ɜ':
      case 'ɜː':
      case 'ɚ':
        return { med: 'ㅝ' };
      case 'u':
      case 'uː':
      case 'ʊ':
        return { med: 'ㅜ' };
      default:
        return { med: 'ㅝ' };
    }
  }

  if (glide === 'ɥ') {
    return vowel === 'e' || vowel === 'ɛ' ? { med: 'ㅞ' } : { med: 'ㅟ' };
  }

  // Diphthongs
  if (vowel === 'aɪ') return { med: 'ㅏ', trailingMed: 'ㅣ' };
  if (vowel === 'aʊ') return { med: 'ㅏ', trailingMed: lang === 'zh' ? 'ㅗ' : 'ㅜ' };
  if (vowel === 'eɪ') return hasFollowingCoda ? { med: 'ㅔ', trailingMed: 'ㅣ' } : { med: 'ㅔ', trailingMed: 'ㅣ' };
  if (vowel === 'ɔɪ') return { med: 'ㅗ', trailingMed: 'ㅣ' };
  if (vowel === 'oʊ' || vowel === 'əʊ') {
    return hasFollowingCoda ? { med: 'ㅗ' } : { med: 'ㅗ', trailingMed: 'ㅜ' };
  }
  if (vowel === 'ɪə') return { med: 'ㅣ', trailingMed: 'ㅓ' };
  if (vowel === 'eə') return { med: 'ㅔ', trailingMed: 'ㅓ' };
  if (vowel === 'ʊə') return { med: 'ㅜ', trailingMed: 'ㅓ' };
  if (vowel === 'ɯi') return { med: 'ㅢ' };
  if (vowel === 'ɑ̃') return { med: 'ㅏ', forceBatchim: 'ㅇ' };
  if (vowel === 'ɛ̃') return { med: 'ㅐ', forceBatchim: 'ㅇ' };
  if (vowel === 'ɔ̃') return { med: 'ㅗ', forceBatchim: 'ㅇ' };
  if (vowel === 'œ̃') return { med: 'ㅓ', forceBatchim: 'ㅇ' };

  switch (vowel) {
    case 'i':
    case 'iː':
    case 'ɪ':
    case 'ᵻ':
      return { med: 'ㅣ' };
    case 'e':
    case 'eː':
    case 'ɛ':
    case 'ɛː':
      return { med: 'ㅔ' };
    case 'æ':
      return { med: 'ㅐ' };
    case 'a':
    case 'aː':
    case 'ɑ':
    case 'ɑː':
    case 'ɐ':
      return { med: 'ㅏ' };
    case 'ʌ':
    case 'ə':
    case 'ɜ':
    case 'ɜː':
    case 'ɚ':
    case 'ɤ':
    case 'ɤː':
      return { med: 'ㅓ' };
    case 'o':
    case 'oː':
    case 'ɔ':
    case 'ɔː':
    case 'ɒ':
      return { med: 'ㅗ' };
    case 'u':
    case 'uː':
    case 'ʊ':
      return { med: 'ㅜ' };
    case 'ɯ':
    case 'ɯː':
      if (isJa) {
        if (onsetPhone && JAPANESE_U_DENTAL.has(onsetPhone)) return { med: 'ㅡ' };
        return { med: 'ㅜ' };
      }
      return { med: 'ㅡ' };
    case 'y':
    case 'yː':
    case 'ʏ':
      return { med: 'ㅟ' };
    case 'ø':
    case 'øː':
    case 'œ':
    case 'œː':
      return { med: 'ㅚ' };
    default:
      return { med: 'ㅓ' };
  }
}

function epentheticVowelForConsonant(phone: string): string {
  if (phone === 'tʃ' || phone === 'tɕ' || phone === 'tɕʰ' || phone === 'dʒ' || phone === 'dʑ' || phone === 'ʃ' || phone === 'ɕ') {
    return 'ㅣ';
  }
  return 'ㅡ';
}

function codaPhoneToBatchim(
  phone: string,
  nucleus: string,
  isLastCodaPhone: boolean,
  codaLength: number
): string | null {
  if (phone === 'm' || phone === 'mː') return 'ㅁ';
  if (phone === 'n' || phone === 'ɲ' || phone === 'nː' || phone === 'ɴ') return 'ㄴ';
  if (phone === 'ŋ') return 'ㅇ';
  if (phone === 'l' || phone === 'ɫ' || phone === 'lː' || phone === 'ʎ') return 'ㄹ';

  // Single post-vocalic voiceless stop batchim in monosyllables/short vowels (`treat` -> `트릿`, `get` -> `겟`)
  if (codaLength === 1 && isLastCodaPhone && STOP_BATCHIM_VOWELS.has(nucleus)) {
    if (phone === 't' || phone === 't̚') return 'ㅅ';
    if (phone === 'p' || phone === 'p̚') return 'ㅂ';
    if (phone === 'k' || phone === 'k̚') return 'ㄱ';
  }

  // Korean / Japanese unreleased/geminate stops before another consonant
  if (phone === 'p̚' && !isLastCodaPhone) return 'ㅂ';
  if (phone === 't̚' && !isLastCodaPhone) return 'ㄷ';
  if (phone === 'k̚' && !isLastCodaPhone) return 'ㄱ';

  return null;
}

function renderSingleSyllableToHangul(
  syll: PhoneticSyllable,
  lang: DetectedLanguageId
): string {
  const blocks: string[] = [];

  // Extract trailing j/w/ɥ glide from onset if present
  let glide: string | null = null;
  let coreOnset = [...syll.onset];
  const lastOnset = coreOnset[coreOnset.length - 1];
  if (lastOnset === 'j' || lastOnset === 'w' || lastOnset === 'ɥ') {
    glide = lastOnset;
    coreOnset.pop();
  } else if (lastOnset === 'ɲ' || (lastOnset && lastOnset.endsWith('ʲ'))) {
    glide = 'j';
  }

  // Emit epenthetic syllables for initial consonant cluster elements before the main onset
  while (coreOnset.length > 1) {
    const pre = coreOnset.shift()!;
    const preIni = mapIpaOnsetToJamo(pre, lang);
    const preMed = epentheticVowelForConsonant(pre);
    const block = composeHangul(preIni, preMed);
    if (block) blocks.push(block);
  }

  const mainOnsetPhone = coreOnset[0] ?? null;
  const mainIni = mainOnsetPhone ? mapIpaOnsetToJamo(mainOnsetPhone, lang) : 'ㅇ';

  const coda = [...syll.coda];
  const mappedVowel = mapGlideAndVowelToJamo(
    glide,
    syll.nucleus,
    mainOnsetPhone,
    lang,
    coda.length > 0
  );

  // If vowel had no nucleus (consonant-only interjection), emit epenthetic block(s)
  if (!syll.nucleus) {
    const block = composeHangul(mainIni, epentheticVowelForConsonant(mainOnsetPhone ?? 's'));
    return block || '';
  }

  if (mappedVowel.trailingMed) {
    // Open base vowel syllable + second diphthong syllable that carries any batchim
    const firstBlock = composeHangul(mainIni, mappedVowel.med, mappedVowel.forceBatchim ?? '');
    if (firstBlock) blocks.push(firstBlock);

    let secondBatchim = '';
    if (coda.length > 0) {
      const candidate = codaPhoneToBatchim(coda[0], syll.nucleus, coda.length === 1, coda.length);
      if (
        candidate &&
        (SHORT_VOWELS.has(syll.nucleus) ||
          coda[0] === 'n' ||
          coda[0] === 'm' ||
          coda[0] === 'ŋ' ||
          coda[0] === 'l' ||
          coda[0] === 'ɫ')
      ) {
        secondBatchim = candidate;
        coda.shift();
      }
    }
    const secondBlock = composeHangul('ㅇ', mappedVowel.trailingMed, secondBatchim);
    if (secondBlock) blocks.push(secondBlock);
  } else {
    let firstBatchim = mappedVowel.forceBatchim ?? '';
    if (!firstBatchim && coda.length > 0) {
      const candidate = codaPhoneToBatchim(
        coda[0],
        syll.nucleus,
        coda.length === 1,
        coda.length
      );
      if (candidate) {
        firstBatchim = candidate;
        coda.shift();
      }
    }
    const mainBlock = composeHangul(mainIni, mappedVowel.med, firstBatchim);
    if (mainBlock) blocks.push(mainBlock);
  }

  // Remaining coda consonants become epenthetic syllables (`v` -> `브`, `d` -> `드`, `st` -> `스트`)
  for (const rem of coda) {
    const ini = mapIpaOnsetToJamo(rem, lang);
    const med = epentheticVowelForConsonant(rem);
    const tailBlock = composeHangul(ini, med);
    if (tailBlock) blocks.push(tailBlock);
  }

  return blocks.join('');
}

const EN_HANGUL_EXCEPTIONS: Record<string, string> = {
  a: '어',
  i: '아이',
  the: '더',
  to: '투',
  of: '오브',
  in: '인',
  on: '온',
  is: '이즈',
  you: '유',
  your: '유어',
  we: '위',
  he: '히',
  she: '시',
  my: '마이',
  me: '미',
  give: '기브',
  sign: '사인',
  treat: '트릿',
  better: '베더',
  love: '러브',
};

/**
 * Renders any source word into Korean Hangul blocks (`한글`).
 * Keeps native Korean Hangul clean while transcribing foreign IPA syllables deterministically.
 */
export function renderToHangul(
  ipa: string,
  lang: DetectedLanguageId,
  surface: string
): TargetWordRenderResult {
  if (lang === 'ko' && hasHangul(surface)) {
    return {
      readingText: surface,
      syllables: buildSingleSpanSyllables(surface),
    };
  }

  const lower = surface.toLowerCase();
  if (lang.startsWith('en') && EN_HANGUL_EXCEPTIONS[lower]) {
    const hit = EN_HANGUL_EXCEPTIONS[lower];
    return {
      readingText: hit,
      syllables: buildSingleSpanSyllables(hit),
    };
  }

  const syllables = syllabifyIpa(ipa);
  if (syllables.length === 0) {
    return {
      readingText: surface,
      syllables: buildSingleSpanSyllables(surface),
    };
  }

  // Hangul has no initial /ŋ/; shift intervocalic /ŋ/ to the preceding syllable's batchim (e.g. `bunga` -> `붕아`, `jangan` -> `장안`)
  const normalizedSyllables = syllables.map((s) => ({
    ...s,
    onset: [...s.onset],
    coda: [...s.coda],
  }));
  for (let i = 1; i < normalizedSyllables.length; i++) {
    const prev = normalizedSyllables[i - 1];
    const curr = normalizedSyllables[i];
    if (
      curr.onset.length === 1 &&
      curr.onset[0] === 'ŋ' &&
      curr.nucleus &&
      prev.nucleus &&
      prev.coda.length === 0
    ) {
      prev.coda.push('ŋ');
      curr.onset.shift();
    }
  }

  const rendered = normalizedSyllables
    .map((s) => renderSingleSyllableToHangul(s, lang))
    .join('');

  const finalReading = rendered || surface;
  return {
    readingText: finalReading,
    syllables: buildSingleSpanSyllables(finalReading),
  };
}
