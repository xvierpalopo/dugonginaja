import { extractMandarinPinyinSyllables } from '../../g2p/chinese';
import { toKatakana } from '../../g2p/japanese';
import { applyPhonologicalRules, decomposeWord, hasHangul } from '../../g2p/korean';
import type { DetectedLanguageId } from '../../types';
import { syllabifyIpa } from './ipa-syllables';
import { buildSingleSpanSyllables, type TargetWordRenderResult } from './toIndonesian';

const RR_MEDIAL: Record<string, string> = {
  'ㅏ': 'a',
  'ㅐ': 'ae',
  'ㅔ': 'e',
  'ㅑ': 'ya',
  'ㅒ': 'yae',
  'ㅓ': 'eo',
  'ㅕ': 'yeo',
  'ㅖ': 'ye',
  'ㅗ': 'o',
  'ㅘ': 'wa',
  'ㅙ': 'wae',
  'ㅚ': 'oe',
  'ㅛ': 'yo',
  'ㅜ': 'u',
  'ㅝ': 'wo',
  'ㅞ': 'we',
  'ㅟ': 'wi',
  'ㅠ': 'yu',
  'ㅡ': 'eu',
  'ㅢ': 'ui',
  'ㅣ': 'i',
};

const RR_CODA: Record<string, string> = {
  'ㄱ': 'k',
  'ㄴ': 'n',
  'ㄷ': 't',
  'ㄹ': 'l',
  'ㅁ': 'm',
  'ㅂ': 'p',
  'ㅇ': 'ng',
};

function mapRrInitial(ini: string, prevFin: string): string {
  switch (ini) {
    case 'ㅇ': return '';
    case 'ㄱ': return 'g';
    case 'ㄲ': return 'kk';
    case 'ㅋ': return 'k';
    case 'ㄴ': return 'n';
    case 'ㄷ': return 'd';
    case 'ㄸ': return 'tt';
    case 'ㅌ': return 't';
    case 'ㄹ': return prevFin === 'ㄹ' ? 'l' : 'r';
    case 'ㅁ': return 'm';
    case 'ㅂ': return 'b';
    case 'ㅃ': return 'pp';
    case 'ㅍ': return 'p';
    case 'ㅅ': return 's';
    case 'ㅆ': return 'ss';
    case 'ㅈ': return 'j';
    case 'ㅉ': return 'jj';
    case 'ㅊ': return 'ch';
    case 'ㅎ': return 'h';
    default: return '';
  }
}

function koreanToRevisedRomanization(word: string): string {
  const sylls = decomposeWord(word);
  if (sylls.length === 0) return word;
  applyPhonologicalRules(sylls, false);

  const chunks: string[] = [];
  for (let i = 0; i < sylls.length; i++) {
    const cur = sylls[i];
    const prevFin = i > 0 ? sylls[i - 1].fin : '';
    const ini = mapRrInitial(cur.ini, prevFin);
    let med = RR_MEDIAL[cur.med] ?? 'a';
    if ((cur.ini === 'ㅈ' || cur.ini === 'ㅉ' || cur.ini === 'ㅊ') && med.startsWith('y')) {
      med = med.slice(1);
    }
    const fin = RR_CODA[cur.fin] ?? '';
    chunks.push(`${ini}${med}${fin}`);
  }
  return chunks.join('');
}

const HEPBURN_DIGRAPHS: Record<string, string> = {
  キャ: 'kya', キュ: 'kyu', キョ: 'kyo',
  ギャ: 'gya', ギュ: 'gyu', ギョ: 'gyo',
  シャ: 'sha', シュ: 'shu', シェ: 'she', ショ: 'sho',
  ジャ: 'ja', ジュ: 'ju', ジェ: 'je', ジョ: 'jo',
  チャ: 'cha', チュ: 'chu', チェ: 'che', チョ: 'cho',
  ヂャ: 'ja', ヂュ: 'ju', ヂョ: 'jo',
  ニャ: 'nya', ニュ: 'nyu', ニョ: 'nyo',
  ヒャ: 'hya', ヒュ: 'hyu', ヒョ: 'hyo',
  ビャ: 'bya', ビュ: 'byu', ビョ: 'byo',
  ピャ: 'pya', ピュ: 'pyu', ピョ: 'pyo',
  ミャ: 'mya', ミュ: 'myu', ミョ: 'myo',
  リャ: 'rya', リュ: 'ryu', リョ: 'ryo',
  ティ: 'ti', ディ: 'di', ファ: 'fa', フィ: 'fi', フェ: 'fe', フォ: 'fo',
};

const HEPBURN_MONO: Record<string, string> = {
  ア: 'a', イ: 'i', ウ: 'u', エ: 'e', オ: 'o',
  カ: 'ka', キ: 'ki', ク: 'ku', ケ: 'ke', コ: 'ko',
  ガ: 'ga', ギ: 'gi', グ: 'gu', ゲ: 'ge', ゴ: 'go',
  サ: 'sa', シ: 'shi', ス: 'su', セ: 'se', ソ: 'so',
  ザ: 'za', ジ: 'ji', ズ: 'zu', ゼ: 'ze', ゾ: 'zo',
  タ: 'ta', チ: 'chi', ツ: 'tsu', テ: 'te', ト: 'to',
  ダ: 'da', ヂ: 'ji', ヅ: 'zu', デ: 'de', ド: 'do',
  ナ: 'na', ニ: 'ni', ヌ: 'nu', ネ: 'ne', ノ: 'no',
  ハ: 'ha', ヒ: 'hi', フ: 'fu', ヘ: 'he', ホ: 'ho',
  バ: 'ba', ビ: 'bi', ブ: 'bu', ベ: 'be', ボ: 'bo',
  パ: 'pa', ピ: 'pi', プ: 'pu', ペ: 'pe', ポ: 'po',
  マ: 'ma', ミ: 'mi', ム: 'mu', メ: 'me', モ: 'mo',
  ヤ: 'ya', ユ: 'yu', ヨ: 'yo',
  ラ: 'ra', リ: 'ri', ル: 'ru', レ: 're', ロ: 'ro',
  ワ: 'wa', ヲ: 'o',
};

function katakanaToHepburn(kanaInput: string): string {
  const kata = toKatakana(kanaInput);
  let out = '';
  let geminate = false;
  let i = 0;

  while (i < kata.length) {
    const ch = kata[i];
    if (ch === 'ッ') {
      geminate = true;
      i += 1;
      continue;
    }
    if (ch === 'ー') {
      i += 1;
      continue;
    }
    if (ch === 'ン') {
      const next = HEPBURN_DIGRAPHS[kata.slice(i + 1, i + 3)] ?? HEPBURN_MONO[kata[i + 1] ?? ''] ?? '';
      out += /^[bmp]/.test(next) ? 'm' : 'n';
      i += 1;
      continue;
    }

    const two = kata.slice(i, i + 2);
    let mora = HEPBURN_DIGRAPHS[two];
    let step = 2;
    if (!mora) {
      mora = HEPBURN_MONO[ch];
      step = 1;
    }
    if (!mora) {
      i += 1;
      continue;
    }

    if (geminate) {
      out += mora.startsWith('ch') ? 't' : mora[0];
      geminate = false;
    }
    out += mora;
    i += step;
  }

  return out;
}

function ipaToCleanLatin(ipa: string, surface: string): string {
  const sylls = syllabifyIpa(ipa);
  if (sylls.length === 0) return surface;

  return sylls
    .map((s) => {
      const on = s.onset
        .map((c) => {
          if (c === 'tʃ' || c === 'tɕ' || c === 'tɕʰ' || c === 'tʂ' || c === 'tʂʰ') return 'ch';
          if (c === 'dʒ' || c === 'dʑ') return 'j';
          if (c === 'ʃ' || c === 'ɕ' || c === 'ʂ') return 'sh';
          if (c === 'ŋ' || c === 'ɴ') return 'ng';
          if (c === 'ɲ') return 'ny';
          if (c === 'j') return 'y';
          if (c === 'ɾ' || c === 'ɹ' || c === 'ɻ' || c === 'ʀ') return 'r';
          if (c === 'ɡ' || c === 'ɡʲ') return 'g';
          if (c === 'kʰ' || c === 'k͈' || c === 'kʲ') return 'k';
          if (c === 'pʰ' || c === 'p͈' || c === 'pʲ') return 'p';
          if (c === 'tʰ' || c === 't͈') return 't';
          return c;
        })
        .join('');
      const v = s.nucleus
        .replace(/ː/g, '')
        .replace(/ɪ|ᵻ/g, 'i')
        .replace(/ɛ/g, 'e')
        .replace(/æ/g, 'ae')
        .replace(/ɑ|ɐ/g, 'a')
        .replace(/ʌ|ə|ɜ|ɚ|ɤ/g, 'eo')
        .replace(/ɯ/g, 'eu')
        .replace(/ʊ/g, 'u')
        .replace(/ɔ|ɒ/g, 'o');
      const co = s.coda
        .map((c) => {
          if (c === 'ŋ' || c === 'ɴ') return 'ng';
          if (c === 'p̚') return 'p';
          if (c === 't̚') return 't';
          if (c === 'k̚') return 'k';
          return c;
        })
        .join('');
      return `${on}${v}${co}`;
    })
    .join('');
}

/**
 * Renders any source word into clean unaccented standard romanization
 * (Hepburn for Japanese, Revised Romanization for Korean, unaccented Pinyin for Mandarin,
 * and readable unaccented Latin for European sources).
 */
export function renderToRomaji(
  ipa: string,
  lang: DetectedLanguageId,
  surface: string,
  nativeJapaneseReading?: string
): TargetWordRenderResult {
  if (lang === 'ko' && hasHangul(surface)) {
    const out = koreanToRevisedRomanization(surface);
    return { readingText: out, syllables: buildSingleSpanSyllables(out) };
  }

  if (lang === 'ja' && nativeJapaneseReading) {
    const out = katakanaToHepburn(nativeJapaneseReading) || surface;
    return { readingText: out, syllables: buildSingleSpanSyllables(out) };
  }

  if (lang === 'zh') {
    const py = extractMandarinPinyinSyllables(surface);
    if (py && py.length > 0) {
      const out = py.join(' ');
      return { readingText: out, syllables: buildSingleSpanSyllables(out) };
    }
  }

  if (lang === 'en-us' || lang === 'en-gb' || lang === 'id' || lang === 'tl' || lang === 'es' || lang === 'fr-fr' || lang === 'de' || lang === 'it') {
    const cleanLatin = surface.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return { readingText: cleanLatin, syllables: buildSingleSpanSyllables(cleanLatin) };
  }

  const out = ipaToCleanLatin(ipa, surface) || surface;
  return { readingText: out, syllables: buildSingleSpanSyllables(out) };
}
