import type { OutputToken, ProcessedLyricLine } from '../types';

export type SubtitleFormat = 'lrc' | 'srt';
export type SubtitleLanguageMode = 'dugong' | 'bilingual';

export function tokensToReadingLine(tokens: OutputToken[]): string {
  return tokens
    .map((tok) => (tok.kind === 'word' ? tok.word.readingText : tok.text))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatLrcTimestamp(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const hundredths = Math.floor((clamped - Math.floor(clamped)) * 100);
  return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}]`;
}

function formatSrtTimestamp(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const millis = Math.round((clamped - Math.floor(clamped)) * 1000) % 1000;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

/** When a line starts in the music, with offset and tempo already applied. */
export type LineStart = (index: number) => number;

export function buildLrcSubtitle(
  lines: ProcessedLyricLine[],
  startOf: LineStart,
  mode: SubtitleLanguageMode,
  meta?: { title?: string; artist?: string }
): string {
  const header: string[] = [];
  if (meta?.title) header.push(`[ti:${meta.title}]`);
  if (meta?.artist) header.push(`[ar:${meta.artist}]`);
  header.push('[by:DugonginAja]');

  const rows = lines.map((line, i) => {
    const stamp = formatLrcTimestamp(startOf(i));
    const dugong = tokensToReadingLine(line.tokens) || line.originalLine;
    if (mode === 'bilingual') {
      return `${stamp}${line.originalLine} | ${dugong}`;
    }
    return `${stamp}${dugong}`;
  });

  return [...header, ...rows].join('\n');
}

export function buildSrtSubtitle(
  lines: ProcessedLyricLine[],
  startOf: LineStart,
  mode: SubtitleLanguageMode,
  durationSec?: number | null
): string {
  const blocks: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const startSec = startOf(i);
    const nextStart =
      i + 1 < lines.length
        ? Math.max(startSec + 0.5, startOf(i + 1))
        : Math.max(startSec + 4.0, durationSec ?? startSec + 4.0);
    const dugong = tokensToReadingLine(line.tokens) || line.originalLine;
    const body =
      mode === 'bilingual' ? `${line.originalLine}\n${dugong}` : dugong;

    blocks.push(
      `${i + 1}\n${formatSrtTimestamp(startSec)} --> ${formatSrtTimestamp(nextStart)}\n${body}`
    );
  }
  return blocks.join('\n\n');
}

export function triggerTextDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
