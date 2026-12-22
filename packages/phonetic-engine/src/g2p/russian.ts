import type { ReadingStyle } from '../types';

const CYRILLIC_CHAR_RE = /[\u0400-\u04FF]/;

const VOICED_TO_VOICELESS: Record<string, string> = {
  б: 'п',
  в: 'ф',
  г: 'к',
  д: 'т',
  ж: 'ш',
  з: 'с',
};

const VOICELESS_OBSTRUENTS = new Set(['п', 'ф', 'к', 'т', 'ш', 'с', 'х', 'ц', 'ч', 'щ']);
const VOICED_OBSTRUENTS = new Set(['б', 'г', 'д', 'ж', 'з']);
const RUSSIAN_VOWELS = new Set(['а', 'е', 'ё', 'и', 'о', 'у', 'ы', 'э', 'ю', 'я']);
const ALWAYS_HARD_CONS = new Set(['ж', 'ш', 'ц']);

/**
 * Standard Russian stress index (0-based vowel ordinal) for common high-frequency
 * Russian words whose unstressed `о` undergoes *akanie* (`/o/ -> [a]`) or unstressed
 * `е`/`я` undergoes *ikanie* (`/e/ -> [i]`). Used solely as a phonological stress lookup
 * (Russian orthography does not mark stress except on `ё`).
 */
const COMMON_STRESS_VOWEL_INDEX: Record<string, number> = {
  привет: 1,
  дела: 1,
  меня: 1,
  зовут: 1,
  очень: 0,
  приятно: 1,
  большое: 1,
  спасибо: 1,
  извините: 2,
  понимаю: 2,
  говорите: 2,
  медленнее: 0,
  пожалуйста: 1,
  один: 1,
  кофе: 0,
  сколько: 0,
  это: 0,
  стоит: 0,
  метро: 1,
  любовь: 1,
  звезда: 1,
  солнце: 0,
  сердце: 0,
  ветер: 0,
  море: 0,
  небо: 0,
  мечта: 1,
  время: 0,
  тишина: 2,
  дорога: 1,
  голос: 0,
  улыбка: 1,
  надежда: 1,
  огонь: 1,
  музыка: 0,
  весна: 1,
  осень: 0,
  город: 0,
  песня: 0,
  тепло: 1,
  навсегда: 2,
  хорошо: 2,
  тебя: 1,
  люблю: 1,
  скучаю: 1,
  тебе: 1,
  домой: 1,
  вода: 1,
  окно: 1,
  слово: 0,
  снова: 0,
  потом: 1,
  всегда: 1,
  никогда: 2,
  почему: 2,
  конечно: 1,
  красиво: 1,
  сегодня: 1,
  вчера: 1,
  завтра: 0,
  человек: 2,
  россия: 1,
  москва: 1,
};

export function hasCyrillic(text: string): boolean {
  return CYRILLIC_CHAR_RE.test(text);
}

/**
 * Determines which vowel ordinal (0-based) carries primary stress in a Russian word.
 * Priority: explicit `ё` (always stressed) -> common lexicon stress table ->
 * single-vowel word -> general prefix/suffix stress heuristic.
 */
function inferStressVowelIndex(lower: string): number {
  const vowelPositions: number[] = [];
  for (let i = 0; i < lower.length; i++) {
    if (RUSSIAN_VOWELS.has(lower[i])) vowelPositions.push(i);
  }
  if (vowelPositions.length <= 1) return 0;

  // `ё` is unconditionally stressed in Russian
  const yoIdx = vowelPositions.findIndex((pos) => lower[pos] === 'ё');
  if (yoIdx >= 0) return yoIdx;

  const known = COMMON_STRESS_VOWEL_INDEX[lower];
  if (known !== undefined && known < vowelPositions.length) {
    return known;
  }

  // Common unstressed Russian prefixes (по-, про-, до-, под-, от-, об-, пере-, на-, за-)
  if (/^(?:по|про|до|под|от|об|со|во|на|за|не|при)/.test(lower) && vowelPositions.length >= 2) {
    return 1;
  }

  // Default penultimate syllable stress for unknown multisyllabic words
  return Math.max(0, vowelPositions.length - 2);
}

/**
 * Applies standard Russian phonological consonant cluster simplifications,
 * regressive voicing assimilation, and word-final obstruent devoicing.
 */
function applyRussianConsonantPhonology(lower: string): string {
  let w = lower;

  // Standard silent-consonant cluster reductions
  w = w
    .replace(/стн/g, 'сн')
    .replace(/здн/g, 'зн')
    .replace(/лнц/g, 'нц')
    .replace(/рдц/g, 'рц')
    .replace(/вств/g, 'ств')
    .replace(/стл/g, 'сл')
    .replace(/ться$/g, 'ца')
    .replace(/тся$/g, 'ца');

  // Genitive singular -ого/-его -> -ово/-ево (when not a tiny root like много/строго)
  if (w.length >= 5 && /[ое]го$/.test(w) && !/(?:мно|стро|доро|бо)го$/.test(w)) {
    w = w.replace(/го$/, 'во');
  }

  // Regressive voicing assimilation & word-final obstruent devoicing
  const chars = Array.from(w);
  for (let i = chars.length - 1; i >= 0; i--) {
    const ch = chars[i];
    const next = chars[i + 1];
    const afterSoft = next === 'ь' ? chars[i + 2] : next;

    // Word-final obstruent devoicing (including before trailing soft sign `ь`, e.g. любовь -> любофь)
    if (VOICED_TO_VOICELESS[ch] && (!afterSoft || afterSoft === '')) {
      chars[i] = VOICED_TO_VOICELESS[ch];
      continue;
    }

    // Regressive devoicing before a voiceless obstruent (e.g. улыбка -> улыпка, навсегда -> нафсегда)
    if (VOICED_TO_VOICELESS[ch] && afterSoft && VOICELESS_OBSTRUENTS.has(afterSoft)) {
      chars[i] = VOICED_TO_VOICELESS[ch];
      continue;
    }

    // Regressive voicing before a voiced obstruent (except `в`)
    if (afterSoft && VOICED_OBSTRUENTS.has(afterSoft)) {
      if (ch === 'с') chars[i] = 'з';
      else if (ch === 'т') chars[i] = 'д';
      else if (ch === 'к') chars[i] = 'г';
      else if (ch === 'п') chars[i] = 'б';
      else if (ch === 'ф') chars[i] = 'в';
      else if (ch === 'ш') chars[i] = 'ж';
    }
  }

  return chars.join('');
}

const CONS_MAP: Record<string, string> = {
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  ж: 'zy',
  з: 'z',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sy',
  щ: 'sy',
  ъ: '',
  ь: '',
};

/**
 * Converts a Russian Cyrillic word into natural Indonesian casual reading using
 * standard Russian phonology (iotated vowels, *akanie*, *ikanie*, final devoicing,
 * voicing assimilation, and silent cluster reduction).
 */
export function russianWordToEasyLyrics(
  rawWord: string,
  _readingStyle: ReadingStyle = 'santai'
): string {
  if (!hasCyrillic(rawWord)) return rawWord;

  const isCap = /^\p{Lu}/u.test(rawWord);
  const origLower = rawWord.toLowerCase();

  // Unstressed single-syllable prepositions/particles
  if (origLower === 'не') return isCap ? 'Ni' : 'ni';
  if (origLower === 'в') return isCap ? 'V' : 'v';

  const stressVowelIdx = inferStressVowelIndex(origLower);
  const w = applyRussianConsonantPhonology(origLower);
  const chars = Array.from(w);
  let out = '';
  let vowelOrdinal = 0;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const prev = i > 0 ? chars[i - 1] : '';
    const isVowel = RUSSIAN_VOWELS.has(ch);

    if (!isVowel) {
      // Soft sign before an iotated vowel inserts a clear `y` glide handled at the vowel
      if (ch === 'ь' || ch === 'ъ') continue;
      // Avoid doubled `yy` when `ж`/`ш` (`zy`/`sy`) precedes `и`/`е`/`ё`/`ю`/`я`
      out += CONS_MAP[ch] ?? ch;
      continue;
    }

    const isStressed = vowelOrdinal === stressVowelIdx;
    const isInitialOrPostVowel =
      i === 0 || RUSSIAN_VOWELS.has(prev) || prev === 'ь' || prev === 'ъ' || prev === 'й';
    const afterHardSibilant = ALWAYS_HARD_CONS.has(prev);
    const afterPalatalCh = prev === 'ч' || prev === 'щ';
    vowelOrdinal += 1;

    switch (ch) {
      case 'а':
        out += 'a';
        break;
      case 'о':
        // Standard Russian akanie: unstressed `о` reduces to `a`
        out += isStressed ? 'o' : 'a';
        break;
      case 'у':
        out += 'u';
        break;
      case 'ы':
        out += 'i';
        break;
      case 'э':
        out += 'e';
        break;
      case 'и':
        out += prev === 'ь' ? 'yi' : 'i';
        break;
      case 'ё':
        if (afterHardSibilant || afterPalatalCh) out += 'o';
        else out += 'yo';
        break;
      case 'ю':
        if (afterHardSibilant || afterPalatalCh) out += 'u';
        else out += 'yu';
        break;
      case 'я':
        if (isInitialOrPostVowel) {
          out += 'ya';
        } else if (!isStressed && i < chars.length - 1) {
          out += 'i';
        } else {
          out += 'ya';
        }
        break;
      case 'е':
        if (isInitialOrPostVowel) {
          out += 'ye';
        } else if (afterHardSibilant) {
          out += 'e';
        } else if (!isStressed) {
          // Standard Russian ikanie in pre-tonic syllable (`дела -> dila`, `звезда -> zvizda`, `метро -> mitro`)
          const isFinal = i === chars.length - 1;
          const isPreTonic = vowelOrdinal - 1 < stressVowelIdx;
          if (isFinal) out += 'e';
          else if (isPreTonic || afterPalatalCh) out += 'i';
          else out += 'e';
        } else {
          // Stressed `е` after soft consonant -> `ye` (e.g. привет -> privyet, ветер -> vyeter, где -> gdye)
          out += afterPalatalCh ? 'e' : 'ye';
        }
        break;
    }
  }

  // Collapse any accidental `yy` from `zy`+`y` or `sy`+`y`
  out = out.replace(/yy+/g, 'y');
  if (isCap && out.length > 0) {
    out = out[0].toUpperCase() + out.slice(1);
  }
  return out || rawWord;
}

export function russianWordToIpa(rawWord: string): string {
  const easy = russianWordToEasyLyrics(rawWord, 'rapi').toLowerCase();
  return easy
    .replace(/sy/g, 'ʂ')
    .replace(/zy/g, 'ʐ')
    .replace(/ch/g, 'tɕ')
    .replace(/kh/g, 'x')
    .replace(/ts/g, 'ts')
    .replace(/y/g, 'j')
    .split('')
    .join('_');
}
