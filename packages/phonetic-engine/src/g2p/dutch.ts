import type { ReadingStyle } from '../types';

const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'y', 'ä', 'ë', 'ï', 'ö', 'ü', 'é', 'è']);
const CONSONANTS = new Set('bcdfghjklmnpqrstvwxz'.split(''));

function isVowel(ch: string | undefined): boolean {
  return ch !== undefined && VOWELS.has(ch);
}

function isConsonant(ch: string | undefined): boolean {
  return ch !== undefined && CONSONANTS.has(ch);
}

/**
 * Converts a Dutch word into natural Indonesian reading based on standard ABN Dutch phonology:
 * - Vowel digraphs: `oe -> u`, `ie -> i`, `ij`/`ei -> ei`, `ou`/`au -> au`, `eu -> eu`, `ui -> oi`,
 *   `aa -> a`, `ee -> e`, `oo -> o`, `uu -> yu`, closed short `u -> eu` (`kun -> keun`, `geluk -> kheleuk`)
 * - Consonant digraphs & fricatives: `sch -> skh` (final `-isch -> is`), `ch`/`g -> kh`, `j -> y`,
 *   `sj -> sy`, `tj -> c`, `nk -> ngk`, `v -> f`, `-tion -> syon`, `-tie -> si`
 * - Word-final obstruent devoicing (`d -> t`, `b -> p`, `v -> f`, `z -> s`)
 * - Degemination of doubled orthographic consonants (`sterren -> steren`, `koffie -> kofi`)
 */
export function dutchWordToEasyLyrics(
  rawWord: string,
  _readingStyle: ReadingStyle = 'santai'
): string {
  if (!/\p{L}/u.test(rawWord)) return rawWord;

  const isCap = /^\p{Lu}/u.test(rawWord);
  const w = rawWord
    .toLowerCase()
    .normalize('NFC')
    .replace(/[ëéè]/g, 'e')
    .replace(/[ïí]/g, 'i')
    .replace(/[öó]/g, 'o')
    .replace(/[äá]/g, 'a')
    .replace(/[üú]/g, 'u');

  if (w === 'een') return isCap ? 'En' : 'en';
  if (w === 'sorry') return isCap ? 'Sori' : 'sori';

  let out = '';
  let i = 0;
  const n = w.length;

  while (i < n) {
    const ch = w[i];
    const next = w[i + 1];
    const atEnd = i === n - 1;

    // Loan & derivational suffixes (-tion, -isch, -lijk/-lijke, -tje/-tjes, -eeuw/-ieuw, -ooi/-aai/-oei)
    if (w.startsWith('tion', i) && i + 4 === n) {
      out += 'syon';
      i += 4;
      continue;
    }
    if (w.startsWith('isch', i) && (i + 4 === n || w[i + 4] === 'e')) {
      out += 'is';
      i += 4;
      continue;
    }
    // Unstressed Dutch suffix `-lijk` / `-lijke` reads as `/lək/` (`-lek` / `-leke`), never `-leik`
    if (
      i >= 2 &&
      w.startsWith('lijk', i) &&
      (i + 4 === n || (i + 5 === n && (w[i + 4] === 'e' || w[i + 4] === 's')) || (i + 6 === n && w.slice(i + 4) === 'en'))
    ) {
      out += 'lek';
      i += 4;
      continue;
    }
    if (w.startsWith('eeuw', i)) {
      out += 'ew';
      i += 4;
      continue;
    }
    if (w.startsWith('ieuw', i)) {
      out += 'iw';
      i += 4;
      continue;
    }
    // Vowel+glide triggers before inflectional `-e`/`-en` (mooie -> moie, groeien -> khruien, draaien -> draien)
    if (w.startsWith('ooi', i)) {
      out += 'oi';
      i += 3;
      continue;
    }
    if (w.startsWith('aai', i)) {
      out += 'ai';
      i += 3;
      continue;
    }
    if (w.startsWith('oei', i)) {
      out += 'ui';
      i += 3;
      continue;
    }
    // Diminutive `-tje` / `-tjes`: keep palatal glide (`beetje -> becye`, `zachtjes -> zakhtyes`)
    if (w.startsWith('tje', i) && (i + 3 === n || (i + 4 === n && w[i + 3] === 's'))) {
      const afterFricative = out.endsWith('kh') || out.endsWith('f') || out.endsWith('s');
      out += afterFricative ? 'tye' : 'cye';
      i += 3;
      continue;
    }
    // Word-final 3rd-person singular verb `-dt` simplifies to single voiceless `t` (`bloedt -> blut`, `wordt -> wort`)
    if (i === n - 2 && ch === 'd' && next === 't') {
      out += 't';
      i += 2;
      continue;
    }

    // Consonant trigraphs & digraphs
    if (w.startsWith('sch', i)) {
      // Final `-sch` in older spellings is `s`, initial/medial `sch` is `skh`
      out += i + 3 === n ? 's' : 'skh';
      i += 3;
      continue;
    }
    if (w.startsWith('ch', i)) {
      out += 'kh';
      i += 2;
      continue;
    }
    if (w.startsWith('sj', i)) {
      out += 'sy';
      i += 2;
      continue;
    }
    if (w.startsWith('tj', i)) {
      out += 'c';
      i += 2;
      continue;
    }
    if (w.startsWith('ng', i)) {
      out += 'ng';
      i += 2;
      continue;
    }
    if (w.startsWith('nk', i)) {
      out += 'ngk';
      i += 2;
      continue;
    }
    if (w.startsWith('qu', i)) {
      out += 'kw';
      i += 2;
      continue;
    }

    // Vowel digraphs (Dutch phonology)
    if (w.startsWith('oe', i)) {
      out += 'u';
      i += 2;
      continue;
    }
    if (w.startsWith('ie', i)) {
      out += 'i';
      i += 2;
      continue;
    }
    if (w.startsWith('ij', i) || w.startsWith('ei', i)) {
      out += 'ei';
      i += 2;
      continue;
    }
    if (w.startsWith('ou', i) || w.startsWith('au', i)) {
      out += 'au';
      i += 2;
      continue;
    }
    if (w.startsWith('eu', i)) {
      out += 'eu';
      i += 2;
      continue;
    }
    if (w.startsWith('ui', i)) {
      out += 'oi';
      i += 2;
      continue;
    }
    if (w.startsWith('aa', i)) {
      out += 'a';
      i += 2;
      continue;
    }
    if (w.startsWith('ee', i)) {
      out += 'e';
      i += 2;
      continue;
    }
    if (w.startsWith('oo', i)) {
      out += 'o';
      i += 2;
      continue;
    }
    if (w.startsWith('uu', i)) {
      out += 'yu';
      i += 2;
      continue;
    }

    // Single `u`: in a closed syllable (followed by final C or CC, e.g. `kun`, `geluk`, `kus`) -> `eu`;
    // in open syllable before `w` or single C+V (e.g. `schaduw`, `muziek`) -> `u` / `yu`
    if (ch === 'u') {
      const nextIsC = isConsonant(next);
      const afterNext = w[i + 2];
      const closedSyllable =
        nextIsC && next !== 'w' && (i + 1 === n - 1 || isConsonant(afterNext));
      if (closedSyllable) {
        out += 'eu';
      } else if (next === 'w') {
        out += 'u';
      } else if (i > 0 && isConsonant(w[i - 1]) && nextIsC && isVowel(afterNext)) {
        out += 'yu';
      } else {
        out += 'u';
      }
      i += 1;
      continue;
    }

    // Velar/uvular fricative `g` -> `kh`
    if (ch === 'g') {
      out += 'kh';
      i += 1;
      continue;
    }

    // Palatal glide `j` -> `y`
    if (ch === 'j') {
      out += 'y';
      i += 1;
      continue;
    }

    // Soft/devoiced Dutch `v` -> `f` (initial, final, or compound-initial like `hoeveel`, `gevoel`)
    if (ch === 'v') {
      out += 'f';
      i += 1;
      continue;
    }

    // `c` before e/i -> `s`, else `k`
    if (ch === 'c') {
      out += next === 'e' || next === 'i' || next === 'y' ? 's' : 'k';
      i += 1;
      continue;
    }

    // Word-final obstruent devoicing (`d -> t`, `b -> p`, `z -> s`)
    if (atEnd) {
      if (ch === 'd') {
        out += 't';
        i += 1;
        continue;
      }
      if (ch === 'b') {
        out += 'p';
        i += 1;
        continue;
      }
      if (ch === 'z') {
        out += 's';
        i += 1;
        continue;
      }
    }

    // Degeminate doubled orthographic consonants (Dutch doubles consonants solely to mark short preceding vowel)
    if (isConsonant(ch) && next === ch) {
      out += ch;
      i += 2;
      continue;
    }

    out += ch;
    i += 1;
  }

  if (isCap && out.length > 0) {
    out = out[0].toUpperCase() + out.slice(1);
  }
  return out || rawWord;
}

export function dutchWordToIpa(rawWord: string): string {
  const easy = dutchWordToEasyLyrics(rawWord, 'rapi').toLowerCase();
  return easy
    .replace(/kh/g, 'x')
    .replace(/sy/g, 'ʃ')
    .replace(/ng/g, 'ŋ')
    .replace(/y/g, 'j')
    .split('')
    .join('_');
}
