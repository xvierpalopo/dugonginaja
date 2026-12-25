/**
 * Client-side Korean Hangul -> IPA phonemizer implementing Unicode Jamo decomposition
 * and standard Korean phonological assimilation rules (liaison, coda neutralization,
 * aspiration, palatalization, nasalization, liquidization, tensification, and voicing).
 */

export const HANGUL_BASE = 0xac00;
const HANGUL_END = 0xd7a3;

export const HANGUL_INITIALS = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ',
  'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];

export const HANGUL_MEDIALS = [
  'ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ',
  'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ',
];

export const HANGUL_FINALS = [
  '', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ',
  'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ',
  'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];

const INITIALS = HANGUL_INITIALS;
const MEDIALS = HANGUL_MEDIALS;
const FINALS = HANGUL_FINALS;

const MEDIAL_IPA: Record<string, string[]> = {
  'ㅏ': ['a'],
  'ㅐ': ['ɛ'],
  'ㅑ': ['j', 'a'],
  'ㅒ': ['j', 'ɛ'],
  'ㅓ': ['ʌ'],
  'ㅔ': ['e'],
  'ㅕ': ['j', 'ʌ'],
  'ㅖ': ['j', 'e'],
  'ㅗ': ['o'],
  'ㅘ': ['w', 'a'],
  'ㅙ': ['w', 'ɛ'],
  'ㅚ': ['w', 'e'],
  'ㅛ': ['j', 'o'],
  'ㅜ': ['u'],
  'ㅝ': ['w', 'ʌ'],
  'ㅞ': ['w', 'e'],
  'ㅟ': ['w', 'i'],
  'ㅠ': ['j', 'u'],
  'ㅡ': ['ɯ'],
  'ㅢ': ['ɯi'],
  'ㅣ': ['i'],
};

const DOUBLE_FINAL_SPLIT: Record<string, [string, string]> = {
  'ㄳ': ['ㄱ', 'ㅅ'],
  'ㄵ': ['ㄴ', 'ㅈ'],
  'ㄶ': ['ㄴ', 'ㅎ'],
  'ㄺ': ['ㄹ', 'ㄱ'],
  'ㄻ': ['ㄹ', 'ㅁ'],
  'ㄼ': ['ㄹ', 'ㅂ'],
  'ㄽ': ['ㄹ', 'ㅅ'],
  'ㄾ': ['ㄹ', 'ㅌ'],
  'ㄿ': ['ㄹ', 'ㅍ'],
  'ㅀ': ['ㄹ', 'ㅎ'],
  'ㅄ': ['ㅂ', 'ㅅ'],
};

const DOUBLE_FINAL_NEUTRAL: Record<string, string> = {
  'ㄳ': 'ㄱ',
  'ㄵ': 'ㄴ',
  'ㄶ': 'ㄴ',
  'ㄺ': 'ㄱ',
  'ㄻ': 'ㅁ',
  'ㄼ': 'ㄹ',
  'ㄽ': 'ㄹ',
  'ㄾ': 'ㄹ',
  'ㄿ': 'ㅂ',
  'ㅀ': 'ㄹ',
  'ㅄ': 'ㅂ',
};

const NEUTRALIZE_CODA: Record<string, string> = {
  'ㄱ': 'ㄱ', 'ㄲ': 'ㄱ', 'ㅋ': 'ㄱ',
  'ㄴ': 'ㄴ',
  'ㄷ': 'ㄷ', 'ㅅ': 'ㄷ', 'ㅆ': 'ㄷ', 'ㅈ': 'ㄷ', 'ㅊ': 'ㄷ', 'ㅌ': 'ㄷ', 'ㅎ': 'ㄷ',
  'ㄹ': 'ㄹ',
  'ㅁ': 'ㅁ',
  'ㅂ': 'ㅂ', 'ㅍ': 'ㅂ',
  'ㅇ': 'ㅇ',
};

const TENSIFY: Record<string, string> = {
  'ㄱ': 'ㄲ',
  'ㄷ': 'ㄸ',
  'ㅂ': 'ㅃ',
  'ㅅ': 'ㅆ',
  'ㅈ': 'ㅉ',
};

const ASPIRATE: Record<string, string> = {
  'ㄱ': 'ㅋ',
  'ㄷ': 'ㅌ',
  'ㅂ': 'ㅍ',
  'ㅈ': 'ㅊ',
};

export interface JamoSyllable {
  ini: string;
  med: string;
  fin: string;
}

export function hasHangul(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= HANGUL_BASE && code <= HANGUL_END) return true;
  }
  return false;
}

function isPalatalVowel(med: string): boolean {
  return med === 'ㅣ' || med === 'ㅑ' || med === 'ㅕ' || med === 'ㅛ' || med === 'ㅠ' || med === 'ㅖ' || med === 'ㅒ';
}

function isYGlideVowel(med: string): boolean {
  return med === 'ㅑ' || med === 'ㅕ' || med === 'ㅛ' || med === 'ㅠ' || med === 'ㅖ' || med === 'ㅒ';
}

export function decomposeWord(word: string): JamoSyllable[] {
  const sylls: JamoSyllable[] = [];
  for (let i = 0; i < word.length; i++) {
    const code = word.charCodeAt(i);
    if (code >= HANGUL_BASE && code <= HANGUL_END) {
      const offset = code - HANGUL_BASE;
      const iniIdx = Math.floor(offset / (21 * 28));
      const medIdx = Math.floor((offset % (21 * 28)) / 28);
      const finIdx = offset % 28;
      sylls.push({
        ini: INITIALS[iniIdx],
        med: MEDIALS[medIdx],
        fin: FINALS[finIdx],
      });
    }
  }
  return sylls;
}

export function applyPhonologicalRules(sylls: JamoSyllable[], applyTensification = true): void {
  for (let i = 0; i < sylls.length - 1; i++) {
    const cur = sylls[i];
    const nxt = sylls[i + 1];

    if (!cur.fin) continue;

    // 1. ㅎ-deletion & aspiration across boundary
    if (cur.fin === 'ㅎ' || cur.fin === 'ㄶ' || cur.fin === 'ㅀ') {
      const rem = cur.fin === 'ㅎ' ? '' : cur.fin === 'ㄶ' ? 'ㄴ' : 'ㄹ';
      if (nxt.ini === 'ㅇ') {
        cur.fin = rem;
        if (rem && nxt.ini === 'ㅇ') {
          nxt.ini = rem;
          cur.fin = '';
        }
        continue;
      }
      if (ASPIRATE[nxt.ini]) {
        cur.fin = rem;
        nxt.ini = ASPIRATE[nxt.ini];
        continue;
      }
      if (nxt.ini === 'ㅅ') {
        cur.fin = rem;
        nxt.ini = 'ㅆ';
        continue;
      }
    }

    if (nxt.ini === 'ㅎ') {
      const neutralFin = DOUBLE_FINAL_NEUTRAL[cur.fin] ?? NEUTRALIZE_CODA[cur.fin] ?? cur.fin;
      if (ASPIRATE[neutralFin]) {
        nxt.ini = ASPIRATE[neutralFin];
        cur.fin = '';
        continue;
      }
    }

    // 1b. ㄺ + ㄱ -> ㄹ + ㄲ (e.g. 맑고 -> 말꼬)
    if (cur.fin === 'ㄺ' && nxt.ini === 'ㄱ') {
      cur.fin = 'ㄹ';
      nxt.ini = 'ㄲ';
      continue;
    }

    // 2. Palatalization (ㄷ/ㅌ + 이/여 -> ㅈ/ㅊ)
    if ((cur.fin === 'ㄷ' || cur.fin === 'ㅌ') && nxt.ini === 'ㅇ' && isPalatalVowel(nxt.med)) {
      nxt.ini = cur.fin === 'ㄷ' ? 'ㅈ' : 'ㅊ';
      cur.fin = '';
      continue;
    }

    // 3. Liaison / resyllabification before vowel (ㅇ) — coda ㅇ NEVER moves to next syllable
    if (nxt.ini === 'ㅇ' && cur.fin !== 'ㅇ') {
      if (DOUBLE_FINAL_SPLIT[cur.fin]) {
        const [keep, move] = DOUBLE_FINAL_SPLIT[cur.fin];
        cur.fin = keep;
        nxt.ini = move === 'ㅅ' ? 'ㅆ' : move;
      } else {
        nxt.ini = cur.fin;
        cur.fin = '';
      }
      continue;
    }

    // 4. Neutralize double/complex codas before consonants
    if (DOUBLE_FINAL_NEUTRAL[cur.fin]) {
      cur.fin = DOUBLE_FINAL_NEUTRAL[cur.fin];
    }
    if (NEUTRALIZE_CODA[cur.fin]) {
      cur.fin = NEUTRALIZE_CODA[cur.fin];
    }

    // 5. Liquidization (ㄴ+ㄹ / ㄹ+ㄴ -> ㄹ+ㄹ)
    if (cur.fin === 'ㄴ' && nxt.ini === 'ㄹ') {
      cur.fin = 'ㄹ';
      continue;
    }
    if (cur.fin === 'ㄹ' && nxt.ini === 'ㄴ') {
      nxt.ini = 'ㄹ';
      continue;
    }

    // 6. Obstruent nasalization before ㄴ/ㅁ, and ㄹ -> ㄴ after ㅁ/ㅇ/ㄱ/ㅂ
    if (nxt.ini === 'ㄴ' || nxt.ini === 'ㅁ') {
      if (cur.fin === 'ㄱ') cur.fin = 'ㅇ';
      else if (cur.fin === 'ㄷ') cur.fin = 'ㄴ';
      else if (cur.fin === 'ㅂ') cur.fin = 'ㅁ';
    } else if (nxt.ini === 'ㄹ') {
      if (cur.fin === 'ㅁ' || cur.fin === 'ㅇ') {
        nxt.ini = 'ㄴ';
      } else if (cur.fin === 'ㄱ') {
        cur.fin = 'ㅇ';
        nxt.ini = 'ㄴ';
      } else if (cur.fin === 'ㅂ') {
        cur.fin = 'ㅁ';
        nxt.ini = 'ㄴ';
      }
    }

    // 7. Post-obstruent tensification (ㄱ/ㄷ/ㅂ + obstruent)
    if (applyTensification && (cur.fin === 'ㄱ' || cur.fin === 'ㄷ' || cur.fin === 'ㅂ') && TENSIFY[nxt.ini]) {
      nxt.ini = TENSIFY[nxt.ini];
    }
  }

  // Final syllable coda neutralization
  if (sylls.length > 0) {
    const last = sylls[sylls.length - 1];
    if (last.fin) {
      if (DOUBLE_FINAL_NEUTRAL[last.fin]) {
        last.fin = DOUBLE_FINAL_NEUTRAL[last.fin];
      }
      if (NEUTRALIZE_CODA[last.fin]) {
        last.fin = NEUTRALIZE_CODA[last.fin];
      }
    }
  }
}

function initialToIpa(ini: string, med: string, isMedialVoiced: boolean, prevFin: string): string | null {
  if (ini === 'ㅇ') return null;

  const palatal = isPalatalVowel(med);
  if (ini === 'ㅅ') return palatal ? 'ɕ' : 's';
  if (ini === 'ㅆ') return palatal ? 'ɕ͈' : 's͈';
  if (ini === 'ㄴ') return isYGlideVowel(med) ? 'ɲ' : 'n';
  if (ini === 'ㄹ') {
    if (prevFin === 'ㄹ') return 'l';
    return 'ɾ';
  }
  if (ini === 'ㅎ') return 'h';

  if (ini === 'ㄱ') return isMedialVoiced ? 'ɡ' : 'k';
  if (ini === 'ㄷ') return isMedialVoiced ? 'd' : 't';
  if (ini === 'ㅂ') return isMedialVoiced ? 'b' : 'p';
  if (ini === 'ㅈ') return isMedialVoiced ? 'dʑ' : 'tɕ';

  const map: Record<string, string> = {
    'ㄲ': 'k͈',
    'ㄸ': 't͈',
    'ㅃ': 'p͈',
    'ㅉ': 'tɕ͈',
    'ㅊ': 'tɕʰ',
    'ㅋ': 'kʰ',
    'ㅌ': 'tʰ',
    'ㅍ': 'pʰ',
    'ㅁ': 'm',
  };
  return map[ini] ?? null;
}

function codaToIpa(fin: string, nextIni: string): string | null {
  if (!fin) return null;
  if (fin === 'ㄹ' && nextIni === 'ㄹ') return 'l'; // combines with next onset 'l' -> lː
  const map: Record<string, string> = {
    'ㄱ': 'k̚',
    'ㄴ': 'n',
    'ㄷ': 't̚',
    'ㄹ': 'l',
    'ㅁ': 'm',
    'ㅂ': 'p̚',
    'ㅇ': 'ŋ',
  };
  return map[fin] ?? null;
}

/**
 * Converts a single Korean Hangul word into underscore-separated IPA phonemes.
 */
export function phonemizeKoreanWord(word: string): string {
  const sylls = decomposeWord(word);
  if (sylls.length === 0) return '';

  applyPhonologicalRules(sylls);

  const phones: string[] = [];
  for (let i = 0; i < sylls.length; i++) {
    const cur = sylls[i];
    const prevFin = i > 0 ? sylls[i - 1].fin : '';
    const nextIni = i < sylls.length - 1 ? sylls[i + 1].ini : '';

    // Intervocalic/post-sonorant voicing for lenis stops/affricate
    const prevVoiced =
      i > 0 && (!prevFin || prevFin === 'ㄴ' || prevFin === 'ㄹ' || prevFin === 'ㅁ' || prevFin === 'ㅇ');

    const onset = initialToIpa(cur.ini, cur.med, prevVoiced, prevFin);
    if (onset) {
      // Collapse geminate l + l into lː
      if (onset === 'l' && phones.length > 0 && phones[phones.length - 1] === 'l') {
        phones[phones.length - 1] = 'lː';
      } else {
        phones.push(onset);
      }
    }

    const vowelPhones = MEDIAL_IPA[cur.med] ?? ['a'];
    // Avoid double j after palatalized ɲ / ɕ / tɕ / dʑ
    for (let vIdx = 0; vIdx < vowelPhones.length; vIdx++) {
      const vp = vowelPhones[vIdx];
      if (
        vIdx === 0 &&
        vp === 'j' &&
        phones.length > 0 &&
        ['ɲ', 'ɕ', 'ɕ͈', 'tɕ', 'dʑ', 'tɕʰ', 'tɕ͈'].includes(phones[phones.length - 1])
      ) {
        continue;
      }
      phones.push(vp);
    }

    const coda = codaToIpa(cur.fin, nextIni);
    if (coda) {
      phones.push(coda);
    }
  }

  return phones.join('_');
}

const EASY_MEDIAL_MAP: Record<string, string> = {
  'ㅏ': 'a',
  'ㅐ': 'e',
  'ㅔ': 'e',
  'ㅑ': 'ya',
  'ㅒ': 'ye',
  'ㅖ': 'ye',
  'ㅓ': 'o',
  'ㅕ': 'yo',
  'ㅗ': 'o',
  'ㅘ': 'wa',
  'ㅙ': 'we',
  'ㅚ': 'we',
  'ㅞ': 'we',
  'ㅛ': 'yo',
  'ㅜ': 'u',
  'ㅝ': 'wo',
  'ㅟ': 'wi',
  'ㅠ': 'yu',
  // Spelled as in the lessons, so 는 is “neun” everywhere and never looks like 눈, “nun”.
  'ㅡ': 'eu',
  'ㅣ': 'i',
};

const EASY_CODA_MAP: Record<string, string> = {
  'ㄱ': 'k',
  'ㄴ': 'n',
  'ㄷ': 't',
  'ㄹ': 'l',
  'ㅁ': 'm',
  'ㅂ': 'p',
  'ㅇ': 'ng',
};

function mapEasyInitial(ini: string, prevFin: string): string {
  switch (ini) {
    case 'ㅇ':
      return '';
    case 'ㄱ':
      return 'g';
    case 'ㄲ':
    case 'ㅋ':
      return 'k';
    case 'ㄴ':
      return 'n';
    case 'ㄷ':
      return 'd';
    case 'ㄸ':
    case 'ㅌ':
      return 't';
    case 'ㄹ':
      return prevFin === 'ㄹ' ? 'l' : 'r';
    case 'ㅁ':
      return 'm';
    case 'ㅂ':
      return 'b';
    case 'ㅃ':
    case 'ㅍ':
      return 'p';
    case 'ㅅ':
    case 'ㅆ':
      return 's';
    case 'ㅈ':
    case 'ㅉ':
      return 'j';
    case 'ㅊ':
      return 'ch';
    case 'ㅎ':
      return 'h';
    default:
      return '';
  }
}

/**
 * Converts a Korean Hangul word directly into singable YouTube/Jaeguchi "Easy Lyrics" style
 * Indonesian reading: no `eo`/`c`/`kk`/`tt`/`pp`, `eu` only for ㅡ, natural batchim liaison, and
 * syllable-spaced output in Santai mode.
 */
export function koreanWordToEasyLyrics(
  word: string,
  readingStyle: 'santai' | 'rapi' = 'santai'
): string {
  const sylls = decomposeWord(word);
  if (sylls.length === 0) return word;

  // Apply liaison/assimilation without automatic obstruent tensification so plain stops read smoothly
  applyPhonologicalRules(sylls, false);

  const easyChunks: string[] = [];

  for (let i = 0; i < sylls.length; i++) {
    const cur = sylls[i];
    const prevFin = i > 0 ? sylls[i - 1].fin : '';
    const ini = mapEasyInitial(cur.ini, prevFin);

    let med = '';
    if (cur.med === 'ㅢ') {
      if (cur.ini === 'ㄸ' && cur.fin === 'ㄹ') {
        easyChunks.push('tu il');
        continue;
      }
      if (cur.ini === 'ㅇ') {
        med = i > 0 ? 'e' : 'ui';
      } else if (cur.ini === 'ㅎ') {
        med = 'i';
      } else {
        med = 'ui';
      }
    } else {
      med = EASY_MEDIAL_MAP[cur.med] ?? 'a';
      if (cur.ini === 'ㅈ' || cur.ini === 'ㅉ' || cur.ini === 'ㅊ') {
        if (med.startsWith('y')) {
          med = med.slice(1);
        }
      }
    }

    const fin = EASY_CODA_MAP[cur.fin] ?? '';
    const chunk = `${ini}${med}${fin}`;
    if (chunk) {
      easyChunks.push(chunk);
    }
  }

  return readingStyle === 'santai' ? easyChunks.join(' ') : easyChunks.join('');
}
