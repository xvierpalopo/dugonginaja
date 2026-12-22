import type { IpadicFeatures, Tokenizer } from '@sglkc/kuromoji';
import { cachedFetchJson } from '../asset-cache';
import { observeDictionaryFetch } from '../asset-progress';
import { ENGINE_ASSET_PATHS, resolveKuromojiDicPath } from '../asset-url';
import type { G2PWord, ReadingStyle, SourceToken } from '../types';
import { phonemizeSingleEspeakWord } from './espeak';

let tokenizerPromise: Promise<Tokenizer<IpadicFeatures>> | null = null;
let tokenizerStatus: 'idle' | 'loading' | 'ready' | 'fallback' = 'idle';
let kanjiLexiconPromise: Promise<Record<string, string>> | null = null;
let kanjiLexiconMap: Record<string, string> | null = null;

export async function loadJaKanjiLexicon(): Promise<Record<string, string>> {
  if (kanjiLexiconMap) return kanjiLexiconMap;
  if (typeof fetch === 'undefined') return {};
  if (!kanjiLexiconPromise) {
    kanjiLexiconPromise = cachedFetchJson<Record<string, string>>(ENGINE_ASSET_PATHS.jaKanjiLexicon)
      .then((data) => {
        kanjiLexiconMap = data && typeof data === 'object' ? data : {};
        return kanjiLexiconMap;
      })
      .catch(() => {
        kanjiLexiconMap = {};
        return {};
      });
  }
  return kanjiLexiconPromise;
}

export function getKuromojiStatus(): 'idle' | 'loading' | 'ready' | 'fallback' {
  return tokenizerStatus;
}

export async function getJapaneseTokenizer(): Promise<Tokenizer<IpadicFeatures> | null> {
  if (typeof fetch === 'undefined') return null;
  if (!tokenizerPromise) {
    tokenizerStatus = 'loading';
    tokenizerPromise = (async () => {
      // Kuromoji downloads /dict/ itself with fetch (cache-first via the service worker). Only observe it for progress.
      observeDictionaryFetch();
      const kuromojiMod = await import('@sglkc/kuromoji');
      const kuromoji = kuromojiMod.default ?? kuromojiMod;
      return new Promise<Tokenizer<IpadicFeatures>>((resolve, reject) => {
        // Resolves against configured assetBaseUrl while staying root-relative for same-origin URLs.
        // Cross-origin absolute URLs have Kuromoji's `http:/` regex damage repaired in observeDictionaryFetch().
        const dicPath = resolveKuromojiDicPath(ENGINE_ASSET_PATHS.kuromojiDictDir);
        kuromoji.builder({ dicPath }).build((err, tokenizer) => {
          if (err) {
            tokenizerStatus = 'fallback';
            reject(err);
          } else {
            tokenizerStatus = 'ready';
            resolve(tokenizer);
          }
        });
      });
    })();
  }

  try {
    return await tokenizerPromise;
  } catch {
    tokenizerStatus = 'fallback';
    return null;
  }
}

const HIRAGANA_START = 0x3041;
const HIRAGANA_END = 0x3096;
const KATAKANA_OFFSET = 0x60;

export function toKatakana(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= HIRAGANA_START && code <= HIRAGANA_END) {
      out += String.fromCharCode(code + KATAKANA_OFFSET);
    } else if (text[i] === 'ゝ') {
      out += out.slice(-1) || '';
    } else if (text[i] === 'ゞ') {
      out += out.slice(-1) || '';
    } else {
      out += text[i];
    }
  }
  return out;
}

const KANA_DIGRAPHS: Record<string, string[]> = {
  // Palatalized & special combos
  'キャ': ['kʲ', 'a'], 'キュ': ['kʲ', 'ɯ'], 'キョ': ['kʲ', 'o'],
  'ギャ': ['ɡʲ', 'a'], 'ギュ': ['ɡʲ', 'ɯ'], 'ギョ': ['ɡʲ', 'o'],
  'シャ': ['ɕ', 'a'], 'シュ': ['ɕ', 'ɯ'], 'シェ': ['ɕ', 'e'], 'ショ': ['ɕ', 'o'],
  'ジャ': ['dʑ', 'a'], 'ジュ': ['dʑ', 'ɯ'], 'ジェ': ['dʑ', 'e'], 'ジョ': ['dʑ', 'o'],
  'チャ': ['tɕ', 'a'], 'チュ': ['tɕ', 'ɯ'], 'チェ': ['tɕ', 'e'], 'チョ': ['tɕ', 'o'],
  'ヂャ': ['dʑ', 'a'], 'ヂュ': ['dʑ', 'ɯ'], 'ヂョ': ['dʑ', 'o'],
  'ニャ': ['ɲ', 'a'], 'ニュ': ['ɲ', 'ɯ'], 'ニョ': ['ɲ', 'o'],
  'ヒャ': ['h', 'j', 'a'], 'ヒュ': ['h', 'j', 'ɯ'], 'ヒョ': ['h', 'j', 'o'],
  'ビャ': ['bʲ', 'a'], 'ビュ': ['bʲ', 'ɯ'], 'ビョ': ['bʲ', 'o'],
  'ピャ': ['pʲ', 'a'], 'ピュ': ['pʲ', 'ɯ'], 'ピョ': ['pʲ', 'o'],
  'ミャ': ['mʲ', 'a'], 'ミュ': ['mʲ', 'ɯ'], 'ミョ': ['mʲ', 'o'],
  'リャ': ['ɾʲ', 'a'], 'リュ': ['ɾʲ', 'ɯ'], 'リョ': ['ɾʲ', 'o'],
  'ティ': ['t', 'i'], 'ディ': ['d', 'i'], 'トゥ': ['t', 'ɯ'], 'ドゥ': ['d', 'ɯ'],
  'ファ': ['ɸ', 'a'], 'フィ': ['ɸ', 'i'], 'フェ': ['ɸ', 'e'], 'フォ': ['ɸ', 'o'],
  'ウィ': ['w', 'i'], 'ウェ': ['w', 'e'], 'ウォ': ['w', 'o'],
  'ヴァ': ['v', 'a'], 'ヴィ': ['v', 'i'], 'ヴ': ['v', 'ɯ'], 'ヴェ': ['v', 'e'], 'ヴォ': ['v', 'o'],
  'ツァ': ['ts', 'a'], 'ツィ': ['ts', 'i'], 'ツェ': ['ts', 'e'], 'ツォ': ['ts', 'o'],
};

const KANA_MONOGRAPHS: Record<string, string[]> = {
  'ア': ['a'], 'イ': ['i'], 'ウ': ['ɯ'], 'エ': ['e'], 'オ': ['o'],
  'ァ': ['a'], 'ィ': ['i'], 'ゥ': ['ɯ'], 'ェ': ['e'], 'ォ': ['o'],
  'カ': ['k', 'a'], 'キ': ['k', 'i'], 'ク': ['k', 'ɯ'], 'ケ': ['k', 'e'], 'コ': ['k', 'o'],
  'ガ': ['ɡ', 'a'], 'ギ': ['ɡ', 'i'], 'グ': ['ɡ', 'ɯ'], 'ゲ': ['ɡ', 'e'], 'ゴ': ['ɡ', 'o'],
  'サ': ['s', 'a'], 'シ': ['ɕ', 'i'], 'ス': ['s', 'ɯ'], 'セ': ['s', 'e'], 'ソ': ['s', 'o'],
  'ザ': ['z', 'a'], 'ジ': ['dʑ', 'i'], 'ズ': ['z', 'ɯ'], 'ゼ': ['z', 'e'], 'ゾ': ['z', 'o'],
  'タ': ['t', 'a'], 'チ': ['tɕ', 'i'], 'ツ': ['ts', 'ɯ'], 'テ': ['t', 'e'], 'ト': ['t', 'o'],
  'ダ': ['d', 'a'], 'ヂ': ['dʑ', 'i'], 'ヅ': ['z', 'ɯ'], 'デ': ['d', 'e'], 'ド': ['d', 'o'],
  'ナ': ['n', 'a'], 'ニ': ['n', 'i'], 'ヌ': ['n', 'ɯ'], 'ネ': ['n', 'e'], 'ノ': ['n', 'o'],
  'ハ': ['h', 'a'], 'ヒ': ['h', 'i'], 'フ': ['ɸ', 'ɯ'], 'ヘ': ['h', 'e'], 'ホ': ['h', 'o'],
  'バ': ['b', 'a'], 'ビ': ['b', 'i'], 'ブ': ['b', 'ɯ'], 'ベ': ['b', 'e'], 'ボ': ['b', 'o'],
  'パ': ['p', 'a'], 'ピ': ['p', 'i'], 'プ': ['p', 'ɯ'], 'ペ': ['p', 'e'], 'ポ': ['p', 'o'],
  'マ': ['m', 'a'], 'ミ': ['m', 'i'], 'ム': ['m', 'ɯ'], 'メ': ['m', 'e'], 'モ': ['m', 'o'],
  'ヤ': ['j', 'a'], 'ユ': ['j', 'ɯ'], 'ヨ': ['j', 'o'],
  'ャ': ['j', 'a'], 'ュ': ['j', 'ɯ'], 'ョ': ['j', 'o'],
  'ラ': ['ɾ', 'a'], 'リ': ['ɾ', 'i'], 'ル': ['ɾ', 'ɯ'], 'レ': ['ɾ', 'e'], 'ロ': ['ɾ', 'o'],
  'ワ': ['w', 'a'], 'ヲ': ['o'],
};

const GEMINATE_MAP: Record<string, string> = {
  k: 'kː',
  s: 'sː',
  t: 'tː',
  p: 'pː',
  ɕ: 'ɕː',
  tɕ: 'tɕː',
  ts: 'tsː',
  kʲ: 'kː',
  pʲ: 'pː',
};

const LONG_VOWEL_MAP: Record<string, string> = {
  a: 'aː',
  i: 'iː',
  ɯ: 'ɯː',
  e: 'eː',
  o: 'oː',
};

/**
 * Converts a Katakana reading string into underscore-delimited IPA phonemes.
 */
export function katakanaToIpa(katakanaInput: string): string {
  const kata = toKatakana(katakanaInput);
  const phones: string[] = [];
  let i = 0;

  while (i < kata.length) {
    const ch = kata[i];

    // Sokuon (っ/ッ) -> geminate next consonant
    if (ch === 'ッ') {
      const nextTwo = kata.slice(i + 1, i + 3);
      const nextOne = kata[i + 1] ?? '';
      const nextPhones = KANA_DIGRAPHS[nextTwo] ?? KANA_MONOGRAPHS[nextOne];
      if (nextPhones && nextPhones.length > 0) {
        const gem = GEMINATE_MAP[nextPhones[0]] ?? nextPhones[0];
        phones.push(gem);
        // Push the remainder of nextPhones and advance past it
        for (let k = 1; k < nextPhones.length; k++) {
          phones.push(nextPhones[k]);
        }
        i += KANA_DIGRAPHS[nextTwo] ? 3 : 2;
        continue;
      }
      phones.push('t̚');
      i += 1;
      continue;
    }

    // Long vowel mark (ー)
    if (ch === 'ー') {
      if (phones.length > 0) {
        const prev = phones[phones.length - 1];
        if (LONG_VOWEL_MAP[prev]) {
          phones[phones.length - 1] = LONG_VOWEL_MAP[prev];
        }
      }
      i += 1;
      continue;
    }

    // Moraic nasal (ン) -> assimilates to following consonant place, or /ɴ/ word-finally
    if (ch === 'ン') {
      const nextTwo = kata.slice(i + 1, i + 3);
      const nextOne = kata[i + 1] ?? '';
      const nextPhones = KANA_DIGRAPHS[nextTwo] ?? KANA_MONOGRAPHS[nextOne];
      if (!nextPhones || nextPhones.length === 0) {
        phones.push('ɴ');
      } else {
        const nc = nextPhones[0];
        if (['p', 'b', 'm', 'pʲ', 'bʲ', 'mʲ'].includes(nc)) {
          phones.push('m');
        } else if (['k', 'ɡ', 'kʲ', 'ɡʲ'].includes(nc)) {
          phones.push('ŋ');
        } else if (['tɕ', 'dʑ', 'ɕ', 'ɲ'].includes(nc)) {
          phones.push('ɲ');
        } else if (['t', 'd', 'n', 'ɾ', 'ts', 's', 'z'].includes(nc)) {
          phones.push('n');
        } else {
          phones.push('ɴ');
        }
      }
      i += 1;
      continue;
    }

    const two = kata.slice(i, i + 2);
    if (KANA_DIGRAPHS[two]) {
      phones.push(...KANA_DIGRAPHS[two]);
      i += 2;
      continue;
    }

    if (KANA_MONOGRAPHS[ch]) {
      const mapped = KANA_MONOGRAPHS[ch];
      // Elongate O+U / E+I sequences when not already marked with ー
      if (mapped.length === 1 && phones.length > 0) {
        const prev = phones[phones.length - 1];
        if (prev === 'o' && mapped[0] === 'ɯ') {
          phones[phones.length - 1] = 'oː';
          i += 1;
          continue;
        }
        if (prev === 'o' && mapped[0] === 'o') {
          phones[phones.length - 1] = 'oː';
          i += 1;
          continue;
        }
        if (prev === 'e' && mapped[0] === 'i') {
          phones[phones.length - 1] = 'eː';
          i += 1;
          continue;
        }
      }
      phones.push(...mapped);
      i += 1;
      continue;
    }

    i += 1;
  }

  return phones.join('_');
}

function isJapanesePunct(surface: string, pos: string): boolean {
  if (pos === '記号' && !/^[\p{L}\p{N}]+$/u.test(surface)) {
    return true;
  }
  return /^[。、，．・！？「」『』（）()\[\]{}"'…—\-:;,.!?]+$/.test(surface);
}

function isPureLatinWord(text: string): boolean {
  return /^[A-Za-z’'-]+$/.test(text) && /[A-Za-z]/.test(text);
}

function isPureNumericToken(text: string): boolean {
  return /^\d+(?:[.,:-]\d+)*$/.test(text);
}

interface MergedMorpheme {
  surface: string;
  reading: string;
  isWord: boolean;
  isSpace: boolean;
}

function lookupKanjiReading(surface: string, lexicon: Record<string, string>): string {
  if (lexicon[surface]) return lexicon[surface];
  if (/[\u4E00-\u9FFF]/.test(surface)) {
    let out = '';
    let idx = 0;
    while (idx < surface.length) {
      let matched = false;
      for (let len = Math.min(4, surface.length - idx); len >= 1; len--) {
        const sub = surface.slice(idx, idx + len);
        if (lexicon[sub]) {
          out += lexicon[sub];
          idx += len;
          matched = true;
          break;
        }
      }
      if (!matched) {
        out += toKatakana(surface[idx]);
        idx += 1;
      }
    }
    return out;
  }
  return toKatakana(surface);
}

/**
 * Tokenizes a Japanese paragraph using Kuromoji (with kana fallback), merging
 * conjugated verb/adjective suffixes into natural reading words while preserving
 * exact character offsets for bidirectional UI highlighting.
 */
export async function phonemizeJapaneseParagraph(
  line: string,
  globalLineOffset: number,
  startingWordIndex: number
): Promise<{
  sourceTokens: SourceToken[];
  g2pWords: G2PWord[];
  nextWordIndex: number;
}> {
  if (line.length === 0) {
    return { sourceTokens: [], g2pWords: [], nextWordIndex: startingWordIndex };
  }

  const [tokenizer, kanjiLexicon] = await Promise.all([
    getJapaneseTokenizer(),
    loadJaKanjiLexicon(),
  ]);
  const merged: MergedMorpheme[] = [];

  if (tokenizer) {
    const rawTokens = tokenizer.tokenize(line);
    for (let rIdx = 0; rIdx < rawTokens.length; rIdx++) {
      const tok = rawTokens[rIdx];
      let surface = tok.surface_form;
      if (/^\s+$/.test(surface)) {
        merged.push({ surface, reading: '', isWord: false, isSpace: true });
        continue;
      }

      // Re-join English contractions split by Kuromoji (e.g. `Hero` + `'` + `s` -> `Hero's`)
      if (
        /^[A-Za-z]+$/.test(surface) &&
        rIdx + 2 < rawTokens.length &&
        /^['’]$/.test(rawTokens[rIdx + 1].surface_form) &&
        /^(s|m|re|ve|ll|d|t)$/i.test(rawTokens[rIdx + 2].surface_form)
      ) {
        surface = `${surface}${rawTokens[rIdx + 1].surface_form}${rawTokens[rIdx + 2].surface_form}`;
        merged.push({ surface, reading: '', isWord: true, isSpace: false });
        rIdx += 2;
        continue;
      }

      // Fix common Kuromoji Kanji compound splits (`一人` -> ひとり, `二人` -> ふたり)
      const nextTok = rawTokens[rIdx + 1];
      if (
        (surface === '一' || surface === '二') &&
        nextTok?.surface_form === '人' &&
        rawTokens[rIdx + 2]?.surface_form !== '目'
      ) {
        const mergedSurf = `${surface}${nextTok.surface_form}`;
        const mergedRead = surface === '一' ? 'ヒトリ' : 'フタリ';
        merged.push({ surface: mergedSurf, reading: mergedRead, isWord: true, isSpace: false });
        rIdx += 1;
        continue;
      }

      if (isJapanesePunct(surface, tok.pos)) {
        merged.push({ surface, reading: '', isWord: false, isSpace: false });
        continue;
      }

      // Particle & common lyric Kanji reading fixes + Kanji lexicon fallback
      let reading =
        tok.pronunciation || tok.reading || lookupKanjiReading(surface, kanjiLexicon);
      if (tok.pos === '助詞') {
        if (surface === 'は') reading = 'ワ';
        else if (surface === 'へ') reading = 'エ';
        else if (surface === 'を') reading = 'オ';
      } else if (surface === '皆' && reading === 'カイ') {
        reading = 'ミナ';
      } else if (surface === '何' && reading === 'ナニ' && /^[だでとのな]/.test(nextTok?.surface_form ?? '')) {
        reading = 'ナン';
      }

      // Merge auxiliary verbs / inflectional endings (ます, ました, て, た, ない, etc.) onto preceding word
      const shouldMergeWithPrev =
        merged.length > 0 &&
        merged[merged.length - 1].isWord &&
        !isPureLatinWord(merged[merged.length - 1].surface) &&
        !isPureNumericToken(merged[merged.length - 1].surface) &&
        !isPureLatinWord(surface) &&
        !isPureNumericToken(surface) &&
        (tok.pos === '助動詞' ||
          (tok.pos === '助詞' && tok.pos_detail_1 === '接続助詞' && /^(て|で|ば|たら)$/.test(surface)) ||
          (tok.pos === '動詞' && tok.pos_detail_1 === '非自立'));

      if (shouldMergeWithPrev) {
        merged[merged.length - 1].surface += surface;
        merged[merged.length - 1].reading += reading;
      } else {
        merged.push({ surface, reading, isWord: true, isSpace: false });
      }
    }
  } else {
    // Graceful fallback if dictionary cannot be fetched: segment Kanji/Katakana/Hiragana/latin runs + Kanji lexicon
    const chunks = line.match(
      /\s+|[A-Za-z0-9’'-]+|[\u4E00-\u9FFF々]+|[\u30A0-\u30FFー]+|[\u3040-\u309F]+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]+/gu
    ) ?? [line];
    for (const chunk of chunks) {
      if (/^\s+$/.test(chunk)) {
        merged.push({ surface: chunk, reading: '', isWord: false, isSpace: true });
      } else if (/^[\p{L}\p{N}’'-]+$/u.test(chunk)) {
        merged.push({
          surface: chunk,
          reading: lookupKanjiReading(chunk, kanjiLexicon),
          isWord: true,
          isSpace: false,
        });
      } else {
        merged.push({ surface: chunk, reading: '', isWord: false, isSpace: false });
      }
    }
  }

  const sourceTokens: SourceToken[] = [];
  const g2pWords: G2PWord[] = [];
  let cursor = 0;
  let wordIdx = startingWordIndex;

  for (const item of merged) {
    const start = line.indexOf(item.surface, cursor);
    const actualStart = start >= 0 ? start : cursor;
    const actualEnd = actualStart + item.surface.length;
    cursor = actualEnd;

    if (item.isSpace) {
      sourceTokens.push({
        kind: 'space',
        text: item.surface,
        startOffset: globalLineOffset + actualStart,
        endOffset: globalLineOffset + actualEnd,
        wordIndex: null,
      });
    } else if (!item.isWord) {
      sourceTokens.push({
        kind: 'punct',
        text: item.surface,
        startOffset: globalLineOffset + actualStart,
        endOffset: globalLineOffset + actualEnd,
        wordIndex: null,
      });
    } else {
      const idx = wordIdx++;
      const isLatinWord = isPureLatinWord(item.surface);
      const isNumberToken = isPureNumericToken(item.surface);

      sourceTokens.push({
        kind: 'word',
        text: item.surface,
        startOffset: globalLineOffset + actualStart,
        endOffset: globalLineOffset + actualEnd,
        wordIndex: idx,
        detectedLang: isLatinWord ? 'en-us' : isNumberToken ? 'id' : 'ja',
      });

      let ipa = '';
      if (isLatinWord) {
        ipa = await phonemizeSingleEspeakWord(item.surface, 'en-us');
      } else if (!isNumberToken) {
        ipa = katakanaToIpa(item.reading);
      }

      g2pWords.push({
        wordIndex: idx,
        surface: item.surface,
        ipa,
        lang: isLatinWord ? 'en-us' : isNumberToken ? 'id' : 'ja',
        nativeReading: isLatinWord || isNumberToken ? undefined : item.reading,
      });
    }
  }

  return { sourceTokens, g2pWords, nextWordIndex: wordIdx };
}

const EASY_KANA_DIGRAPHS: Record<string, string> = {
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
  ティ: 'ti', ディ: 'di', トゥ: 'tu', ドゥ: 'du',
  ファ: 'fa', フィ: 'fi', フェ: 'fe', フォ: 'fo',
  ウィ: 'wi', ウェ: 'we', ウォ: 'wo',
  ヴァ: 'va', ヴィ: 'vi', ヴ: 'vu', ヴェ: 've', ヴォ: 'vo',
  ツァ: 'tsa', ツィ: 'tsi', ツェ: 'tse', ツォ: 'tso',
};

const EASY_KANA_MONOGRAPHS: Record<string, string> = {
  ア: 'a', イ: 'i', ウ: 'u', エ: 'e', オ: 'o',
  ァ: 'a', ィ: 'i', ゥ: 'u', ェ: 'e', ォ: 'o',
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
  ャ: 'ya', ュ: 'yu', ョ: 'yo',
  ラ: 'ra', リ: 'ri', ル: 'ru', レ: 're', ロ: 'ro',
  ワ: 'wa', ヲ: 'o',
};

/**
 * Converts a Katakana reading string into easy-to-sing spaced moras
 * (e.g., `シズム` -> `shi zu mu`) with zero 16-letter glued blocks.
 */
export function katakanaToEasyLyrics(
  katakanaInput: string,
  readingStyle: ReadingStyle = 'santai'
): string {
  const kata = toKatakana(katakanaInput);
  const moras: string[] = [];
  let pendingGeminate = false;
  let i = 0;

  while (i < kata.length) {
    const ch = kata[i];

    if (ch === 'ッ') {
      pendingGeminate = true;
      i += 1;
      continue;
    }

    if (ch === 'ー') {
      i += 1;
      continue;
    }

    if (ch === 'ン') {
      const nextTwo = kata.slice(i + 1, i + 3);
      const nextOne = kata[i + 1] ?? '';
      const nextMora = EASY_KANA_DIGRAPHS[nextTwo] ?? EASY_KANA_MONOGRAPHS[nextOne] ?? '';
      const nasal = /^[bpm]/.test(nextMora) ? 'm' : 'n';
      if (moras.length > 0) {
        moras[moras.length - 1] += nasal;
      } else {
        moras.push(nasal);
      }
      i += 1;
      continue;
    }

    const two = kata.slice(i, i + 2);
    let mora = EASY_KANA_DIGRAPHS[two];
    let step = 2;

    if (!mora) {
      mora = EASY_KANA_MONOGRAPHS[ch];
      step = 1;
    }

    if (!mora) {
      i += 1;
      continue;
    }

    // Smooth Japanese `o + う` long vowel (e.g., よう -> yo, とう -> to, ありがとう -> a ri ga to)
    if (
      step === 1 &&
      ch === 'ウ' &&
      !pendingGeminate &&
      moras.length > 0 &&
      /o$/.test(moras[moras.length - 1])
    ) {
      i += 1;
      continue;
    }

    if (pendingGeminate) {
      if (moras.length > 0) {
        const coda = mora.startsWith('ch') ? 't' : mora[0];
        if (/^[a-z]$/.test(coda)) {
          moras[moras.length - 1] += coda;
        }
      }
      pendingGeminate = false;
    }

    moras.push(mora);
    i += step;
  }

  return readingStyle === 'santai' ? moras.join(' ') : moras.join('');
}
