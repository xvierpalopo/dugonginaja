import { runPhoneticPipelineViaWorker } from '../phonetic-worker';
import type {
  OutputToken,
  ParsedLyricLine,
  ProcessedLyricLine,
  ReadingStyle,
  SourceLanguageSelection,
  TargetScript,
} from '../types';

export interface BatchCancelToken {
  cancelled: boolean;
}

/**
 * Processes parsed lyric lines through the local Web Worker WASM G2P + ONNX pipeline
 * in small batches so UI rendering and audio playback remain responsive.
 */
export async function processLyricsInBatches(
  lines: ParsedLyricLine[],
  lang: SourceLanguageSelection,
  onProgress: (done: number, total: number) => void,
  cancelToken: BatchCancelToken,
  protectEntities = true,
  readingStyle: ReadingStyle = 'santai',
  convertEnglishInMixed = true,
  targetScript: TargetScript = 'id',
  /** Everything that is ready so far, after each batch. */
  onLines: (lines: ProcessedLyricLine[]) => void = () => {}
): Promise<ProcessedLyricLine[]> {
  const total = lines.length;
  const output: ProcessedLyricLine[] = [];
  const batchSize = 5;

  // Preserve mixed-song context (Korean/Japanese/Mandarin/Thai/Tagalog + English) across separate 5-line batches
  const hasAsianInSong =
    lang === 'ko' ||
    lang === 'ja' ||
    lang === 'zh' ||
    lang === 'th' ||
    lang === 'tl' ||
    lines.some(
      (l) =>
        /[\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF\u0E00-\u0E7F]/.test(l.originalLine) ||
        /\b(ang|mga|hindi|ikaw|ako|naman|kahit|kasi|palagi|alaala|giliw|kumusta)\b/i.test(
          l.originalLine
        )
    );

  const idLineHits = lines.filter((l) =>
    /\b(aku|kamu|kita|yang|tidak|bukan|sudah|belum|akan|dengan|untuk|dari|dalam|cinta|hati|jalan|rindu|selalu|karena|jangan|semoga|sampai|saat|tetap)\b/i.test(
      l.originalLine
    )
  ).length;
  const effectiveLang: SourceLanguageSelection =
    lang === 'auto' && !hasAsianInSong && idLineHits >= 2 ? 'id' : lang;

  onProgress(0, total);

  for (let start = 0; start < total; start += batchSize) {
    if (cancelToken.cancelled) break;

    const slice = lines.slice(start, start + batchSize);
    const joinedText = slice.map((l) => l.originalLine).join('\n');
    const result = await runPhoneticPipelineViaWorker(joinedText, effectiveLang, {
      protectEntities,
      readingStyle,
      convertEnglishInMixed: hasAsianInSong ? convertEnglishInMixed : true,
      targetScript,
    });

    if (cancelToken.cancelled) break;

    for (let i = 0; i < slice.length; i++) {
      const parsed = slice[i];
      const tokens: OutputToken[] = result.paragraphs[i]?.tokens ?? [];
      const ipaParts: string[] = [];
      let hasForeignSound = false;

      for (const tok of tokens) {
        if (tok.kind === 'word') {
          if (tok.word.ipa) ipaParts.push(tok.word.ipa);
          if (tok.word.hasForeignSound) hasForeignSound = true;
        }
      }

      output.push({
        ...parsed,
        tokens,
        ipaText: ipaParts.join(' '),
        hasForeignSound,
      });
    }

    onLines([...output]);
    onProgress(Math.min(start + slice.length, total), total);

    // Yield to browser paint loop between batches
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  }

  return output;
}
