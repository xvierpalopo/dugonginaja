import { LANGUAGE_ENGINE_BY_CODE, type G2PEngineId } from '../language-profiles';

const G2P_ENGINE_LABELS: Record<G2PEngineId, string> = {
  'native-id': 'Bahasa Indonesia (Asli)',
  'espeak-wasm': 'eSpeak-NG WASM',
  'hangul-jamo': 'Hangul Jamo G2P',
  'kuromoji-kana': 'Kuromoji + Kana IPA',
  'zh-rules': 'Mandarin Easy Lyrics',
  'th-rules': 'Thai Easy Lyrics',
  'tl-rules': 'Filipino Easy Lyrics',
  'ar-rules': 'Arab Fonologi MSA',
  'ru-rules': 'Rusia Fonologi Kiril',
  'pt-rules': 'Portugis Fonologi Brasil',
  'nl-rules': 'Belanda Fonologi ABN',
  'vi-rules': 'Vietnam Fonologi Utara',
};
import {
  classifyAcronymsBatch,
  isAcronymCandidate,
  isVerifiedInitialism,
  type AcronymCandidateInput,
} from '../ml/acronym-classifier';
import { detectProtectedWordIndices } from '../ner/entity-protector';
import type {
  DetectedLanguageId,
  G2PWord,
  SourceLanguageSelection,
  SourceToken,
  TargetScript,
} from '../types';
import {
  chineseWordToIpa,
  hasHanzi,
  hasKana,
  hasUnknownHanzi,
  loadMandarinPinyinTable,
} from './chinese';
import {
  detectLatinClauseLang,
  formatDetectedSummary,
  segmentLineForAutoDetect,
  type LatinLangCode,
} from './detector';
import { phonemizeSingleEspeakWord, phonemizeWithEspeak, warmEspeak } from './espeak';
import {
  getJapaneseTokenizer,
  getKuromojiStatus,
  loadJaKanjiLexicon,
  phonemizeJapaneseParagraph,
} from './japanese';
import { hasHangul, phonemizeKoreanWord } from './korean';
import { arabicWordToEasyLyrics, arabicWordToIpa, hasArabic } from './arabic';
import { dutchWordToEasyLyrics, dutchWordToIpa } from './dutch';
import { filipinoWordToEasyLyrics, filipinoWordToIpa } from './filipino';
import { portugueseWordToEasyLyrics, portugueseWordToIpa } from './portuguese';
import { hasCyrillic, russianWordToEasyLyrics, russianWordToIpa } from './russian';
import { hasThai, phonemizeThaiParagraph } from './thai';
import { tokenizeParagraphs } from './tokenizer';
import { vietnameseWordToEasyLyrics, vietnameseWordToIpa } from './vietnamese';

export interface Stage1Output {
  sourceParagraphs: SourceToken[][];
  wordsByParagraph: G2PWord[][];
  protectedWordIndices: Set<number>;
  directReadingOverrides: Map<number, string>;
  shoutingLowerIndices: Set<number>;
  wordCount: number;
  engineLabel: string;
  detectedLanguages: DetectedLanguageId[];
  detectedLabel: string;
  primarySpeechLocale: string;
}

export async function warmG2PEngine(lang: SourceLanguageSelection): Promise<void> {
  // Japanese data (17 MB dictionary + kanji lexicon) loads only for Japanese; `auto` fetches it on first use.
  if (lang === 'ja') {
    await Promise.all([warmEspeak(), loadJaKanjiLexicon(), getJapaneseTokenizer()]);
    return;
  }
  await warmEspeak();
}

export { getKuromojiStatus };

/**
 * Runs Stage 1 (Source Text -> IPA) across all paragraphs with script-aware
 * auto-detection, mixed-language segmentation, 2-layer Entity Protection,
 * sentence-level shouting guard, Acronym/Initialism ML classifier, and exact word-index alignment.
 */
export async function runStage1G2P(
  text: string,
  selection: SourceLanguageSelection,
  protectEntities = true,
  convertEnglishInMixed = true,
  targetScript: TargetScript = 'id'
): Promise<Stage1Output> {
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const docHasKana = hasKana(normalized);
  const docLatinPrior: LatinLangCode | undefined =
    selection === 'auto' && lines.length > 1 && /[A-Za-z]/.test(normalized)
      ? detectLatinClauseLang(normalized)
      : undefined;

  const sourceParagraphs: SourceToken[][] = [];
  const lineSegmentsMeta: {
    tokens: SourceToken[];
    segGroups: {
      lang: DetectedLanguageId;
      tokens: SourceToken[];
      jaWords?: G2PWord[];
      thWords?: G2PWord[];
    }[];
  }[] = [];
  const detectedLangs: DetectedLanguageId[] = [];
  const sharedPrevThaiWord = { surface: '' };

  let lineGlobalOffset = 0;
  let nextWordIndex = 0;

  for (const line of lines) {
    if (line.length === 0) {
      sourceParagraphs.push([]);
      lineSegmentsMeta.push({ tokens: [], segGroups: [] });
      lineGlobalOffset += 1;
      continue;
    }

    const segments = segmentLineForAutoDetect(line, selection, docLatinPrior, docHasKana);
    const lineTokens: SourceToken[] = [];
    const segGroups: {
      lang: DetectedLanguageId;
      tokens: SourceToken[];
      jaWords?: G2PWord[];
      thWords?: G2PWord[];
    }[] = [];
    let segOffset = 0;

    for (const seg of segments) {
      if (!seg.text) continue;

      if (seg.lang === 'ja') {
        const res = await phonemizeJapaneseParagraph(
          seg.text,
          lineGlobalOffset + segOffset,
          nextWordIndex
        );
        lineTokens.push(...res.sourceTokens);
        segGroups.push({ lang: 'ja', tokens: res.sourceTokens, jaWords: res.g2pWords });
        nextWordIndex = res.nextWordIndex;
        segOffset += seg.text.length;
        continue;
      }

      if (seg.lang === 'th') {
        const res = await phonemizeThaiParagraph(
          seg.text,
          lineGlobalOffset + segOffset,
          nextWordIndex,
          sharedPrevThaiWord
        );
        lineTokens.push(...res.sourceTokens);
        segGroups.push({ lang: 'th', tokens: res.sourceTokens, thWords: res.g2pWords });
        nextWordIndex = res.nextWordIndex;
        segOffset += seg.text.length;
        continue;
      }

      const tokenized = tokenizeParagraphs(seg.text);
      const segTokens = tokenized.paragraphs[0] ?? [];
      const adjustedTokens: SourceToken[] = segTokens.map((tok) => {
        if (tok.kind === 'word' && tok.wordIndex !== null) {
          const assignedIdx = nextWordIndex++;
          return {
            ...tok,
            startOffset: lineGlobalOffset + segOffset + tok.startOffset,
            endOffset: lineGlobalOffset + segOffset + tok.endOffset,
            wordIndex: assignedIdx,
            detectedLang: seg.lang,
          };
        }
        return {
          ...tok,
          startOffset: lineGlobalOffset + segOffset + tok.startOffset,
          endOffset: lineGlobalOffset + segOffset + tok.endOffset,
        };
      });

      lineTokens.push(...adjustedTokens);
      segGroups.push({ lang: seg.lang, tokens: adjustedTokens });
      segOffset += seg.text.length;
    }

    sourceParagraphs.push(lineTokens);
    lineSegmentsMeta.push({ tokens: lineTokens, segGroups });
    lineGlobalOffset += line.length + 1;
  }

  // Detect Korean/Japanese/Mandarin/Thai/Filipino context so mixed English phrases can stay verbatim
  const hasAsianContext =
    selection === 'ko' ||
    selection === 'ja' ||
    selection === 'zh' ||
    selection === 'th' ||
    selection === 'tl' ||
    lineSegmentsMeta.some((lm) =>
      lm.segGroups.some(
        (g) =>
          g.lang === 'ko' ||
          g.lang === 'ja' ||
          g.lang === 'zh' ||
          g.lang === 'th' ||
          g.lang === 'tl'
      )
    );
  const preserveMixedEnglish = !convertEnglishInMixed && hasAsianContext;
  const isUntouchedMixedEnglish = (lang: DetectedLanguageId, surface: string): boolean => {
    // Pure numeric tokens (e.g. `3`, `2`, `1`, `4`, `5`) inside mixed songs stay numeric (`3-2-1`, `4 kai`)
    if (hasAsianContext && /^\d+(?:[.,:-]\d+)*$/.test(surface)) {
      return true;
    }
    if (!preserveMixedEnglish) return false;
    if (lang === 'en-us' || lang === 'en-gb') return true;
    if (
      (lang === 'ko' || lang === 'ja' || lang === 'zh' || lang === 'th') &&
      /[A-Za-z]/.test(surface) &&
      !/[\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF\u0E00-\u0E7F]/.test(surface)
    ) {
      return true;
    }
    return false;
  };

  // Run 2-layer Entity Protection before acronym/G2P
  const protectedWordIndices = protectEntities
    ? await detectProtectedWordIndices(sourceParagraphs)
    : new Set<number>();

  // Sentence-level Shouting/Title guard + Acronym/Initialism candidate collection
  const shoutingLowerIndices = new Set<number>();
  const shoutingAllCapsIndices = new Set<number>();
  const acronymInputs: AcronymCandidateInput[] = [];

  for (const lineMeta of lineSegmentsMeta) {
    const wordToks = lineMeta.tokens.filter(
      (t) => t.kind === 'word' && t.wordIndex !== null
    );
    if (wordToks.length === 0) continue;

    const alphaToks = wordToks.filter((w) => /[A-Za-z]/.test(w.text));
    const allCapsCount = alphaToks.filter(
      (w) => w.text.length >= 2 && !/[a-z]/.test(w.text)
    ).length;
    const lineIsShouting =
      alphaToks.length >= 2 && allCapsCount / alphaToks.length > 0.6;

    // Track whether a token follows a sentence break so first word stays capitalized
    let afterBreak = true;
    const tokenAfterBreak = new Map<number, boolean>();
    for (const tok of lineMeta.tokens) {
      if (tok.kind === 'word' && tok.wordIndex !== null) {
        tokenAfterBreak.set(tok.wordIndex, afterBreak);
        afterBreak = false;
      } else if (tok.kind === 'punct' && /[.!?。！？]/.test(tok.text)) {
        afterBreak = true;
      }
    }

    for (const tok of wordToks) {
      const idx = tok.wordIndex!;
      if (protectedWordIndices.has(idx)) continue;

      const lang = tok.detectedLang ?? (selection === 'auto' ? 'en-us' : selection);
      if (isUntouchedMixedEnglish(lang, tok.text)) continue;

      if (lineIsShouting) {
        if (isVerifiedInitialism(tok.text)) {
          acronymInputs.push({ wordIndex: idx, text: tok.text, lang });
        } else if (tok.text.length >= 2 && !/[a-z]/.test(tok.text) && /[A-Z]/.test(tok.text)) {
          shoutingAllCapsIndices.add(idx);
          if (!tokenAfterBreak.get(idx)) {
            shoutingLowerIndices.add(idx);
          }
        }
      } else if (isAcronymCandidate(tok.text)) {
        acronymInputs.push({ wordIndex: idx, text: tok.text, lang });
      }
    }
  }

  const acronymResults = await classifyAcronymsBatch(acronymInputs);
  const directReadingOverrides = new Map<number, string>();
  const lowercaseForG2PIndices = new Set<number>(shoutingAllCapsIndices);

  for (const [wIdx, res] of acronymResults.entries()) {
    if (res.kind === 'INITIALISM' || res.kind === 'ID_NATIVE') {
      if (res.formattedReading) {
        directReadingOverrides.set(wIdx, res.formattedReading);
      }
    } else if (res.kind === 'ACRONYM') {
      if (res.formattedReading) {
        directReadingOverrides.set(wIdx, res.formattedReading);
      } else {
        // Unseen acronym: pass lowercased text to eSpeak-NG so it is spoken as a word
        lowercaseForG2PIndices.add(wIdx);
      }
    }
  }

  const wordsByParagraph: G2PWord[][] = [];

  for (const lineMeta of lineSegmentsMeta) {
    const lineWords: G2PWord[] = [];

    for (const group of lineMeta.segGroups) {
      const wordTokens = group.tokens.filter(
        (t) => t.kind === 'word' && t.wordIndex !== null
      );
      if (wordTokens.length === 0) continue;

      if (group.lang === 'ja') {
        const jaWords = group.jaWords ?? [];
        let jIdx = 0;
        for (const tok of wordTokens) {
          const gw = jaWords[jIdx++];
          const wIdx = tok.wordIndex!;
          const langCode = gw?.lang ?? 'ja';
          if (
            protectedWordIndices.has(wIdx) ||
            directReadingOverrides.has(wIdx) ||
            isUntouchedMixedEnglish(langCode, tok.text)
          ) {
            lineWords.push({
              wordIndex: wIdx,
              surface: tok.text,
              ipa: '',
              lang: 'id',
            });
          } else {
            detectedLangs.push(langCode);
            lineWords.push({
              wordIndex: wIdx,
              surface: tok.text,
              ipa: gw?.ipa ?? '',
              lang: langCode,
              nativeReading: gw?.nativeReading,
            });
          }
        }
        continue;
      }

      if (group.lang === 'th') {
        const thWords = group.thWords ?? [];
        let tIdx = 0;
        for (const tok of wordTokens) {
          const gw = thWords[tIdx++];
          const wIdx = tok.wordIndex!;
          const resolvedSurface = gw?.surface ?? tok.text;
          const langCode = gw?.lang ?? (hasThai(resolvedSurface) ? 'th' : 'en-us');
          if (
            protectedWordIndices.has(wIdx) ||
            directReadingOverrides.has(wIdx) ||
            isUntouchedMixedEnglish(langCode, tok.text)
          ) {
            lineWords.push({
              wordIndex: wIdx,
              surface: tok.text,
              ipa: '',
              lang: 'id',
            });
          } else {
            detectedLangs.push(langCode);
            lineWords.push({
              wordIndex: wIdx,
              surface: resolvedSurface,
              ipa: gw?.ipa ?? '',
              lang: langCode,
              nativeReading: gw?.nativeReading,
            });
          }
        }
        continue;
      }

      // Skip eSpeak when both source and reading target are Indonesian to avoid wasted CPU
      if (group.lang === 'id' && targetScript === 'id') {
        for (const tok of wordTokens) {
          detectedLangs.push('id');
          lineWords.push({
            wordIndex: tok.wordIndex!,
            surface: tok.text,
            ipa: '',
            lang: 'id',
          });
        }
        continue;
      }

      if (group.lang === 'ko') {
        for (const tok of wordTokens) {
          const wIdx = tok.wordIndex!;
          if (
            protectedWordIndices.has(wIdx) ||
            directReadingOverrides.has(wIdx) ||
            (preserveMixedEnglish && !hasHangul(tok.text))
          ) {
            lineWords.push({
              wordIndex: wIdx,
              surface: tok.text,
              ipa: '',
              lang: 'id',
            });
            continue;
          }
          const isKoreanWord = hasHangul(tok.text);
          const resolvedLang: DetectedLanguageId = isKoreanWord ? 'ko' : 'en-us';
          detectedLangs.push(resolvedLang);
          const g2pText = lowercaseForG2PIndices.has(wIdx)
            ? tok.text.toLowerCase()
            : tok.text;
          const ipa = isKoreanWord
            ? phonemizeKoreanWord(tok.text)
            : await phonemizeSingleEspeakWord(g2pText, 'en-us');
          lineWords.push({
            wordIndex: wIdx,
            surface: tok.text,
            ipa,
            lang: resolvedLang,
          });
        }
        continue;
      }

      if (group.lang === 'zh') {
        for (const tok of wordTokens) {
          const wIdx = tok.wordIndex!;
          if (
            protectedWordIndices.has(wIdx) ||
            directReadingOverrides.has(wIdx) ||
            (preserveMixedEnglish && !hasHanzi(tok.text))
          ) {
            lineWords.push({
              wordIndex: wIdx,
              surface: tok.text,
              ipa: '',
              lang: 'id',
            });
            continue;
          }
          const isMandarinWord = hasHanzi(tok.text);
          const resolvedLang: DetectedLanguageId = isMandarinWord ? 'zh' : 'en-us';
          detectedLangs.push(resolvedLang);
          const g2pText = lowercaseForG2PIndices.has(wIdx)
            ? tok.text.toLowerCase()
            : tok.text;
          if (isMandarinWord && hasUnknownHanzi(tok.text)) {
            await loadMandarinPinyinTable();
          }
          const ipa = isMandarinWord
            ? chineseWordToIpa(tok.text)
            : await phonemizeSingleEspeakWord(g2pText, 'en-us');
          lineWords.push({
            wordIndex: wIdx,
            surface: tok.text,
            ipa,
            lang: resolvedLang,
          });
        }
        continue;
      }

      if (preserveMixedEnglish && (group.lang === 'en-us' || group.lang === 'en-gb')) {
        for (const tok of wordTokens) {
          lineWords.push({
            wordIndex: tok.wordIndex!,
            surface: tok.text,
            ipa: '',
            lang: 'id',
          });
        }
        continue;
      }

      if (group.lang === 'tl') {
        for (const tok of wordTokens) {
          const wIdx = tok.wordIndex!;
          if (
            protectedWordIndices.has(wIdx) ||
            directReadingOverrides.has(wIdx) ||
            /^\d+(?:[.,:-]\d+)*$/.test(tok.text)
          ) {
            lineWords.push({
              wordIndex: wIdx,
              surface: tok.text,
              ipa: '',
              lang: 'id',
            });
            continue;
          }
          detectedLangs.push('tl');
          lineWords.push({
            wordIndex: wIdx,
            surface: tok.text,
            ipa: filipinoWordToIpa(tok.text),
            lang: 'tl',
            nativeReading: filipinoWordToEasyLyrics(tok.text, 'santai'),
          });
        }
        continue;
      }

      if (
        group.lang === 'ar' ||
        group.lang === 'ru' ||
        group.lang === 'pt' ||
        group.lang === 'nl' ||
        group.lang === 'vi'
      ) {
        const ruleLang = group.lang;
        for (const tok of wordTokens) {
          const wIdx = tok.wordIndex!;
          if (
            protectedWordIndices.has(wIdx) ||
            directReadingOverrides.has(wIdx) ||
            /^\d+(?:[.,:-]\d+)*$/.test(tok.text)
          ) {
            lineWords.push({
              wordIndex: wIdx,
              surface: tok.text,
              ipa: '',
              lang: 'id',
            });
            continue;
          }
          if (ruleLang === 'ar' && !hasArabic(tok.text)) {
            lineWords.push({ wordIndex: wIdx, surface: tok.text, ipa: '', lang: 'id' });
            continue;
          }
          if (ruleLang === 'ru' && !hasCyrillic(tok.text)) {
            lineWords.push({ wordIndex: wIdx, surface: tok.text, ipa: '', lang: 'id' });
            continue;
          }
          detectedLangs.push(ruleLang);
          const ipa =
            ruleLang === 'ar'
              ? arabicWordToIpa(tok.text)
              : ruleLang === 'ru'
                ? russianWordToIpa(tok.text)
                : ruleLang === 'pt'
                  ? portugueseWordToIpa(tok.text)
                  : ruleLang === 'nl'
                    ? dutchWordToIpa(tok.text)
                    : vietnameseWordToIpa(tok.text);
          const nativeReading =
            ruleLang === 'ar'
              ? arabicWordToEasyLyrics(tok.text, 'santai')
              : ruleLang === 'ru'
                ? russianWordToEasyLyrics(tok.text, 'santai')
                : ruleLang === 'pt'
                  ? portugueseWordToEasyLyrics(tok.text, 'santai')
                  : ruleLang === 'nl'
                    ? dutchWordToEasyLyrics(tok.text, 'santai')
                    : vietnameseWordToEasyLyrics(tok.text, 'santai');
          lineWords.push({
            wordIndex: wIdx,
            surface: tok.text,
            ipa,
            lang: ruleLang,
            nativeReading,
          });
        }
        continue;
      }

      // European languages & Indonesian (when targetScript !== 'id'): pass unprotected tokens through eSpeak-NG
      const g2pTokens = group.tokens
        .filter(
          (t) =>
            t.kind !== 'word' ||
            (t.wordIndex !== null &&
              !protectedWordIndices.has(t.wordIndex) &&
              !(targetScript === 'id' && directReadingOverrides.has(t.wordIndex)))
        )
        .map((t) => {
          if (
            t.kind === 'word' &&
            t.wordIndex !== null &&
            lowercaseForG2PIndices.has(t.wordIndex)
          ) {
            return { ...t, text: t.text.toLowerCase() };
          }
          return t;
        });

      const espeakVoice = LANGUAGE_ENGINE_BY_CODE[group.lang].espeakVoice;
      const espeakWords = await phonemizeWithEspeak(
        g2pTokens,
        espeakVoice,
        group.lang
      );
      const espeakByIdx = new Map<number, G2PWord>(
        espeakWords.map((w) => [w.wordIndex, w])
      );

      for (const tok of wordTokens) {
        const wIdx = tok.wordIndex!;
        const useDirectOverride =
          targetScript === 'id' && directReadingOverrides.has(wIdx);
        if (protectedWordIndices.has(wIdx) || useDirectOverride) {
          if (useDirectOverride) {
            detectedLangs.push(group.lang);
          }
          lineWords.push({
            wordIndex: wIdx,
            surface: tok.text,
            ipa: '',
            lang: 'id',
          });
        } else {
          detectedLangs.push(group.lang);
          const gw = espeakByIdx.get(wIdx);
          lineWords.push(
            gw
              ? { ...gw, surface: tok.text }
              : {
                  wordIndex: wIdx,
                  surface: tok.text,
                  ipa: '',
                  lang: group.lang,
                }
          );
        }
      }
    }

    wordsByParagraph.push(lineWords);
  }

  const summary = formatDetectedSummary(detectedLangs);
  const engineLabel =
    selection === 'auto'
      ? summary.label || 'Deteksi Otomatis'
      : G2P_ENGINE_LABELS[LANGUAGE_ENGINE_BY_CODE[selection].g2pEngineId];

  return {
    sourceParagraphs,
    wordsByParagraph,
    protectedWordIndices,
    directReadingOverrides,
    shoutingLowerIndices,
    wordCount: nextWordIndex,
    engineLabel,
    detectedLanguages: Array.from(new Set(detectedLangs)),
    detectedLabel: summary.label,
    primarySpeechLocale:
      selection === 'auto'
        ? summary.speechLocale
        : LANGUAGE_ENGINE_BY_CODE[selection].speechLocale,
  };
}
