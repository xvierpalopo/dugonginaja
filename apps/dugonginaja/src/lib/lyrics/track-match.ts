import {
  extractCleanArtistAndTitle,
  isLabelChannelName,
  levenshteinDistance,
  sanitizeArtistPrimary,
  sanitizeMusicTitle,
} from './sanitize-title';

/** Words that describe the upload, not the song. */
const UPLOAD_NOISE =
  'official|music\\s*video|video|audio|lyrics?|lirik|letra|paroles|karaoke\\s*version|visuali[sz]er|m\\/?v|hd|hq|uhd|4k|8k|' +
  'remaster(?:ed)?|color\\s*coded|sub(?:bed|titles?)?|eng(?:lish)?\\s*sub|rom(?:anized)?|han\\/rom|explicit|clean|' +
  'full\\s*song|new\\s*song|single|deluxe|bonus\\s*track|ost|prod\\.?|feat\\.?|ft\\.?|featuring|with|가사|歌詞|뮤직비디오';
const BRACKETED = /[([{【（［〔]([^)\]}】）］〕]*)[)\]}】）］〕]/g;
const NOISY_BRACKET_RE = new RegExp(`(?:^|[^\\p{L}])(?:${UPLOAD_NOISE})(?:[^\\p{L}]|$)|^\\s*(?:19|20)\\d{2}\\s*$`, 'iu');
/** Streaming-service suffixes: "Song - Remastered 2011", "Song - 2011 Remaster", "Song - Radio Edit". */
const RELEASE_SUFFIX_RE =
  /\s+[-–—]\s+(?:(?:19|20)\d{2}\s+)?(?:(?:digital(?:ly)?\s+)?remaster(?:ed)?|radio\s+edit|single\s+version|album\s+version|original\s+(?:mix|version)|mono|stereo|bonus\s+track|deluxe)\b.*$/i;
const TRAILING_NOISE_RE =
  /[\s\-–—:,|]+(?:official\s*)?(?:(?:music|lyrics?|lirik)\s*)?(?:official|video|audio|lyrics?|lirik(?:\s*lagu)?|visuali[sz]er|m\/v|mv|hd|hq|4k)\s*$/i;
const FEATURE_RE = /\s+(?:feat\.?|ft\.?|featuring)\s+.+$/i;
/** "Song - Live at Wembley": a version note, not an "Artist - Title" pair. */
const VERSION_SUFFIX_RE =
  /^(?:live|acoustic|unplugged|demo|remix|instrumental|karaoke|sped|slowed|extended|piano|from|theme|ost|.*\b(?:version|ver\.?|remix|mix|edit|session)\b)/i;

/** Lower-case text without punctuation or Latin accents. Keeps Hangul, kana and Thai vowels whole. */
export function foldText(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/['’`´]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

const squash = (folded: string): string => folded.replace(/ /g, '');

/**
 * Two lengths of the same recording: 3 s apart at most, or 1.5 % on songs longer than that. Beyond it the
 * audio is another cut, or sped up or slowed down, and timestamps made for one do not fit the other.
 */
export const isSameLength = (aSec: number, bSec: number): boolean =>
  Math.abs(aSec - bSec) <= Math.max(3, Math.min(aSec, bSec) * 0.015);

const hasLatin = (text: string): boolean => /\p{Script=Latin}/u.test(text);
const hasNative = (text: string): boolean => /[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]/u.test(text);

/** "식케이" and "Sik-K" may be the same person: comparing letters says nothing either way. */
export const differInScript = (a: string, b: string): boolean =>
  (hasNative(a) && !hasLatin(a) && hasLatin(b)) || (hasNative(b) && !hasLatin(b) && hasLatin(a));
const hasNoSpaces = (text: string): boolean =>
  /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0e00-\u0e7f]/.test(text);

/** Whole words only ("ive" is not in "olive"); scripts written without spaces compare as one string. */
export function containsPhrase(foldedText: string, foldedPhrase: string): boolean {
  if (!foldedPhrase) return false;
  if (` ${foldedText} `.includes(` ${foldedPhrase} `)) return true;
  return hasNoSpaces(foldedPhrase) && squash(foldedText).includes(squash(foldedPhrase));
}

function stripUploadNoise(raw: string): string {
  let text = raw
    .normalize('NFKC')
    .replace(/[“”„]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/^\s*\d{1,2}\.\s+(?=\S)/, '')
    .replace(BRACKETED, (whole, inner: string) => (NOISY_BRACKET_RE.test(inner) ? ' ' : whole))
    .replace(/\s*[|•].*$/, '')
    .replace(RELEASE_SUFFIX_RE, '');
  // "… Official Lyric Video" goes away one word group at a time, but never the whole title.
  for (let i = 0; i < 4; i++) {
    const shorter = text.replace(TRAILING_NOISE_RE, '').trim();
    if (!shorter || shorter === text.trim()) break;
    text = shorter;
  }
  return text.replace(/\s+/g, ' ').trim();
}

/** Title for precise lookups: upload words, features and symbols removed, version notes kept. */
export function cleanSongTitle(raw: string): string {
  const stripped = stripUploadNoise(raw).replace(FEATURE_RE, '');
  return sanitizeMusicTitle(stripped) || stripped || raw.trim();
}

/** Title for wide lookups: also without brackets, dash suffixes and a trailing year. */
export function looseSongTitle(raw: string): string {
  const stripped = stripUploadNoise(raw)
    .replace(FEATURE_RE, '')
    .replace(BRACKETED, ' ')
    .replace(/\s+[-–—~]\s*(.*)$/, (whole, rest: string) => (VERSION_SUFFIX_RE.test(rest) ? '' : whole))
    .replace(/(\S.*?)\s+(?:19|20)\d{2}\s*$/, '$1');
  return sanitizeMusicTitle(stripped) || cleanSongTitle(raw);
}

export interface SongReading {
  title: string;
  looseTitle: string;
  /** Empty when unknown. */
  artist: string;
}

/** A search request, with every plausible way to read it. The most likely reading comes first. */
export interface SongQuery extends SongReading {
  readings: SongReading[];
  /** What the user (or the service) literally asked for. */
  raw: string;
}

const reading = (rawTitle: string, rawArtist: string): SongReading => ({
  title: cleanSongTitle(rawTitle),
  looseTitle: looseSongTitle(rawTitle),
  artist: rawArtist.trim() && !isLabelChannelName(rawArtist) ? sanitizeArtistPrimary(rawArtist) : '',
});

/**
 * Reads "Artist - Title", "Title - Artist", 「Title」 and "Artist 'TITLE' MV" forms. Upload titles do not
 * say which side of the dash is the artist, so both orders are kept unless the known artist settles it.
 */
export function parseSongQuery(input: { title?: string; artist?: string; query?: string }): SongQuery {
  const rawTitle = (input.title || input.query || '').trim();
  const rawArtist = (input.artist ?? '').trim();
  const known = reading('', rawArtist).artist;
  const text = stripUploadNoise(rawTitle);
  const readings: SongReading[] = [];

  const quoted = text.match(/^(.*?)\s*[「『](.+?)[」』]/);
  const dash = text.split(/\s+[-–—]\s+/);
  if (quoted && quoted[1].trim()) {
    readings.push(reading(quoted[2], quoted[1]), reading(quoted[2], known));
  } else if (dash.length >= 2 && !VERSION_SUFFIX_RE.test(dash.slice(1).join(' - '))) {
    const left = dash[0];
    const right = dash.slice(1).join(' - ');
    const artistFirst = reading(right, left);
    const titleFirst = reading(left, right);
    if (known && matchArtist(known, left) === 'match') readings.push(artistFirst);
    else if (known && matchArtist(known, right) === 'match') readings.push(titleFirst);
    else {
      readings.push(artistFirst, titleFirst);
      // "Harugatomori - When Spring Glows": with a known artist both sides may be the title in two languages.
      if (known) readings.push(reading(text, known), reading(left, known), reading(right, known));
    }
  } else {
    const split = extractCleanArtistAndTitle(text, rawArtist);
    if (split.cleanArtist && split.cleanTitle) {
      const inner = split.cleanTitle;
      // "Tulus Hati-Hati di Jalan" with artist "Tulus": the name in front is not part of the title.
      const own = foldText(split.cleanArtist);
      const folded = foldText(inner);
      const repeated = folded.startsWith(`${own} `) && folded.length > own.length + 1;
      readings.push(
        reading(repeated ? inner.slice(split.cleanArtist.length) : inner, split.cleanArtist)
      );
    }
    readings.push(reading(text, known));
  }

  const seen = new Set<string>();
  const unique = readings.filter((r) => {
    const key = `${foldText(r.title)}|${foldText(r.artist)}`;
    if (!r.title || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const first = unique[0] ?? { title: rawTitle, looseTitle: rawTitle, artist: known };
  return {
    ...first,
    readings: unique.length > 0 ? unique : [first],
    raw: [input.query, input.title].filter(Boolean).join(' '),
  };
}

export type ArtistMatch = 'match' | 'mismatch' | 'unknown';

const splitArtists = (raw: string): string[] =>
  raw
    .split(/\s*(?:,|&|\/|;|、|×|\+|\s(?:x|and|dan|feat\.?|ft\.?|featuring|with)\s)\s*/i)
    .map(foldText)
    .filter(Boolean);

/** True when any credited artist is the same on both sides, however the list is written. */
export function matchArtist(wanted: string, credited: string, allowTypos = true): ArtistMatch {
  const a = [foldText(wanted), ...splitArtists(wanted)].filter(Boolean);
  const b = [foldText(credited), ...splitArtists(credited)].filter(Boolean);
  if (a.length === 0 || b.length === 0) return 'unknown';
  for (const x of a) {
    for (const y of b) {
      if (squash(x) === squash(y)) return 'match';
      if (containsPhrase(x, y) || containsPhrase(y, x)) return 'match';
      const longest = Math.max(x.length, y.length);
      if (allowTypos && longest >= 6 && 1 - levenshteinDistance(x, y) / longest >= 0.85) return 'match';
    }
  }
  return 'mismatch';
}

/** Recordings of the same song that have other words, another tempo or no voice. */
const VERSION_TAGS: Array<[tag: string, pattern: RegExp]> = [
  ['live', /\b(?:live|concert|konser|unplugged)\b/],
  ['acoustic', /\b(?:acoustic|akustik)\b/],
  ['remix', /\b(?:remix|bootleg|mashup|koplo)\b/],
  ['tempo', /\b(?:(?:sped|speed)\s*up|spedup|slowed|nightcore|daycore)\b/],
  ['no-voice', /\b(?:instrumental|inst|karaoke|minus one|backing track|off vocal)\b/],
  ['language', /\b(?:japanese|korean|english|chinese|spanish|indonesian?)\s+ver(?:sion)?\b/],
  ['cover', /\bcover(?:ed)?\b/],
];

const versionTags = (rawTitle: string, looseTitle: string): Set<string> => {
  const rest = ` ${foldText(rawTitle)} `.replace(` ${foldText(looseTitle)} `, ' ');
  return new Set(VERSION_TAGS.filter(([, pattern]) => pattern.test(rest)).map(([tag]) => tag));
};

function similarity(a: string, b: string): number {
  const x = foldText(a);
  const y = foldText(b);
  if (!x || !y) return 0;
  if (squash(x) === squash(y)) return 1;
  return Math.max(0, 1 - levenshteinDistance(x, y) / Math.max(x.length, y.length));
}

/** "告白 - kokuhaku": YouTube Music writes some titles in two languages, and either one names the song. */
function titleVariants(rawTitle: string): string[] {
  const parts = rawTitle.split(/\s+[-–—]\s+/).filter((part) => !VERSION_SUFFIX_RE.test(part));
  const bilingual = parts.length > 1 && parts.some(hasNative) && parts.some((part) => !hasNative(part));
  return bilingual ? [rawTitle, ...parts] : [rawTitle];
}

export interface SongMatch {
  /** 0..1. Other versions of the song (live, sped up, Japanese version …) are capped at 0.5. */
  title: number;
  artist: ArtistMatch;
}

/** Compares a request with one catalogue entry; the best reading of the request counts. */
export function matchSong(
  query: SongQuery,
  candidate: { title: string; artist: string }
): SongMatch {
  const looseCandidate = looseSongTitle(candidate.title);
  const candidateTags = versionTags(candidate.title, looseCandidate);
  const variants = titleVariants(candidate.title);
  let best: SongMatch = { title: 0, artist: 'unknown' };
  const rank = (m: SongMatch) => m.title + (m.artist === 'match' ? 1 : m.artist === 'unknown' ? 0.2 : 0);

  for (const r of query.readings) {
    let title = Math.max(
      ...variants.flatMap((name) => [
        similarity(r.title, cleanSongTitle(name)),
        similarity(r.looseTitle, looseSongTitle(name)) * 0.98,
      ])
    );
    let artist = matchArtist(r.artist, candidate.artist);
    if (artist === 'unknown' && title < 0.85) {
      // Free text such as "hati hati di jalan tulus": the entry's title and artist are both in it.
      const text = foldText(r.title);
      const inText = containsPhrase(text, foldText(looseCandidate));
      const byArtist = splitArtists(candidate.artist).some((name) => containsPhrase(text, name));
      if (inText && byArtist) {
        title = 0.98;
        artist = 'match';
      }
    }
    const asked = versionTags(query.raw, r.looseTitle);
    if ([...candidateTags].some((tag) => !asked.has(tag))) title = Math.min(title, 0.5);
    const match = { title, artist };
    if (rank(match) > rank(best)) best = match;
  }
  return best;
}
