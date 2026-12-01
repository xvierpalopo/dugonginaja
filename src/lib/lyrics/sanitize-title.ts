const PAREN_FEAT_RE = /\(\s*(?:feat\.?|ft\.?|featuring|with)\b[^)]*\)/gi;
const BRACKET_FEAT_RE = /\[\s*(?:feat\.?|ft\.?|featuring|with)\b[^\]]*\]/gi;
const PAREN_VIDEO_TAG_RE =
  /\(\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer)?|audio|lyric\s*video|lyrics\s*video|lyrics|visualizer|music\s*video|m\/v|mv|live|remaster(?:ed)?(?:\s*\d{4})?|hd|4k|uhd|hq)\b[^)]*\)/gi;
const BRACKET_VIDEO_TAG_RE =
  /\[\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer)?|audio|lyric\s*video|lyrics\s*video|lyrics|visualizer|music\s*video|m\/v|mv|live|remaster(?:ed)?(?:\s*\d{4})?|hd|4k|uhd|hq)\b[^\]]*\]/gi;
const TRAILING_FEAT_RE = /\s+\b(?:feat\.?|ft\.?|featuring)\b\s+.+$/i;
const SYNC_TIMESTAMP_RE = /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/;

/**
 * Strips parenthetical artist features, official video/audio tags, and noisy
 * punctuation from a song title before querying or fuzzy-matching lyrics.
 */
export function sanitizeMusicTitle(rawTitle: string): string {
  return rawTitle
    .replace(PAREN_FEAT_RE, ' ')
    .replace(BRACKET_FEAT_RE, ' ')
    .replace(PAREN_VIDEO_TAG_RE, ' ')
    .replace(BRACKET_VIDEO_TAG_RE, ' ')
    .replace(TRAILING_FEAT_RE, '')
    .replace(/[【】「」『』]/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s*[\|•]+\s*.*$/, '')
    .replace(/[\-_~/\\]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s'&]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes a sanitized title or artist field into lowercase ASCII-folded
 * tokens for Levenshtein similarity checks.
 */
export function normalizeComparableText(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Computes iterative Levenshtein edit distance between two strings.
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

/**
 * Returns normalized title similarity in [0, 1] using sanitized titles and
 * Levenshtein distance.
 */
export function computeTitleSimilarity(targetTitle: string, candidateTitle: string): number {
  const a = normalizeComparableText(sanitizeMusicTitle(targetTitle));
  const b = normalizeComparableText(sanitizeMusicTitle(candidateTitle));
  if (!a || !b) return 0;
  if (a === b) return 1;

  const maxLen = Math.max(a.length, b.length);
  const dist = levenshteinDistance(a, b);
  return Math.max(0, 1 - dist / maxLen);
}

/**
 * Checks whether a raw lyrics payload contains real LRC timestamp lines.
 */
export function hasSyncedLrcTimestamps(text: string | null | undefined): boolean {
  return Boolean(text && SYNC_TIMESTAMP_RE.test(text));
}
