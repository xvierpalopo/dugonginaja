import type { ReadingStyle } from '../types';

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'á', 'à', 'â', 'ã', 'é', 'ê', 'í', 'ó', 'ô', 'õ', 'ú']);
const FRONT_VOWELS = new Set(['e', 'i', 'é', 'ê', 'í']);
const ACCENTED_VOWELS = new Set(['á', 'à', 'â', 'ã', 'é', 'ê', 'í', 'ó', 'ô', 'õ', 'ú']);

function isVowel(ch: string | undefined): boolean {
  return ch !== undefined && VOWELS.has(ch);
}

function stripAccent(ch: string): string {
  switch (ch) {
    case 'á':
    case 'à':
    case 'â':
    case 'ã':
      return 'a';
    case 'é':
    case 'ê':
      return 'e';
    case 'í':
      return 'i';
    case 'ó':
    case 'ô':
    case 'õ':
      return 'o';
    case 'ú':
      return 'u';
    default:
      return ch;
  }
}

/**
 * Converts a Portuguese word into natural Indonesian reading based on standard
 * Brazilian Portuguese phonology:
 * - Nasal diphthongs (`ão -> aung`, `ões -> oings`, `ãe -> aing`, `ã -> ang`)
 * - Final nasal codas (`-em -> eng`, `-um -> ung`, `-om -> ong`, `-am -> aung`/`ang`)
 * - Digraphs (`nh -> ny`, `lh -> ly`, `ch -> sy`, `rr -> r`, `ss -> s`, `qu/gu`)
 * - Coda `l` vocalization (`l -> w` before consonant or word-finally: `sol -> sow`, `desculpe -> deskuwpi`)
 * - Palatalization of `t`/`d` before `i` or unstressed final `-e` (`t -> c`, `d -> j`: `saudade -> saudaji`, `noite -> noici`)
 * - Unstressed final vowel raising (`-o/-os -> -u/-us`, `-e -> -i`)
 * - Intervocalic `s -> z`, word-final `z -> s`, `ç -> s`
 */
export function portugueseWordToEasyLyrics(
  rawWord: string,
  _readingStyle: ReadingStyle = 'santai'
): string {
  if (!/\p{L}/u.test(rawWord)) return rawWord;

  const isCap = /^\p{Lu}/u.test(rawWord);
  const w = rawWord.toLowerCase().normalize('NFC');

  // Monosyllabic function words with known reduced/nasal realizations
  const FUNCTION_WORDS: Record<string, string> = {
    o: 'u',
    os: 'us',
    a: 'a',
    as: 'as',
    e: 'i',
    é: 'e',
    de: 'ji',
    do: 'du',
    dos: 'dus',
    da: 'da',
    no: 'nu',
    nos: 'nus',
    pelo: 'pelu',
    pelos: 'pelus',
    ao: 'au',
    aos: 'aus',
    em: 'eng',
    um: 'ung',
    uma: 'uma',
    num: 'nung',
    numa: 'numa',
    com: 'kong',
    sem: 'seng',
    bem: 'beng',
    que: 'ki',
    quem: 'keng',
    não: 'naung',
    sim: 'sing',
    muito: 'muintu',
    muita: 'muinta',
    você: 'vose',
    vocês: 'voses',
  };

  if (FUNCTION_WORDS[w]) {
    const val = FUNCTION_WORDS[w];
    return isCap ? val[0].toUpperCase() + val.slice(1) : val;
  }

  let out = '';
  let i = 0;
  const n = w.length;

  while (i < n) {
    const ch = w[i];
    const next = w[i + 1];
    const next2 = w[i + 2];
    const prev = i > 0 ? w[i - 1] : '';
    const atEnd = i === n - 1;

    // Nasal diphthongs
    if (w.startsWith('ões', i)) {
      out += 'oings';
      i += 3;
      continue;
    }
    if (w.startsWith('ão', i)) {
      out += 'aung';
      i += 2;
      continue;
    }
    if (w.startsWith('ãe', i)) {
      out += 'aing';
      i += 2;
      continue;
    }
    if (w.startsWith('õe', i)) {
      out += 'oing';
      i += 2;
      continue;
    }
    if (ch === 'ã') {
      out += 'ang';
      i += 1;
      continue;
    }
    if (ch === 'õ') {
      out += 'ong';
      i += 1;
      continue;
    }

    // Consonant digraphs
    if (w.startsWith('nh', i)) {
      out += 'ny';
      i += 2;
      continue;
    }
    if (w.startsWith('lh', i)) {
      out += 'ly';
      i += 2;
      continue;
    }
    if (w.startsWith('ch', i)) {
      out += 'sy';
      i += 2;
      continue;
    }
    if (w.startsWith('rr', i)) {
      out += 'r';
      i += 2;
      continue;
    }
    if (w.startsWith('ss', i)) {
      out += 's';
      i += 2;
      continue;
    }
    if (w.startsWith('sc', i) && FRONT_VOWELS.has(next2 ?? '')) {
      out += 's';
      i += 2;
      continue;
    }
    if (w.startsWith('qu', i)) {
      if (FRONT_VOWELS.has(next2 ?? '')) {
        out += 'k';
        i += 2;
      } else {
        out += 'ku';
        i += 2;
      }
      continue;
    }
    if (w.startsWith('gu', i)) {
      if (FRONT_VOWELS.has(next2 ?? '')) {
        out += 'g';
        i += 2;
      } else {
        out += 'gw';
        i += 2;
      }
      continue;
    }

    // Final nasal endings (-em/-ém, -ens, -im/-ím, -om/-óm, -um/-úm) and unstressed verbal -am -> -aung
    const chPlain = stripAccent(ch);
    if (i === n - 2 && next === 'm' && (chPlain === 'e' || chPlain === 'i' || chPlain === 'o' || chPlain === 'u')) {
      out += `${chPlain}ng`;
      i += 2;
      continue;
    }
    if (i === n - 2 && ch === 'a' && next === 'm' && n >= 4) {
      out += 'aung';
      i += 2;
      continue;
    }
    if (i === n - 3 && next === 'n' && next2 === 's' && (chPlain === 'e' || chPlain === 'i' || chPlain === 'o' || chPlain === 'u')) {
      out += `${chPlain}ngs`;
      i += 3;
      continue;
    }

    // Silent `h` at start of word
    if (ch === 'h' && i === 0) {
      i += 1;
      continue;
    }

    // `ç` -> `s`
    if (ch === 'ç') {
      out += 's';
      i += 1;
      continue;
    }

    // `c` before e/i -> `s`, else `k`
    if (ch === 'c') {
      out += FRONT_VOWELS.has(next ?? '') ? 's' : 'k';
      i += 1;
      continue;
    }

    // `g` before e/i -> `z`, else `g`
    if (ch === 'g') {
      out += FRONT_VOWELS.has(next ?? '') ? 'z' : 'g';
      i += 1;
      continue;
    }

    // `j` -> `z` (or `j`; standard Portuguese /ʒ/)
    if (ch === 'j') {
      out += 'z';
      i += 1;
      continue;
    }

    // `s` intervocalic -> `z`, else `s`
    if (ch === 's') {
      const intervocalic = isVowel(prev) && isVowel(next);
      out += intervocalic ? 'z' : 's';
      i += 1;
      continue;
    }

    // `z` word-final -> `s`, else `z`
    if (ch === 'z') {
      out += atEnd ? 's' : 'z';
      i += 1;
      continue;
    }

    // `x`: after `i`/diphthong or initial -> `sy`; in `ex` + vowel -> `ez`
    if (ch === 'x') {
      if (i === 1 && prev === 'e' && isVowel(next)) {
        out += 'z';
      } else {
        out += 'sy';
      }
      i += 1;
      continue;
    }

    // Coda `l` vocalization in Brazilian Portuguese (`sol -> sow`, `brasil -> braziw`, `desculpe -> deskuwpi`)
    if (ch === 'l') {
      const inCoda = atEnd || !isVowel(next);
      out += inCoda ? 'w' : 'l';
      i += 1;
      continue;
    }

    // Brazilian Portuguese palatalization of `t` -> `c` and `d` -> `j` before `i` or unstressed final `-e`
    if (ch === 't' || ch === 'd') {
      const beforeI = next === 'i' || next === 'í';
      const beforeFinalUnstressedE =
        next === 'e' &&
        (i + 1 === n - 1 || (i + 2 === n - 1 && next2 === 's')) &&
        n >= 3;
      if (beforeI || beforeFinalUnstressedE) {
        out += ch === 't' ? 'c' : 'j';
        i += 1;
        continue;
      }
      out += ch;
      i += 1;
      continue;
    }

    // Unstressed final vowel raising: `-o` / `-os` -> `u` / `us`, `-e` -> `i`
    if (ch === 'o' && !ACCENTED_VOWELS.has(ch)) {
      const isFinalO = atEnd || (i === n - 2 && next === 's');
      if (isFinalO && n >= 3) {
        out += 'u';
        i += 1;
        continue;
      }
    }
    if (ch === 'e' && !ACCENTED_VOWELS.has(ch)) {
      const isFinalE = atEnd || (i === n - 2 && next === 's');
      if (isFinalE && n >= 3 && !isVowel(prev)) {
        out += 'i';
        i += 1;
        continue;
      }
    }

    // Default vowel/consonant mapping (strip remaining Portuguese diacritics cleanly)
    out += stripAccent(ch);
    i += 1;
  }

  if (isCap && out.length > 0) {
    out = out[0].toUpperCase() + out.slice(1);
  }
  return out || rawWord;
}

export function portugueseWordToIpa(rawWord: string): string {
  const easy = portugueseWordToEasyLyrics(rawWord, 'rapi').toLowerCase();
  return easy
    .replace(/ny/g, 'ɲ')
    .replace(/ly/g, 'ʎ')
    .replace(/sy/g, 'ʃ')
    .replace(/ng/g, 'ŋ')
    .split('')
    .join('_');
}
