import { ENGINE_ASSET_PATHS } from './asset-url';
import type {
  SourceLanguageCode,
  TargetReaderEngineProfile,
  TargetScript,
} from './types';

export type G2PEngineId =
  | 'native-id'
  | 'espeak-wasm'
  | 'hangul-jamo'
  | 'kuromoji-kana'
  | 'zh-rules'
  | 'th-rules'
  | 'tl-rules'
  | 'ar-rules'
  | 'ru-rules'
  | 'pt-rules'
  | 'nl-rules'
  | 'vi-rules';

export interface LanguageEngineProfile {
  code: SourceLanguageCode;
  shortCode: string;
  espeakVoice: string;
  speechLocale: string;
  g2pEngineId: G2PEngineId;
}

export const TARGET_SCRIPT_IDS: readonly TargetScript[] = [
  'id',
  'ko',
  'ja',
  'en',
  'romaji',
];

export const DEFAULT_TARGET_SCRIPT: TargetScript = 'id';

export function isValidTargetScript(value: unknown): value is TargetScript {
  return (
    value === 'id' ||
    value === 'ko' ||
    value === 'ja' ||
    value === 'en' ||
    value === 'romaji'
  );
}

export const TARGET_READER_ENGINE_PROFILES: TargetReaderEngineProfile[] = [
  {
    id: 'id',
    modelUrl: ENGINE_ASSET_PATHS.ipaToIndo,
    metaUrl: ENGINE_ASSET_PATHS.phonemeMeta,
    status: 'active',
  },
  {
    id: 'en',
    modelUrl: ENGINE_ASSET_PATHS.ipaToEn,
    metaUrl: ENGINE_ASSET_PATHS.phonemeMetaEn,
    status: 'planned',
  },
  {
    id: 'ms',
    modelUrl: ENGINE_ASSET_PATHS.ipaToMs,
    metaUrl: ENGINE_ASSET_PATHS.phonemeMetaMs,
    status: 'planned',
  },
];

export const ACTIVE_TARGET_PROFILE: TargetReaderEngineProfile =
  TARGET_READER_ENGINE_PROFILES[0];

export const LANGUAGE_ENGINE_PROFILES: LanguageEngineProfile[] = [
  {
    code: 'id',
    shortCode: 'ID',
    espeakVoice: 'id',
    speechLocale: 'id-ID',
    g2pEngineId: 'native-id',
  },
  {
    code: 'en-us',
    shortCode: 'EN',
    espeakVoice: 'en-us',
    speechLocale: 'en-US',
    g2pEngineId: 'espeak-wasm',
  },
  {
    code: 'en-gb',
    shortCode: 'EN-GB',
    espeakVoice: 'en-gb',
    speechLocale: 'en-GB',
    g2pEngineId: 'espeak-wasm',
  },
  {
    code: 'es',
    shortCode: 'ES',
    espeakVoice: 'es',
    speechLocale: 'es-ES',
    g2pEngineId: 'espeak-wasm',
  },
  {
    code: 'fr-fr',
    shortCode: 'FR',
    espeakVoice: 'fr',
    speechLocale: 'fr-FR',
    g2pEngineId: 'espeak-wasm',
  },
  {
    code: 'de',
    shortCode: 'DE',
    espeakVoice: 'de',
    speechLocale: 'de-DE',
    g2pEngineId: 'espeak-wasm',
  },
  {
    code: 'it',
    shortCode: 'IT',
    espeakVoice: 'it',
    speechLocale: 'it-IT',
    g2pEngineId: 'espeak-wasm',
  },
  {
    code: 'ko',
    shortCode: 'KO',
    espeakVoice: 'ko',
    speechLocale: 'ko-KR',
    g2pEngineId: 'hangul-jamo',
  },
  {
    code: 'ja',
    shortCode: 'JA',
    espeakVoice: 'ja',
    speechLocale: 'ja-JP',
    g2pEngineId: 'kuromoji-kana',
  },
  {
    code: 'zh',
    shortCode: 'ZH',
    espeakVoice: 'cmn',
    speechLocale: 'zh-CN',
    g2pEngineId: 'zh-rules',
  },
  {
    code: 'th',
    shortCode: 'TH',
    espeakVoice: 'th',
    speechLocale: 'th-TH',
    g2pEngineId: 'th-rules',
  },
  {
    code: 'tl',
    shortCode: 'TL',
    espeakVoice: 'tl',
    speechLocale: 'fil-PH',
    g2pEngineId: 'tl-rules',
  },
  {
    code: 'ar',
    shortCode: 'AR',
    espeakVoice: 'ar',
    speechLocale: 'ar-SA',
    g2pEngineId: 'ar-rules',
  },
  {
    code: 'ru',
    shortCode: 'RU',
    espeakVoice: 'ru',
    speechLocale: 'ru-RU',
    g2pEngineId: 'ru-rules',
  },
  {
    code: 'pt',
    shortCode: 'PT',
    espeakVoice: 'pt-br',
    speechLocale: 'pt-BR',
    g2pEngineId: 'pt-rules',
  },
  {
    code: 'nl',
    shortCode: 'NL',
    espeakVoice: 'nl',
    speechLocale: 'nl-NL',
    g2pEngineId: 'nl-rules',
  },
  {
    code: 'vi',
    shortCode: 'VI',
    espeakVoice: 'vi',
    speechLocale: 'vi-VN',
    g2pEngineId: 'vi-rules',
  },
];

export const SOURCE_LANGUAGE_CODES: readonly SourceLanguageCode[] =
  LANGUAGE_ENGINE_PROFILES.map((lang) => lang.code);

export const LANGUAGE_ENGINE_BY_CODE: Record<SourceLanguageCode, LanguageEngineProfile> =
  Object.fromEntries(LANGUAGE_ENGINE_PROFILES.map((lang) => [lang.code, lang])) as Record<
    SourceLanguageCode,
    LanguageEngineProfile
  >;
