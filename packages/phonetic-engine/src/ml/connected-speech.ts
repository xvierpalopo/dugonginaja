import lyricSlangData from '../lyric-slang.json';
import type { DetectedLanguageId, OutputToken, ReadingStyle } from '../types';

const LYRIC_SLANG_WORDS: Record<string, string> = lyricSlangData.words ?? {};
const LYRIC_SLANG_PHRASES: Record<string, string> = lyricSlangData.phrases ?? {};

interface ContractionRule {
  langs: DetectedLanguageId[];
  words: [string, string];
  merged?: string;
  pair?: [string, string];
}

const CONNECTED_SPEECH_RULES: ContractionRule[] = [
  // English casual contractions (merge cleanly into single fluent Dugong token)
  { langs: ['en-us', 'en-gb'], words: ['want', 'to'], merged: 'wona' },
  { langs: ['en-us', 'en-gb'], words: ['going', 'to'], merged: 'gona' },
  { langs: ['en-us', 'en-gb'], words: ['give', 'me'], merged: 'gimi' },
  { langs: ['en-us', 'en-gb'], words: ['let', 'me'], merged: 'lemi' },
  { langs: ['en-us', 'en-gb'], words: ["don't", 'know'], merged: 'dono' },
  { langs: ['en-us', 'en-gb'], words: ['dont', 'know'], merged: 'dono' },
  { langs: ['en-us', 'en-gb'], words: ['kind', 'of'], merged: 'kainda' },
  { langs: ['en-us', 'en-gb'], words: ['out', 'of'], merged: 'auta' },
  { langs: ['en-us', 'en-gb'], words: ['got', 'to'], merged: 'gota' },
  { langs: ['en-us', 'en-gb'], words: ['sort', 'of'], merged: 'sorta' },

  // French basic liaisons (keep two spaced words with liaison consonant shifted naturally)
  { langs: ['fr-fr'], words: ['vous', 'avez'], pair: ['vu', 'zave'] },
  { langs: ['fr-fr'], words: ['nous', 'avons'], pair: ['nu', 'zavong'] },
  { langs: ['fr-fr'], words: ['mon', 'ami'], pair: ['mo', 'nami'] },
  { langs: ['fr-fr'], words: ['mon', 'amie'], pair: ['mo', 'nami'] },
  { langs: ['fr-fr'], words: ['les', 'amis'], pair: ['le', 'zami'] },
  { langs: ['fr-fr'], words: ['un', 'ami'], pair: ['eng', 'nami'] },
  { langs: ['fr-fr'], words: ["c'est", 'un'], pair: ['se', 'teng'] },
  { langs: ['fr-fr'], words: ["c'est", 'une'], pair: ['se', 'tyun'] },
];

function cleanLookup(text: string): string {
  return text.trim().toLowerCase().replace(/[’‘]/g, "'");
}

function applySourceCase(target: string, sourceSample: string): string {
  if (!target) return target;
  if (/^[A-Z]/.test(sourceSample)) {
    return target[0].toUpperCase() + target.slice(1);
  }
  return target;
}

function buildSimpleWordToken(
  baseToken: Extract<OutputToken, { kind: 'word' }>,
  readingText: string,
  sourceText = baseToken.word.sourceText,
  ipa = baseToken.word.ipa
): Extract<OutputToken, { kind: 'word' }> {
  return {
    kind: 'word',
    word: {
      ...baseToken.word,
      sourceText,
      readingText,
      ipa,
      syllables: [
        {
          text: readingText,
          stressed: false,
          spans: [{ text: readingText, ipa: '', foreignScore: 0, hint: null }],
        },
      ],
    },
  };
}

function matchPhraseSlang(
  tokens: OutputToken[],
  startIdx: number
): { replacement: string; spanLen: number; sourceText: string; ipa: string } | null {
  for (const wordCount of [4, 3, 2]) {
    const endIdx = startIdx + (wordCount - 1) * 2;
    if (endIdx >= tokens.length) continue;

    const words: Extract<OutputToken, { kind: 'word' }>[] = [];
    let valid = true;
    for (let k = 0; k < wordCount; k++) {
      const tok = tokens[startIdx + k * 2];
      if (!tok || tok.kind !== 'word' || tok.word.isProtectedEntity) {
        valid = false;
        break;
      }
      if (k > 0) {
        const sp = tokens[startIdx + k * 2 - 1];
        if (!sp || sp.kind !== 'space' || /\n/.test(sp.text)) {
          valid = false;
          break;
        }
      }
      words.push(tok);
    }
    if (!valid) continue;

    const key = words.map((w) => cleanLookup(w.word.sourceText)).join(' ');
    const replacement = LYRIC_SLANG_PHRASES[key];
    if (
      replacement &&
      words.some((w) => ['en-us', 'en-gb', 'ko', 'ja', 'zh', 'th', 'tl'].includes(w.word.detectedLang))
    ) {
      let sourceText = '';
      for (let j = startIdx; j <= endIdx; j++) {
        const t = tokens[j];
        sourceText += t.kind === 'word' ? t.word.sourceText : t.text;
      }
      return {
        replacement,
        spanLen: wordCount * 2 - 1,
        sourceText,
        ipa: words.map((w) => w.word.ipa).filter(Boolean).join(' '),
      };
    }
  }
  return null;
}

/**
 * Applies casual connected speech linking ('Santai'), lyric slang overrides,
 * or keeps crisp word-by-word pronunciation ('Rapi') across an OutputToken stream.
 */
export function applyConnectedSpeech(
  tokens: OutputToken[],
  readingStyle: ReadingStyle
): OutputToken[] {
  if (readingStyle === 'rapi' || tokens.length === 0) {
    return tokens;
  }

  const result: OutputToken[] = [];
  let i = 0;

  while (i < tokens.length) {
    const t0 = tokens[i];
    if (t0?.kind === 'word' && !t0.word.isProtectedEntity) {
      const phraseHit = matchPhraseSlang(tokens, i);
      if (phraseHit) {
        const readingText = applySourceCase(phraseHit.replacement, t0.word.sourceText);
        result.push(buildSimpleWordToken(t0, readingText, phraseHit.sourceText, phraseHit.ipa));
        i += phraseHit.spanLen;
        continue;
      }

      const singleKey = cleanLookup(t0.word.sourceText);
      const singleSlang = LYRIC_SLANG_WORDS[singleKey];
      if (singleSlang && ['en-us', 'en-gb', 'ko', 'ja', 'zh', 'th', 'tl'].includes(t0.word.detectedLang)) {
        const readingText = applySourceCase(singleSlang, t0.word.sourceText);
        result.push(buildSimpleWordToken(t0, readingText));
        i += 1;
        continue;
      }
    }

    const t1 = tokens[i + 1];
    const t2 = tokens[i + 2];

    if (
      t0?.kind === 'word' &&
      t1?.kind === 'space' &&
      !/\n/.test(t1.text) &&
      t2?.kind === 'word' &&
      !t0.word.isProtectedEntity &&
      !t2.word.isProtectedEntity
    ) {
      const w0 = cleanLookup(t0.word.sourceText);
      const w1 = cleanLookup(t2.word.sourceText);
      const lang = t0.word.detectedLang;

      const rule = CONNECTED_SPEECH_RULES.find(
        (r) =>
          r.langs.includes(lang) &&
          r.words[0] === w0 &&
          r.words[1] === w1
      );

      if (rule) {
        if (rule.merged) {
          const readingText = applySourceCase(rule.merged, t0.word.sourceText);
          result.push(
            buildSimpleWordToken(
              t0,
              readingText,
              `${t0.word.sourceText}${t1.text}${t2.word.sourceText}`,
              [t0.word.ipa, t2.word.ipa].filter(Boolean).join(' ')
            )
          );
          i += 3;
          continue;
        }

        if (rule.pair) {
          const leftText = applySourceCase(rule.pair[0], t0.word.sourceText);
          const rightText = applySourceCase(rule.pair[1], t2.word.sourceText);
          result.push(buildSimpleWordToken(t0, leftText));
          result.push(t1);
          result.push(buildSimpleWordToken(t2, rightText));
          i += 3;
          continue;
        }
      }
    }

    result.push(t0);
    i += 1;
  }

  return result;
}
