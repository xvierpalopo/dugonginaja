import type { IpadicFeatures, Tokenizer } from '@sglkc/kuromoji';
import { resolveRuntimeUrl } from '../asset-url';
import type { G2PWord, SourceToken } from '../types';
import { phonemizeSingleEspeakWord } from './espeak';

let tokenizerPromise: Promise<Tokenizer<IpadicFeatures>> | null = null;
let tokenizerStatus: 'idle' | 'loading' | 'ready' | 'fallback' = 'idle';
let kanjiLexiconPromise: Promise<Record<string, string>> | null = null;
let kanjiLexiconMap: Record<string, string> | null = null;

export async function loadJaKanjiLexicon(): Promise<Record<string, string>> {
  if (kanjiLexiconMap) return kanjiLexiconMap;
  if (typeof fetch === 'undefined') return {};
  if (!kanjiLexiconPromise) {
    kanjiLexiconPromise = fetch(resolveRuntimeUrl('/models/ja_kanji_lexicon.json'))
      .then((res) => (res.ok ? res.json() : {}))
      .then((data: Record<string, string>) => {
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
      const kuromojiMod = await import('@sglkc/kuromoji');
      const kuromoji = kuromojiMod.default ?? kuromojiMod;
      return new Promise<Tokenizer<IpadicFeatures>>((resolve, reject) => {
        // Use root-relative '/dict/' because Kuromoji's internal regex collapses 'http://' to 'http:/'
        kuromoji.builder({ dicPath: '/dict/' }).build((err, tokenizer) => {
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

function toKatakana(text: string): string {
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

function isPureLatinOrDigit(text: string): boolean {
  return /^[A-Za-z0-9’'-]+$/.test(text);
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
    for (const tok of rawTokens) {
      const surface = tok.surface_form;
      if (/^\s+$/.test(surface)) {
        merged.push({ surface, reading: '', isWord: false, isSpace: true });
        continue;
      }
      if (isJapanesePunct(surface, tok.pos)) {
        merged.push({ surface, reading: '', isWord: false, isSpace: false });
        continue;
      }

      // Particle reading fixes + Kanji lexicon fallback for rare/unknown Kanji
      let reading =
        tok.pronunciation || tok.reading || lookupKanjiReading(surface, kanjiLexicon);
      if (tok.pos === '助詞') {
        if (surface === 'は') reading = 'ワ';
        else if (surface === 'へ') reading = 'エ';
        else if (surface === 'を') reading = 'オ';
      }

      // Merge auxiliary verbs / inflectional endings (ます, ました, て, た, ない, etc.) onto preceding word
      const shouldMergeWithPrev =
        merged.length > 0 &&
        merged[merged.length - 1].isWord &&
        !isPureLatinOrDigit(merged[merged.length - 1].surface) &&
        !isPureLatinOrDigit(surface) &&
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
      sourceTokens.push({
        kind: 'word',
        text: item.surface,
        startOffset: globalLineOffset + actualStart,
        endOffset: globalLineOffset + actualEnd,
        wordIndex: idx,
        detectedLang: 'ja',
      });

      let ipa = '';
      if (isPureLatinOrDigit(item.surface)) {
        ipa = await phonemizeSingleEspeakWord(item.surface, 'en-us');
      } else {
        ipa = katakanaToIpa(item.reading);
      }

      g2pWords.push({
        wordIndex: idx,
        surface: item.surface,
        ipa,
        lang: isPureLatinOrDigit(item.surface) ? 'en-us' : 'ja',
      });
    }
  }

  return { sourceTokens, g2pWords, nextWordIndex: wordIdx };
}
