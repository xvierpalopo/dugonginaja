import { ACTIVE_TARGET_PROFILE } from './language-profiles';
import { getKuromojiStatus, runStage1G2P, warmG2PEngine } from './g2p';
import { arabicWordToEasyLyrics, hasArabic } from './g2p/arabic';
import { chineseWordToEasyLyrics, hasHanzi } from './g2p/chinese';
import { dutchWordToEasyLyrics } from './g2p/dutch';
import { filipinoWordToEasyLyrics } from './g2p/filipino';
import { katakanaToEasyLyrics } from './g2p/japanese';
import { hasHangul, koreanWordToEasyLyrics } from './g2p/korean';
import { portugueseWordToEasyLyrics } from './g2p/portuguese';
import { hasCyrillic, russianWordToEasyLyrics } from './g2p/russian';
import { hasThai, thaiWordToEasyLyrics } from './g2p/thai';
import { vietnameseWordToEasyLyrics } from './g2p/vietnamese';
import { warmAcronymClassifier } from './ml/acronym-classifier';
import { applyConnectedSpeech } from './ml/connected-speech';
import { inferPhonemesBatch, loadOnnxModel } from './ml/onnx-engine';
import { renderWordForTargetScript } from './phonetics/targets';
import {
  convertWordIpasToSoramimi,
  loadSoramimiLexicon,
} from './phonetics/soramimi';
import type {
  AlignedWord,
  EngineStatus,
  OutputToken,
  ParagraphResult,
  PipelineResult,
  ReadingStyle,
  SoramimiBatchResult,
  SoramimiLineResult,
  SoramimiTargetLang,
  SourceLanguageSelection,
  TargetReaderEngineProfile,
  TargetScript,
} from './types';

export async function warmPipeline(
  lang: SourceLanguageSelection,
  onStatus: (patch: Partial<EngineStatus>) => void,
  profile: TargetReaderEngineProfile = ACTIVE_TARGET_PROFILE
): Promise<void> {
  if (lang === 'ja') {
    onStatus({ kuromojiState: 'loading' });
  }

  await Promise.all([
    warmG2PEngine(lang).then(() => {
      onStatus({
        g2pReady: true,
        ...(lang === 'ja' ? { kuromojiState: getKuromojiStatus() } : {}),
      });
    }),
    loadOnnxModel(profile).then(() => {
      onStatus({ onnxReady: true });
    }),
    warmAcronymClassifier().catch(() => {}),
  ]);
}

export interface PipelineOptions {
  profile?: TargetReaderEngineProfile;
  protectEntities?: boolean;
  readingStyle?: ReadingStyle;
  convertEnglishInMixed?: boolean;
  targetScript?: TargetScript;
}

const FULLWIDTH_PUNCT_MAP: Record<string, string> = {
  '､': ',',
  '、': ',',
  '，': ',',
  '。': '.',
  '．': '.',
  '｡': '.',
  '！': '!',
  '？': '?',
  '：': ':',
  '；': ';',
};

const ATTACHING_CLOSING_PUNCT_RE = /^[,.\!?:;\)\]\}”’'"]+$/;
const SPACE_AFTER_PUNCT_RE = /[,.\!?:;]$/;
const KATAKANA_CHAR_RE = /[\u30A0-\u30FF]/;

function normalizeOutputPunctuationAndSpacing(
  tokens: OutputToken[],
  targetScript: TargetScript = 'id'
): OutputToken[] {
  const normalized: OutputToken[] = [];

  for (let idx = 0; idx < tokens.length; idx++) {
    const raw = tokens[idx];
    if (raw.kind === 'punct') {
      const cleanPunct = raw.text.replace(/[､、，。．｡！？：；]/g, (ch) => FULLWIDTH_PUNCT_MAP[ch] ?? ch);
      if (!cleanPunct) continue;

      // Drop accidental inline space immediately before closing punctuation (e.g., "sayn ," -> "sayn,")
      const prev = normalized[normalized.length - 1];
      if (
        ATTACHING_CLOSING_PUNCT_RE.test(cleanPunct) &&
        prev?.kind === 'space' &&
        !/\n/.test(prev.text)
      ) {
        normalized.pop();
      }
      normalized.push({ kind: 'punct', text: cleanPunct });
      continue;
    }

    if (raw.kind === 'space') {
      if (/\n/.test(raw.text)) {
        normalized.push(raw);
        continue;
      }
      const prev = normalized[normalized.length - 1];
      if (!prev || prev.kind === 'space') {
        continue;
      }

      if (targetScript === 'ja' && prev.kind === 'word') {
        const nextWordTok = tokens[idx + 1];
        if (
          nextWordTok?.kind === 'word' &&
          KATAKANA_CHAR_RE.test(prev.word.readingText) &&
          KATAKANA_CHAR_RE.test(nextWordTok.word.readingText) &&
          (prev.word.detectedLang !== 'ja' || nextWordTok.word.detectedLang !== 'ja')
        ) {
          normalized.push({ kind: 'punct', text: '・' });
          continue;
        }
      }

      normalized.push({ kind: 'space', text: ' ' });
      continue;
    }

    // Ensure a single clean space after comma/period/etc. when a word follows directly
    const prev = normalized[normalized.length - 1];
    if (prev?.kind === 'punct' && SPACE_AFTER_PUNCT_RE.test(prev.text)) {
      normalized.push({ kind: 'space', text: ' ' });
    }
    normalized.push(raw);
  }

  // Trim trailing inline spaces cleanly
  while (normalized.length > 0) {
    const tail = normalized[normalized.length - 1];
    if (tail.kind !== 'space' || /\n/.test(tail.text)) break;
    normalized.pop();
  }

  return normalized;
}

/**
 * Full 2-stage local pipeline:
 *   Stage 1: Source Text -> IPA (auto-detect/mixed-language + Entity Protection + WASM G2P)
 *   Stage 2: IPA -> Casual Indonesian ('Dugong') reading text (ONNX Runtime Web)
 */
export async function runPhoneticPipeline(
  text: string,
  lang: SourceLanguageSelection,
  profileOrOptions: TargetReaderEngineProfile | PipelineOptions = ACTIVE_TARGET_PROFILE
): Promise<PipelineResult> {
  const t0 = performance.now();
  const profile =
    'modelUrl' in profileOrOptions
      ? profileOrOptions
      : (profileOrOptions.profile ?? ACTIVE_TARGET_PROFILE);
  const protectEntities =
    'modelUrl' in profileOrOptions
      ? true
      : (profileOrOptions.protectEntities ?? true);
  const readingStyle: ReadingStyle =
    'modelUrl' in profileOrOptions
      ? 'santai'
      : (profileOrOptions.readingStyle ?? 'santai');
  const convertEnglishInMixed =
    'modelUrl' in profileOrOptions
      ? true
      : (profileOrOptions.convertEnglishInMixed ?? true);
  const targetScript: TargetScript =
    'modelUrl' in profileOrOptions
      ? 'id'
      : (profileOrOptions.targetScript ?? 'id');

  if (!text.trim()) {
    return {
      paragraphs: [],
      sourceParagraphs: [],
      wordCount: 0,
      durationMs: 0,
      g2pEngineUsed: '',
      detectedLanguages: [],
      detectedLabel: '',
      primarySpeechLocale: 'en-US',
    };
  }

  const stage1 = await runStage1G2P(
    text,
    lang,
    protectEntities,
    convertEnglishInMixed,
    targetScript
  );
  const allWords = stage1.wordsByParagraph.flat();
  const isDirectEasyWord = (w: (typeof allWords)[number]): boolean =>
    (w.lang === 'ko' && hasHangul(w.surface)) ||
    (w.lang === 'ja' && Boolean(w.nativeReading)) ||
    (w.lang === 'zh' && hasHanzi(w.surface)) ||
    (w.lang === 'th' && hasThai(w.surface)) ||
    (w.lang === 'tl' && /[a-zA-ZñÑ]/.test(w.surface)) ||
    (w.lang === 'ar' && hasArabic(w.surface)) ||
    (w.lang === 'ru' && hasCyrillic(w.surface)) ||
    ((w.lang === 'pt' || w.lang === 'nl' || w.lang === 'vi') && /\p{L}/u.test(w.surface));

  const ipaInputs = allWords.map((w) =>
    targetScript !== 'id' || isDirectEasyWord(w)
      ? { ipa: '', lang: 'id' as const }
      : { ipa: w.ipa, lang: w.lang }
  );

  const hasModelInputs =
    targetScript === 'id' &&
    ipaInputs.some((item) => item.lang !== 'id' && Boolean(item.ipa));
  const predictions = hasModelInputs
    ? await inferPhonemesBatch(ipaInputs, profile)
    : ipaInputs.map(() => []);

  const wordMap = new Map<number, AlignedWord>();
  for (let i = 0; i < allWords.length; i++) {
    const w = allWords[i];
    const preds = predictions[i] ?? [];
    const isProtected = stage1.protectedWordIndices.has(w.wordIndex);
    const directOverride = stage1.directReadingOverrides.get(w.wordIndex);
    const casingSurface = stage1.shoutingLowerIndices.has(w.wordIndex)
      ? w.surface.toLowerCase()
      : w.surface;

    const nativeEasyReading =
      targetScript === 'id'
        ? w.lang === 'ko' && hasHangul(w.surface)
          ? koreanWordToEasyLyrics(w.surface, readingStyle)
          : w.lang === 'ja' && w.nativeReading
            ? katakanaToEasyLyrics(w.nativeReading, readingStyle)
            : w.lang === 'zh' && hasHanzi(w.surface)
              ? chineseWordToEasyLyrics(w.surface, readingStyle)
              : w.lang === 'th' && hasThai(w.surface)
                ? thaiWordToEasyLyrics(w.surface, readingStyle)
                : w.lang === 'tl' && /[a-zA-ZñÑ]/.test(w.surface)
                  ? filipinoWordToEasyLyrics(w.surface, readingStyle)
                  : w.lang === 'ar' && hasArabic(w.surface)
                    ? arabicWordToEasyLyrics(w.surface, readingStyle)
                    : w.lang === 'ru' && hasCyrillic(w.surface)
                      ? russianWordToEasyLyrics(w.surface, readingStyle)
                      : w.lang === 'pt' && /\p{L}/u.test(w.surface)
                        ? portugueseWordToEasyLyrics(w.surface, readingStyle)
                        : w.lang === 'nl' && /\p{L}/u.test(w.surface)
                          ? dutchWordToEasyLyrics(w.surface, readingStyle)
                          : w.lang === 'vi' && /\p{L}/u.test(w.surface)
                            ? vietnameseWordToEasyLyrics(w.surface, readingStyle)
                            : null
        : null;

    let readingText: string;
    let syllables: AlignedWord['syllables'];

    if (isProtected) {
      readingText = w.surface;
      syllables = [
        {
          text: w.surface,
          stressed: false,
          spans: [{ text: w.surface, ipa: '', foreignScore: 0, hint: null }],
        },
      ];
    } else if (targetScript === 'id' && directOverride !== undefined) {
      readingText = directOverride;
      syllables = [
        {
          text: directOverride,
          stressed: false,
          spans: [{ text: directOverride, ipa: '', foreignScore: 0, hint: null }],
        },
      ];
    } else {
      const rendered = renderWordForTargetScript({
        targetScript,
        ipa: w.ipa,
        predictions: preds,
        lang: w.lang,
        surface: casingSurface,
        readingStyle,
        nativeEasyReading,
        nativeJapaneseReading: w.nativeReading,
      });
      readingText = rendered.readingText;
      syllables = rendered.syllables;
    }

    wordMap.set(w.wordIndex, {
      wordIndex: w.wordIndex,
      sourceText: w.surface,
      readingText,
      detectedLang: w.lang,
      isProtectedEntity: isProtected,
      ipa: w.ipa.replace(/_/g, ''),
      syllables,
      hasForeignSound: false,
    });
  }

  const paragraphs: ParagraphResult[] = stage1.sourceParagraphs.map((tokens, pIdx) => {
    const outTokens: OutputToken[] = tokens.map((tok, tIdx) => {
      if (tok.kind === 'word' && tok.wordIndex !== null) {
        const aligned = wordMap.get(tok.wordIndex)!;
        return { kind: 'word', word: aligned };
      }
      // Replace intra-compound hyphen/dash with a space in casual Dugong output while preserving source offsets
      if (
        tok.kind === 'punct' &&
        /^[-–—]$/.test(tok.text) &&
        tokens[tIdx - 1]?.kind === 'word' &&
        tokens[tIdx + 1]?.kind === 'word'
      ) {
        return { kind: 'space', text: ' ' };
      }
      return { kind: tok.kind === 'space' ? 'space' : 'punct', text: tok.text };
    });

    const connected =
      targetScript === 'id'
        ? applyConnectedSpeech(outTokens, readingStyle)
        : outTokens;

    return {
      paragraphIndex: pIdx,
      tokens: normalizeOutputPunctuationAndSpacing(connected, targetScript),
    };
  });

  const durationMs = Math.max(1, Math.round(performance.now() - t0));

  return {
    paragraphs,
    sourceParagraphs: stage1.sourceParagraphs,
    wordCount: stage1.wordCount,
    durationMs,
    g2pEngineUsed: stage1.engineLabel,
    detectedLanguages: stage1.detectedLanguages,
    detectedLabel: stage1.detectedLabel,
    primarySpeechLocale: stage1.primarySpeechLocale,
  };
}

export interface SoramimiPipelineOptions {
  protectEntities?: boolean;
  convertEnglishInMixed?: boolean;
  maxCandidates?: number;
}

/**
 * Offline Soramimi (Plesetan) pipeline:
 *   1. Lazy-loads the target language lexicon into Worker memory + Cache Storage (`dugonginaja-assets-v2`).
 *   2. Runs Stage 1 G2P with `targetScript: 'romaji'` so Indonesian inputs also pass through eSpeak voice `id`.
 *   3. Runs K-Best Beam Search per line/clause across word boundaries without loading `ipa_to_indo.onnx`.
 */
export async function runSoramimiPipeline(
  lines: string[],
  sourceLang: SourceLanguageSelection,
  targetLang: SoramimiTargetLang,
  options: SoramimiPipelineOptions = {}
): Promise<SoramimiBatchResult> {
  const t0 = performance.now();
  const hasAnyText = lines.some((l) => l.trim().length > 0);
  if (!hasAnyText) {
    return {
      targetLang,
      lines: lines.map(() => ({
        targetLang,
        inputPhonemes: '',
        candidates: [],
      })),
      detectedLanguages: [],
      detectedLabel: '',
      primarySpeechLocale: 'en-US',
      durationMs: 0,
    };
  }

  const protectEntities = options.protectEntities ?? false;
  const convertEnglishInMixed = options.convertEnglishInMixed ?? true;
  const maxCandidates = options.maxCandidates ?? 5;

  // Fetch lexicon + run Stage 1 G2P in parallel (keeps first download fast and watchdog-friendly)
  const joinedText = lines.map((l) => l.replace(/\r?\n/g, ' ')).join('\n');
  const [lexicon, stage1] = await Promise.all([
    loadSoramimiLexicon(targetLang),
    runStage1G2P(
      joinedText,
      sourceLang,
      protectEntities,
      convertEnglishInMixed,
      // Passing 'romaji' forces eSpeak `id` synthesis and prevents directReadingOverrides from skipping IPA
      'romaji'
    ),
  ]);

  const results: SoramimiLineResult[] = lines.map((_, idx) => {
    const lineWords = stage1.wordsByParagraph[idx] ?? [];
    const wordIpas = lineWords.map((w) => w.ipa).filter(Boolean);
    if (wordIpas.length === 0) {
      return { targetLang, inputPhonemes: '', candidates: [] };
    }
    return convertWordIpasToSoramimi(wordIpas, lexicon, { maxCandidates });
  });

  const durationMs = Math.max(1, Math.round(performance.now() - t0));

  return {
    targetLang,
    lines: results,
    detectedLanguages: stage1.detectedLanguages,
    detectedLabel: stage1.detectedLabel,
    primarySpeechLocale: stage1.primarySpeechLocale,
    durationMs,
  };
}
