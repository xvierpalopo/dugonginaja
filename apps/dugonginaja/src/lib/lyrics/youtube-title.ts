import { extractCleanArtistAndTitle, sanitizeArtistPrimary, sanitizeMusicTitle } from './sanitize-title';

export interface CleanedYouTubeMeta {
  title: string;
  authorName: string;
  cleanedTitle: string;
  cleanedAuthor: string;
  artistGuess: string;
  titleGuess: string;
  cleanedQuery: string;
}

const BRACKETED_NOISE_RE =
  /[\(\[\{][^)\]}]*(official|music\s*video|video|audio|lyric|lyrics|karaoke|instrumental|live|ver\.?|version|mv|m\/v|4k|hd|hq|uhd|visualizer|performance|color\s*coded|sub\s*indo|eng\s*sub|rom\/han|han\/rom|teaser|trailer|shorts|topic|acoustic|remix|dance\s*practice|choreography|เนื้อเพลง|ซับไทย|คำร้อง|แปลไทย)[^)\]}]*[\)\]\}]/gi;

const TRAILING_NOISE_RE =
  /\b(official\s*music\s*video|official\s*video|official\s*audio|lyric\s*video|lyrics\s*video|color\s*coded\s*lyrics|music\s*video|m\/v|mv|full\s*audio|audio\s*only|karaoke|instrumental|sub\s*indo|eng\s*sub|4k|hd|hq)\b/gi;

const FEAT_RE = /\s*[\(\[]?\b(feat\.?|ft\.?|featuring)\b[^\)\]]*[\)\]]?/gi;

/** Where a soundtrack song comes from: (From “Avengers: Doomsday”). The quoted part is the film, not the song. */
const SOUNDTRACK_RE =
  /\s*[-–—]?\s*[([]\s*(?:(?:music|theme|song)\s+)?from\s+(?:the\b|["'“‘「『])[^)\]]*[)\]]|\s+[-–—]\s+from\s+["“].*$/gi;

/** Labels fill in the English title even where it is the same: “Blueming (Blueming)”. */
const DOUBLED_RE = /^(.+?)\s*[([]\s*\1\s*[)\]]\s*$/i;

export function cleanAuthorName(rawAuthor: string): string {
  return rawAuthor
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\bOfficial\b/gi, '')
    .replace(/\bEntertainment\b/gi, '')
    .replace(/\bRecords\b/gi, '')
    .replace(/\bMusic\b$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanYouTubeTitle(
  givenTitle: string,
  rawAuthor = ''
): CleanedYouTubeMeta {
  const rawTitle = givenTitle.trim().replace(DOUBLED_RE, '$1');
  const cleanedAuthor = cleanAuthorName(rawAuthor);

  // Label uploads carry the bare title, sometimes in two languages ("春が灯り - When Spring Glows").
  const isTopic = /\s-\sTopic$/i.test(rawAuthor.trim());
  let working = (isTopic ? rawTitle.split(/\s+[-–—]\s+/)[0] : rawTitle)
    .replace(SOUNDTRACK_RE, ' ')
    .replace(BRACKETED_NOISE_RE, ' ')
    .replace(FEAT_RE, ' ')
    .replace(TRAILING_NOISE_RE, ' ')
    .replace(/[【】「」『』]/g, ' ')
    .replace(/[""'']/g, (m) => (m === '"' || m === '“' || m === '”' ? '"' : "'"))
    .replace(/\s*[\|•]\s*.*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip surrounding quotes like TWICE "The Feels" -> TWICE The Feels
  const quotedMatch = working.match(/^(.+?)\s+"([^"]+)"\s*$/);
  let artistGuess = '';
  let titleGuess = '';

  if (quotedMatch) {
    artistGuess = quotedMatch[1].trim();
    titleGuess = quotedMatch[2].trim();
    working = `${artistGuess} ${titleGuess}`.trim();
  } else {
    working = working.replace(/^"+|"+$/g, '').replace(/"/g, ' ').replace(/\s+/g, ' ').trim();
    const dashParts = working.split(/\s+[-–—:]\s+/);
    if (dashParts.length >= 2) {
      artistGuess = dashParts[0].trim();
      titleGuess = dashParts.slice(1).join(' ').trim();
    } else {
      titleGuess = working;
      artistGuess = cleanedAuthor;
    }
  }

  // If author looks like a label/channel unrelated to the artist already in the title,
  // don't pollute the query with e.g. "JYP Entertainment"
  const normWorking = working.toLowerCase();
  const isLabelLike = /entertainment|records|studio|channel|media|label|tv$/i.test(
    rawAuthor.trim()
  );

  let cleanedQuery = working;
  if (
    !artistGuess ||
    (cleanedAuthor &&
      !isLabelLike &&
      !normWorking.includes(cleanedAuthor.toLowerCase()) &&
      !working.includes(' - '))
  ) {
    if (cleanedAuthor && !isLabelLike && !normWorking.includes(cleanedAuthor.toLowerCase())) {
      cleanedQuery = `${cleanedAuthor} ${working}`.trim();
    }
  }

  const bilingualSplit = extractCleanArtistAndTitle(working, cleanedAuthor);
  if (
    bilingualSplit.cleanArtist &&
    (!artistGuess || artistGuess.toLowerCase() === cleanedAuthor.toLowerCase())
  ) {
    artistGuess = bilingualSplit.cleanArtist;
    titleGuess = bilingualSplit.cleanTitle || titleGuess;
  }

  return {
    title: rawTitle,
    authorName: rawAuthor,
    cleanedTitle: sanitizeMusicTitle(working) || working,
    cleanedAuthor,
    artistGuess: sanitizeArtistPrimary(artistGuess) || artistGuess,
    titleGuess: sanitizeMusicTitle(titleGuess) || titleGuess,
    cleanedQuery: cleanedQuery || rawTitle,
  };
}
