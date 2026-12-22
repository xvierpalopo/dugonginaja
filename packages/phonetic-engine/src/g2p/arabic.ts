import type { ReadingStyle } from '../types';

const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F]/;

// Sun letters (huruf syamsiyah) trigger assimilation of the definite article `ال` (al-).
const SUN_LETTERS: Record<string, string> = {
  ت: 't',
  ث: 'ts',
  د: 'd',
  ذ: 'dz',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'sy',
  ص: 's',
  ض: 'd',
  ط: 't',
  ظ: 'z',
  ل: 'l',
  ن: 'n',
};

const HARAKAT_SET = new Set([
  '\u064E', // fatha (a)
  '\u064F', // damma (u)
  '\u0650', // kasra (i)
  '\u064B', // fathatan (an)
  '\u064C', // dammatan (un)
  '\u064D', // kasratan (in)
  '\u0651', // shadda (geminate)
  '\u0652', // sukun (no vowel)
  '\u0670', // dagger alif (a)
]);

const BASE_CONS_EASY: Record<string, string> = {
  ب: 'b',
  ت: 't',
  ث: 'ts',
  ج: 'j',
  ح: 'h',
  خ: 'kh',
  د: 'd',
  ذ: 'dz',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'sy',
  ص: 's',
  ض: 'd',
  ط: 't',
  ظ: 'z',
  ع: '',
  غ: 'gh',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  و: 'w',
  ي: 'y',
  ء: '',
  أ: '',
  إ: '',
  آ: 'a',
  ؤ: 'u',
  ئ: 'i',
  ا: 'a',
  ى: 'a',
  ة: 'h',
};

const BASE_CONS_IPA: Record<string, string> = {
  ب: 'b',
  ت: 't',
  ث: 'θ',
  ج: 'dʒ',
  ح: 'ħ',
  خ: 'x',
  د: 'd',
  ذ: 'ð',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'ʃ',
  ص: 'sˤ',
  ض: 'dˤ',
  ط: 'tˤ',
  ظ: 'ðˤ',
  ع: 'ʕ',
  غ: 'ɣ',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  و: 'w',
  ي: 'j',
  ء: 'ʔ',
  أ: 'ʔ',
  إ: 'ʔ',
  آ: 'ʔaː',
  ؤ: 'ʔ',
  ئ: 'ʔ',
  ا: 'aː',
  ى: 'aː',
  ة: 'h',
};

/**
 * Common unvocalized Modern Standard Arabic function & everyday words
 * whose short vowels are omitted in standard Arabic script.
 */
const UNVOCALIZED_COMMON: Record<string, string> = {
  مرحبا: 'marhaban',
  السلام: 'as-salam',
  عليكم: 'alaikum',
  صباح: 'sabah',
  مساء: 'masa',
  الخير: 'al-khair',
  خير: 'khair',
  كيف: 'kaifa',
  حالك: 'haluk',
  بخير: 'bikhair',
  اسمي: 'ismi',
  شكرا: 'syukran',
  جزيلا: 'jazilan',
  عفوا: 'afwan',
  من: 'min',
  فضلك: 'fadlik',
  لا: 'la',
  نعم: 'naam',
  أفهم: 'afham',
  افهم: 'afham',
  أريد: 'urid',
  اريد: 'urid',
  قهوة: 'qahwa',
  ماء: 'ma',
  بكم: 'bikam',
  هذا: 'hadza',
  هذه: 'hadzihi',
  أين: 'aina',
  اين: 'aina',
  المحطة: 'al-mahattah',
  حبيبي: 'habibi',
  حبيبتي: 'habibati',
  قلبي: 'qalbi',
  قلب: 'qalb',
  عيوني: 'uyuni',
  أحبك: 'uhibbuk',
  احبك: 'uhibbuk',
  أنا: 'ana',
  انا: 'ana',
  أنت: 'anta',
  انت: 'anta',
  في: 'fi',
  إلى: 'ila',
  الى: 'ila',
  على: 'ala',
  مع: 'maa',
  يا: 'ya',
  كل: 'kull',
  يوم: 'yaum',
  ليلة: 'lailah',
  ليل: 'lail',
  الليل: 'al-lail',
  قمر: 'qamar',
  القمر: 'al-qamar',
  شمس: 'syams',
  الشمس: 'asy-syams',
  نور: 'nur',
  النور: 'an-nur',
  سماء: 'sama',
  السماء: 'as-sama',
  بحر: 'bahr',
  حب: 'hubb',
  حياة: 'hayah',
  سلام: 'salam',
  جميل: 'jamil',
  جميلة: 'jamilah',
  صديق: 'sadiq',
  حلم: 'hulm',
  أمل: 'amal',
  امل: 'amal',
  وطن: 'watan',
  سارة: 'sara',
  تكلم: 'takallam',
  ببطء: 'bibut',
};

export function hasArabic(text: string): boolean {
  return ARABIC_CHAR_RE.test(text);
}

interface ArabicUnit {
  base: string;
  vowel: string; // 'a' | 'i' | 'u' | 'an' | 'in' | 'un' | ''
  sukun: boolean;
  shadda: boolean;
}

function parseArabicUnits(word: string): ArabicUnit[] {
  const cleaned = word.replace(/\u0640/g, ''); // strip tatweel
  const units: ArabicUnit[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (HARAKAT_SET.has(ch)) {
      const prev = units[units.length - 1];
      if (!prev) continue;
      if (ch === '\u0651') prev.shadda = true;
      else if (ch === '\u0652') prev.sukun = true;
      else if (ch === '\u064E' || ch === '\u0670') prev.vowel = 'a';
      else if (ch === '\u0650') prev.vowel = 'i';
      else if (ch === '\u064F') prev.vowel = 'u';
      else if (ch === '\u064B') prev.vowel = 'an';
      else if (ch === '\u064C') prev.vowel = 'un';
      else if (ch === '\u064D') prev.vowel = 'in';
      continue;
    }
    if (ARABIC_CHAR_RE.test(ch)) {
      units.push({ base: ch, vowel: '', sukun: false, shadda: false });
    }
  }
  return units;
}

function hasAnyHarakat(word: string): boolean {
  for (const ch of word) {
    if (HARAKAT_SET.has(ch)) return true;
  }
  return false;
}

function stripHarakat(word: string): string {
  let out = '';
  for (const ch of word) {
    if (!HARAKAT_SET.has(ch) && ch !== '\u0640') out += ch;
  }
  return out;
}

/**
 * Converts an Arabic word into casual Indonesian reading based on Modern Standard Arabic
 * phonology (sun/moon assimilation of `ال`, shadda gemination, tanwin, ta marbuta,
 * long vowels `ا و ي`, and short-vowel restoration when harakat are omitted).
 */
export function arabicWordToEasyLyrics(
  rawWord: string,
  _readingStyle: ReadingStyle = 'santai'
): string {
  if (!hasArabic(rawWord)) return rawWord;

  const bare = stripHarakat(rawWord);
  if (!hasAnyHarakat(rawWord) && UNVOCALIZED_COMMON[bare]) {
    return UNVOCALIZED_COMMON[bare];
  }

  const units = parseArabicUnits(rawWord);
  if (units.length === 0) return rawWord;

  const vocalized = hasAnyHarakat(rawWord);
  let out = '';
  let start = 0;

  // Definite article `ال` (al-) with sun-letter assimilation (huruf syamsiyah)
  if (units.length >= 3 && (units[0].base === 'ا' || units[0].base === 'أ') && units[1].base === 'ل') {
    const third = units[2];
    const sun = SUN_LETTERS[third.base];
    if (sun) {
      out += `a${sun}-`;
      // Consume shadda on third letter since sun assimilation already supplies the geminate
      third.shadda = false;
    } else {
      out += 'al-';
    }
    start = 2;
  }

  for (let i = start; i < units.length; i++) {
    const u = units[i];
    const prev = i > start ? units[i - 1] : null;
    const next = i + 1 < units.length ? units[i + 1] : null;
    const isLast = i === units.length - 1;

    // Silent seat alif carrying fathatan tanwin (e.g. شكرًا, دائمًا)
    if (u.base === 'ا' && u.vowel === 'an') {
      if (!out.endsWith('an')) out += 'an';
      continue;
    }
    if (u.base === 'ا' && prev && prev.vowel === 'an') {
      continue;
    }

    // Long vowel / mater lectionis: ا / ى after fatha or bare consonant
    if (u.base === 'ا' || u.base === 'ى') {
      if (i === start) {
        out += u.vowel || 'a';
      } else if (!out.endsWith('a')) {
        out += 'a';
      }
      if (u.vowel && u.vowel !== 'a') out += u.vowel;
      continue;
    }

    // Hamza seats (أ إ ؤ ئ ء)
    if (u.base === 'أ' || u.base === 'إ' || u.base === 'ء' || u.base === 'ئ' || u.base === 'ؤ') {
      if (u.base === 'إ' && !u.vowel) {
        out += 'i';
      } else if (u.base === 'ئ' && !u.vowel) {
        out += 'i';
      } else if (u.base === 'ؤ' && !u.vowel) {
        out += 'u';
      } else if (u.vowel) {
        out += u.vowel;
      } else if (i === start) {
        out += 'a';
      }
      continue;
    }

    // Ta marbuta `ة`: final `-ah` (or `-at` when carrying non-empty vocalic case before suffix)
    if (u.base === 'ة') {
      if (u.vowel === 'an' || u.vowel === 'in' || u.vowel === 'un') {
        out += `at${u.vowel}`;
      } else if (isLast) {
        out += out.endsWith('a') ? 'h' : 'ah';
      } else {
        out += 'at';
      }
      continue;
    }

    // `و` as long /uː/, diphthong /au/, or consonant /w/
    if (u.base === 'و') {
      if (u.shadda) {
        out += 'ww' + (u.vowel || '');
      } else if (u.vowel) {
        out += `w${u.vowel}`;
      } else if (prev && prev.vowel === 'a' && (u.sukun || !vocalized)) {
        out += 'u';
      } else if (prev && prev.vowel === 'u') {
        // Long /uː/ already represented by preceding 'u'
      } else if (i > start && (!next || !next.vowel)) {
        out += 'u';
      } else {
        out += 'w';
        if (!vocalized && next && !u.sukun) out += 'a';
      }
      continue;
    }

    // `ي` as long /iː/, diphthong /ai/, or consonant /y/
    if (u.base === 'ي') {
      if (u.shadda) {
        out += 'yy' + (u.vowel || '');
      } else if (u.vowel) {
        out += `y${u.vowel}`;
      } else if (prev && prev.vowel === 'a' && (u.sukun || !vocalized)) {
        out += 'i';
      } else if (prev && prev.vowel === 'i') {
        // Long /iː/ already represented by preceding 'i'
      } else if (i > start && (!next || !next.vowel)) {
        out += 'i';
      } else {
        out += 'y';
        if (!vocalized && next && !u.sukun) out += 'a';
      }
      continue;
    }

    // Regular consonant (including `ع` which stays vocalic/smooth in Indonesian reading)
    const mapped = BASE_CONS_EASY[u.base] ?? '';
    if (u.shadda && mapped) {
      out += mapped.length === 1 ? mapped + mapped : mapped;
    } else {
      out += mapped;
    }

    if (u.vowel) {
      out += u.vowel;
    } else if (!vocalized && !u.sukun && !isLast) {
      // Unvocalized fallback: insert default short 'a' between consonants unless followed by long vowel
      const nextIsLong = next && (next.base === 'ا' || next.base === 'و' || next.base === 'ي' || next.base === 'ى');
      if (!nextIsLong && mapped) {
        out += 'a';
      }
    }
  }

  // Clean up accidental double vowels from adjacent alif/hamza
  const clean = out.replace(/aa+/g, 'a').replace(/ii+/g, 'i').replace(/uu+/g, 'u');
  return clean || rawWord;
}

/**
 * Generates clean IPA for an Arabic word.
 */
export function arabicWordToIpa(rawWord: string): string {
  const units = parseArabicUnits(rawWord);
  if (units.length === 0) return '';
  const phones: string[] = [];
  for (const u of units) {
    const c = BASE_CONS_IPA[u.base];
    if (c) {
      phones.push(u.shadda ? `${c}ː` : c);
    }
    if (u.vowel) {
      phones.push(u.vowel);
    }
  }
  return phones.join('_');
}
