import type { ParsedLyricLine, ProcessedLyricLine, WordTiming } from '../types';
import { splitSpan, wordWeight } from './word-timing';

const TIMESTAMP_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
// Enhanced LRC word tag: <mm:ss.xx> marks the start of the next word (and the end of the previous one)
const WORD_TAG_RE = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
const OFFSET_TAG_RE = /^\[offset:\s*([+-]?\d+)\s*\]$/i;
const META_TAG_RE = /^\[(ti|ar|al|au|by|length|re|ve):.*\]$/i;
/**
 * First row of timed lyrics that were made for another cut of the song. It travels with the text (history,
 * paste box), so the times are never mistaken for ones that fit the video.
 */
export const ROUGH_TIMING_TAG = '[timing:rough]';


function toSeconds(mins: string, secs: string, fracRaw = '0'): number {
  const frac =
    fracRaw.length === 1
      ? Number(fracRaw) / 10
      : fracRaw.length === 2
        ? Number(fracRaw) / 100
        : Number(fracRaw) / 1000;
  return Number(mins) * 60 + Number(secs) + frac;
}

/**
 * Strips enhanced-LRC `<mm:ss.xx>` tags and returns per-word timings, or none when the tags
 * do not cover every word (callers then fall back to proportional timing).
 */
function parseWordTags(
  text: string,
  offsetSec: number
): { text: string; wordTimings?: WordTiming[] } {
  const tags = [...text.matchAll(WORD_TAG_RE)];
  if (tags.length === 0) return { text };

  const cleanText = text.replace(WORD_TAG_RE, '').replace(/\s+/g, ' ').trim();
  const timings: WordTiming[] = [];

  tags.forEach((tag, i) => {
    const start = Math.max(0, toSeconds(tag[1], tag[2], tag[3]) - offsetSec);
    const next = tags[i + 1];
    const segEnd = next ? next.index : text.length;
    const words = text.slice(tag.index + tag[0].length, segEnd).trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return;
    const weights = words.map(wordWeight);
    // shortcut: a final word with no closing tag gets ~0.08s per character; fine for ordinary songs
    const end = next
      ? Math.max(start, toSeconds(next[1], next[2], next[3]) - offsetSec)
      : start + 0.4 + 0.08 * weights.reduce((a, b) => a + b, 0);
    timings.push(...splitSpan(weights, start, end));
  });

  const wordCount = cleanText ? cleanText.split(' ').length : 0;
  return { text: cleanText, wordTimings: timings.length === wordCount ? timings : undefined };
}

export interface ParsedLrcResult {
  lines: ParsedLyricLine[];
  isSynced: boolean;
  /** Not synced, but the times of the lines are a good first guess. */
  isRough: boolean;
  estimatedDurationSec: number;
}

/**
 * Parses standard LRC `[mm:ss.xx]` text (including multi-timestamp lines)
 * or falls back cleanly to evenly-spaced plain lyric lines.
 */
export function parseLrcLyrics(
  raw: string,
  fallbackDurationSec?: number | null
): ParsedLrcResult {
  const normalized = raw.replace(/\r\n/g, '\n');
  const rawLines = normalized.split('\n');

  let lrcOffsetSec = 0;
  let isRough = false;
  const timedRows: { timeSec: number; text: string; wordTimings?: WordTiming[] }[] = [];

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const offsetMatch = trimmed.match(OFFSET_TAG_RE);
    if (offsetMatch) {
      lrcOffsetSec = Number(offsetMatch[1]) / 1000;
      continue;
    }
    if (META_TAG_RE.test(trimmed)) {
      continue;
    }
    if (trimmed === ROUGH_TIMING_TAG) {
      isRough = true;
      continue;
    }

    TIMESTAMP_RE.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;

    while ((match = TIMESTAMP_RE.exec(trimmed)) !== null) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const fracRaw = match[3] ?? '0';
      const frac =
        fracRaw.length === 1
          ? Number(fracRaw) / 10
          : fracRaw.length === 2
            ? Number(fracRaw) / 100
            : Number(fracRaw) / 1000;
      timestamps.push(mins * 60 + secs + frac);
    }

    if (timestamps.length > 0) {
      const { text: lyricText, wordTimings } = parseWordTags(
        trimmed.replace(TIMESTAMP_RE, '').trim(),
        lrcOffsetSec
      );
      for (const ts of timestamps) {
        timedRows.push({
          timeSec: Math.max(0, ts - lrcOffsetSec),
          text: lyricText,
          // Word times are absolute, so they only apply to a single-timestamp line
          ...(timestamps.length === 1 && wordTimings ? { wordTimings } : {}),
        });
      }
    }
  }

  if (timedRows.length > 0) {
    timedRows.sort((a, b) => a.timeSec - b.timeSec);
    // Filter leading empty lines, keep internal instrumental gaps only if non-duplicate
    const filtered = timedRows.filter((row) => row.text.length > 0);
    const lines: ParsedLyricLine[] = filtered.map((row, idx) => ({
      id: idx,
      timeSec: row.timeSec,
      originalLine: row.text,
      isEmpty: row.text.length === 0,
      ...(row.wordTimings ? { wordTimings: row.wordTimings } : {}),
    }));

    const lastTime = lines.length > 0 ? lines[lines.length - 1].timeSec : 0;
    const estimatedDurationSec = Math.max(
      fallbackDurationSec && fallbackDurationSec > 0 ? fallbackDurationSec : lastTime + 6,
      lastTime + 4
    );

    return {
      lines,
      isSynced: !isRough,
      isRough,
      estimatedDurationSec,
    };
  }

  // Plain lyrics fallback: generate clean uniform intervals
  const plainLines = rawLines
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !META_TAG_RE.test(l) && l !== ROUGH_TIMING_TAG);

  const stepSec =
    fallbackDurationSec && fallbackDurationSec > 0 && plainLines.length > 0
      ? Math.max(1.8, fallbackDurationSec / plainLines.length)
      : 4.0;

  const lines: ParsedLyricLine[] = plainLines.map((text, idx) => ({
    id: idx,
    timeSec: Number((idx * stepSec).toFixed(2)),
    originalLine: text,
    isEmpty: false,
  }));

  const lastTime = lines.length > 0 ? lines[lines.length - 1].timeSec : 0;
  return {
    lines,
    isSynced: false,
    isRough: false,
    estimatedDurationSec: Math.max(fallbackDurationSec ?? 0, lastTime + stepSec),
  };
}

/**
 * Returns the index of the active lyric line for a given playback clock and sync offset.
 * Uses `lyricClock = playbackTimeSec + offsetSec`, matching seek target `timeSec - offsetSec`.
 */
export function findActiveLineIndex(
  lines: ProcessedLyricLine[],
  playbackTimeSec: number,
  offsetSec: number
): number {
  if (lines.length === 0) return -1;
  const lyricClock = playbackTimeSec + offsetSec;
  if (lyricClock < lines[0].timeSec) return -1;

  let lo = 0;
  let hi = lines.length - 1;
  let ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].timeSec <= lyricClock) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

/**
 * Extracts an 11-character YouTube video ID from standard URLs or raw IDs.
 */
export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const seg = url.pathname.split('/').filter(Boolean)[0];
      return seg && /^[A-Za-z0-9_-]{11}$/.test(seg) ? seg : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const v = url.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;

      const parts = url.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') &&
        /^[A-Za-z0-9_-]{11}$/.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/** "+0,3 dtk", "−1,5 dtk" */
export function formatOffset(offsetSec: number): string {
  const rounded = Math.round(offsetSec * 10) / 10;
  return `${rounded < 0 ? '−' : '+'}${Math.abs(rounded).toFixed(1).replace('.', ',')} dtk`;
}
