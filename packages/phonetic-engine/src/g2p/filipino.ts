import type { ReadingStyle } from '../types';

/**
 * Curated dictionary for high-frequency Filipino/Tagalog words whose spelling
 * differs significantly from straightforward Indonesian phonetic reading.
 */
const TL_WORD_OVERRIDES: Record<string, { easy: string[]; ipa: string }> = {
  ng: { easy: ['nang'], ipa: 'naŋ' },
  mga: { easy: ['ma', 'nga'], ipa: 'ma.ŋa' },
  siya: { easy: ['sya'], ipa: 'ʃa' },
  sya: { easy: ['sya'], ipa: 'ʃa' },
  niya: { easy: ['nya'], ipa: 'nja' },
  nya: { easy: ['nya'], ipa: 'nja' },
  kanya: { easy: ['kan', 'ya'], ipa: 'kan.ja' },
  kaniya: { easy: ['ka', 'ni', 'ya'], ipa: 'ka.ni.ja' },
  kanyang: { easy: ['kan', 'yang'], ipa: 'kan.jaŋ' },
  kaniyang: { easy: ['ka', 'ni', 'yang'], ipa: 'ka.ni.jaŋ' },
  diyan: { easy: ['jan'], ipa: 'dʒan' },
  dyan: { easy: ['jan'], ipa: 'dʒan' },
  tiyan: { easy: ['chan'], ipa: 'tʃan' },
  tyan: { easy: ['chan'], ipa: 'tʃan' },
  tsokolate: { easy: ['cho', 'ko', 'la', 'te'], ipa: 'tʃo.ko.la.te' },
  tsinelas: { easy: ['chi', 'ne', 'las'], ipa: 'tʃi.ne.las' },
  kotse: { easy: ['ko', 'che'], ipa: 'kot.ʃe' },
  kotseng: { easy: ['ko', 'cheng'], ipa: 'kot.ʃeŋ' },
  tsansa: { easy: ['chan', 'sa'], ipa: 'tʃan.sa' },
  oo: { easy: ['o', 'o'], ipa: 'ʔo.ʔo' },
  doon: { easy: ['do', 'on'], ipa: 'do.ʔon' },
  noon: { easy: ['no', 'on'], ipa: 'no.ʔon' },
  saan: { easy: ['sa', 'an'], ipa: 'sa.ʔan' },
  paano: { easy: ['pa', 'a', 'no'], ipa: 'pa.ʔa.no' },
  pano: { easy: ['pa', 'no'], ipa: 'pa.no' },
  totoo: { easy: ['to', 'to', 'o'], ipa: 'to.to.ʔo' },
  maaari: { easy: ['ma', 'a', 'a', 'ri'], ipa: 'ma.ʔa.ʔa.ri' },
  kailangan: { easy: ['ka', 'i', 'la', 'ngan'], ipa: 'ka.ʔi.la.ŋan' },
  biyahe: { easy: ['bya', 'he'], ipa: 'bja.he' },
  pamilya: { easy: ['pa', 'mil', 'ya'], ipa: 'pa.mil.ja' },
  kumusta: { easy: ['ku', 'mus', 'ta'], ipa: 'ku.mus.ta' },
  kamusta: { easy: ['ka', 'mus', 'ta'], ipa: 'ka.mus.ta' },
  salamat: { easy: ['sa', 'la', 'mat'], ipa: 'sa.la.mat' },
  mahal: { easy: ['ma', 'hal'], ipa: 'ma.hal' },
  mabuhay: { easy: ['ma', 'bu', 'hai'], ipa: 'ma.bu.haj' },
  manila: { easy: ['ma', 'ni', 'la'], ipa: 'ma.ni.la' },
  filipino: { easy: ['fi', 'li', 'pi', 'no'], ipa: 'fi.li.pi.no' },
  pilipino: { easy: ['pi', 'li', 'pi', 'no'], ipa: 'pi.li.pi.no' },
  quezon: { easy: ['ke', 'zon'], ipa: 'ke.zon' },
  juan: { easy: ['hwan'], ipa: 'hwan' },
  jose: { easy: ['ho', 'se'], ipa: 'ho.se' },
};

const TAGALOG_VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);

type Unit = { text: string; isVowel: boolean };

function tokenizeFilipinoUnits(wordLower: string): Unit[] {
  const units: Unit[] = [];
  let i = 0;

  while (i < wordLower.length) {
    const ch = wordLower[i];
    const two = wordLower.slice(i, i + 2);

    if (two === 'ng') {
      units.push({ text: 'ng', isVowel: false });
      i += 2;
      continue;
    }
    if (two === 'ts' || two === 'ch') {
      units.push({ text: 'ch', isVowel: false });
      i += 2;
      continue;
    }
    if (two === 'sy' || two === 'sh') {
      units.push({ text: 'sy', isVowel: false });
      i += 2;
      continue;
    }
    if (two === 'qu') {
      const next = wordLower[i + 2] ?? '';
      units.push({ text: next === 'e' || next === 'i' ? 'k' : 'kw', isVowel: false });
      i += 2;
      continue;
    }
    if (ch === 'ñ') {
      units.push({ text: 'ny', isVowel: false });
      i += 1;
      continue;
    }
    if (two === 'll') {
      units.push({ text: 'ly', isVowel: false });
      i += 2;
      continue;
    }
    if (ch === 'c') {
      const next = wordLower[i + 1] ?? '';
      units.push({ text: next === 'e' || next === 'i' ? 's' : 'k', isVowel: false });
      i += 1;
      continue;
    }
    if (ch === 'q') {
      units.push({ text: 'k', isVowel: false });
      i += 1;
      continue;
    }
    if (ch === 'x') {
      units.push({ text: 'ks', isVowel: false });
      i += 1;
      continue;
    }

    if (TAGALOG_VOWELS.has(ch)) {
      units.push({ text: ch, isVowel: true });
      i += 1;
      continue;
    }

    if (/[a-z]/.test(ch)) {
      units.push({ text: ch, isVowel: false });
    }
    i += 1;
  }

  return units;
}

function splitUnitsIntoSyllables(units: Unit[]): Unit[][] {
  if (units.length === 0) return [];

  const vowelIndices: number[] = [];
  for (let i = 0; i < units.length; i++) {
    if (units[i].isVowel) vowelIndices.push(i);
  }
  if (vowelIndices.length === 0) {
    return [units];
  }

  const sylls: Unit[][] = [];
  let start = 0;

  for (let k = 0; k < vowelIndices.length; k++) {
    const vIdx = vowelIndices[k];
    if (k === vowelIndices.length - 1) {
      sylls.push(units.slice(start));
      break;
    }

    const nextVIdx = vowelIndices[k + 1];
    const betweenCount = nextVIdx - vIdx - 1;

    let splitAt: number;
    if (betweenCount === 0) {
      // Hiatus (e.g. `pa-a-no`, `do-on`, `i-ba-ba-on`, `ka-i-bi-gan`)
      splitAt = vIdx + 1;
    } else if (betweenCount === 1) {
      // V C V -> C starts next syllable (`pa-nga-rap`, `ma-ha-l` -> `ma-hal`)
      splitAt = vIdx + 1;
    } else {
      // V C1 C2... V -> keep valid C-glide / liquid clusters together when C2 is r/l/w/y after stop/labial
      const c1 = units[vIdx + 1]?.text ?? '';
      const c2 = units[vIdx + 2]?.text ?? '';
      const isCluster =
        betweenCount === 2 &&
        ['p', 'b', 't', 'd', 'k', 'g', 's', 'h', 'm', 'n', 'l'].includes(c1) &&
        ['r', 'l', 'w', 'y'].includes(c2) &&
        c1 !== c2;
      splitAt = isCluster ? vIdx + 1 : vIdx + 2;
    }

    sylls.push(units.slice(start, splitAt));
    start = splitAt;
  }

  return sylls;
}

function normalizeSyllableDiphthong(syllText: string): string {
  // Replace syllable-final Tagalog glides (`-ay`, `-aw`, `-oy`, `-uy`, `-iw`)
  // with crisp Indonesian-friendly vowels while leaving internal glides untouched.
  return syllText
    .replace(/([aeiou])ay$/i, '$1i')
    .replace(/^([^aeiou]*)ay$/i, '$1ai')
    .replace(/^([^aeiou]*)aw$/i, '$1ao')
    .replace(/^([^aeiou]*)oy$/i, '$1oi')
    .replace(/^([^aeiou]*)uy$/i, '$1ui')
    .replace(/^([^aeiou]*)iw$/i, '$1iu')
    .replace(/^([^aeiou]*)ey$/i, '$1ei');
}

function matchSourceCase(easy: string, source: string): string {
  if (!easy || !source) return easy;
  const firstAlpha = source.replace(/^['’‘`]+/, '')[0];
  if (firstAlpha && /[A-Z]/.test(firstAlpha) && /[a-z]/.test(source)) {
    return easy.charAt(0).toUpperCase() + easy.slice(1);
  }
  return easy;
}

/**
 * Converts a Filipino/Tagalog word into Indonesian Easy Lyrics syllables.
 */
export function filipinoWordToEasyLyrics(
  rawWord: string,
  readingStyle: ReadingStyle = 'santai'
): string {
  if (!/[a-zA-ZñÑ]/.test(rawWord)) return rawWord;

  const normalized = rawWord.replace(/[’‘`]/g, "'");
  let working = normalized.toLowerCase().replace(/^'+|'+$/g, '');
  if (!working) return rawWord;

  // Handle common Tagalog clitic contractions: `alaala'y` -> `alaalai`, `buhay't` -> `buhait`
  let cliticSuffix = '';
  if (working.endsWith("'y")) {
    working = working.slice(0, -2);
    cliticSuffix = 'y';
  } else if (working.endsWith("'t")) {
    working = working.slice(0, -2);
    cliticSuffix = 't';
  }

  const override = TL_WORD_OVERRIDES[working];
  if (override && !cliticSuffix) {
    const joined = readingStyle === 'santai' ? override.easy.join(' ') : override.easy.join('');
    return matchSourceCase(joined, normalized);
  }

  if (cliticSuffix === 'y') {
    working += 'y';
  } else if (cliticSuffix === 't') {
    working += 't';
  }

  const units = tokenizeFilipinoUnits(working);
  const sylls = splitUnitsIntoSyllables(units);
  if (sylls.length === 0) return rawWord;

  const formatted = sylls
    .map((s) => normalizeSyllableDiphthong(s.map((u) => u.text).join('')))
    .filter(Boolean);

  if (formatted.length === 0) return rawWord;
  const result = readingStyle === 'santai' ? formatted.join(' ') : formatted.join('');
  return matchSourceCase(result, normalized);
}

/**
 * Generates clean syllable-delimited IPA for a Filipino/Tagalog word.
 */
export function filipinoWordToIpa(rawWord: string): string {
  const normalized = rawWord.replace(/[’‘`]/g, "'").toLowerCase().replace(/^'+|'+$/g, '');
  if (!normalized) return '';
  const override = TL_WORD_OVERRIDES[normalized];
  if (override) return override.ipa;

  const units = tokenizeFilipinoUnits(normalized.replace(/'(y|t)$/i, '$1'));
  const sylls = splitUnitsIntoSyllables(units);
  return sylls
    .map((s) =>
      s
        .map((u) => {
          if (u.text === 'ng') return 'ŋ';
          if (u.text === 'ch') return 'tʃ';
          if (u.text === 'sy') return 'ʃ';
          if (u.text === 'ny') return 'ɲ';
          if (u.text === 'ly') return 'ʎ';
          if (u.text === 'y') return 'j';
          return u.text;
        })
        .join('')
    )
    .filter(Boolean)
    .join('.');
}
