import type { SourceToken } from '../types';

const WORD_CHAR_RE = /[\p{L}\p{N}\p{M}’'`]/u;
const DASH_CHAR_RE = /^[-–—]$/;
const DOTTED_INITIALISM_PREFIX_RE = /^(?:[A-Z]\.){2,}[A-Z]?\.?(?![\p{L}\p{N}])/u;

/**
 * Splits multi-paragraph text into paragraphs of word, punctuation, and space tokens,
 * preserving exact character offsets and assigning sequential global word indices.
 */
export function tokenizeParagraphs(text: string): {
  paragraphs: SourceToken[][];
  wordCount: number;
} {
  const normalized = text.replace(/\r\n/g, '\n');
  const rawParagraphs = normalized.split('\n');
  const paragraphs: SourceToken[][] = [];

  let globalOffset = 0;
  let nextWordIndex = 0;

  for (let pIdx = 0; pIdx < rawParagraphs.length; pIdx++) {
    const line = rawParagraphs[pIdx];
    const tokens: SourceToken[] = [];
    let i = 0;

    while (i < line.length) {
      const ch = line[i];

      if (/\s/.test(ch)) {
        const start = i;
        while (i < line.length && /\s/.test(line[i])) {
          i++;
        }
        tokens.push({
          kind: 'space',
          text: line.slice(start, i),
          startOffset: globalOffset + start,
          endOffset: globalOffset + i,
          wordIndex: null,
        });
        continue;
      }

      if (WORD_CHAR_RE.test(ch)) {
        const start = i;
        const dottedMatch = line.slice(i).match(DOTTED_INITIALISM_PREFIX_RE);
        if (dottedMatch) {
          i += dottedMatch[0].length;
          tokens.push({
            kind: 'word',
            text: dottedMatch[0],
            startOffset: globalOffset + start,
            endOffset: globalOffset + i,
            wordIndex: nextWordIndex++,
          });
          continue;
        }
        // Split hyphen/dash compounds (e.g. I-don't-knows, twenty-one) so each sub-word
        // passes independently through Entity Protection, G2P, and ONNX inference.
        while (i < line.length && WORD_CHAR_RE.test(line[i])) {
          i++;
        }
        const wordText = line.slice(start, i);
        // Treat pure apostrophe as punctuation rather than a word
        if (/^[’'`-]+$/.test(wordText)) {
          tokens.push({
            kind: 'punct',
            text: wordText,
            startOffset: globalOffset + start,
            endOffset: globalOffset + i,
            wordIndex: null,
          });
        } else {
          tokens.push({
            kind: 'word',
            text: wordText,
            startOffset: globalOffset + start,
            endOffset: globalOffset + i,
            wordIndex: nextWordIndex++,
          });
        }
        continue;
      }

      // Single-char compound dash token when adjacent to a word char
      if (DASH_CHAR_RE.test(ch) && i + 1 < line.length && WORD_CHAR_RE.test(line[i + 1])) {
        tokens.push({
          kind: 'punct',
          text: ch,
          startOffset: globalOffset + i,
          endOffset: globalOffset + i + 1,
          wordIndex: null,
        });
        i += 1;
        continue;
      }

      // Punctuation / symbols
      const start = i;
      while (
        i < line.length &&
        !/\s/.test(line[i]) &&
        !WORD_CHAR_RE.test(line[i]) &&
        !(DASH_CHAR_RE.test(line[i]) && i + 1 < line.length && WORD_CHAR_RE.test(line[i + 1]))
      ) {
        i++;
      }
      tokens.push({
        kind: 'punct',
        text: line.slice(start, i),
        startOffset: globalOffset + start,
        endOffset: globalOffset + i,
        wordIndex: null,
      });
    }

    paragraphs.push(tokens);
    globalOffset += line.length + 1; // +1 for '\n'
  }

  return { paragraphs, wordCount: nextWordIndex };
}
