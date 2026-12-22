import type {
  DetectedLanguageId,
  ParagraphResult,
  PhonemePrediction,
  ReadingStyle,
  StressStyle,
  SyllableUnit,
} from '../types';

function toAsciiLower(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const EN_EASY_OVERRIDES: Record<string, string> = {
  what: 'wat',
  was: 'waz',
  does: 'daz',
  not: 'not',
  enough: 'inaf',
  uh: 'a',
  yuh: 'ya',
  better: 'beder',
  never: 'never',
  know: 'now',
  no: 'no',
  you: 'yu',
  he: 'hi',
  she: 'syi',
  we: 'wi',
  me: 'mi',
  to: 'tu',
  said: 'sed',
  my: 'mai',
  face: 'feis',
  space: 'spes',
  race: 'reis',
  attitude: 'etitud',
  give: 'giv',
  really: 'rili',
  easy: 'izi',
  body: 'bodi',
  stage: 'steij',
  right: 'rait',
  rights: 'raits',
  one: 'wan',
  some: 'sam',
  come: 'kam',
  love: 'lav',
  done: 'dan',
  from: 'from',
  of: 'ov',
  the: 'de',
  that: 'det',
  this: 'dis',
  they: 'dei',
  them: 'dem',
  there: 'der',
  their: 'der',
  with: 'wit',
  just: 'jas',
  but: 'bat',
  up: 'ap',
  much: 'mach',
  such: 'sach',
  must: 'mast',
  nothing: 'nating',
  something: 'samting',
  everything: 'evriting',
  another: 'anader',
  other: 'ader',
  mother: 'mader',
  brother: 'brader',
  water: 'woder',
  matter: 'meder',
  ever: 'ever',
  over: 'over',
  under: 'ander',
  wonder: 'wander',
  because: 'bikoz',
  "'bout": 'baut',
  look: 'luk',
  make: 'meik',
  like: 'laik',
  pull: 'pul',
  rip: 'rip',
  keep: 'kip',
  need: 'nid',
  hands: 'hends',
  now: 'nau',
  clap: 'klep',
  real: 'ril',
  flawless: 'floles',
  fearless: 'firles',
  even: 'iven',
  if: 'if',
  am: 'em',
  have: 'hev',
  "don't": 'dont',
  "i'm": 'aim',
  "you're": 'yur',
  "it's": 'its',
  "that's": 'dets',
  "what's": 'wats',
  "couldn't": 'kudent',
  "actin'": 'ektin',
  yeah: 'ye',
  gonna: 'gona',
  okay: 'okei',
  tonight: 'tunait',
  fade: 'feid',
  noise: 'noiz',
  count: 'kaunt',
  proud: 'praud',
};

const IPA_VOWEL_PREFIX_RE = /^[iɪeɛæyʏøœaɐəɚɜᵻɯʌɑuʊoɔɒ]/;

interface VowelSpan {
  start: number;
  end: number;
  text: string;
}

function extractOrthographicVowelSpans(cleanWord: string): VowelSpan[] {
  const spans: VowelSpan[] = [];
  let i = 0;
  while (i < cleanWord.length) {
    const ch = cleanWord[i];
    // Treat 'u' in 'qu' before another vowel as consonantal /kw/
    if (
      ch === 'u' &&
      i > 0 &&
      cleanWord[i - 1] === 'q' &&
      i + 1 < cleanWord.length &&
      /[aeiouy]/.test(cleanWord[i + 1])
    ) {
      i += 1;
      continue;
    }
    const isStdVowel = 'aeiou'.includes(ch);
    const isYVowel =
      ch === 'y' &&
      i > 0 &&
      !'aeiou'.includes(cleanWord[i - 1]) &&
      !(i + 1 < cleanWord.length && 'aeiou'.includes(cleanWord[i + 1]));
    if (isStdVowel || isYVowel) {
      const start = i;
      i += 1;
      while (i < cleanWord.length) {
        const c2 = cleanWord[i];
        const std2 = 'aeiou'.includes(c2);
        const y2 =
          c2 === 'y' &&
          !std2 &&
          (i + 1 >= cleanWord.length || !'aeiou'.includes(cleanWord[i + 1]));
        if (std2 || y2) i += 1;
        else break;
      }
      spans.push({ start, end: i, text: cleanWord.slice(start, i) });
    } else {
      i += 1;
    }
  }
  return spans;
}

/**
 * Applies general orthography-aware post-processing for en-us IPA-only limitations:
 * 1. Collapses artificial `rr` on `ɚ_ɹ` and aligns `er` -> `or` when the source word
 *    has `or` at the matching rhotic vowel slot (e.g., memories, forever, history).
 * 2. Disambiguates alveolar flap `ɾ` predicted as `d` back to `t` when the source
 *    word has `t` (and not `d`) between the matching vowels (e.g., city, waiting).
 */
export function applyEnUsOrthographyPostPass(
  rawPredictions: PhonemePrediction[],
  sourceText: string
): string[] {
  const graphemes = rawPredictions.map((p) => p.grapheme);
  const clean = sourceText
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

  if (!clean || rawPredictions.length === 0) {
    return graphemes;
  }

  const vSpans = extractOrthographicVowelSpans(clean);
  const vIndices: number[] = [];
  for (let i = 0; i < rawPredictions.length; i += 1) {
    if (IPA_VOWEL_PREFIX_RE.test(rawPredictions[i].ipa)) {
      vIndices.push(i);
    }
  }

  const vowelsBefore = (idx: number): number => {
    let count = 0;
    for (const vi of vIndices) {
      if (vi < idx) count += 1;
    }
    return count;
  };

  const hiatusBefore = (idx: number): number => {
    let pairs = 0;
    for (let j = 1; j < vIndices.length; j += 1) {
      if (vIndices[j] <= idx && vIndices[j] === vIndices[j - 1] + 1) {
        pairs += 1;
      }
    }
    return pairs;
  };

  for (let i = 0; i < rawPredictions.length; i += 1) {
    const cur = rawPredictions[i];
    const next = rawPredictions[i + 1];

    if (cur.ipa === 'ɚ' && next?.ipa === 'ɹ') {
      if (graphemes[i].endsWith('r') && graphemes[i + 1].startsWith('r')) {
        graphemes[i + 1] = graphemes[i + 1].replace(/^r+/, '');
      }
      if (graphemes[i] === 'er') {
        const k = vowelsBefore(i);
        const h = hiatusBefore(i);
        const span =
          vSpans[k] && vSpans.length <= vIndices.length
            ? (vSpans[k - h] ?? vSpans[k])
            : vSpans[k];
        if (span && span.text === 'o' && clean[span.end] === 'r') {
          graphemes[i] = 'or';
        }
      }
    }

    if (cur.ipa === 'ɾ' && graphemes[i] === 'd') {
      const k = vowelsBefore(i) - 1;
      const h = hiatusBefore(i);
      const trySlots = h > 0 && k - h >= 0 ? [k, k - h] : [k];

      for (const slot of trySlots) {
        const left = vSpans[slot];
        const right = vSpans[slot + 1];
        if (!left || !right) continue;
        const between = clean.slice(left.end, right.start);
        const hasT = between.includes('t');
        const hasD = between.includes('d');
        if (hasT || hasD) {
          if (hasT && !hasD) {
            graphemes[i] = 't';
          }
          break;
        }
      }
    }
  }

  return graphemes;
}

/**
 * Spelling rules that follow from the sounds themselves, so they hold for every word:
 * glides between two vowels, German /d/ before /ç/, Italian doubles, French liaison /n/,
 * and English unstressed “to-”/“for-”/“or”.
 */
export function applySoundRules(
  predictions: PhonemePrediction[],
  graphemes: readonly string[],
  lang: DetectedLanguageId,
  sourceText: string
): string[] {
  const out = [...graphemes];
  const source = sourceText.toLowerCase();
  const isEnglish = lang === 'en-us' || lang === 'en-gb';

  for (let i = 0; i < predictions.length; i += 1) {
    const { ipa } = predictions[i];
    const next = predictions[i + 1]?.ipa ?? '';
    const vowelNext = IPA_VOWEL_PREFIX_RE.test(next);

    if (isEnglish) {
      // American English /aʊ/ at word end (how, now, wow) reads as "au", distinct from /oʊ/ ("ow" in know, show)
      if (lang === 'en-us' && i === predictions.length - 1 && ipa === 'aʊ' && out[i] === 'ow') out[i] = 'au';
      // Multi-letter British English words with unstressed word-final /əʊ/ spelled "-o" (also, video, photo, hero, not "-ow") drop trailing "w"
      if (
        lang === 'en-gb' &&
        i === predictions.length - 1 &&
        ipa === 'əʊ' &&
        !predictions[i].primaryStress &&
        out[i] === 'ow' &&
        source.length >= 4 &&
        source.endsWith('o') &&
        !source.endsWith('oo')
      ) {
        out[i] = 'o';
      }
      // American English /ɑː/ spelled with "a" (not "o" and without labial w/q rounding: drama, mama, taco, tsunami) reads as "a"
      if (
        lang === 'en-us' &&
        ipa === 'ɑː' &&
        out[i] === 'o' &&
        !source.includes('o') &&
        source.includes('a') &&
        !/[wq]a/.test(source)
      ) {
        out[i] = 'a';
      }
      // American English unstressed "-ful", "-est", and "-age" suffixes read naturally as "ful", "est", and "ej"
      if (
        lang === 'en-us' &&
        i === predictions.length - 1 &&
        ipa === 'l' &&
        i >= 2 &&
        predictions[i - 1].ipa === 'ə' &&
        predictions[i - 2].ipa === 'f' &&
        out[i - 1] === 'e' &&
        source.endsWith('ful')
      ) {
        out[i - 1] = 'u';
      }
      if (
        lang === 'en-us' &&
        i === predictions.length - 3 &&
        ipa === 'ɪ' &&
        out[i] === 'i' &&
        predictions[i + 1]?.ipa === 's' &&
        predictions[i + 2]?.ipa === 't' &&
        source.endsWith('est')
      ) {
        out[i] = 'e';
      }
      if (
        lang === 'en-us' &&
        i === predictions.length - 2 &&
        ipa === 'ɪ' &&
        out[i] === 'i' &&
        predictions[i + 1]?.ipa === 'dʒ' &&
        source.endsWith('age')
      ) {
        out[i] = 'e';
      }
      // British RP is non-rhotic: drop phrase-level linking-R after final /ɐ/ (e.g. further away -> fede, shower of -> syauwe)
      if (lang === 'en-gb' && i === predictions.length - 1 && ipa === 'ɹ' && i > 0 && predictions[i - 1].ipa === 'ɐ') {
        out[i] = '';
      }
      // crying: krai-ing -> kraying; flower: flau-e -> flauwe (skip before rhotic /ɚ/ or tense /i/: fire -> faier, ayy -> aii)
      if (vowelNext && next !== 'ɚ' && next !== 'i' && /^[aeɔ]ɪ$/.test(ipa)) out[i] = `${out[i].replace(/[iy]$/, '')}y`;
      if (vowelNext && ipa === 'aʊ') out[i] = `${out[i].replace(/w$/, '')}w`;
      // today, tomorrow, together: the short vowel of “to-” is heard as “u”
      if (i === 1 && ipa === 'ə' && predictions[0].ipa === 't' && source.startsWith('to')) out[i] = 'u';
      // British non-rhotic “for-” before consonant (forget, forgive, forgot, forbid): eSpeak emits f_ə without /ɹ/
      if (lang === 'en-gb' && i === 1 && ipa === 'ə' && predictions[0].ipa === 'f' && source.startsWith('for')) out[i] = 'o';
      // British forever, history: a short vowel before r that is spelled “or”
      if (ipa === 'ə' && next === 'ɹ' && out[i] === 'e') {
        const vowels = extractOrthographicVowelSpans(source.replace(/[^a-z]/g, ''));
        const slot = predictions.slice(0, i).filter((p) => IPA_VOWEL_PREFIX_RE.test(p.ipa)).length;
        const span = vowels[slot];
        if (span?.text === 'o' && source.replace(/[^a-z]/g, '')[span.end] === 'r') out[i] = 'o';
      }
    } else if (lang === 'fr-fr') {
      // Drop word-final eSpeak liaison /n/ immediately after a nasal vowel (mon amour -> mong amur, not mongn)
      if (i === predictions.length - 1 && ipa === 'n' && i > 0 && /^[ɑɛɔœ]̃$/.test(predictions[i - 1].ipa)) {
        out[i] = '';
      }
    } else if (lang === 'de') {
      // German diminutive/cluster devoicing of /d/ before palatal /ç/ (e.g. mädchen -> metkhen) without over-devoicing voiced stops
      if (out[i] === 'd' && next === 'ç') out[i] = 't';
      // German /aʊ/ before nasals reads as “au” (Baum -> baum, kaum -> kaum), never English “aw”
      if (ipa === 'aʊ' && out[i] === 'aw') out[i] = 'au';
    } else if (lang === 'it') {
      const vowelBefore = i > 0 && IPA_VOWEL_PREFIX_RE.test(predictions[i - 1].ipa);
      const plainI = ipa === 'i' && !predictions[i].primaryStress;
      if (vowelNext && out[i] === 'i' && plainI && vowelBefore) out[i] = 'y';
      if (/^(?:rː|dʒː|bː)$/.test(ipa) && out[i].length === 1) out[i] += out[i];
    }

    // Collapse accidental doubled palatal glide across adjacent graphemes (e.g. fr-fr chuchoter ʃ_y -> sy + yu -> syu)
    if (i > 0 && out[i - 1].endsWith('y') && out[i].startsWith('y')) {
      out[i] = out[i].slice(1);
    }
  }
  return out;
}

/**
 * Formats ONNX phoneme predictions into natural, hyphen-free, diacritic-free
 * casual Indonesian ('Dugong') reading text while preserving natural capitalization.
 */
export function buildCasualReadingWord(
  rawPredictions: PhonemePrediction[],
  lang: DetectedLanguageId,
  sourceText: string,
  readingStyle: ReadingStyle = 'santai'
): string {
  // Pass Indonesian words through completely untouched
  if (lang === 'id') {
    return sourceText;
  }

  const normalizedSource = sourceText.trim().toLowerCase().replace(/[’‘`]/g, "'");
  const isEnglish = lang === 'en-us' || lang === 'en-gb';

  let smoothed = '';
  if (lang === 'en-us' && readingStyle === 'santai' && EN_EASY_OVERRIDES[normalizedSource]) {
    smoothed = EN_EASY_OVERRIDES[normalizedSource];
  } else {
    const rawGraphemes = applySoundRules(
      rawPredictions,
      lang === 'en-us'
        ? applyEnUsOrthographyPostPass(rawPredictions, sourceText)
        : rawPredictions.map((p) => p.grapheme),
      lang,
      sourceText
    );
    const joined = rawGraphemes
      .join('')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

    if (!joined) {
      return toAsciiLower(sourceText) || sourceText;
    }

    smoothed = joined;

    // Smooth word-final syllabic consonant clusters for Indonesian readability (e.g., rythme -> ritem)
    smoothed = smoothed
      .replace(/([bcdfghjklmnpqrstvwxyz])tm$/, '$1tem')
      .replace(/^ritm$/, 'ritem')
      .replace(/([aeiou])([bcdfghjklmnpqrstvwxyz])bl$/, '$1$2bel')
      .replace(/([aeiou])zm$/, '$1zem')
      .replace(/([aeiou])sm$/, '$1sem');

    // Progressive voiceless obstruent assimilation & eliminate unnatural `eo` in English outputs
    if (isEnglish) {
      smoothed = smoothed
        .replace(/([ptkf])z$/, '$1s')
        .replace(/yeo/g, 'ya')
        .replace(/weo/g, 'wa')
        .replace(/eo/g, 'a');
      if (lang === 'en-us') {
        smoothed = smoothed
          .replace(/^bere$/, 'beder')
          .replace(/^neve$/, 'never');
      }
    }
  }

  // Preserve sentence/proper-noun initial capital when source starts with uppercase A-Z
  const startsUpper = /^[A-Z]/.test(sourceText);
  if (startsUpper && smoothed.length > 0) {
    smoothed = smoothed[0].toUpperCase() + smoothed.slice(1);
  }

  return smoothed;
}

export function buildWordSyllables(
  rawPredictions: PhonemePrediction[],
  lang: DetectedLanguageId,
  sourceText: string,
  readingStyle: ReadingStyle = 'santai'
): SyllableUnit[] {
  const reading = buildCasualReadingWord(rawPredictions, lang, sourceText, readingStyle);
  return [
    {
      text: reading,
      stressed: false,
      spans: [{ text: reading, ipa: '', foreignScore: 0, hint: null }],
    },
  ];
}

export function formatSyllableText(text: string, _stressed: boolean, _style: StressStyle): string {
  return text;
}

export function formatWordString(syllables: SyllableUnit[], _style?: StressStyle): string {
  return syllables.map((s) => s.text).join('');
}

export function formatParagraphsForCopy(
  paragraphs: ParagraphResult[],
  _style?: StressStyle
): string {
  return paragraphs
    .map((p) =>
      p.tokens
        .map((tok, idx) => {
          if (tok.kind === 'word') {
            const nextTok = p.tokens[idx + 1];
            const needsGap = nextTok?.kind === 'word';
            return needsGap ? `${tok.word.readingText} ` : tok.word.readingText;
          }
          return tok.text;
        })
        .join('')
    )
    .join('\n');
}
