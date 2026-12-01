/**
 * Lightweight, synchronous IPA tokenizer & syllabifier shared by all target script renderers
 * (`ko`, `ja`, `en`, `romaji`). Avoids async ONNX metadata fetches during deterministic script rendering.
 */

export interface IpaPhoneToken {
  phone: string;
  primaryStress: boolean;
  secondaryStress: boolean;
}

export interface PhoneticSyllable {
  onset: string[];
  nucleus: string;
  coda: string[];
  primaryStress: boolean;
  secondaryStress: boolean;
}

export const IPA_VOWEL_SET = new Set([
  'i', 'iː', 'ɪ', 'e', 'eː', 'ɛ', 'ɛː', 'æ',
  'y', 'yː', 'ʏ', 'ø', 'øː', 'œ', 'œː',
  'a', 'aː', 'ɐ', 'ə', 'ɚ', 'ɜ', 'ɜː', 'ᵻ',
  'ɯ', 'ɯː', 'ʌ', 'ɑ', 'ɑː', 'ɤ', 'ɤː',
  'u', 'uː', 'ʊ', 'o', 'oː', 'ɔ', 'ɔː', 'ɒ',
  'ɑ̃', 'ɛ̃', 'ɔ̃', 'œ̃',
  'aɪ', 'eɪ', 'ɔɪ', 'aʊ', 'oʊ', 'əʊ', 'ɪə', 'eə', 'ʊə',
  'ɔʏ', 'ɔø', 'ɯi', 'iə', 'uə', 'ɯə',
  'ia', 'ua', 'ai', 'au', 'ei', 'ou', 'oi',
]);

// All multi-char & base IPA symbols sorted longest-first for greedy tokenization
const IPA_INVENTORY_DESC: string[] = [
  // Affricates / geminates / palatalized consonants
  'tɕʰ', 'tʂʰ', 'tɕ͈', 'tɕː', 'tʃː', 'dʒː', 'tsː', 'dzː', 'tsʰ',
  'tɕ', 'dʑ', 'tʂ', 'tʃ', 'dʒ', 'ts', 'dz', 'pf',
  'pʰ', 'tʰ', 'kʰ', 'p͈', 't͈', 'k͈', 's͈', 'ɕ͈',
  'p̚', 't̚', 'k̚',
  'pː', 'bː', 'tː', 'dː', 'kː', 'ɡː', 'sː', 'zː', 'ɕː', 'fː', 'vː', 'lː', 'mː', 'nː', 'rː',
  'kʲ', 'ɡʲ', 'pʲ', 'bʲ', 'mʲ', 'ɾʲ', 'nʲ',
  // Diphthongs & long/nasalized vowels
  'aɪ', 'eɪ', 'ɔɪ', 'aʊ', 'oʊ', 'əʊ', 'ɪə', 'eə', 'ʊə', 'ɔʏ', 'ɔø', 'ɯi', 'iə', 'uə', 'ɯə',
  'ɑ̃', 'ɛ̃', 'ɔ̃', 'œ̃',
  'iː', 'eː', 'ɛː', 'yː', 'øː', 'œː', 'aː', 'ɜː', 'ɯː', 'ɑː', 'ɤː', 'uː', 'oː', 'ɔː',
  // Single vowels
  'i', 'ɪ', 'e', 'ɛ', 'æ', 'y', 'ʏ', 'ø', 'œ', 'a', 'ɐ', 'ə', 'ɚ', 'ɜ', 'ᵻ',
  'ɯ', 'ʌ', 'ɑ', 'ɤ', 'u', 'ʊ', 'o', 'ɔ', 'ɒ',
  // Single consonants
  'p', 'b', 't', 'd', 'k', 'ɡ', 'ʔ',
  'f', 'v', 'ɸ', 'β', 'θ', 'ð',
  's', 'z', 'ʃ', 'ʒ', 'ɕ', 'ʑ', 'ʂ', 'ʐ', 'ç', 'x', 'ɣ', 'χ', 'ʁ', 'h', 'ɦ',
  'm', 'n', 'ɲ', 'ŋ', 'ɴ',
  'l', 'ɫ', 'ʎ', 'r', 'ɾ', 'ɹ', 'ɻ', 'ʀ', 'j', 'w', 'ɥ', 'ʍ',
].sort((a, b) => b.length - a.length);

const VALID_ONSET_C1 = new Set([
  'p', 'b', 't', 'd', 'k', 'ɡ', 'f', 'v', 'θ', 's', 'z', 'ʃ',
  'pʰ', 'tʰ', 'kʰ', 'm', 'n', 'h', 'l',
]);
const VALID_ONSET_LIQUID_GLIDE = new Set(['ɹ', 'ɾ', 'r', 'l', 'j', 'w', 'ɥ']);

function isValidTwoConsonantOnset(c1: string, c2: string): boolean {
  if (c1 === 's' && ['p', 't', 'k', 'm', 'n', 'f', 'w', 'l'].includes(c2)) {
    return true;
  }
  return VALID_ONSET_C1.has(c1) && VALID_ONSET_LIQUID_GLIDE.has(c2) && c1 !== c2;
}

const VOICE_TAG_RE = /\([a-zA-Z0-9_-]{1,12}\)/g;
const TIE_BARS_RE = /[\u0361\u035C]/g;

function normalizeRawChunk(raw: string): string {
  return raw
    .replace(VOICE_TAG_RE, '')
    .replace(TIE_BARS_RE, '')
    .replace(/[˥˦˧˨˩0-9]/g, '')
    .replace(/g/g, 'ɡ')
    .replace(/:/g, 'ː')
    .replace(/e̞/g, 'e')
    .replace(/o̞/g, 'o')
    .replace(/ä/g, 'a')
    .replace(/r_ɾ/g, 'rː')
    .replace(/rɾ/g, 'rː')
    .replace(/l\u0329/g, 'əl')
    .replace(/n\u0329/g, 'ən')
    .replace(/m\u0329/g, 'əm')
    .replace(/ᵝ/g, '')
    .trim();
}

/**
 * Tokenizes an IPA string into phoneme tokens while retaining stress indicators.
 */
export function tokenizeIpaString(rawIpa: string): IpaPhoneToken[] {
  if (!rawIpa) return [];

  const collapsed = rawIpa
    .replace(VOICE_TAG_RE, '')
    .replace(/r_ɾ/g, 'rː')
    .replace(/rɾ/g, 'rː');

  const chunks = collapsed.split(/[_-]+/).filter(Boolean);
  const tokens: IpaPhoneToken[] = [];

  for (const chunk of chunks) {
    const clean = normalizeRawChunk(chunk);
    if (!clean) continue;

    let i = 0;
    let primary = false;
    let secondary = false;

    while (i < clean.length) {
      const ch = clean[i];
      if (ch === 'ˈ') {
        primary = true;
        i += 1;
        continue;
      }
      if (ch === 'ˌ') {
        secondary = true;
        i += 1;
        continue;
      }
      if (ch === '.' || ch === '|') {
        i += 1;
        continue;
      }

      let matched: string | null = null;
      for (const sym of IPA_INVENTORY_DESC) {
        if (clean.startsWith(sym, i)) {
          matched = sym;
          break;
        }
      }

      if (matched) {
        tokens.push({
          phone: matched,
          primaryStress: primary,
          secondaryStress: secondary,
        });
        primary = false;
        secondary = false;
        i += matched.length;
      } else {
        i += 1;
      }
    }
  }

  return tokens;
}

/**
 * Syllabifies an IPA string into structured CV/CVC syllables using maximal onset.
 */
export function syllabifyIpa(rawIpa: string): PhoneticSyllable[] {
  const tokens = tokenizeIpaString(rawIpa);
  if (tokens.length === 0) return [];

  const vowelIndices: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (IPA_VOWEL_SET.has(tokens[i].phone)) {
      vowelIndices.push(i);
    }
  }

  if (vowelIndices.length === 0) {
    return [
      {
        onset: tokens.map((t) => t.phone),
        nucleus: '',
        coda: [],
        primaryStress: tokens.some((t) => t.primaryStress),
        secondaryStress: tokens.some((t) => t.secondaryStress),
      },
    ];
  }

  const syllables: PhoneticSyllable[] = [];
  let cursor = 0;

  for (let vIdxPos = 0; vIdxPos < vowelIndices.length; vIdxPos++) {
    const vIdx = vowelIndices[vIdxPos];
    const onsetTokens = tokens.slice(cursor, vIdx);
    const vowelTok = tokens[vIdx];

    if (vIdxPos === vowelIndices.length - 1) {
      const codaTokens = tokens.slice(vIdx + 1);
      syllables.push({
        onset: onsetTokens.map((t) => t.phone),
        nucleus: vowelTok.phone,
        coda: codaTokens.map((t) => t.phone),
        primaryStress:
          vowelTok.primaryStress || onsetTokens.some((t) => t.primaryStress),
        secondaryStress:
          vowelTok.secondaryStress || onsetTokens.some((t) => t.secondaryStress),
      });
      break;
    }

    const nextVIdx = vowelIndices[vIdxPos + 1];
    const intervocalic = tokens.slice(vIdx + 1, nextVIdx);

    let geminateBase: string | null = null;
    let splitOffset = 0;
    if (intervocalic.length === 0) {
      splitOffset = 0;
    } else if (intervocalic.length === 1 && intervocalic[0].phone.endsWith('ː')) {
      geminateBase = intervocalic[0].phone.slice(0, -1);
      splitOffset = 1;
    } else if (intervocalic.length === 1) {
      splitOffset = 0;
    } else if (intervocalic.length === 2) {
      splitOffset = isValidTwoConsonantOnset(
        intervocalic[0].phone,
        intervocalic[1].phone
      )
        ? 0
        : 1;
    } else {
      const cPrev = intervocalic[intervocalic.length - 2].phone;
      const cLast = intervocalic[intervocalic.length - 1].phone;
      splitOffset = isValidTwoConsonantOnset(cPrev, cLast)
        ? intervocalic.length - 2
        : intervocalic.length - 1;
    }

    const codaPhones = geminateBase
      ? [
          geminateBase === 't' || geminateBase === 'tɕ' || geminateBase === 'ts'
            ? 't̚'
            : geminateBase === 'k'
              ? 'k̚'
              : geminateBase === 'p'
                ? 'p̚'
                : geminateBase,
        ]
      : intervocalic.slice(0, splitOffset).map((t) => t.phone);

    syllables.push({
      onset: onsetTokens.map((t) => t.phone),
      nucleus: vowelTok.phone,
      coda: codaPhones,
      primaryStress:
        vowelTok.primaryStress || onsetTokens.some((t) => t.primaryStress),
      secondaryStress:
        vowelTok.secondaryStress || onsetTokens.some((t) => t.secondaryStress),
    });

    if (geminateBase) {
      // Carry the second half of a geminate consonant into the next syllable's onset
      tokens[vIdx + 1] = {
        ...tokens[vIdx + 1],
        phone: geminateBase,
      };
      cursor = vIdx + 1;
    } else {
      cursor = vIdx + 1 + splitOffset;
    }
  }

  return syllables;
}
