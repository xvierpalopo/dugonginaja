import type { G2PWord, ReadingStyle, SourceToken } from '../types';
import { phonemizeSingleEspeakWord } from './espeak';

const THAI_CHAR_RE = /[\u0E00-\u0E7F]/;
const THAI_LETTER_OR_MARK_RE = /[\u0E01-\u0E4E]/;
const LEADING_VOWELS = new Set(['เ', 'แ', 'โ', 'ใ', 'ไ']);
const TONE_MARKS = new Set(['่', '้', '๊', '๋']);
const COMBINING_VOWELS = new Set(['ะ', 'ั', 'า', 'ำ', 'ิ', 'ี', 'ึ', 'ื', 'ุ', 'ู', '็', 'ํ']);
const SONORANTS = new Set(['ง', 'ญ', 'น', 'ม', 'ย', 'ร', 'ล', 'ว']);
const VALID_CLUSTERS = new Set([
  'กร', 'กล', 'กว',
  'ขร', 'ขล', 'ขว',
  'คร', 'คล', 'คว',
  'ตร',
  'ปร', 'ปล',
  'พร', 'พล', 'ผล',
]);
const HO_NAM_SONORANTS = new Set(['ง', 'ญ', 'น', 'ม', 'ย', 'ร', 'ล', 'ว']);
const PREFIX_A_ONSETS = new Set(['ข', 'ฉ', 'ถ', 'ผ', 'ส', 'อ', 'จ', 'ต', 'พ', 'ท', 'ม', 'ศ', 'ช']);

export function hasThai(text: string): boolean {
  return THAI_CHAR_RE.test(text);
}

interface ThaiSyllableResult {
  easy: string;
  ipa: string;
}

/**
 * Curated lexicon for high-frequency Thai words, T-Pop lyric staples, irregular
 * silent-vowel Sanskrit roots, false `ทร` -> `s` clusters, and tricky `อักษรนำ`.
 */
const TH_WORD_OVERRIDES: Record<string, ThaiSyllableResult[]> = {
  // Core greetings & pronouns
  'สวัสดี': [{ easy: 'sa', ipa: 'sa' }, { easy: 'wat', ipa: 'wat' }, { easy: 'di', ipa: 'diː' }],
  'ขอบคุณ': [{ easy: 'kop', ipa: 'kʰɔ̀ːp' }, { easy: 'kun', ipa: 'kʰun' }],
  'ขอโทษ': [{ easy: 'ko', ipa: 'kʰɔ̌ː' }, { easy: 'tot', ipa: 'tʰôːt' }],
  'สบาย': [{ easy: 'sa', ipa: 'sa' }, { easy: 'bai', ipa: 'baːj' }],
  'สบายดี': [{ easy: 'sa', ipa: 'sa' }, { easy: 'bai', ipa: 'baːj' }, { easy: 'di', ipa: 'diː' }],
  'ไม่เป็นไร': [{ easy: 'mai', ipa: 'mâj' }, { easy: 'pen', ipa: 'pen' }, { easy: 'rai', ipa: 'raj' }],
  'เป็นไร': [{ easy: 'pen', ipa: 'pen' }, { easy: 'rai', ipa: 'raj' }],
  'ครับ': [{ easy: 'krap', ipa: 'kʰráp' }],
  'ค่ะ': [{ easy: 'ka', ipa: 'kʰâ' }],
  'คะ': [{ easy: 'ka', ipa: 'kʰá' }],
  'นะ': [{ easy: 'na', ipa: 'ná' }],
  'นะคะ': [{ easy: 'na', ipa: 'ná' }, { easy: 'ka', ipa: 'kʰá' }],
  'นะครับ': [{ easy: 'na', ipa: 'ná' }, { easy: 'krap', ipa: 'kʰráp' }],
  'ฉัน': [{ easy: 'chan', ipa: 'tɕʰǎn' }],
  'เธอ': [{ easy: 'teu', ipa: 'tʰɤː' }],
  'ผม': [{ easy: 'pom', ipa: 'pʰǒm' }],
  'คุณ': [{ easy: 'kun', ipa: 'kʰun' }],
  'เขา': [{ easy: 'kao', ipa: 'kʰǎw' }],
  'เรา': [{ easy: 'rao', ipa: 'raw' }],
  'ตัวเอง': [{ easy: 'tua', ipa: 'tua' }, { easy: 'eng', ipa: 'ʔeːŋ' }],
  'คนเดียว': [{ easy: 'kon', ipa: 'kʰon' }, { easy: 'diao', ipa: 'diaw' }],
  'ด้วยกัน': [{ easy: 'duai', ipa: 'dûaj' }, { easy: 'kan', ipa: 'kan' }],

  // Top lyric words & irregular/silent vowels
  'คิดถึง': [{ easy: 'kit', ipa: 'kʰít' }, { easy: 'teung', ipa: 'tʰɯ̌ŋ' }],
  'จริง': [{ easy: 'jing', ipa: 'tɕiŋ' }],
  'จริงๆ': [{ easy: 'jing', ipa: 'tɕiŋ' }, { easy: 'jing', ipa: 'tɕiŋ' }],
  'ชีวิต': [{ easy: 'chi', ipa: 'tɕʰiː' }, { easy: 'wit', ipa: 'wít' }],
  'หัวใจ': [{ easy: 'hua', ipa: 'hǔa' }, { easy: 'jai', ipa: 'tɕaj' }],
  'ความรัก': [{ easy: 'kwam', ipa: 'kʰwaːm' }, { easy: 'rak', ipa: 'rák' }],
  'รักแรกพบ': [{ easy: 'rak', ipa: 'rák' }, { easy: 'rek', ipa: 'rɛ̂ːk' }, { easy: 'pop', ipa: 'pʰóp' }],
  'อยู่': [{ easy: 'yu', ipa: 'jùː' }],
  'อยาก': [{ easy: 'yak', ipa: 'jàːk' }],
  'อย่าง': [{ easy: 'yang', ipa: 'jàːŋ' }],
  'อย่างนี้': [{ easy: 'yang', ipa: 'jàːŋ' }, { easy: 'ni', ipa: 'níː' }],
  'อย่างนั้น': [{ easy: 'yang', ipa: 'jàːŋ' }, { easy: 'nan', ipa: 'nán' }],
  'อย่า': [{ easy: 'ya', ipa: 'jàː' }],
  'อย่างไร': [{ easy: 'yang', ipa: 'jàːŋ' }, { easy: 'rai', ipa: 'raj' }],
  'ยังไง': [{ easy: 'yang', ipa: 'jaŋ' }, { easy: 'ngai', ipa: 'ŋaj' }],
  'ทำไม': [{ easy: 'tam', ipa: 'tʰam' }, { easy: 'mai', ipa: 'maj' }],
  'เท่าไร': [{ easy: 'tao', ipa: 'tʰâw' }, { easy: 'rai', ipa: 'raj' }],
  'เท่าไหร่': [{ easy: 'tao', ipa: 'tʰâw' }, { easy: 'rai', ipa: 'rài' }],
  'แค่ไหน': [{ easy: 'ke', ipa: 'kʰɛ̂ː' }, { easy: 'nai', ipa: 'nǎj' }],
  'อะไร': [{ easy: 'a', ipa: 'ʔa' }, { easy: 'rai', ipa: 'raj' }],
  'อร่อย': [{ easy: 'a', ipa: 'ʔa' }, { easy: 'roi', ipa: 'rɔ̀j' }],
  'ตลอด': [{ easy: 'ta', ipa: 'ta' }, { easy: 'lɔt', ipa: 'lɔ̀ːt' }].map((x) =>
    x.easy === 'lɔt' ? { easy: 'lot', ipa: x.ipa } : x
  ),
  'ตลอดไป': [{ easy: 'ta', ipa: 'ta' }, { easy: 'lot', ipa: 'lɔ̀ːt' }, { easy: 'pai', ipa: 'paj' }],
  'ตลาด': [{ easy: 'ta', ipa: 'ta' }, { easy: 'lat', ipa: 'làːt' }],
  'ถนน': [{ easy: 'ta', ipa: 'ta' }, { easy: 'non', ipa: 'nǒn' }],
  'ตลก': [{ easy: 'ta', ipa: 'ta' }, { easy: 'lok', ipa: 'lòk' }],
  'สนุก': [{ easy: 'sa', ipa: 'sa' }, { easy: 'nuk', ipa: 'nùk' }],
  'เสมอ': [{ easy: 'sa', ipa: 'sa' }, { easy: 'meu', ipa: 'mɤ̌ː' }],
  'แสดง': [{ easy: 'sa', ipa: 'sa' }, { easy: 'deng', ipa: 'dɛːŋ' }],
  'สลาย': [{ easy: 'sa', ipa: 'sa' }, { easy: 'lai', ipa: 'lǎːj' }],
  'สงบ': [{ easy: 'sa', ipa: 'sa' }, { easy: 'ngop', ipa: 'ŋòp' }],
  'สะอาด': [{ easy: 'sa', ipa: 'sa' }, { easy: 'at', ipa: 'ʔàːt' }],
  'สว่าง': [{ easy: 'sa', ipa: 'sa' }, { easy: 'wang', ipa: 'wàːŋ' }],
  'สะดวก': [{ easy: 'sa', ipa: 'sa' }, { easy: 'duak', ipa: 'dùak' }],
  'สัญญา': [{ easy: 'san', ipa: 'sǎn' }, { easy: 'ya', ipa: 'jaː' }],
  'นิรันดร์': [{ easy: 'ni', ipa: 'ní' }, { easy: 'ran', ipa: 'ran' }],
  'เวลา': [{ easy: 'we', ipa: 'weː' }, { easy: 'la', ipa: 'laː' }],
  'วันนี้': [{ easy: 'wan', ipa: 'wan' }, { easy: 'ni', ipa: 'níː' }],
  'พรุ่งนี้': [{ easy: 'prung', ipa: 'pʰrûŋ' }, { easy: 'ni', ipa: 'níː' }],
  'เมื่อวาน': [{ easy: 'meua', ipa: 'mɯ̂a' }, { easy: 'wan', ipa: 'waːn' }],
  'ตอนนี้': [{ easy: 'ton', ipa: 'tɔːn' }, { easy: 'ni', ipa: 'níː' }],
  'ตอนนั้น': [{ easy: 'ton', ipa: 'tɔːn' }, { easy: 'nan', ipa: 'nán' }],
  'ทันที': [{ easy: 'tan', ipa: 'tʰan' }, { easy: 'ti', ipa: 'tʰiː' }],
  'เรื่องราว': [{ easy: 'reuang', ipa: 'rɯ̂aŋ' }, { easy: 'rao', ipa: 'raːw' }],
  'น้ำตา': [{ easy: 'nam', ipa: 'nám' }, { easy: 'ta', ipa: 'taː' }],
  'น้ำใจ': [{ easy: 'nam', ipa: 'nám' }, { easy: 'jai', ipa: 'tɕaj' }],
  'ซ่อน': [{ easy: 'son', ipa: 'sɔ̂ːn' }],
  'เบอร์โทร': [{ easy: 'beu', ipa: 'bɤː' }, { easy: 'to', ipa: 'tʰoː' }],
  'เบอร์': [{ easy: 'beu', ipa: 'bɤː' }],
  'โทร': [{ easy: 'to', ipa: 'tʰoː' }],
  'เปล่า': [{ easy: 'plao', ipa: 'plàːw' }],
  'หรือเปล่า': [{ easy: 'reu', ipa: 'rɯ̌ː' }, { easy: 'plao', ipa: 'plàːw' }],
  'ตั้งใจ': [{ easy: 'tang', ipa: 'tâŋ' }, { easy: 'jai', ipa: 'tɕaj' }],
  'เข้าใจ': [{ easy: 'kao', ipa: 'kʰâw' }, { easy: 'jai', ipa: 'tɕaj' }],
  'มั่นใจ': [{ easy: 'man', ipa: 'mân' }, { easy: 'jai', ipa: 'tɕaj' }],
  'สนใจ': [{ easy: 'son', ipa: 'sǒn' }, { easy: 'jai', ipa: 'tɕaj' }],
  'ดีใจ': [{ easy: 'di', ipa: 'diː' }, { easy: 'jai', ipa: 'tɕaj' }],
  'เสียใจ': [{ easy: 'sia', ipa: 'sǐa' }, { easy: 'jai', ipa: 'tɕaj' }],
  'น้อยใจ': [{ easy: 'noi', ipa: 'nɔ́ːj' }, { easy: 'jai', ipa: 'tɕaj' }],
  'ปลอดภัย': [{ easy: 'plot', ipa: 'plɔ̀ːt' }, { easy: 'pai', ipa: 'pʰaj' }],
  'สวรรค์': [{ easy: 'sa', ipa: 'sa' }, { easy: 'wan', ipa: 'wǎn' }],
  'อารมณ์': [{ easy: 'a', ipa: 'ʔaː' }, { easy: 'rom', ipa: 'rom' }],
  'ธรรมดา': [{ easy: 'tam', ipa: 'tʰam' }, { easy: 'ma', ipa: 'ma' }, { easy: 'da', ipa: 'daː' }],
  'ธรรมชาติ': [{ easy: 'tam', ipa: 'tʰam' }, { easy: 'ma', ipa: 'ma' }, { easy: 'chat', ipa: 'tɕʰâːt' }],
  'ประเทศ': [{ easy: 'pra', ipa: 'pra' }, { easy: 'tet', ipa: 'tʰêːt' }],
  'ประเทศไทย': [{ easy: 'pra', ipa: 'pra' }, { easy: 'tet', ipa: 'tʰêːt' }, { easy: 'tai', ipa: 'tʰaj' }],
  'ไทย': [{ easy: 'tai', ipa: 'tʰaj' }],
  'กรุงเทพ': [{ easy: 'krung', ipa: 'kruŋ' }, { easy: 'tep', ipa: 'tʰêːp' }],
  'กรุงเทพฯ': [{ easy: 'krung', ipa: 'kruŋ' }, { easy: 'tep', ipa: 'tʰêːp' }],
  'กรุงเทพมหานคร': [
    { easy: 'krung', ipa: 'kruŋ' },
    { easy: 'tep', ipa: 'tʰêːp' },
    { easy: 'ma', ipa: 'ma' },
    { easy: 'ha', ipa: 'hǎː' },
    { easy: 'na', ipa: 'ná' },
    { easy: 'kon', ipa: 'kʰɔːn' },
  ],

  // False `ทร` clusters (`s`) & silent trailing short-vowel Sanskrit words
  'ทราบ': [{ easy: 'sap', ipa: 'sâːp' }],
  'ทราย': [{ easy: 'sai', ipa: 'saːj' }],
  'ทรง': [{ easy: 'song', ipa: 'soŋ' }],
  'ทรัพย์': [{ easy: 'sap', ipa: 'sáp' }],
  'ทรุด': [{ easy: 'sut', ipa: 'sút' }],
  'แทรก': [{ easy: 'sek', ipa: 'sɛ̂ːk' }],
  'ทรวง': [{ easy: 'suang', ipa: 'suaŋ' }],
  'ทรมาน': [{ easy: 'to', ipa: 'tʰɔː' }, { easy: 'ra', ipa: 'rá' }, { easy: 'man', ipa: 'maːn' }],
  'เศร้า': [{ easy: 'sao', ipa: 'sâw' }],
  'สร้าง': [{ easy: 'sang', ipa: 'sâːŋ' }],
  'สร้อย': [{ easy: 'soi', ipa: 'sɔ̂j' }],
  'เหตุ': [{ easy: 'het', ipa: 'hèːt' }],
  'ชาติ': [{ easy: 'chat', ipa: 'tɕʰâːt' }],
  'ธาตุ': [{ easy: 'tat', ipa: 'tʰâːt' }],
  'ญาติ': [{ easy: 'yat', ipa: 'jâːt' }],
  'ประวัติ': [{ easy: 'pra', ipa: 'pra' }, { easy: 'wat', ipa: 'wàt' }],
  'วิวาห์': [{ easy: 'wi', ipa: 'wí' }, { easy: 'wa', ipa: 'waː' }],
  'พยายาม': [{ easy: 'pa', ipa: 'pʰá' }, { easy: 'ya', ipa: 'jaː' }, { easy: 'yam', ipa: 'jaːm' }],
  'อธิบาย': [{ easy: 'a', ipa: 'ʔa' }, { easy: 'ti', ipa: 'tʰí' }, { easy: 'bai', ipa: 'baːj' }],
  'ฤดู': [{ easy: 'reu', ipa: 'rɯ́' }, { easy: 'du', ipa: 'duː' }],
  'อังกฤษ': [{ easy: 'ang', ipa: 'ʔaŋ' }, { easy: 'krit', ipa: 'krìt' }],
  'ก็': [{ easy: 'ko', ipa: 'kɔ̂ː' }],
  'ก็จะ': [{ easy: 'ko', ipa: 'kɔ̂ː' }, { easy: 'ja', ipa: 'tɕa' }],
  'ก็ได้': [{ easy: 'ko', ipa: 'kɔ̂ː' }, { easy: 'dai', ipa: 'dâːj' }],
  'เฉลย': [{ easy: 'cha', ipa: 'tɕʰa' }, { easy: 'leui', ipa: 'lɤ̌ːj' }],
  'เฉลิม': [{ easy: 'cha', ipa: 'tɕʰa' }, { easy: 'leum', ipa: 'lɤ̌ːm' }],
  'เจริญ': [{ easy: 'ja', ipa: 'tɕa' }, { easy: 'reun', ipa: 'rɤːn' }],
  'เผชิญ': [{ easy: 'pa', ipa: 'pʰa' }, { easy: 'cheun', ipa: 'tɕʰɤːn' }],
  'ไฉน': [{ easy: 'cha', ipa: 'tɕʰa' }, { easy: 'nai', ipa: 'nǎj' }],
  'เฉพาะ': [{ easy: 'cha', ipa: 'tɕʰa' }, { easy: 'po', ipa: 'pʰɔ́' }],
};

const INITIAL_EASY_MAP: Record<string, string> = {
  'ก': 'k',
  'ข': 'k', 'ฃ': 'k', 'ค': 'k', 'ฅ': 'k', 'ฆ': 'k',
  'ง': 'ng',
  'จ': 'j',
  'ฉ': 'ch', 'ช': 'ch', 'ฌ': 'ch',
  'ซ': 's', 'ศ': 's', 'ษ': 's', 'ส': 's',
  'ญ': 'y', 'ย': 'y',
  'ฎ': 'd', 'ด': 'd',
  'ฏ': 't', 'ต': 't',
  'ฐ': 't', 'ฑ': 't', 'ฒ': 't', 'ถ': 't', 'ท': 't', 'ธ': 't',
  'ณ': 'n', 'น': 'n',
  'บ': 'b',
  'ป': 'p',
  'ผ': 'p', 'พ': 'p', 'ภ': 'p',
  'ฝ': 'f', 'ฟ': 'f',
  'ม': 'm',
  'ร': 'r',
  'ล': 'l', 'ฬ': 'l',
  'ว': 'w',
  'ห': 'h', 'ฮ': 'h',
  'อ': '',
};

const INITIAL_IPA_MAP: Record<string, string> = {
  'ก': 'k',
  'ข': 'kʰ', 'ฃ': 'kʰ', 'ค': 'kʰ', 'ฅ': 'kʰ', 'ฆ': 'kʰ',
  'ง': 'ŋ',
  'จ': 'tɕ',
  'ฉ': 'tɕʰ', 'ช': 'tɕʰ', 'ฌ': 'tɕʰ',
  'ซ': 's', 'ศ': 's', 'ษ': 's', 'ส': 's',
  'ญ': 'j', 'ย': 'j',
  'ฎ': 'd', 'ด': 'd',
  'ฏ': 't', 'ต': 't',
  'ฐ': 'tʰ', 'ฑ': 'tʰ', 'ฒ': 'tʰ', 'ถ': 'tʰ', 'ท': 'tʰ', 'ธ': 'tʰ',
  'ณ': 'n', 'น': 'n',
  'บ': 'b',
  'ป': 'p',
  'ผ': 'pʰ', 'พ': 'pʰ', 'ภ': 'pʰ',
  'ฝ': 'f', 'ฟ': 'f',
  'ม': 'm',
  'ร': 'r',
  'ล': 'l', 'ฬ': 'l',
  'ว': 'w',
  'ห': 'h', 'ฮ': 'h',
  'อ': '',
};

const FINAL_EASY_MAP: Record<string, string> = {
  'ก': 'k', 'ข': 'k', 'ค': 'k', 'ฆ': 'k',
  'ง': 'ng',
  'จ': 't', 'ฉ': 't', 'ช': 't', 'ซ': 't', 'ฌ': 't',
  'ฎ': 't', 'ฏ': 't', 'ฐ': 't', 'ฑ': 't', 'ฒ': 't',
  'ด': 't', 'ต': 't', 'ถ': 't', 'ท': 't', 'ธ': 't',
  'ศ': 't', 'ษ': 't', 'ส': 't',
  'น': 'n', 'ณ': 'n', 'ญ': 'n', 'ร': 'n', 'ล': 'n', 'ฬ': 'n',
  'บ': 'p', 'ป': 'p', 'ผ': 'p', 'ฝ': 'p', 'พ': 'p', 'ฟ': 'p', 'ภ': 'p',
  'ม': 'm',
  'ย': 'i',
  'ว': 'o',
};

const FINAL_IPA_MAP: Record<string, string> = {
  'ก': 'k', 'ข': 'k', 'ค': 'k', 'ฆ': 'k',
  'ง': 'ŋ',
  'จ': 't', 'ฉ': 't', 'ช': 't', 'ซ': 't', 'ฌ': 't',
  'ฎ': 't', 'ฏ': 't', 'ฐ': 't', 'ฑ': 't', 'ฒ': 't',
  'ด': 't', 'ต': 't', 'ถ': 't', 'ท': 't', 'ธ': 't',
  'ศ': 't', 'ษ': 't', 'ส': 't',
  'น': 'n', 'ณ': 'n', 'ญ': 'n', 'ร': 'n', 'ล': 'n', 'ฬ': 'n',
  'บ': 'p', 'ป': 'p', 'ผ': 'p', 'ฝ': 'p', 'พ': 'p', 'ฟ': 'p', 'ภ': 'p',
  'ม': 'm',
  'ย': 'j',
  'ว': 'w',
};

function isThaiConsonant(ch: string | undefined): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return code >= 0x0e01 && code <= 0x0e2e;
}

/**
 * Strips `์` (thanthakhat) silent letters and redundant `ฯ`, plus normalizes decomposed `-ำ`.
 */
function preprocessThaiWord(raw: string): string {
  let s = raw.replace(/\u0E4D\u0E32/g, 'ำ').replace(/ฯ+$/g, '');

  // Strip 2-consonant silent endings ending with ์ (e.g. จันทร์, ศาสตร์, สิทธิ์, นิรันดร์, อารมณ์)
  s = s.replace(
    /(?:ทร์|ตร์|ทธ์|ศน์|ษณ์|กษ์|นด์|รณ์|พธ์|มณ์|ณฑ์|ดร์|ค์)/g,
    ''
  );
  // Strip single silent consonant (+ optional silent vowel ิ/ุ) before ์
  s = s.replace(/[\u0E01-\u0E2E][\u0E34\u0E38]?์/g, '');
  // Clean any leftover isolated ์ or pinthu
  s = s.replace(/[์ฺ]/g, '');
  return s;
}

/**
 * Extracts consecutive combining marks (tone marks / mai tai khu) starting at index,
 * normalizing character inspection cleanly.
 */
function skipToneMarks(chars: string[], idx: number): { nextIdx: number; hasTone: boolean } {
  let p = idx;
  let hasTone = false;
  while (p < chars.length && TONE_MARKS.has(chars[p])) {
    hasTone = true;
    p += 1;
  }
  return { nextIdx: p, hasTone };
}

function hasExplicitVowelMarkAfterConsonant(chars: string[], consIdx: number): boolean {
  let p = consIdx + 1;
  while (p < chars.length && TONE_MARKS.has(chars[p])) {
    p += 1;
  }
  if (p >= chars.length) return false;
  return COMBINING_VOWELS.has(chars[p]);
}

/**
 * Checks whether a candidate final consonant `c` at `cIdx` is actually the onset
 * of a subsequent syllable rather than the coda of the current syllable.
 */
function isCodaBoundaryConsonant(chars: string[], cIdx: number): boolean {
  if (cIdx >= chars.length || !isThaiConsonant(chars[cIdx])) return false;
  if (hasExplicitVowelMarkAfterConsonant(chars, cIdx)) {
    return false;
  }
  // Tone mark right on C signals C starts its own syllable rather than acting as coda
  if (cIdx + 1 < chars.length && TONE_MARKS.has(chars[cIdx + 1])) {
    return false;
  }
  const next = chars[cIdx + 1];
  if (!next) return true;
  if (LEADING_VOWELS.has(next)) return true;

  // Check if next char + subsequent char belongs to an implicit/a/o pattern:
  // If after cIdx there is NO further consonant and NO vowel, cIdx is final coda.
  // If after cIdx there is `C_next` that has its own explicit vowel or leading vowel, `cIdx` is coda (e.g. คนดี -> น is coda of คน).
  // If cIdx + 1 is a consonant followed by nothing, `cIdx` belongs to the next CVC syllable (e.g. มนชน -> มน + ชน)!
  if (isThaiConsonant(next)) {
    const afterNext = chars[cIdx + 2];
    if (hasExplicitVowelMarkAfterConsonant(chars, cIdx + 1)) {
      // Check `กร/กล/ปร...`? Already handled at onset; if C2 has explicit vowel (`า`, `-ั`, `-ิ`, etc.), `C1` (`cIdx`) starts NEXT syllable? Wait:
      // Example `เวลา` vs `คนดี`: in `คนดี` (`ค น ด ี`), `ค` already has vowel/onset; `cIdx`=`น`, `next`=`ด` HAS `-ี` -> so `น` IS coda of `คน`!
      return true;
    }
    if (!afterNext || LEADING_VOWELS.has(afterNext)) {
      // Wait: `C_prev` wants `cIdx` as coda if `cIdx` ends, OR if `next` (`cIdx+1`) has NO vowel and word ends right there:
      // Suppose remaining after onset is `น ก` (e.g. `ตก` already consumed onset `ต`, so remaining `ก` had `next===undefined`).
      // What if word has vowel on syllable 1 + `C_x C_y` at end (like `สามคน` -> `ส` + `า` + `ม` + `ค` + `น`)?
      // Here `cIdx` = `ม`, `next` = `ค`, `afterNext` = `น`: afterNext is consonant! So `ม` IS coda of `สาม`, leaving `คน` (`C` + `C`)!
      return true;
    }
    return true;
  }

  return true;
}

function combineEasyVowelAndCoda(vowel: string, codaChar: string): { easy: string; ipaV: string; ipaC: string } {
  const cEasy = FINAL_EASY_MAP[codaChar] ?? '';
  const cIpa = FINAL_IPA_MAP[codaChar] ?? '';

  if (vowel === 'ia' && codaChar === 'ว') {
    return { easy: 'iao', ipaV: 'iaw', ipaC: '' };
  }
  if ((vowel === 'e' || vowel === 'ɛ') && codaChar === 'ว') {
    return { easy: 'eo', ipaV: vowel === 'e' ? 'ew' : 'ɛːw', ipaC: '' };
  }
  if (vowel === 'i' && codaChar === 'ว') {
    return { easy: 'iu', ipaV: 'iw', ipaC: '' };
  }
  if (vowel === 'a' && codaChar === 'ว') {
    return { easy: 'ao', ipaV: 'aːw', ipaC: '' };
  }
  if (vowel === 'a' && codaChar === 'ย') {
    return { easy: 'ai', ipaV: 'aːj', ipaC: '' };
  }
  if ((vowel === 'o' || vowel === 'ɔ') && codaChar === 'ย') {
    return { easy: 'oi', ipaV: 'ɔːj', ipaC: '' };
  }
  if (vowel === 'u' && codaChar === 'ย') {
    return { easy: 'ui', ipaV: 'uj', ipaC: '' };
  }
  if (vowel === 'eu' && codaChar === 'ย') {
    return { easy: 'eui', ipaV: 'ɤːj', ipaC: '' };
  }
  if (vowel === 'eua' && codaChar === 'ย') {
    return { easy: 'euai', ipaV: 'ɯaj', ipaC: '' };
  }
  if (vowel === 'ua' && codaChar === 'ย') {
    return { easy: 'uai', ipaV: 'uaj', ipaC: '' };
  }
  if (vowel === 'e') {
    return { easy: `e${cEasy}`, ipaV: 'e', ipaC: cIpa };
  }
  if (vowel === 'ɛ') {
    return { easy: `e${cEasy}`, ipaV: 'ɛː', ipaC: cIpa };
  }
  if (vowel === 'ɔ') {
    return { easy: `o${cEasy}`, ipaV: 'ɔː', ipaC: cIpa };
  }
  return { easy: `${vowel}${cEasy}`, ipaV: vowel, ipaC: cIpa };
}

function parseInitialAt(
  chars: string[],
  pos: number,
  allowClusterCheck = true,
  hasLeadingVowel = false
): { easyInit: string; ipaInit: string; endConsIdx: number } {
  const c1 = chars[pos];
  const c2 = chars[pos + 1];

  if (!c1 || !isThaiConsonant(c1)) {
    return { easyInit: '', ipaInit: '', endConsIdx: pos - 1 };
  }

  if (allowClusterCheck && c2 && isThaiConsonant(c2)) {
    const pair = c1 + c2;
    const toneOnC1 = pos + 1 < chars.length && TONE_MARKS.has(chars[pos + 1]);

    // Check silent `ห นำ` before sonorant (`ง ญ น ม ย ร ล ว`)
    if (!toneOnC1 && c1 === 'ห' && HO_NAM_SONORANTS.has(c2)) {
      const c2HasTone = pos + 2 < chars.length && TONE_MARKS.has(chars[pos + 2]);
      const c2HasVowel = hasExplicitVowelMarkAfterConsonant(chars, pos + 1);
      const hasMore = pos + 2 < chars.length;
      if (hasLeadingVowel || c2HasTone || c2HasVowel || hasMore) {
        return {
          easyInit: INITIAL_EASY_MAP[c2] ?? '',
          ipaInit: INITIAL_IPA_MAP[c2] ?? '',
          endConsIdx: pos + 1,
        };
      }
    }

    // False clusters (`จร` in จริง, `สร/ศร` -> `s`, `ทร` handled in overrides/false cluster)
    if (pair === 'จร' && hasExplicitVowelMarkAfterConsonant(chars, pos + 1)) {
      return { easyInit: 'j', ipaInit: 'tɕ', endConsIdx: pos + 1 };
    }
    if ((pair === 'สร' || pair === 'ศร') && (hasExplicitVowelMarkAfterConsonant(chars, pos + 1) || pos + 2 < chars.length)) {
      return { easyInit: 's', ipaInit: 's', endConsIdx: pos + 1 };
    }

    // True consonant clusters (`กร กล กว คร คล คว ตร ปร ปล พร พล ผล`)
    if (!toneOnC1 && VALID_CLUSTERS.has(pair)) {
      // Only treat `ว` cluster as cluster onset when `ว` carries a vowel or leads into another vowel (e.g. กว่า, ความ, ควาย),
      // NOT when `ว` is acting as medial `-ua-` before a coda consonant (e.g. ควร -> k + ua + n = kuan)!
      const isWaCluster = c2 === 'ว';
      const afterC2Idx = skipToneMarks(chars, pos + 2).nextIdx;
      const nextAfterC2 = chars[afterC2Idx];
      const nextFollowsVowel = nextAfterC2 && (COMBINING_VOWELS.has(nextAfterC2) || nextAfterC2 === 'ะ' || nextAfterC2 === 'า');

      if (!isWaCluster || nextFollowsVowel || hasExplicitVowelMarkAfterConsonant(chars, pos + 1)) {
        return {
          easyInit: `${INITIAL_EASY_MAP[c1] ?? ''}${INITIAL_EASY_MAP[c2] ?? ''}`,
          ipaInit: `${INITIAL_IPA_MAP[c1] ?? ''}${INITIAL_IPA_MAP[c2] ?? ''}`,
          endConsIdx: pos + 1,
        };
      }
    }
  }

  return {
    easyInit: INITIAL_EASY_MAP[c1] ?? '',
    ipaInit: INITIAL_IPA_MAP[c1] ?? '',
    endConsIdx: pos,
  };
}

/**
 * Parses a cleaned Thai word token into Indonesian Easy Lyrics syllables + IPA.
 */
function parseThaiWordToSyllables(rawWord: string): ThaiSyllableResult[] {
  const override = TH_WORD_OVERRIDES[rawWord];
  if (override) return override;

  // Handle word-ending maiyamok (`เล็กๆ`) cleanly by duplicating base word reading
  if (rawWord.endsWith('ๆ') && rawWord.length > 1) {
    const base = rawWord.replace(/ๆ+$/, '');
    const baseSylls = parseThaiWordToSyllables(base);
    return [...baseSylls, ...baseSylls];
  }

  const cleaned = preprocessThaiWord(rawWord);
  const overrideCleaned = TH_WORD_OVERRIDES[cleaned];
  if (overrideCleaned) return overrideCleaned;

  const chars = Array.from(cleaned);
  const results: ThaiSyllableResult[] = [];
  let pos = 0;

  while (pos < chars.length) {
    const ch = chars[pos];

    // Skip stray marks
    if (TONE_MARKS.has(ch) || COMBINING_VOWELS.has(ch)) {
      pos += 1;
      continue;
    }

    // Special Sanskrit letter ฤ
    if (ch === 'ฤ') {
      if (chars[pos + 1] === 'า') {
        results.push({ easy: 'reu', ipa: 'rɯː' });
        pos += 2;
      } else {
        results.push({ easy: 'reu', ipa: 'rɯ' });
        pos += 1;
      }
      continue;
    }

    // Case 1: Leading vowel (`เ`, `แ`, `โ`, `ใ`, `ไ`)
    if (LEADING_VOWELS.has(ch)) {
      const lead = ch;
      if (pos + 1 >= chars.length || !isThaiConsonant(chars[pos + 1])) {
        pos += 1;
        continue;
      }

      // Check pseudo-cluster อักษรนำ under leading vowel (e.g. เสมอ, แสดง, ไฉน)
      const c1 = chars[pos + 1];
      const c2 = chars[pos + 2];
      if (
        c2 &&
        isThaiConsonant(c2) &&
        !VALID_CLUSTERS.has(c1 + c2) &&
        !(c1 === 'ห' && HO_NAM_SONORANTS.has(c2)) &&
        PREFIX_A_ONSETS.has(c1) &&
        SONORANTS.has(c2) &&
        !hasExplicitVowelMarkAfterConsonant(chars, pos + 1) &&
        !hasExplicitVowelMarkAfterConsonant(chars, pos + 2) &&
        (chars[pos + 3] === 'อ' || chars[pos + 3] === 'ย' || TONE_MARKS.has(chars[pos + 3]) || (lead === 'แ' && isCodaBoundaryConsonant(chars, pos + 3)))
      ) {
        const prefixEasy = INITIAL_EASY_MAP[c1] ?? '';
        const prefixIpa = INITIAL_IPA_MAP[c1] ?? '';
        if (prefixEasy) {
          results.push({ easy: `${prefixEasy}a`, ipa: `${prefixIpa}a` });
        }
        // Rewrite char stream conceptually at pos+1 as `lead` + `c2...`
        chars[pos + 1] = lead;
        pos += 1;
        continue;
      }

      const init = parseInitialAt(chars, pos + 1, true, true);
      let afterInit = skipToneMarks(chars, init.endConsIdx + 1).nextIdx;

      if (lead === 'ใ' || lead === 'ไ') {
        // Optional silent trailing `ย` (`ไทย`)
        let nextPos = afterInit;
        if (chars[nextPos] === 'ย' && !hasExplicitVowelMarkAfterConsonant(chars, nextPos) && nextPos + 1 === chars.length) {
          nextPos += 1;
        }
        results.push({
          easy: `${init.easyInit}ai`,
          ipa: `${init.ipaInit}aj`,
        });
        pos = nextPos;
        continue;
      }

      if (lead === 'โ') {
        if (chars[afterInit] === 'ะ') {
          results.push({ easy: `${init.easyInit}o`, ipa: `${init.ipaInit}o` });
          pos = afterInit + 1;
          continue;
        }
        if (isCodaBoundaryConsonant(chars, afterInit)) {
          const coda = chars[afterInit];
          const comb = combineEasyVowelAndCoda('o', coda);
          results.push({
            easy: `${init.easyInit}${comb.easy}`,
            ipa: `${init.ipaInit}${comb.ipaV}${comb.ipaC}`,
          });
          pos = afterInit + 1;
          continue;
        }
        results.push({ easy: `${init.easyInit}o`, ipa: `${init.ipaInit}oː` });
        pos = afterInit;
        continue;
      }

      if (lead === 'แ') {
        if (chars[afterInit] === 'ะ') {
          results.push({ easy: `${init.easyInit}e`, ipa: `${init.ipaInit}ɛ` });
          pos = afterInit + 1;
          continue;
        }
        if (chars[afterInit] === '็') {
          const codaIdx = afterInit + 1;
          if (isThaiConsonant(chars[codaIdx])) {
            const comb = combineEasyVowelAndCoda('ɛ', chars[codaIdx]);
            results.push({
              easy: `${init.easyInit}${comb.easy}`,
              ipa: `${init.ipaInit}ɛ${comb.ipaC}`,
            });
            pos = codaIdx + 1;
            continue;
          }
          afterInit += 1;
        }
        if (isCodaBoundaryConsonant(chars, afterInit)) {
          const comb = combineEasyVowelAndCoda('ɛ', chars[afterInit]);
          results.push({
            easy: `${init.easyInit}${comb.easy}`,
            ipa: `${init.ipaInit}${comb.ipaV}${comb.ipaC}`,
          });
          pos = afterInit + 1;
          continue;
        }
        results.push({ easy: `${init.easyInit}e`, ipa: `${init.ipaInit}ɛː` });
        pos = afterInit;
        continue;
      }

      // lead === 'เ'
      const v1 = chars[afterInit];
      // `เ-ียะ` / `เ-ีย`
      if (v1 === 'ี') {
        let p = skipToneMarks(chars, afterInit + 1).nextIdx;
        if (chars[p] === 'ย') {
          p += 1;
          if (chars[p] === 'ะ') {
            results.push({ easy: `${init.easyInit}ia`, ipa: `${init.ipaInit}ia` });
            pos = p + 1;
            continue;
          }
          if (isCodaBoundaryConsonant(chars, p)) {
            const comb = combineEasyVowelAndCoda('ia', chars[p]);
            results.push({
              easy: `${init.easyInit}${comb.easy}`,
              ipa: `${init.ipaInit}${comb.ipaV}${comb.ipaC}`,
            });
            pos = p + 1;
            continue;
          }
          results.push({ easy: `${init.easyInit}ia`, ipa: `${init.ipaInit}ia` });
          pos = p;
          continue;
        }
      }

      // `เ-ือะ` / `เ-ือ`
      if (v1 === 'ื') {
        let p = skipToneMarks(chars, afterInit + 1).nextIdx;
        if (chars[p] === 'อ') {
          p += 1;
          if (chars[p] === 'ะ') {
            results.push({ easy: `${init.easyInit}eua`, ipa: `${init.ipaInit}ɯa` });
            pos = p + 1;
            continue;
          }
          if (isCodaBoundaryConsonant(chars, p)) {
            const comb = combineEasyVowelAndCoda('eua', chars[p]);
            results.push({
              easy: `${init.easyInit}${comb.easy}`,
              ipa: `${init.ipaInit}${comb.ipaV}${comb.ipaC}`,
            });
            pos = p + 1;
            continue;
          }
          results.push({ easy: `${init.easyInit}eua`, ipa: `${init.ipaInit}ɯa` });
          pos = p;
          continue;
        }
      }

      // `เ-ิ` (e.g. เดิน, เกิด, เงิน)
      if (v1 === 'ิ') {
        const codaIdx = skipToneMarks(chars, afterInit + 1).nextIdx;
        if (isCodaBoundaryConsonant(chars, codaIdx)) {
          const comb = combineEasyVowelAndCoda('eu', chars[codaIdx]);
          results.push({
            easy: `${init.easyInit}${comb.easy}`,
            ipa: `${init.ipaInit}ɤː${comb.ipaC}`,
          });
          pos = codaIdx + 1;
          continue;
        }
        results.push({ easy: `${init.easyInit}eu`, ipa: `${init.ipaInit}ɤː` });
        pos = codaIdx;
        continue;
      }

      // `เ-าะ`
      if (v1 === 'า' && chars[afterInit + 1] === 'ะ') {
        results.push({ easy: `${init.easyInit}o`, ipa: `${init.ipaInit}ɔ` });
        pos = afterInit + 2;
        continue;
      }

      // `เ-า`
      if (v1 === 'า') {
        results.push({ easy: `${init.easyInit}ao`, ipa: `${init.ipaInit}aw` });
        pos = afterInit + 1;
        continue;
      }

      // `เ-ะ`
      if (v1 === 'ะ') {
        results.push({ easy: `${init.easyInit}e`, ipa: `${init.ipaInit}e` });
        pos = afterInit + 1;
        continue;
      }

      // `เ-็ C`
      if (v1 === '็') {
        const codaIdx = afterInit + 1;
        if (isThaiConsonant(chars[codaIdx])) {
          const comb = combineEasyVowelAndCoda('e', chars[codaIdx]);
          results.push({
            easy: `${init.easyInit}${comb.easy}`,
            ipa: `${init.ipaInit}e${comb.ipaC}`,
          });
          pos = codaIdx + 1;
          continue;
        }
        afterInit += 1;
      }

      // `เ-อะ` / `เ-อ` (open or optional final like เทอม)
      if (chars[afterInit] === 'อ' && !hasExplicitVowelMarkAfterConsonant(chars, afterInit)) {
        const afterO = afterInit + 1;
        if (chars[afterO] === 'ะ') {
          results.push({ easy: `${init.easyInit}eu`, ipa: `${init.ipaInit}ɤ` });
          pos = afterO + 1;
          continue;
        }
        if (isCodaBoundaryConsonant(chars, afterO)) {
          const comb = combineEasyVowelAndCoda('eu', chars[afterO]);
          results.push({
            easy: `${init.easyInit}${comb.easy}`,
            ipa: `${init.ipaInit}ɤː${comb.ipaC}`,
          });
          pos = afterO + 1;
          continue;
        }
        results.push({ easy: `${init.easyInit}eu`, ipa: `${init.ipaInit}ɤː` });
        pos = afterO;
        continue;
      }

      // `เ-ย` (e.g. เลย, เคย) when ย is coda
      if (chars[afterInit] === 'ย' && isCodaBoundaryConsonant(chars, afterInit)) {
        results.push({ easy: `${init.easyInit}eui`, ipa: `${init.ipaInit}ɤːj` });
        pos = afterInit + 1;
        continue;
      }

      // Plain `เ C (+ optional coda)`
      if (isCodaBoundaryConsonant(chars, afterInit)) {
        const comb = combineEasyVowelAndCoda('e', chars[afterInit]);
        results.push({
          easy: `${init.easyInit}${comb.easy}`,
          ipa: `${init.ipaInit}eː${comb.ipaC}`,
        });
        pos = afterInit + 1;
        continue;
      }

      results.push({ easy: `${init.easyInit}e`, ipa: `${init.ipaInit}eː` });
      pos = afterInit;
      continue;
    }

    // Case 2: Consonant-initial syllable
    if (!isThaiConsonant(ch)) {
      pos += 1;
      continue;
    }

    // Special check for silent prefix consonant before another syllable with own explicit vowel
    // (e.g. สบาย, สนุก, ตลาด, ฝรั่ง, สะอาด -> C1 is NOT a cluster with C2, and C2 carries an explicit vowel/tone+vowel)
    const nextRaw = chars[pos + 1];
    if (
      nextRaw &&
      isThaiConsonant(nextRaw) &&
      !VALID_CLUSTERS.has(ch + nextRaw) &&
      !(ch === 'ห' && HO_NAM_SONORANTS.has(nextRaw)) &&
      ch !== 'อ' && // `อ` + `C` could be prefix (`อร่อย`) OR CVC (`อด`), checked right below
      !(nextRaw === 'ว' && pos + 2 < chars.length && isThaiConsonant(chars[pos + 2]) && !hasExplicitVowelMarkAfterConsonant(chars, pos + 1)) &&
      hasExplicitVowelMarkAfterConsonant(chars, pos + 1)
    ) {
      // Wait: distinguish coda vs prefix! At start of syllable before C2 which ALREADY has a vowel:
      // There is NO vowel on C1 (`ch`), and `C2` (`nextRaw`) has a combining vowel (like `-า` in `สบาย` or `-ุ` in `สนุก`).
      // Therefore `ch` CANNOT be a coda; it MUST be a prefix syllable `C1 + a` (`sa bai`, `sa nuk`, `ta lat`, `fa rang`)!
      const pEasy = INITIAL_EASY_MAP[ch] ?? '';
      const pIpa = INITIAL_IPA_MAP[ch] ?? '';
      results.push({ easy: `${pEasy}a`, ipa: `${pIpa}a` });
      pos += 1;
      continue;
    }

    const init = parseInitialAt(chars, pos, true);
    const afterInit = skipToneMarks(chars, init.endConsIdx + 1).nextIdx;
    const v = chars[afterInit];

    // Special `ก็`
    if (ch === 'ก' && v === '็') {
      results.push({ easy: 'ko', ipa: 'kɔ̂ː' });
      pos = afterInit + 1;
      continue;
    }

    // `-ำ`
    if (v === 'ำ') {
      results.push({ easy: `${init.easyInit}am`, ipa: `${init.ipaInit}am` });
      pos = afterInit + 1;
      continue;
    }

    // `-ะ`
    if (v === 'ะ') {
      results.push({ easy: `${init.easyInit}a`, ipa: `${init.ipaInit}a` });
      pos = afterInit + 1;
      continue;
    }

    // `-ั-` (`-ัว`, `-ัวะ`, `-ั + coda`)
    if (v === 'ั') {
      const afterMaiHan = skipToneMarks(chars, afterInit + 1).nextIdx;
      if (chars[afterMaiHan] === 'ว' && !hasExplicitVowelMarkAfterConsonant(chars, afterMaiHan)) {
        if (chars[afterMaiHan + 1] === 'ะ') {
          results.push({ easy: `${init.easyInit}ua`, ipa: `${init.ipaInit}ua` });
          pos = afterMaiHan + 2;
          continue;
        }
        results.push({ easy: `${init.easyInit}ua`, ipa: `${init.ipaInit}ua` });
        pos = afterMaiHan + 1;
        continue;
      }
      if (isThaiConsonant(chars[afterMaiHan])) {
        const comb = combineEasyVowelAndCoda('a', chars[afterMaiHan]);
        results.push({
          easy: `${init.easyInit}${comb.easy}`,
          ipa: `${init.ipaInit}a${comb.ipaC}`,
        });
        pos = afterMaiHan + 1;
        continue;
      }
      results.push({ easy: `${init.easyInit}a`, ipa: `${init.ipaInit}a` });
      pos = afterMaiHan;
      continue;
    }

    // `-า`
    if (v === 'า') {
      const codaIdx = afterInit + 1;
      if (isCodaBoundaryConsonant(chars, codaIdx)) {
        const comb = combineEasyVowelAndCoda('a', chars[codaIdx]);
        results.push({
          easy: `${init.easyInit}${comb.easy}`,
          ipa: `${init.ipaInit}aː${comb.ipaC}`,
        });
        pos = codaIdx + 1;
        continue;
      }
      results.push({ easy: `${init.easyInit}a`, ipa: `${init.ipaInit}aː` });
      pos = codaIdx;
      continue;
    }

    // `-ิ` / `-ี`
    if (v === 'ิ' || v === 'ี') {
      const codaIdx = skipToneMarks(chars, afterInit + 1).nextIdx;
      const ipaLen = v === 'ี' ? 'iː' : 'i';
      if (isCodaBoundaryConsonant(chars, codaIdx)) {
        const comb = combineEasyVowelAndCoda('i', chars[codaIdx]);
        results.push({
          easy: `${init.easyInit}${comb.easy}`,
          ipa: `${init.ipaInit}${ipaLen}${comb.ipaC}`,
        });
        pos = codaIdx + 1;
        continue;
      }
      results.push({ easy: `${init.easyInit}i`, ipa: `${init.ipaInit}${ipaLen}` });
      pos = codaIdx;
      continue;
    }

    // `-ึ` / `-ื`
    if (v === 'ึ' || v === 'ื') {
      let after = skipToneMarks(chars, afterInit + 1).nextIdx;
      const ipaLen = v === 'ื' ? 'ɯː' : 'ɯ';
      if (v === 'ื' && chars[after] === 'อ' && !hasExplicitVowelMarkAfterConsonant(chars, after)) {
        after += 1;
      }
      if (isCodaBoundaryConsonant(chars, after)) {
        const comb = combineEasyVowelAndCoda('eu', chars[after]);
        results.push({
          easy: `${init.easyInit}${comb.easy}`,
          ipa: `${init.ipaInit}${ipaLen}${comb.ipaC}`,
        });
        pos = after + 1;
        continue;
      }
      results.push({ easy: `${init.easyInit}eu`, ipa: `${init.ipaInit}${ipaLen}` });
      pos = after;
      continue;
    }

    // `-ุ` / `-ู`
    if (v === 'ุ' || v === 'ู') {
      const codaIdx = skipToneMarks(chars, afterInit + 1).nextIdx;
      const ipaLen = v === 'ู' ? 'uː' : 'u';
      if (isCodaBoundaryConsonant(chars, codaIdx)) {
        const comb = combineEasyVowelAndCoda('u', chars[codaIdx]);
        results.push({
          easy: `${init.easyInit}${comb.easy}`,
          ipa: `${init.ipaInit}${ipaLen}${comb.ipaC}`,
        });
        pos = codaIdx + 1;
        continue;
      }
      results.push({ easy: `${init.easyInit}u`, ipa: `${init.ipaInit}${ipaLen}` });
      pos = codaIdx;
      continue;
    }

    // Unmarked medial vowels (`-ว-`, `-อ-`, `รร`, implicit `-o-`, or prefix `-a-`)
    const afterTone = afterInit;

    // 1) `รร` (ro han)
    if (chars[afterTone] === 'ร' && chars[afterTone + 1] === 'ร') {
      const afterR = afterTone + 2;
      if (isCodaBoundaryConsonant(chars, afterR)) {
        const comb = combineEasyVowelAndCoda('a', chars[afterR]);
        results.push({
          easy: `${init.easyInit}${comb.easy}`,
          ipa: `${init.ipaInit}a${comb.ipaC}`,
        });
        pos = afterR + 1;
        continue;
      }
      results.push({ easy: `${init.easyInit}an`, ipa: `${init.ipaInit}an` });
      pos = afterR;
      continue;
    }

    // 2) `ว` medial `-ua-` (`C + ว + C_coda` with no vowel mark on ว; skip `วรร` ro han)
    if (
      chars[afterTone] === 'ว' &&
      !hasExplicitVowelMarkAfterConsonant(chars, afterTone) &&
      !(chars[afterTone + 1] === 'ร' && chars[afterTone + 2] === 'ร') &&
      init.endConsIdx === pos && // not already part of `กว/ขว/คว`
      isCodaBoundaryConsonant(chars, afterTone + 1)
    ) {
      const coda = chars[afterTone + 1];
      const comb = combineEasyVowelAndCoda('ua', coda);
      results.push({
        easy: `${init.easyInit}${comb.easy}`,
        ipa: `${init.ipaInit}ua${comb.ipaC}`,
      });
      pos = afterTone + 2;
      continue;
    }

    // Special case: `คว`/`กว`/`ขว` cluster + coda without `-า` (e.g. `ควร`, `กวน`) -> `ว` IS `-ua-`!
    if (
      init.endConsIdx > pos &&
      chars[init.endConsIdx] === 'ว' &&
      !hasExplicitVowelMarkAfterConsonant(chars, init.endConsIdx) &&
      isCodaBoundaryConsonant(chars, afterTone)
    ) {
      const c1OnlyEasy = INITIAL_EASY_MAP[chars[pos]] ?? '';
      const c1OnlyIpa = INITIAL_IPA_MAP[chars[pos]] ?? '';
      const comb = combineEasyVowelAndCoda('ua', chars[afterTone]);
      results.push({
        easy: `${c1OnlyEasy}${comb.easy}`,
        ipa: `${c1OnlyIpa}ua${comb.ipaC}`,
      });
      pos = afterTone + 1;
      continue;
    }

    // 3) `อ` vowel `/ɔː/` (`รอ`, `บอก`, `ชอบ`, `ซ่อน`, `ปล่อย`, `ออก`)
    if (chars[afterTone] === 'อ' && !hasExplicitVowelMarkAfterConsonant(chars, afterTone)) {
      const afterO = skipToneMarks(chars, afterTone + 1).nextIdx;
      if (isCodaBoundaryConsonant(chars, afterO)) {
        const comb = combineEasyVowelAndCoda('ɔ', chars[afterO]);
        results.push({
          easy: `${init.easyInit}${comb.easy}`,
          ipa: `${init.ipaInit}ɔː${comb.ipaC}`,
        });
        pos = afterO + 1;
        continue;
      }
      results.push({ easy: `${init.easyInit}o`, ipa: `${init.ipaInit}ɔː` });
      pos = afterO;
      continue;
    }

    // 4) Unmarked `C1 C2` vs prefix `C1 + a` before `C2 C3...`
    if (isThaiConsonant(chars[afterTone])) {
      const nextAfterC2 = chars[afterTone + 1];
      const c3Char = chars[afterTone + 2];
      // Trigger `C1 + a` only when C2 clearly initiates a subsequent syllable (e.g. อร่อย, ตลอด, ถนน, ขนม),
      // never stealing C2 away from `คนดี` (`ค น ด ี` -> `kon di`).
      const c2StartsMulti =
        (nextAfterC2 && TONE_MARKS.has(nextAfterC2)) ||
        (SONORANTS.has(chars[afterTone]) &&
          nextAfterC2 === 'อ' &&
          !hasExplicitVowelMarkAfterConsonant(chars, afterTone + 1)) ||
        (PREFIX_A_ONSETS.has(chars[pos]) &&
          SONORANTS.has(chars[afterTone]) &&
          nextAfterC2 &&
          isThaiConsonant(nextAfterC2) &&
          !LEADING_VOWELS.has(nextAfterC2) &&
          !hasExplicitVowelMarkAfterConsonant(chars, afterTone + 1) &&
          (!c3Char || LEADING_VOWELS.has(c3Char)));

      if (c2StartsMulti && init.endConsIdx === pos) {
        const pEasy = INITIAL_EASY_MAP[chars[pos]] ?? '';
        const pIpa = INITIAL_IPA_MAP[chars[pos]] ?? '';
        results.push({
          easy: `${pEasy}a`,
          ipa: `${pIpa}a`,
        });
        pos = afterTone;
        continue;
      }

      const comb = combineEasyVowelAndCoda('o', chars[afterTone]);
      results.push({
        easy: `${init.easyInit}${comb.easy}`,
        ipa: `${init.ipaInit}o${comb.ipaC}`,
      });
      pos = afterTone + 1;
      continue;
    }

    // Fallback bare consonant (rare) -> `-a`
    if (init.easyInit) {
      results.push({ easy: `${init.easyInit}a`, ipa: `${init.ipaInit}a` });
    }
    pos = afterTone;
  }

  return results;
}

/**
 * Converts a Thai word token into space-separated ('santai') or fused ('rapi')
 * Indonesian Easy Lyrics reading.
 */
export function thaiWordToEasyLyrics(
  word: string,
  readingStyle: ReadingStyle = 'santai'
): string {
  if (!hasThai(word)) return word;
  const sylls = parseThaiWordToSyllables(word);
  if (sylls.length === 0) return word;
  const parts = sylls.map((s) => s.easy).filter(Boolean);
  if (parts.length === 0) return word;
  return readingStyle === 'santai' ? parts.join(' ') : parts.join('');
}

/**
 * Generates clean syllable-delimited IPA for a Thai word (for hover/inspection popovers).
 */
export function thaiWordToIpa(word: string): string {
  if (!hasThai(word)) return '';
  const sylls = parseThaiWordToSyllables(word);
  return sylls.map((s) => s.ipa).filter(Boolean).join('.');
}

type IntlSegmentItem = {
  segment: string;
  isWordLike?: boolean;
};

let thaiWordSegmenter: { segment: (input: string) => Iterable<IntlSegmentItem> } | null | undefined;

function getThaiSegmenter() {
  if (thaiWordSegmenter !== undefined) return thaiWordSegmenter;
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    try {
      thaiWordSegmenter = new Intl.Segmenter('th', { granularity: 'word' });
      return thaiWordSegmenter;
    } catch {
      thaiWordSegmenter = null;
    }
  } else {
    thaiWordSegmenter = null;
  }
  return thaiWordSegmenter;
}

function fallbackSplitThaiLine(line: string): IntlSegmentItem[] {
  const tokens: IntlSegmentItem[] = [];
  const re = /(\s+|[\u0E01-\u0E4E]+ๆ?|[A-Za-z0-9'’-]+|[^\s\u0E01-\u0E4EA-Za-z0-9]+)/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    const seg = m[0];
    const isSpace = /^\s+$/.test(seg);
    const isWordLike = !isSpace && (/[\u0E01-\u0E4Eๆ]/.test(seg) || /[A-Za-z0-9]/.test(seg));
    tokens.push({ segment: seg, isWordLike });
  }
  return tokens;
}

function segmentThaiLine(line: string): IntlSegmentItem[] {
  const seg = getThaiSegmenter();
  const raw = !seg ? fallbackSplitThaiLine(line) : Array.from(seg.segment(line));
  // Re-attach orphaned silent karan tails (e.g. Intl.Segmenter splitting `นิรันดร์` -> `นิรัน` + `ดร์`)
  const merged: IntlSegmentItem[] = [];
  for (const item of raw) {
    if (
      merged.length > 0 &&
      item.segment.includes('์') &&
      preprocessThaiWord(item.segment) === '' &&
      hasThai(merged[merged.length - 1].segment)
    ) {
      merged[merged.length - 1] = {
        ...merged[merged.length - 1],
        segment: merged[merged.length - 1].segment + item.segment,
      };
    } else {
      merged.push({ ...item });
    }
  }
  return merged;
}

function isPureLatinWord(text: string): boolean {
  return /^[A-Za-z'’-]+$/.test(text) && /[A-Za-z]/.test(text);
}

function isPureNumericToken(text: string): boolean {
  return /^\d+(?:[.,:-]\d+)*$/.test(text);
}

/**
 * Segments a Thai (or Thai-mixed) line into word/space/punctuation tokens and phonemizes each word.
 */
export async function phonemizeThaiParagraph(
  line: string,
  globalLineOffset: number,
  startingWordIndex: number,
  sharedPrevThaiWord?: { surface: string }
): Promise<{ sourceTokens: SourceToken[]; g2pWords: G2PWord[]; nextWordIndex: number }> {
  const rawSegments = segmentThaiLine(line);
  const prevThaiTracker = sharedPrevThaiWord ?? { surface: '' };

  const sourceTokens: SourceToken[] = [];
  const g2pWords: G2PWord[] = [];
  let cursor = 0;
  let wordIdx = startingWordIndex;

  for (const item of rawSegments) {
    const segText = item.segment;
    if (!segText) continue;

    const foundAt = line.indexOf(segText, cursor);
    const actualStart = foundAt >= 0 ? foundAt : cursor;
    const actualEnd = actualStart + segText.length;
    cursor = actualEnd;

    if (/^\s+$/.test(segText)) {
      sourceTokens.push({
        kind: 'space',
        text: segText,
        startOffset: globalLineOffset + actualStart,
        endOffset: globalLineOffset + actualEnd,
        wordIndex: null,
      });
      continue;
    }

    const isMaiyamokOnly = /^ๆ+$/.test(segText);
    const isWordToken =
      Boolean(item.isWordLike) ||
      isMaiyamokOnly ||
      THAI_LETTER_OR_MARK_RE.test(segText);

    if (!isWordToken) {
      sourceTokens.push({
        kind: 'punct',
        text: segText,
        startOffset: globalLineOffset + actualStart,
        endOffset: globalLineOffset + actualEnd,
        wordIndex: null,
      });
      continue;
    }

    const idx = wordIdx++;
    const resolvedThaiSurface = isMaiyamokOnly && prevThaiTracker.surface
      ? prevThaiTracker.surface
      : segText;

    if (hasThai(segText) && !isMaiyamokOnly) {
      prevThaiTracker.surface = segText.replace(/ๆ+$/, '');
    }

    const isLatinWord = isPureLatinWord(segText);
    const isNumberToken = isPureNumericToken(segText);
    const langCode = isLatinWord ? 'en-us' : isNumberToken ? 'id' : 'th';

    sourceTokens.push({
      kind: 'word',
      text: segText,
      startOffset: globalLineOffset + actualStart,
      endOffset: globalLineOffset + actualEnd,
      wordIndex: idx,
      detectedLang: langCode,
    });

    if (isLatinWord) {
      const ipa = await phonemizeSingleEspeakWord(segText, 'en-us');
      g2pWords.push({
        wordIndex: idx,
        surface: segText,
        ipa,
        lang: 'en-us',
      });
    } else if (isNumberToken) {
      g2pWords.push({
        wordIndex: idx,
        surface: segText,
        ipa: '',
        lang: 'id',
      });
    } else {
      const nativeEasy = thaiWordToEasyLyrics(resolvedThaiSurface, 'santai');
      const ipa = thaiWordToIpa(resolvedThaiSurface);
      g2pWords.push({
        wordIndex: idx,
        surface: resolvedThaiSurface,
        ipa,
        lang: 'th',
        nativeReading: nativeEasy,
      });
    }
  }

  return { sourceTokens, g2pWords, nextWordIndex: wordIdx };
}
