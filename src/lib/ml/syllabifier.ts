import type {
  DetectedLanguageId,
  ParagraphResult,
  PhonemePrediction,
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

/**
 * Formats ONNX phoneme predictions into natural, hyphen-free, diacritic-free
 * casual Indonesian ('Dugong') reading text while preserving natural capitalization.
 */
export function buildCasualReadingWord(
  rawPredictions: PhonemePrediction[],
  lang: DetectedLanguageId,
  sourceText: string
): string {
  // Pass Indonesian words through completely untouched
  if (lang === 'id') {
    return sourceText;
  }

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

  let smoothed = joined;

  // Smooth word-final syllabic consonant clusters for Indonesian readability (e.g., rythme -> ritem)
  smoothed = smoothed
    .replace(/([bcdfghjklmnpqrstvwxyz])tm$/, '$1tem')
    .replace(/^ritm$/, 'ritem')
    .replace(/([aeiou])([bcdfghjklmnpqrstvwxyz])bl$/, '$1$2bel')
    .replace(/([aeiou])zm$/, '$1zem')
    .replace(/([aeiou])sm$/, '$1sem');

  // Progressive voiceless obstruent assimilation in English -'s/-s endings (Life's -> Laifs)
  if (lang === 'en-us' || lang === 'en-gb') {
    smoothed = smoothed.replace(/([ptkf])z$/, '$1s');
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
  sourceText: string
): SyllableUnit[] {
  const reading = buildCasualReadingWord(rawPredictions, lang, sourceText);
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
        .map((tok) => {
          if (tok.kind === 'word') {
            return tok.word.readingText;
          }
          return tok.text;
        })
        .join('')
    )
    .join('\n');
}
