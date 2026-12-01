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
  show: 'syow',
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
  about: 'ebaut',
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
  down: 'daun',
  proud: 'praud',
};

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
  if (isEnglish && readingStyle === 'santai' && EN_EASY_OVERRIDES[normalizedSource]) {
    smoothed = EN_EASY_OVERRIDES[normalizedSource];
  } else {
    const joined = rawPredictions
      .map((p) => p.grapheme)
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
        .replace(/eo/g, 'a')
        .replace(/^bere$/, 'beder')
        .replace(/^neve$/, 'never');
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
