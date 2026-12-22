import type { ReadingStyle } from '../types';

// Combining Vietnamese tone marks ONLY (acute, grave, hook above, tilde, dot below).
// Letter-shaping diacritics (circumflex, breve, horn) are preserved!
const VIET_TONE_COMBINING_RE = /[\u0300\u0301\u0303\u0309\u0323]/g;

/**
 * Strips only the 5 Vietnamese tone marks while preserving vowel quality letters
 * (`ă`, `â`, `ê`, `ô`, `ơ`, `ư`) and `đ`.
 */
export function stripVietnameseTones(text: string): string {
  return text.normalize('NFD').replace(VIET_TONE_COMBINING_RE, '').normalize('NFC');
}

const VIET_ONSETS: Array<[string, string]> = [
  ['ngh', 'ng'],
  ['ng', 'ng'],
  ['nh', 'ny'],
  ['kh', 'kh'],
  ['ph', 'f'],
  ['th', 't'],
  ['tr', 'c'],
  ['ch', 'c'],
  ['gh', 'g'],
  ['qu', 'kw'],
  ['gi', 'z'],
  ['đ', 'd'],
  ['d', 'z'],
  ['r', 'z'],
  ['x', 's'],
  ['s', 's'],
  ['c', 'k'],
  ['k', 'k'],
  ['g', 'g'],
  ['b', 'b'],
  ['h', 'h'],
  ['l', 'l'],
  ['m', 'm'],
  ['n', 'n'],
  ['p', 'p'],
  ['t', 't'],
  ['v', 'v'],
];

const VIET_CODAS: Array<[string, string]> = [
  ['ng', 'ng'],
  ['nh', 'ng'],
  ['ch', 'k'],
  ['c', 'k'],
  ['m', 'm'],
  ['n', 'n'],
  ['p', 'p'],
  ['t', 't'],
];

/**
 * Maps a tone-stripped Vietnamese vowel nucleus (+ optional semivowel glide) to
 * clean Indonesian casual spelling following standard Northern Vietnamese phonology.
 */
function mapVietnameseNucleus(nuc: string, hasCoda: boolean, onsetMapped: string): string {
  // Handle `gi` + `e`/`a`/`o` where `i` is part of onset `gi`, vs `gì` where `i` is the nucleus
  if (!nuc) return onsetMapped === 'z' ? 'i' : '';

  const exact: Record<string, string> = {
    // Triphthongs & complex glides
    ươi: 'eui',
    ươu: 'eu',
    iêu: 'ieu',
    yêu: 'yeu',
    uôi: 'uoi',
    oai: 'wai',
    oay: 'wai',
    oeo: 'weo',
    uyê: 'wie',
    uya: 'wia',
    uyu: 'wiu',
    // Diphthongs & medial glides
    ươ: 'eu',
    ưa: 'eu',
    iê: 'ie',
    yê: 'ye',
    ia: 'ia',
    ya: 'ia',
    uô: 'uo',
    ua: 'ua',
    oa: 'wa',
    oe: 'we',
    uâ: 'we',
    uê: 'we',
    uơ: 'we',
    uy: 'wi',
    ai: 'ai',
    ay: 'ai',
    ao: 'au',
    au: 'au',
    âu: 'eu',
    ây: 'ei',
    eo: 'eu',
    êu: 'eu',
    iu: 'iu',
    oi: 'oi',
    ôi: 'oi',
    ơi: 'ei',
    ui: 'ui',
    ưi: 'eui',
    ưu: 'iu',
    // Monophthongs
    a: 'a',
    ă: 'a',
    â: 'e',
    e: 'e',
    ê: 'e',
    i: 'i',
    y: 'i',
    o: 'o',
    ô: 'o',
    ơ: 'e',
    u: 'u',
    ư: 'eu',
  };

  if (exact[nuc]) {
    let mapped = exact[nuc];
    // Prevent doubled `ww` after `kw` (`qu`)
    if (onsetMapped.endsWith('w') && mapped.startsWith('w')) {
      mapped = mapped.slice(1);
    }
    // `yêu` with no onset -> `yeu`, after consonant -> `ieu`
    if (nuc === 'yêu' && onsetMapped) {
      mapped = 'ieu';
    }
    // In `xuan` (`xuân`) -> `swan` / `swen`
    if (nuc === 'uâ' && !hasCoda) {
      mapped = 'wa';
    }
    return mapped;
  }

  // Fallback character-by-character vowel normalization
  return nuc
    .replace(/ă/g, 'a')
    .replace(/â/g, 'e')
    .replace(/ê/g, 'e')
    .replace(/ô/g, 'o')
    .replace(/ơ/g, 'e')
    .replace(/ư/g, 'eu')
    .replace(/y/g, 'i');
}

/**
 * Converts a Vietnamese syllable/word into clean Indonesian reading based on
 * Northern Vietnamese phonology (tone stripping, onset/nucleus/coda decomposition).
 */
export function vietnameseWordToEasyLyrics(
  rawWord: string,
  _readingStyle: ReadingStyle = 'santai'
): string {
  if (!/\p{L}/u.test(rawWord)) return rawWord;

  const isCap = /^\p{Lu}/u.test(rawWord);
  const base = stripVietnameseTones(rawWord).toLowerCase();

  let rest = base;
  let onset = '';

  // Special case: `gì` -> base `gi` (vowel `i` is the nucleus, not empty)
  if (rest === 'gi' || /^gi[mnpctk]/.test(rest) || /^ginh$/.test(rest)) {
    onset = 'z';
    rest = rest.slice(1); // keep 'i' as nucleus
  } else {
    for (const [prefix, mapped] of VIET_ONSETS) {
      if (rest.startsWith(prefix)) {
        onset = mapped;
        rest = rest.slice(prefix.length);
        break;
      }
    }
  }

  // Extract coda from the right
  let coda = '';
  for (const [suffix, mapped] of VIET_CODAS) {
    if (rest.length > suffix.length && rest.endsWith(suffix)) {
      coda = mapped;
      rest = rest.slice(0, -suffix.length);
      break;
    }
  }

  const nucleus = mapVietnameseNucleus(rest, Boolean(coda), onset);
  let out = `${onset}${nucleus}${coda}`;

  if (isCap && out.length > 0) {
    out = out[0].toUpperCase() + out.slice(1);
  }
  return out || rawWord;
}

export function vietnameseWordToIpa(rawWord: string): string {
  const easy = vietnameseWordToEasyLyrics(rawWord, 'rapi').toLowerCase();
  return easy
    .replace(/ny/g, 'ɲ')
    .replace(/ng/g, 'ŋ')
    .replace(/kh/g, 'x')
    .replace(/c/g, 'tɕ')
    .split('')
    .join('_');
}
