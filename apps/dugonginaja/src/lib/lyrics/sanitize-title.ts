const PAREN_FEAT_RE = /\(\s*(?:feat\.?|ft\.?|featuring|with)\b[^)]*\)/gi;
const BRACKET_FEAT_RE = /\[\s*(?:feat\.?|ft\.?|featuring|with)\b[^\]]*\]/gi;
const PAREN_VIDEO_TAG_RE =
  /\(\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|lyrics?\s*video|visualizer|mv|m\/v)?|audio(?:\s*only)?|lyric\s*video|lyrics?\s*video|lyrics?(?:\s*(?:indo|eng|sub|han\/rom\/eng))?|color\s*coded(?:\s*lyrics?)?|visualizer|music\s*video|m\/v|mv|live|remaster(?:ed)?(?:\s*\d{4})?|hd|4k|uhd|hq)\b[^)]*\)/gi;
const BRACKET_VIDEO_TAG_RE =
  /\[\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|lyrics?\s*video|visualizer|mv|m\/v)?|audio(?:\s*only)?|lyric\s*video|lyrics?\s*video|lyrics?(?:\s*(?:indo|eng|sub|han\/rom\/eng))?|color\s*coded(?:\s*lyrics?)?|visualizer|music\s*video|m\/v|mv|live|remaster(?:ed)?(?:\s*\d{4})?|hd|4k|uhd|hq)\b[^\]]*\]/gi;
const TRAILING_FEAT_RE = /\s+(?:feat\.|ft\.|featuring\b|feat\b|ft\b)\s+.+$/i;
const TRAILING_VIDEO_NOISE_RE =
  /\s+\b(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer)|lyric\s*video|lyrics\s*video|color\s*coded\s*lyrics|music\s*video|m\/v|mv)\b\s*$/gi;
// The lookahead keeps "식케이 & 릴 모쉬핏" whole: an "&" alone is no name that the Hangul could be an alias of.
const NON_LATIN_ALIAS_SEGMENT_RE = /((?=\S*[\p{Script=Latin}0-9])[\p{Script=Latin}0-9'&!?.]+)\s+[\u3130-\u318F\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF\u0E00-\u0E7F]+(?:\s+[\u3130-\u318F\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF\u0E00-\u0E7F]+)*/gu;
const SYNC_TIMESTAMP_RE = /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/;

/**
 * Strips parenthetical artist features, official video/audio tags, secondary CJK/Hangul aliases,
 * and noisy punctuation from a song title before querying or fuzzy-matching lyrics.
 */
export function sanitizeMusicTitle(rawTitle: string): string {
  return rawTitle
    .replace(PAREN_FEAT_RE, ' ')
    .replace(BRACKET_FEAT_RE, ' ')
    .replace(PAREN_VIDEO_TAG_RE, ' ')
    .replace(BRACKET_VIDEO_TAG_RE, ' ')
    .replace(TRAILING_FEAT_RE, '')
    .replace(TRAILING_VIDEO_NOISE_RE, '')
    .replace(/[【】「」『』]/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s*[\|•]+\s*.*$/, '')
    .replace(NON_LATIN_ALIAS_SEGMENT_RE, '$1')
    .replace(/["']/g, (ch, offset, str) => {
      // Preserve apostrophes inside words (`Don't`, `I'll`), drop wrapping quote marks (`'RUDE!'`)
      const prev = str[offset - 1] ?? '';
      const next = str[offset + 1] ?? '';
      return ch === "'" && /\p{L}/u.test(prev) && /\p{L}/u.test(next) ? "'" : ' ';
    })
    .replace(/[\-_~/\\]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s'&!]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const LABEL_CHANNEL_RE =
  /^(?:smtown|1thek|hybe\s*labels?|jyp(?:\s*entertainment)?|yg(?:\s*entertainment)?|theblacklabel|stone\s*music|starship|kq(?:\s*entertainment)?|cube|fantagio|warner\s*music|sony\s*music|universal\s*music|vevo|topic)$/i;

/** True when the name is a label/agency/auto-generated channel rather than a real artist. */
export function isLabelChannelName(name: string): boolean {
  return LABEL_CHANNEL_RE.test(name.trim());
}

/**
 * Extracts primary artist name by stripping secondary aliases, labels, and co-artist suffixes.
 */
export function sanitizeArtistPrimary(rawArtist: string): string {
  const withoutParens = rawArtist
    .replace(PAREN_FEAT_RE, ' ')
    .replace(BRACKET_FEAT_RE, ' ')
    .replace(NON_LATIN_ALIAS_SEGMENT_RE, '$1')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\b(?:Official|VEVO|Entertainment|Records|Channel)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const firstCollaborator = withoutParens.split(/\s*(?:&|,|\/|\bx\b|\bfeat\.?\b|\bft\.?\b|\bwith\b)\s+/i)[0] ?? '';
  return firstCollaborator.trim() || withoutParens;
}

/**
 * Splits or cleans combined `<Artist> <Alias> <Title>` or `<Title> - <Artist>` strings.
 */
export function extractCleanArtistAndTitle(
  rawQueryOrTitle: string,
  explicitArtist = ''
): { cleanArtist: string; cleanTitle: string } {
  const primaryExplicit = sanitizeArtistPrimary(explicitArtist);
  const usableExplicitArtist =
    primaryExplicit && !isLabelChannelName(primaryExplicit) ? primaryExplicit : '';
  const preCleaned = rawQueryOrTitle
    .replace(PAREN_FEAT_RE, ' ')
    .replace(BRACKET_FEAT_RE, ' ')
    .replace(PAREN_VIDEO_TAG_RE, ' ')
    .replace(BRACKET_VIDEO_TAG_RE, ' ')
    .replace(TRAILING_VIDEO_NOISE_RE, '')
    .trim();

  const dashParts = preCleaned.split(/\s+[-–—:]\s+/);
  if (dashParts.length >= 2) {
    const left = dashParts[0].trim();
    const right = dashParts.slice(1).join(' ').trim();
    // Handle `Apt. - ROSÉ & Bruno Mars` vs `Hearts2Hearts - RUDE!`
    if (explicitArtist) {
      const normRight = normalizeComparableText(right);
      const normLeft = normalizeComparableText(left);
      const normExp = normalizeComparableText(sanitizeArtistPrimary(explicitArtist));
      if (normExp && normRight.includes(normExp) && !normLeft.includes(normExp)) {
        return {
          cleanArtist: sanitizeArtistPrimary(right),
          cleanTitle: sanitizeMusicTitle(left),
        };
      }
    }
    // Heuristic: collaboration symbol `&` / `,` marks the artist side
    if (/[&,]/.test(right) && !/[&,]/.test(left)) {
      return {
        cleanArtist: sanitizeArtistPrimary(right),
        cleanTitle: sanitizeMusicTitle(left),
      };
    }
    return {
      cleanArtist: explicitArtist ? sanitizeArtistPrimary(explicitArtist) : sanitizeArtistPrimary(left),
      cleanTitle: sanitizeMusicTitle(right),
    };
  }

  // Handle single-line bilingual YouTube titles like `Hearts2Hearts 하츠투하츠 RUDE!` or `Hearts2Hearts 하츠투하츠 'RUDE!'`
  const quotedTitleMatch = preCleaned.match(/^(.+?)\s+['"“]([^'"”]+)['"”]\s*(.*)$/);
  if (quotedTitleMatch) {
    return {
      cleanArtist: usableExplicitArtist || sanitizeArtistPrimary(quotedTitleMatch[1]),
      cleanTitle: sanitizeMusicTitle(quotedTitleMatch[2]),
    };
  }

  const bilingualAliasMatch = preCleaned.match(
    /^([\p{Script=Latin}0-9'&.-]{2,})\s+[\u3130-\u318F\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF\u0E00-\u0E7F]+\s+(.+)$/u
  );
  if (bilingualAliasMatch) {
    return {
      cleanArtist: usableExplicitArtist || sanitizeArtistPrimary(bilingualAliasMatch[1]),
      cleanTitle: sanitizeMusicTitle(bilingualAliasMatch[2]),
    };
  }

  return {
    cleanArtist: usableExplicitArtist,
    cleanTitle: sanitizeMusicTitle(preCleaned) || preCleaned,
  };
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
