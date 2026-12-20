import {
  ACTIVE_TARGET_PROFILE,
  DEFAULT_TARGET_SCRIPT,
  LANGUAGE_ENGINE_BY_CODE,
  LANGUAGE_ENGINE_PROFILES,
  SOURCE_LANGUAGE_CODES,
  TARGET_READER_ENGINE_PROFILES,
  TARGET_SCRIPT_IDS,
  isValidTargetScript,
  type G2PEngineId,
} from '@dugongin/phonetic-engine/language-profiles';
import type {
  LanguageOption,
  SourceLanguageCode,
  SourceLanguageSelection,
  TargetReaderProfile,
  TargetScript,
} from './types';

export {
  ACTIVE_TARGET_PROFILE,
  DEFAULT_TARGET_SCRIPT,
  LANGUAGE_ENGINE_BY_CODE,
  LANGUAGE_ENGINE_PROFILES,
  SOURCE_LANGUAGE_CODES,
  TARGET_READER_ENGINE_PROFILES,
  TARGET_SCRIPT_IDS,
  isValidTargetScript,
};

export interface TargetScriptOption {
  id: TargetScript;
  flag: string;
  label: string;
  shortBadge: string;
  description: string;
}

export const TARGET_SCRIPT_STORAGE_KEY = 'targetScript';

export const TARGET_SCRIPT_CHOICES: TargetScriptOption[] = [
  {
    id: 'id',
    flag: '🇮🇩',
    label: '🇮🇩 Bahasa Indonesia (Lafal Santai)',
    shortBadge: 'Baca: Bahasa Indonesia',
    description: 'Ejaan santai bahasa Indonesia',
  },
  {
    id: 'ko',
    flag: '🇰🇷',
    label: '🇰🇷 Hangul (한글)',
    shortBadge: 'Baca: 한글 Hangul',
    description: 'Transliterasi ke blok huruf Korea',
  },
  {
    id: 'ja',
    flag: '🇯🇵',
    label: '🇯🇵 Katakana (カタカナ)',
    shortBadge: 'Baca: カタカナ Katakana',
    description: 'Transliterasi ke Katakana Jepang',
  },
  {
    id: 'en',
    flag: '🇬🇧',
    label: '🇬🇧 English Phonics',
    shortBadge: 'Read: English Phonics',
    description: 'Ejaan fonetik pembaca bahasa Inggris',
  },
  {
    id: 'romaji',
    flag: '🌐',
    label: '🌐 Romaji / Alfabet Standar',
    shortBadge: 'Baca: Romaji Standar',
    description: 'Romanisasi standar tanpa diakritik',
  },
];

export function getTargetScriptOption(script: TargetScript): TargetScriptOption {
  return TARGET_SCRIPT_CHOICES.find((item) => item.id === script) ?? TARGET_SCRIPT_CHOICES[0];
}

const TARGET_READER_UI_META: Record<string, { label: string; shortBadge: string }> = {
  id: {
    label: 'Bahasa Indonesia',
    shortBadge: 'Baca: Bahasa Indonesia',
  },
  en: {
    label: 'Bahasa Inggris — Segera Hadir',
    shortBadge: 'Read: English',
  },
  ms: {
    label: 'Bahasa Melayu — Segera Hadir',
    shortBadge: 'Baca: Bahasa Melayu',
  },
};

export const TARGET_READER_PROFILES: TargetReaderProfile[] =
  TARGET_READER_ENGINE_PROFILES.map((profile) => ({
    ...profile,
    ...(TARGET_READER_UI_META[profile.id] ?? {
      label: profile.id,
      shortBadge: profile.id,
    }),
  }));

const G2P_ENGINE_UI_LABELS: Record<G2PEngineId, string> = {
  'native-id': 'Bahasa Indonesia (Asli)',
  'espeak-wasm': 'eSpeak-NG WASM',
  'hangul-jamo': 'Hangul Jamo G2P',
  'kuromoji-kana': 'Kuromoji + Kana IPA',
  'zh-rules': 'Mandarin Easy Lyrics',
  'th-rules': 'Thai Easy Lyrics',
  'tl-rules': 'Filipino Easy Lyrics',
};

const SOURCE_LANGUAGE_UI_META: Record<
  SourceLanguageCode,
  { label: string; nativeName: string; sampleText: string }
> = {
  id: {
    label: 'Indonesia',
    nativeName: 'Bahasa Indonesia',
    sampleText:
      'Hati-hati di jalan, semoga kita bertemu lagi di lain waktu dalam keadaan bahagia.',
  },
  'en-us': {
    label: 'Inggris',
    nativeName: 'English',
    sampleText:
      "Give me a sign, take my hand we'll be fine\nPromise I won't let you down\nJust know that you don't have to do this alone\nBecause I know I can treat you better than he can",
  },
  'en-gb': {
    label: 'Inggris (UK)',
    nativeName: 'English (UK)',
    sampleText:
      'Good morning from London. Rather than rushing through the bath and breakfast, take a calm moment to enjoy coffee.',
  },
  es: {
    label: 'Spanyol',
    nativeName: 'Español',
    sampleText:
      'Buenos días, señor. Me gustaría pedir un café con leche y escuchar guitarra española en la plaza.',
  },
  'fr-fr': {
    label: 'Prancis',
    nativeName: 'Français',
    sampleText:
      'Bonjour, je suis très heureux de voir la lune briller sur la montagne.\n\nDans cette rue paisible, chaque mot résonne avec douceur et rythme.',
  },
  de: {
    label: 'Jerman',
    nativeName: 'Deutsch',
    sampleText:
      'Über die alte Brücke gehen wir langsam durch die Straße. Ich möchte ein schönes Buch über Physik und kaltes Wasser bestellen.',
  },
  it: {
    label: 'Italia',
    nativeName: 'Italiano',
    sampleText:
      'Buongiorno famiglia! Oggi prepariamo gli gnocchi freschi con funghi e poi facciamo una passeggiata in piazza sotto il cielo azzurro.',
  },
  ko: {
    label: 'Korea',
    nativeName: '한국어',
    sampleText:
      '안녕하세요, 만나서 반갑습니다. 오늘 서울 날씨가 정말 맑고 따뜻해서 한국 음식을 먹으러 가고 싶어요.',
  },
  ja: {
    label: 'Jepang',
    nativeName: '日本語',
    sampleText:
      'おはようございます。今日は東京の新幹線に乗って、富士山を見に行きます。',
  },
  zh: {
    label: 'Mandarin',
    nativeName: '中文',
    sampleText: '你好，谢谢你一直陪伴我。月亮代表我的心。',
  },
  th: {
    label: 'Thailand',
    nativeName: 'ภาษาไทย',
    sampleText:
      'สวัสดีครับ วันนี้คิดถึงเธอมากเลย ไม่เป็นไรนะ ฉันอยู่ตรงนี้เสมอ',
  },
  tl: {
    label: 'Filipina',
    nativeName: 'Filipino / Tagalog',
    sampleText:
      "Mahal kita, kumusta ka na? Mga alaala'y nasa puso ko pa rin habang umuulan sa Manila.",
  },
};

export const SOURCE_LANGUAGE_CHOICES: {
  code: SourceLanguageSelection;
  label: string;
}[] = [
  { code: 'auto', label: 'Deteksi Otomatis (Bisa Campuran)' },
  ...SOURCE_LANGUAGE_CODES.map((code) => ({
    code,
    label: SOURCE_LANGUAGE_UI_META[code].label,
  })),
];

export const SOURCE_LANGUAGES: LanguageOption[] = LANGUAGE_ENGINE_PROFILES.map(
  (engine) => ({
    code: engine.code,
    shortCode: engine.shortCode,
    espeakVoice: engine.espeakVoice,
    speechLocale: engine.speechLocale,
    g2pEngineLabel: G2P_ENGINE_UI_LABELS[engine.g2pEngineId],
    ...SOURCE_LANGUAGE_UI_META[engine.code],
  })
);

export const LANGUAGE_BY_CODE: Record<SourceLanguageCode, LanguageOption> =
  Object.fromEntries(SOURCE_LANGUAGES.map((lang) => [lang.code, lang])) as Record<
    SourceLanguageCode,
    LanguageOption
  >;

export interface QuickExampleItem {
  id: string;
  label: string;
  lang: SourceLanguageSelection;
  text: string;
}

export const QUICK_EXAMPLES: QuickExampleItem[] = [
  {
    id: 'ex-treat-you-better',
    label: 'Lirik Inggris (Treat You Better)',
    lang: 'auto',
    text: "Give me a sign, take my hand we'll be fine\nPromise I won't let you down\nJust know that you don't have to do this alone\nBecause I know I can treat you better than he can",
  },
  {
    id: 'ex-kpop-mix',
    label: 'Campuran Korea + Inggris',
    lang: 'auto',
    text: "사랑해 baby don't stop tonight\n오늘 밤 we'll be fine",
  },
  {
    id: 'ex-id-fr-mix',
    label: 'Campuran Indonesia + Prancis',
    lang: 'auto',
    text: "Gue mau bilang je t'aime banget, merci beaucoup ya!",
  },
  {
    id: 'ex-fr',
    label: 'Kutipan Prancis',
    lang: 'auto',
    text: 'Bonjour, je suis très heureux de voir la lune briller sur la montagne.\n\nDans cette rue paisible, chaque mot résonne avec douceur et rythme.',
  },
  {
    id: 'ex-ja',
    label: 'Kalimat Jepang',
    lang: 'auto',
    text: 'おはようございます。今日は東京の新幹線に乗って、富士山を見に行きます。',
  },
  {
    id: 'ex-th',
    label: 'Kalimat Thailand',
    lang: 'auto',
    text: 'สวัสดีครับ วันนี้ฉันคิดถึงเธอมากเลย\nไม่เป็นไรนะ เพราะยังมีฉันอยู่ตรงนี้เสมอ',
  },
  {
    id: 'ex-tpop-mix',
    label: 'Campuran Thailand + Inggris',
    lang: 'auto',
    text: "รักเธอมากเลย tonight don't fade away\nขอแค่เธอยิ้มก็พอ I will be fine",
  },
  {
    id: 'ex-tl',
    label: 'Kalimat Filipina (Tagalog)',
    lang: 'auto',
    text: "Hindi man araw-araw na nakangiti\nMga alaala'y ibabaon, kalakip ang tamis ng kahapon",
  },
  {
    id: 'ex-taglish-mix',
    label: 'Campuran Filipina + Inggris',
    lang: 'auto',
    text: "It's been raining in Manila, hindi ka ba nilalamig?\nSo, I'll be waiting in Manila kahit 'di ka na babalik",
  },
  {
    id: 'ex-id',
    label: 'Lirik Indonesia',
    lang: 'id',
    text: 'Hati-hati di jalan, sebab kau terlalu indah\nSemoga kita bertemu lagi di lain waktu',
  },
];
