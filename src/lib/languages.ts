import type {
  LanguageOption,
  SourceLanguageCode,
  SourceLanguageSelection,
  TargetReaderProfile,
  TargetScript,
} from './types';

export interface TargetScriptOption {
  id: TargetScript;
  flag: string;
  label: string;
  shortBadge: string;
  description: string;
}

export const TARGET_SCRIPT_STORAGE_KEY = 'dugongin-target-script';

export const DEFAULT_TARGET_SCRIPT: TargetScript = 'id';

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

export function isValidTargetScript(value: unknown): value is TargetScript {
  return (
    value === 'id' ||
    value === 'ko' ||
    value === 'ja' ||
    value === 'en' ||
    value === 'romaji'
  );
}

export function getTargetScriptOption(script: TargetScript): TargetScriptOption {
  return TARGET_SCRIPT_CHOICES.find((item) => item.id === script) ?? TARGET_SCRIPT_CHOICES[0];
}

export const TARGET_READER_PROFILES: TargetReaderProfile[] = [
  {
    id: 'id',
    label: 'Bahasa Indonesia',
    shortBadge: 'Baca: Bahasa Indonesia',
    modelUrl: '/models/ipa_to_indo.onnx',
    metaUrl: '/models/phoneme_meta.json',
    status: 'active',
  },
  {
    id: 'en',
    label: 'Bahasa Inggris — Segera Hadir',
    shortBadge: 'Read: English',
    modelUrl: '/models/ipa_to_en.onnx',
    metaUrl: '/models/phoneme_meta_en.json',
    status: 'planned',
  },
  {
    id: 'ms',
    label: 'Bahasa Melayu — Segera Hadir',
    shortBadge: 'Baca: Bahasa Melayu',
    modelUrl: '/models/ipa_to_ms.onnx',
    metaUrl: '/models/phoneme_meta_ms.json',
    status: 'planned',
  },
];

export const ACTIVE_TARGET_PROFILE: TargetReaderProfile = TARGET_READER_PROFILES[0];

export const SOURCE_LANGUAGE_CHOICES: {
  code: SourceLanguageSelection;
  label: string;
}[] = [
  { code: 'auto', label: 'Deteksi Otomatis (Bisa Campuran)' },
  { code: 'id', label: 'Indonesia' },
  { code: 'en-us', label: 'Inggris' },
  { code: 'en-gb', label: 'Inggris (UK)' },
  { code: 'es', label: 'Spanyol' },
  { code: 'fr-fr', label: 'Prancis' },
  { code: 'de', label: 'Jerman' },
  { code: 'it', label: 'Italia' },
  { code: 'ko', label: 'Korea' },
  { code: 'ja', label: 'Jepang' },
  { code: 'zh', label: 'Mandarin' },
  { code: 'th', label: 'Thailand' },
  { code: 'tl', label: 'Filipina' },
];

export const SOURCE_LANGUAGES: LanguageOption[] = [
  {
    code: 'id',
    shortCode: 'ID',
    label: 'Indonesia',
    nativeName: 'Bahasa Indonesia',
    espeakVoice: 'id',
    speechLocale: 'id-ID',
    g2pEngineLabel: 'Bahasa Indonesia (Asli)',
    sampleText:
      'Hati-hati di jalan, semoga kita bertemu lagi di lain waktu dalam keadaan bahagia.',
  },
  {
    code: 'en-us',
    shortCode: 'EN',
    label: 'Inggris',
    nativeName: 'English',
    espeakVoice: 'en-us',
    speechLocale: 'en-US',
    g2pEngineLabel: 'eSpeak-NG WASM',
    sampleText:
      "Give me a sign, take my hand we'll be fine\nPromise I won't let you down\nJust know that you don't have to do this alone\nBecause I know I can treat you better than he can",
  },
  {
    code: 'en-gb',
    shortCode: 'EN-GB',
    label: 'Inggris (UK)',
    nativeName: 'English (UK)',
    espeakVoice: 'en-gb',
    speechLocale: 'en-GB',
    g2pEngineLabel: 'eSpeak-NG WASM',
    sampleText:
      'Good morning from London. Rather than rushing through the bath and breakfast, take a calm moment to enjoy coffee.',
  },
  {
    code: 'es',
    shortCode: 'ES',
    label: 'Spanyol',
    nativeName: 'Español',
    espeakVoice: 'es',
    speechLocale: 'es-ES',
    g2pEngineLabel: 'eSpeak-NG WASM',
    sampleText:
      'Buenos días, señor. Me gustaría pedir un café con leche y escuchar guitarra española en la plaza.',
  },
  {
    code: 'fr-fr',
    shortCode: 'FR',
    label: 'Prancis',
    nativeName: 'Français',
    espeakVoice: 'fr',
    speechLocale: 'fr-FR',
    g2pEngineLabel: 'eSpeak-NG WASM',
    sampleText:
      'Bonjour, je suis très heureux de voir la lune briller sur la montagne.\n\nDans cette rue paisible, chaque mot résonne avec douceur et rythme.',
  },
  {
    code: 'de',
    shortCode: 'DE',
    label: 'Jerman',
    nativeName: 'Deutsch',
    espeakVoice: 'de',
    speechLocale: 'de-DE',
    g2pEngineLabel: 'eSpeak-NG WASM',
    sampleText:
      'Über die alte Brücke gehen wir langsam durch die Straße. Ich möchte ein schönes Buch über Physik und kaltes Wasser bestellen.',
  },
  {
    code: 'it',
    shortCode: 'IT',
    label: 'Italia',
    nativeName: 'Italiano',
    espeakVoice: 'it',
    speechLocale: 'it-IT',
    g2pEngineLabel: 'eSpeak-NG WASM',
    sampleText:
      'Buongiorno famiglia! Oggi prepariamo gli gnocchi freschi con funghi e poi facciamo una passeggiata in piazza sotto il cielo azzurro.',
  },
  {
    code: 'ko',
    shortCode: 'KO',
    label: 'Korea',
    nativeName: '한국어',
    espeakVoice: 'ko',
    speechLocale: 'ko-KR',
    g2pEngineLabel: 'Hangul Jamo G2P',
    sampleText:
      '안녕하세요, 만나서 반갑습니다. 오늘 서울 날씨가 정말 맑고 따뜻해서 한국 음식을 먹으러 가고 싶어요.',
  },
  {
    code: 'ja',
    shortCode: 'JA',
    label: 'Jepang',
    nativeName: '日本語',
    espeakVoice: 'ja',
    speechLocale: 'ja-JP',
    g2pEngineLabel: 'Kuromoji + Kana IPA',
    sampleText:
      'おはようございます。今日は東京の新幹線に乗って、富士山を見に行きます。',
  },
  {
    code: 'zh',
    shortCode: 'ZH',
    label: 'Mandarin',
    nativeName: '中文',
    espeakVoice: 'cmn',
    speechLocale: 'zh-CN',
    g2pEngineLabel: 'Mandarin Easy Lyrics',
    sampleText: '你好，谢谢你一直陪伴我。月亮代表我的心。',
  },
  {
    code: 'th',
    shortCode: 'TH',
    label: 'Thailand',
    nativeName: 'ภาษาไทย',
    espeakVoice: 'th',
    speechLocale: 'th-TH',
    g2pEngineLabel: 'Thai Easy Lyrics',
    sampleText:
      'สวัสดีครับ วันนี้คิดถึงเธอมากเลย ไม่เป็นไรนะ ฉันอยู่ตรงนี้เสมอ',
  },
  {
    code: 'tl',
    shortCode: 'TL',
    label: 'Filipina',
    nativeName: 'Filipino / Tagalog',
    espeakVoice: 'tl',
    speechLocale: 'fil-PH',
    g2pEngineLabel: 'Filipino Easy Lyrics',
    sampleText:
      "Mahal kita, kumusta ka na? Mga alaala'y nasa puso ko pa rin habang umuulan sa Manila.",
  },
];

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
