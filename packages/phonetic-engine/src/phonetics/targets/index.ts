import type { DetectedLanguageId, PhonemePrediction, ReadingStyle, TargetScript } from '../../types';
import { renderToEnglishPhonics } from './toEnglishPhonics';
import { renderToHangul } from './toHangul';
import { renderToIndonesian, type TargetWordRenderResult } from './toIndonesian';
import { renderToKatakana } from './toKatakana';
import { renderToRomaji } from './toRomaji';

export interface RenderTargetWordInput {
  targetScript: TargetScript;
  ipa: string;
  predictions: PhonemePrediction[];
  lang: DetectedLanguageId;
  surface: string;
  readingStyle: ReadingStyle;
  nativeEasyReading: string | null;
  nativeJapaneseReading?: string;
}

/**
 * Dispatcher for the Two-Step Phonetic Pipeline (`Source -> IPA/G2P -> Target Script`).
 */
export function renderWordForTargetScript({
  targetScript,
  ipa,
  predictions,
  lang,
  surface,
  readingStyle,
  nativeEasyReading,
  nativeJapaneseReading,
}: RenderTargetWordInput): TargetWordRenderResult {
  switch (targetScript) {
    case 'ko':
      return renderToHangul(ipa, lang, surface);
    case 'ja':
      return renderToKatakana(ipa, lang, surface, nativeJapaneseReading);
    case 'en':
      return renderToEnglishPhonics(ipa, lang, surface, nativeJapaneseReading);
    case 'romaji':
      return renderToRomaji(ipa, lang, surface, nativeJapaneseReading);
    case 'id':
    default:
      return renderToIndonesian(predictions, lang, surface, readingStyle, nativeEasyReading);
  }
}

export type { TargetWordRenderResult };
