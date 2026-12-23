/** A song in a lyrics catalogue, before anybody checked that it is the right one. */
export interface CatalogueSong {
  id: string;
  title: string;
  artist: string;
  album: string | null;
  durationSec: number | null;
}

const TIME_TAG = '(?:\\[\\d{1,3}:\\d{2}(?:[.:]\\d{1,3})?\\]\\s*)*';
const CREDIT_LINE_RE = new RegExp(
  `^${TIME_TAG}(?:(?:作?词|作?曲|编曲|作詞|編曲|制作人?|監制|监制|混音|母带|录音|出品|发行|策划|统筹|和声|吉他|贝斯|鼓|弦乐|配唱|演唱|原唱|OP|SP|ISRC)[^:：\\[\\]]{0,16}` +
    `|(?:lyrics?|composed|written|arranged|produced|mixed|mastered)(?:\\s+by)?)\\s*[:：]`,
  'i'
);
/** "[Chorus]", "[Intro: Roy Blair]": headings of the lyrics sheet that nobody sings. */
const HEADING_LINE_RE = new RegExp(
  `^${TIME_TAG}\\[\\s*(?:intro|outro|verse|(?:pre|post)?[-\\s]?chorus|refrain|bridge|hook|interlude|instrumental|break|part|reff?)\\b[^\\]]*\\]\\s*$`,
  'i'
);
/** "Instrumental, please enjoy" / "no lyrics yet". */
const NO_LYRICS_RE = /纯音乐，请欣赏|純音樂|暂无歌词|暫無歌詞|此歌曲为没有填词的纯音乐/;

const wordsOf = (line: string): string => line.replace(/\[[^\]]*\]/g, '').trim();

/** Removes JSON rows, credits and section headings from raw LRC or plain text. */
export function cleanLyrics(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(
      (line) =>
        line &&
        !(line.startsWith('{') && line.endsWith('}')) &&
        !CREDIT_LINE_RE.test(line) &&
        !HEADING_LINE_RE.test(line)
    )
    .join('\n');
}

/** `null` when the text is only a "no lyrics" notice or too short to sing. */
export function usableLyrics(raw: string | null | undefined): string | null {
  if (!raw || NO_LYRICS_RE.test(raw)) return null;
  const cleaned = cleanLyrics(raw);
  return cleaned.split('\n').filter(wordsOf).length >= 3 ? cleaned : null;
}

/** Chinese catalogues open their files with a "Title - Artist" row that nobody sings. */
export function dropTitleRow(lrc: string, isTitle: (words: string) => boolean): string {
  const lines = lrc.split('\n');
  const first = lines.findIndex((line) => /^\[\d/.test(line));
  if (first >= 0 && /\s-\s/.test(lines[first]) && isTitle(wordsOf(lines[first]))) lines.splice(first, 1);
  return lines.join('\n');
}
