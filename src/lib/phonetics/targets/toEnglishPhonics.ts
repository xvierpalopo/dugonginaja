import { applyPhonologicalRules, decomposeWord, hasHangul } from '../../g2p/korean';
import { toKatakana } from '../../g2p/japanese';
import type { DetectedLanguageId } from '../../types';
import { syllabifyIpa, type PhoneticSyllable } from './ipa-syllables';
import { buildSingleSpanSyllables, type TargetWordRenderResult } from './toIndonesian';

const EN_KO_MEDIAL: Record<string, string> = {
  'ㅏ': 'a',
  'ㅐ': 'ae',
  'ㅔ': 'e',
  'ㅑ': 'ya',
  'ㅒ': 'yae',
  'ㅕ': 'yeo',
  'ㅖ': 'ye',
  'ㅓ': 'eo',
  'ㅗ': 'o',
  'ㅘ': 'wa',
  'ㅙ': 'wae',
  'ㅚ': 'oe',
  'ㅛ': 'yo',
  'ㅜ': 'oo',
  'ㅝ': 'wo',
  'ㅞ': 'we',
  'ㅟ': 'wi',
  'ㅠ': 'yoo',
  'ㅡ': 'eu',
  'ㅢ': 'ui',
  'ㅣ': 'i',
};

const EN_KO_CODA: Record<string, string> = {
  'ㄱ': 'k',
  'ㄴ': 'n',
  'ㄷ': 't',
  'ㄹ': 'l',
  'ㅁ': 'm',
  'ㅂ': 'p',
  'ㅇ': 'ng',
};

function mapKoreanIniEnPhonics(ini: string, prevFin: string): string {
  switch (ini) {
    case 'ㅇ':
      return '';
    case 'ㄱ':
      return prevFin && !['ㄴ', 'ㄹ', 'ㅁ', 'ㅇ'].includes(prevFin) ? 'g' : 'g';
    case 'ㄲ':
      return 'kk';
    case 'ㅋ':
      return 'k';
    case 'ㄴ':
      return 'n';
    case 'ㄷ':
      return 'd';
    case 'ㄸ':
      return 'dd';
    case 'ㅌ':
      return 't';
    case 'ㄹ':
      return prevFin === 'ㄹ' ? 'l' : 'r';
    case 'ㅁ':
      return 'm';
    case 'ㅂ':
      return 'b';
    case 'ㅃ':
      return 'pp';
    case 'ㅍ':
      return 'p';
    case 'ㅅ':
    case 'ㅆ':
      return ini === 'ㅆ' ? 'ss' : 's';
    case 'ㅈ':
      return 'j';
    case 'ㅉ':
      return 'jj';
    case 'ㅊ':
      return 'ch';
    case 'ㅎ':
      return 'h';
    default:
      return '';
  }
}

function koreanToEnglishPhonics(word: string): string {
  const sylls = decomposeWord(word);
  if (sylls.length === 0) return word;

  // Apply non-liaison assimilation (ㅎ deletion, nasalization, liquidization, final neutralization)
  // while keeping syllable morpheme boundaries distinct for readable hyphenated English phonics (e.g. 눈에 -> noon-eh)
  const rawSylls = decomposeWord(word);
  applyPhonologicalRules(sylls, false);

  const chunks: string[] = [];
  for (let i = 0; i < sylls.length; i++) {
    // Preserve clear morphological boundary when particle starts with ㅇ after ㄴ/ㄹ/ㅁ/ㅇ if raw had ㅇ
    const cur =
      i < sylls.length - 1 &&
      rawSylls[i].fin === 'ㄴ' &&
      rawSylls[i + 1].ini === 'ㅇ'
        ? rawSylls[i]
        : sylls[i];
    const nextUseRaw =
      i > 0 && rawSylls[i - 1].fin === 'ㄴ' && rawSylls[i].ini === 'ㅇ';
    const active = nextUseRaw ? rawSylls[i] : cur;

    const prevFin = i > 0 ? sylls[i - 1].fin : '';
    let ini = mapKoreanIniEnPhonics(active.ini, prevFin);
    if ((active.ini === 'ㅅ' || active.ini === 'ㅆ') && (active.med === 'ㅣ' || active.med === 'ㅑ' || active.med === 'ㅕ' || active.med === 'ㅛ' || active.med === 'ㅠ')) {
      ini = 'sh';
    }

    let med = EN_KO_MEDIAL[active.med] ?? 'a';
    if (active.ini === 'ㅇ' && active.med === 'ㅔ') {
      med = 'eh';
    } else if (active.ini === 'ㄸ' && active.med === 'ㅢ') {
      med = 'eo';
    } else if ((active.ini === 'ㅈ' || active.ini === 'ㅉ' || active.ini === 'ㅊ') && med.startsWith('y')) {
      med = med.slice(1);
    }

    const fin = EN_KO_CODA[active.fin] ?? '';
    chunks.push(`${ini}${med}${fin}`);
  }

  return chunks.join('-');
}

const JA_EN_PHONICS: Record<string, string> = {
  ア: 'ah', イ: 'ee', ウ: 'oo', エ: 'eh', オ: 'oh',
  カ: 'ka', キ: 'kee', ク: 'koo', ケ: 'keh', コ: 'ko',
  ガ: 'ga', ギ: 'gee', グ: 'goo', ゲ: 'geh', ゴ: 'go',
  サ: 'sa', シ: 'shee', ス: 'soo', セ: 'seh', ソ: 'so',
  ザ: 'za', ジ: 'jee', ズ: 'zoo', ゼ: 'zeh', ゾ: 'zo',
  タ: 'ta', チ: 'chee', ツ: 'tsoo', テ: 'teh', ト: 'to',
  ダ: 'da', ヂ: 'jee', ヅ: 'zoo', デ: 'deh', ド: 'do',
  ナ: 'na', ニ: 'nee', ヌ: 'noo', ネ: 'neh', ノ: 'no',
  ハ: 'ha', ヒ: 'hee', フ: 'foo', ヘ: 'heh', ホ: 'ho',
  バ: 'ba', ビ: 'bee', ブ: 'boo', ベ: 'beh', ボ: 'bo',
  パ: 'pa', ピ: 'pee', プ: 'poo', ペ: 'peh', ポ: 'po',
  マ: 'ma', ミ: 'mee', ム: 'moo', メ: 'meh', モ: 'mo',
  ヤ: 'ya', ユ: 'yoo', ヨ: 'yo',
  ラ: 'ra', リ: 'ree', ル: 'roo', レ: 'reh', ロ: 'ro',
  ワ: 'wa', ヲ: 'oh',
};

const JA_EN_DIGRAPHS: Record<string, string> = {
  キャ: 'kya', キュ: 'kyoo', キョ: 'kyo',
  シャ: 'sha', シュ: 'shoo', シェ: 'sheh', ショ: 'sho',
  チャ: 'cha', チュ: 'choo', チェ: 'cheh', チョ: 'cho',
  ジャ: 'ja', ジュ: 'joo', ジェ: 'jeh', ジョ: 'jo',
  ニャ: 'nya', ニュ: 'nyoo', ニョ: 'nyo',
  ヒャ: 'hya', ヒュ: 'hyoo', ヒョ: 'hyo',
  ミャ: 'mya', ミュ: 'myoo', ミョ: 'myo',
  リャ: 'rya', リュ: 'ryoo', リョ: 'ryo',
  ギャ: 'gya', ギュ: 'gyoo', ギョ: 'gyo',
  ビャ: 'bya', ビュ: 'byoo', ビョ: 'byo',
  ピャ: 'pya', ピュ: 'pyoo', ピョ: 'pyo',
};

function japaneseToEnglishPhonics(kanaInput: string): string {
  const kata = toKatakana(kanaInput);
  const moras: string[] = [];
  let i = 0;
  let geminate = false;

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
      if (moras.length > 0) moras[moras.length - 1] += 'n';
      else moras.push('n');
      i += 1;
      continue;
    }

    const two = kata.slice(i, i + 2);
    let m = JA_EN_DIGRAPHS[two];
    let step = 2;
    if (!m) {
      m = JA_EN_PHONICS[ch] ?? (ch === 'ゾ' ? 'zo' : '');
      step = 1;
    }
    if (!m) {
      i += 1;
      continue;
    }

    if (geminate && moras.length > 0) {
      moras[moras.length - 1] += m.startsWith('ch') ? 't' : m[0];
      geminate = false;
    }
    moras.push(m);
    i += step;
  }

  return moras.join('-');
}

function ipaSyllableToEnglishPhonics(
  syll: PhoneticSyllable,
  lang: DetectedLanguageId
): string {
  const mapC = (c: string): string => {
    switch (c) {
      case 'pʰ': case 'p͈': case 'pʲ': case 'p̚': return 'p';
      case 'tʰ': case 't͈': case 't̚': return 't';
      case 'kʰ': case 'k͈': case 'kʲ': case 'k̚': return 'k';
      case 'ɡ': case 'ɡʲ': return 'g';
      case 'tʃ': case 'tɕ': case 'tɕʰ': case 'tʂ': case 'tʂʰ': return 'ch';
      case 'dʒ': case 'dʑ': return 'j';
      case 'ʃ': case 'ɕ': case 'ɕ͈': case 'ʂ': return 'sh';
      case 'ʒ': case 'ʑ': case 'ʐ': return 'zh';
      case 'θ': return 'th';
      case 'ð': return 'dh';
      case 'ŋ': case 'ɴ': return 'ng';
      case 'ɲ': return 'ny';
      case 'j': return 'y';
      case 'ɾ': case 'ɹ': case 'ɻ': case 'ʀ': return 'r';
      case 'l': case 'ɫ': case 'ʎ': return 'l';
      case 'x': case 'χ': case 'ɦ': return 'h';
      case 'ɸ': return 'f';
      default: return c;
    }
  };

  const mapV = (v: string): string => {
    switch (v) {
      case 'i': case 'iː': return 'ee';
      case 'ɪ': case 'ᵻ': return 'ih';
      case 'e': case 'eː': case 'ɛ': case 'ɛː': return 'eh';
      case 'æ': return 'ae';
      case 'a': case 'aː': case 'ɑ': case 'ɑː': case 'ɐ': return 'ah';
      case 'ʌ': case 'ə': case 'ɜ': case 'ɜː': case 'ɚ': return 'uh';
      case 'ɤ': case 'ɤː': return 'eo';
      case 'u': case 'uː': case 'ʊ': return 'oo';
      case 'ɯ': case 'ɯː': return 'eu';
      case 'o': case 'oː': case 'ɔ': case 'ɔː': case 'ɒ': return 'oh';
      case 'y': case 'yː': case 'ʏ': return 'yu';
      case 'aɪ': return lang === 'id' ? 'ah-ee' : 'eye';
      case 'eɪ': return 'ay';
      case 'ɔɪ': return 'oy';
      case 'aʊ': return 'ow';
      case 'oʊ': case 'əʊ': return 'oh';
      default: return v;
    }
  };

  const raw = `${syll.onset.map(mapC).join('')}${mapV(syll.nucleus)}${syll.coda.map(mapC).join('')}`;
  return raw.replace(/hh$/, 'h');
}

/**
 * Renders any source word into intuitive English-reader phonics (hyphenated syllables).
 * Native English words stay clean readable English for English readers.
 */
export function renderToEnglishPhonics(
  ipa: string,
  lang: DetectedLanguageId,
  surface: string,
  nativeJapaneseReading?: string
): TargetWordRenderResult {
  if (lang === 'en-us' || lang === 'en-gb') {
    return {
      readingText: surface,
      syllables: buildSingleSpanSyllables(surface),
    };
  }

  if (lang === 'ko' && hasHangul(surface)) {
    const out = koreanToEnglishPhonics(surface);
    return {
      readingText: out,
      syllables: buildSingleSpanSyllables(out),
    };
  }

  if (lang === 'ja' && nativeJapaneseReading) {
    const out = japaneseToEnglishPhonics(nativeJapaneseReading) || surface;
    return {
      readingText: out,
      syllables: buildSingleSpanSyllables(out),
    };
  }

  const sylls = syllabifyIpa(ipa);
  if (sylls.length === 0) {
    return {
      readingText: surface,
      syllables: buildSingleSpanSyllables(surface),
    };
  }

  const out =
    sylls
      .map((s) => ipaSyllableToEnglishPhonics(s, lang))
      .filter(Boolean)
      .join('-') || surface;
  return {
    readingText: out,
    syllables: buildSingleSpanSyllables(out),
  };
}
