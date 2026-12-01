import { buildCasualReadingWord, buildWordSyllables } from '../../ml/syllabifier';
import type { DetectedLanguageId, PhonemePrediction, ReadingStyle, SyllableUnit } from '../../types';

export interface TargetWordRenderResult {
  readingText: string;
  syllables: SyllableUnit[];
}

export function buildSingleSpanSyllables(readingText: string): SyllableUnit[] {
  return [
    {
      text: readingText,
      stressed: false,
      spans: [{ text: readingText, ipa: '', foreignScore: 0, hint: null }],
    },
  ];
}

/**
 * Renders Indonesian Easy Lyrics target using the existing ONNX/native Easy Lyrics engine.
 */
export function renderToIndonesian(
  predictions: PhonemePrediction[],
  lang: DetectedLanguageId,
  surface: string,
  readingStyle: ReadingStyle,
  nativeEasyReading: string | null
): TargetWordRenderResult {
  if (nativeEasyReading !== null) {
    return {
      readingText: nativeEasyReading,
      syllables: buildSingleSpanSyllables(nativeEasyReading),
    };
  }

  return {
    readingText: buildCasualReadingWord(predictions, lang, surface, readingStyle),
    syllables: buildWordSyllables(predictions, lang, surface, readingStyle),
  };
}
