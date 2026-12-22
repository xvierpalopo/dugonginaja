export type SourceLanguageCode =
  | 'id'
  | 'es'
  | 'en-us'
  | 'en-gb'
  | 'fr-fr'
  | 'de'
  | 'it'
  | 'ko'
  | 'ja'
  | 'zh'
  | 'th'
  | 'tl'
  | 'ar'
  | 'ru'
  | 'pt'
  | 'nl'
  | 'vi';

export type SourceLanguageSelection = 'auto' | SourceLanguageCode;

export type DetectedLanguageId = SourceLanguageCode;

export type StressStyle = 'kapital' | 'bold' | 'clean';

export type ReadingStyle = 'santai' | 'rapi';

export type TargetScript = 'id' | 'ko' | 'ja' | 'en' | 'romaji';

export type SoramimiTargetLang =
  | 'id'
  | 'en'
  | 'es'
  | 'fr'
  | 'de'
  | 'it'
  | 'ko'
  | 'ja'
  | 'zh'
  | 'th'
  | 'tl';

export interface SoramimiWordMatch {
  surface: string;
  reading?: string;
  phonemes: string;
}

export interface SoramimiCandidate {
  text: string;
  reading?: string;
  words: SoramimiWordMatch[];
  score: number;
}

export interface SoramimiLineResult {
  targetLang: SoramimiTargetLang;
  inputPhonemes: string;
  candidates: SoramimiCandidate[];
}

export interface SoramimiBatchResult {
  targetLang: SoramimiTargetLang;
  lines: SoramimiLineResult[];
  detectedLanguages: DetectedLanguageId[];
  detectedLabel: string;
  primarySpeechLocale: string;
  durationMs: number;
}

export interface TargetReaderEngineProfile {
  id: string;
  modelUrl: string;
  metaUrl: string;
  status: 'active' | 'planned';
}

export interface SourceToken {
  kind: 'word' | 'punct' | 'space';
  text: string;
  startOffset: number;
  endOffset: number;
  wordIndex: number | null;
  detectedLang?: DetectedLanguageId;
}

export interface G2PWord {
  wordIndex: number;
  surface: string;
  ipa: string;
  lang: DetectedLanguageId;
  nativeReading?: string;
}

export interface ForeignHint {
  ipa: string;
  grapheme: string;
  distance: number;
  tip: string;
}

export interface PhonemePrediction {
  ipa: string;
  grapheme: string;
  isVowel: boolean;
  primaryStress: boolean;
  secondaryStress: boolean;
  foreignScore: number;
  hint: ForeignHint | null;
}

export interface GraphemeSpan {
  text: string;
  ipa: string;
  foreignScore: number;
  hint: ForeignHint | null;
}

export interface SyllableUnit {
  text: string;
  stressed: boolean;
  spans: GraphemeSpan[];
}

export interface AlignedWord {
  wordIndex: number;
  sourceText: string;
  readingText: string;
  detectedLang: DetectedLanguageId;
  isProtectedEntity?: boolean;
  isCustomOverride?: boolean;
  ipa: string;
  syllables: SyllableUnit[];
  hasForeignSound: boolean;
}

export type OutputToken =
  | {
      kind: 'word';
      word: AlignedWord;
    }
  | {
      kind: 'punct' | 'space';
      text: string;
    };

export interface ParagraphResult {
  paragraphIndex: number;
  tokens: OutputToken[];
}

export interface EngineStatus {
  g2pReady: boolean;
  onnxReady: boolean;
  kuromojiState: 'idle' | 'loading' | 'ready' | 'fallback';
  lastInferenceMs: number | null;
  error: string | null;
}

export interface PipelineResult {
  paragraphs: ParagraphResult[];
  sourceParagraphs: SourceToken[][];
  wordCount: number;
  durationMs: number;
  g2pEngineUsed: string;
  detectedLanguages: DetectedLanguageId[];
  detectedLabel: string;
  primarySpeechLocale: string;
}
