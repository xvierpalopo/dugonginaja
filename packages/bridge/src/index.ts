/** Languages the learning app teaches. English travels with its accent. */
export const BRIDGE_SOURCE_LANGS = [
  'en-us', 'en-gb', 'ko', 'ja', 'id', 'fr', 'es', 'de', 'zh', 'it', 'ar', 'ru', 'th', 'pt', 'nl', 'vi', 'tl',
] as const;
export type BridgeSourceLang = (typeof BRIDGE_SOURCE_LANGS)[number];

export type BridgeOriginApp = 'dugonginaja' | 'english-app';

export interface PracticeLinkPayload {
  word: string;
  sourceLang: BridgeSourceLang;
  origin?: BridgeOriginApp;
  context?: string;
  ipa?: string;
  reading?: string;
  videoId?: string;
  lineIndex?: number;
}

export interface KaraokeLinkPayload {
  query?: string;
  videoId?: string;
  sourceLang: BridgeSourceLang;
  origin?: BridgeOriginApp;
  context?: string;
  startSec?: number;
}

export const BRIDGE_QUERY_PARAMS = {
  word: 'word',
  query: 'q',
  sourceLang: 'sourceLang',
  origin: 'origin',
  context: 'context',
  ipa: 'ipa',
  reading: 'reading',
  videoId: 'videoId',
  lineIndex: 'lineIndex',
  startSec: 'startSec',
} as const;

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{6,20}$/;

function sanitizeText(raw: unknown, maxLength: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.replace(CONTROL_CHARS_RE, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return undefined;
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength).trim() : cleaned;
}

function parseNonNegativeInt(raw: string | null): number | undefined {
  if (raw === null || !/^\d+$/.test(raw.trim())) return undefined;
  const num = Number.parseInt(raw.trim(), 10);
  return Number.isSafeInteger(num) && num >= 0 ? num : undefined;
}

function parseNonNegativeSeconds(raw: string | null): number | undefined {
  if (raw === null || !/^\d+(?:\.\d+)?$/.test(raw.trim())) return undefined;
  const num = Number.parseFloat(raw.trim());
  return Number.isFinite(num) && num >= 0 && num <= 86_400 ? num : undefined;
}

export function normalizeBridgeSourceLang(raw: unknown): BridgeSourceLang | null {
  if (typeof raw !== 'string') return null;
  const norm = raw.trim().toLowerCase();
  // The reading engine says “fr-fr”, the course is “fr”.
  const code = norm === 'fr-fr' ? 'fr' : norm;
  return BRIDGE_SOURCE_LANGS.find((lang) => lang === code) ?? null;
}

export function normalizeBridgeOrigin(raw: unknown): BridgeOriginApp | undefined {
  if (typeof raw !== 'string') return undefined;
  const norm = raw.trim().toLowerCase();
  if (norm === 'dugonginaja' || norm === 'english-app') return norm;
  return undefined;
}

export function isSafeBridgeBaseUrl(baseUrl: string): boolean {
  const trimmed = baseUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function appendQueryParams(baseUrl: string, params: URLSearchParams): string {
  if (!isSafeBridgeBaseUrl(baseUrl)) {
    throw new Error(`Invalid bridge base URL: "${baseUrl}".`);
  }
  const trimmed = baseUrl.trim();
  const isRelative = trimmed.startsWith('/');
  const parsed = new URL(trimmed, isRelative ? 'http://bridge.local' : undefined);
  for (const [key, value] of params.entries()) {
    parsed.searchParams.set(key, value);
  }
  if (isRelative) {
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  }
  return parsed.toString();
}

function toSearchParams(input: string | URL | URLSearchParams): URLSearchParams | null {
  if (input instanceof URLSearchParams) return input;
  if (input instanceof URL) return input.searchParams;
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('?')) return new URLSearchParams(trimmed);
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) return null;
    try {
      return new URL(trimmed, 'http://bridge.local').searchParams;
    } catch {
      return null;
    }
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).searchParams;
    } catch {
      return null;
    }
  }
  if (trimmed.includes('=')) {
    return new URLSearchParams(trimmed);
  }
  return null;
}

/**
 * Builds a deep link from DugonginAja to English App carrying a word or phrase and its language.
 */
export function buildPracticeLink(
  baseUrl: string,
  payload: PracticeLinkPayload
): string {
  const word = sanitizeText(payload.word, 120);
  if (!word) {
    throw new Error('Practice link requires a non-empty word or phrase.');
  }
  const sourceLang = normalizeBridgeSourceLang(payload.sourceLang);
  if (!sourceLang) {
    throw new Error('Practice link sourceLang is not a language the learning app teaches.');
  }

  const params = new URLSearchParams();
  params.set(BRIDGE_QUERY_PARAMS.word, word);
  params.set(BRIDGE_QUERY_PARAMS.sourceLang, sourceLang);

  const origin = normalizeBridgeOrigin(payload.origin);
  if (origin) params.set(BRIDGE_QUERY_PARAMS.origin, origin);

  const context = sanitizeText(payload.context, 240);
  if (context) params.set(BRIDGE_QUERY_PARAMS.context, context);

  const ipa = sanitizeText(payload.ipa, 160);
  if (ipa) params.set(BRIDGE_QUERY_PARAMS.ipa, ipa);

  const reading = sanitizeText(payload.reading, 160);
  if (reading) params.set(BRIDGE_QUERY_PARAMS.reading, reading);

  if (payload.videoId && YOUTUBE_VIDEO_ID_RE.test(payload.videoId)) {
    params.set(BRIDGE_QUERY_PARAMS.videoId, payload.videoId);
  }

  if (
    typeof payload.lineIndex === 'number' &&
    Number.isSafeInteger(payload.lineIndex) &&
    payload.lineIndex >= 0
  ) {
    params.set(BRIDGE_QUERY_PARAMS.lineIndex, String(payload.lineIndex));
  }

  return appendQueryParams(baseUrl, params);
}

/**
 * Safely parses and validates a practice deep link back into a typed payload.
 * Returns `null` when required fields are missing or invalid.
 */
export function parsePracticeLink(
  input: string | URL | URLSearchParams
): PracticeLinkPayload | null {
  const params = toSearchParams(input);
  if (!params) return null;

  const word = sanitizeText(params.get(BRIDGE_QUERY_PARAMS.word), 120);
  const sourceLang = normalizeBridgeSourceLang(params.get(BRIDGE_QUERY_PARAMS.sourceLang));
  if (!word || !sourceLang) return null;

  const rawVideoId = params.get(BRIDGE_QUERY_PARAMS.videoId)?.trim();
  const videoId =
    rawVideoId && YOUTUBE_VIDEO_ID_RE.test(rawVideoId) ? rawVideoId : undefined;

  const origin = normalizeBridgeOrigin(params.get(BRIDGE_QUERY_PARAMS.origin));
  const context = sanitizeText(params.get(BRIDGE_QUERY_PARAMS.context), 240);
  const ipa = sanitizeText(params.get(BRIDGE_QUERY_PARAMS.ipa), 160);
  const reading = sanitizeText(params.get(BRIDGE_QUERY_PARAMS.reading), 160);
  const lineIndex = parseNonNegativeInt(params.get(BRIDGE_QUERY_PARAMS.lineIndex));

  return {
    word,
    sourceLang,
    ...(origin ? { origin } : {}),
    ...(context ? { context } : {}),
    ...(ipa ? { ipa } : {}),
    ...(reading ? { reading } : {}),
    ...(videoId ? { videoId } : {}),
    ...(lineIndex !== undefined ? { lineIndex } : {}),
  };
}

/**
 * Builds a deep link from English App back to DugonginAja karaoke.
 */
export function buildKaraokeLink(
  baseUrl: string,
  payload: KaraokeLinkPayload
): string {
  const sourceLang = normalizeBridgeSourceLang(payload.sourceLang);
  if (!sourceLang) {
    throw new Error('Karaoke link sourceLang is not a language the learning app teaches.');
  }
  const query = sanitizeText(payload.query, 160);
  const videoId =
    payload.videoId && YOUTUBE_VIDEO_ID_RE.test(payload.videoId)
      ? payload.videoId
      : undefined;
  if (!query && !videoId) {
    throw new Error('Karaoke link requires either a query or a valid videoId.');
  }

  const params = new URLSearchParams();
  params.set(BRIDGE_QUERY_PARAMS.sourceLang, sourceLang);
  if (query) params.set(BRIDGE_QUERY_PARAMS.query, query);
  if (videoId) params.set(BRIDGE_QUERY_PARAMS.videoId, videoId);

  const origin = normalizeBridgeOrigin(payload.origin);
  if (origin) params.set(BRIDGE_QUERY_PARAMS.origin, origin);

  const context = sanitizeText(payload.context, 240);
  if (context) params.set(BRIDGE_QUERY_PARAMS.context, context);

  if (
    typeof payload.startSec === 'number' &&
    Number.isFinite(payload.startSec) &&
    payload.startSec >= 0 &&
    payload.startSec <= 86_400
  ) {
    params.set(BRIDGE_QUERY_PARAMS.startSec, String(Math.floor(payload.startSec)));
  }

  return appendQueryParams(baseUrl, params);
}

/**
 * Safely parses and validates a karaoke deep link back into a typed payload.
 * Returns `null` when required fields are missing or invalid.
 */
export function parseKaraokeLink(
  input: string | URL | URLSearchParams
): KaraokeLinkPayload | null {
  const params = toSearchParams(input);
  if (!params) return null;

  const sourceLang = normalizeBridgeSourceLang(params.get(BRIDGE_QUERY_PARAMS.sourceLang));
  if (!sourceLang) return null;

  const query = sanitizeText(params.get(BRIDGE_QUERY_PARAMS.query), 160);
  const rawVideoId = params.get(BRIDGE_QUERY_PARAMS.videoId)?.trim();
  const videoId =
    rawVideoId && YOUTUBE_VIDEO_ID_RE.test(rawVideoId) ? rawVideoId : undefined;
  if (!query && !videoId) return null;

  const origin = normalizeBridgeOrigin(params.get(BRIDGE_QUERY_PARAMS.origin));
  const context = sanitizeText(params.get(BRIDGE_QUERY_PARAMS.context), 240);
  const startSec = parseNonNegativeSeconds(params.get(BRIDGE_QUERY_PARAMS.startSec));

  return {
    ...(query ? { query } : {}),
    ...(videoId ? { videoId } : {}),
    sourceLang,
    ...(origin ? { origin } : {}),
    ...(context ? { context } : {}),
    ...(startSec !== undefined ? { startSec } : {}),
  };
}

/* ---------- Lessons from a song ---------- */

/** A song that DugonginBahasa has a lesson for. Both apps read this list. */
export interface SongLessonRef {
  /** Part of the address, so it never changes. */
  id: string;
  sourceLang: Exclude<BridgeSourceLang, 'en-gb'>;
  title: string;
  artist: string;
  /** Studio audio from the label; the times of the words were taken from this recording. */
  videoId: string;
}

export const SONG_LESSONS: readonly SongLessonRef[] = [
  { id: 'ko-blueming', sourceLang: 'ko', title: 'Blueming', artist: 'IU', videoId: 'I0_ZXHzKysc' },
  { id: 'ja-lemon', sourceLang: 'ja', title: 'Lemon', artist: 'Kenshi Yonezu', videoId: '3NNhrqHZqlI' },
  { id: 'en-yellow', sourceLang: 'en-us', title: 'Yellow', artist: 'Coldplay', videoId: '9qnqYL0eNNI' },
];

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The lesson for what is being played: the same recording, or another upload of the same song. */
export function songLessonFor(song: { videoId?: string | null; title?: string; artist?: string }): SongLessonRef | null {
  return (
    SONG_LESSONS.find(({ videoId }) => videoId === song.videoId) ??
    SONG_LESSONS.find(({ title, artist }) => sameText(title, song.title ?? '') && sameText(artist, song.artist ?? '')) ??
    null
  );
}

/** Deep link from DugonginAja to the lesson of a song. */
export function buildSongLessonLink(baseUrl: string, songId: string, origin?: BridgeOriginApp): string {
  const song = SONG_LESSONS.find(({ id }) => id === songId);
  if (!song) throw new Error(`No lesson for the song "${songId}".`);
  const params = new URLSearchParams();
  const from = normalizeBridgeOrigin(origin);
  if (from) params.set(BRIDGE_QUERY_PARAMS.origin, from);
  return appendQueryParams(`${baseUrl.replace(/\/+$/, '')}/lagu/${song.id}`, params);
}

/* ---------- Open source ---------- */

/** What the reading of both apps is built on. They show this list; THIRD_PARTY_NOTICES.md has all of it. */
export const OPEN_SOURCE = [
  { name: 'eSpeak NG', license: 'GPL-3.0', url: 'https://github.com/espeak-ng/espeak-ng' },
  { name: 'eSpeak NG WebAssembly', license: 'GPL-3.0', url: 'https://github.com/echogarden-project/espeak-ng-emscripten' },
  { name: 'ONNX', license: 'Apache-2.0', url: 'https://github.com/onnx/onnx' },
  { name: 'Kuromoji.js', license: 'Apache-2.0', url: 'https://github.com/sglkc/kuromoji.js' },
] as const;

/** All license texts in one file, written next to the engine files by scripts/copy-wasm-assets.mjs. */
export const LICENSES_PATH = '/licenses.txt';
