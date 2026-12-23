import { usableLyrics, type CatalogueSong } from './catalogue-song';
import { HttpStatusError, readJson, type HttpClient } from './http-ipv4';
import { decodeEntities } from './youtube-captions';

/*
 * Genius has the words of songs no catalogue carries yet, written down by fans and without times.
 * It may put a "are you human" page in front; that counts as a refusal and is respected.
 */

const GENIUS_HEADERS = { 'User-Agent': 'DugonginAja/1.0.0 (https://dugonginaja.vercel.app)' };

interface GeniusHit {
  title?: string;
  artist_names?: string;
  primary_artist?: { name?: string };
  url?: string;
  instrumental?: boolean;
}

/** `id` is the address of the page. */
export async function searchGenius(query: string, http: HttpClient, timeoutMs: number): Promise<CatalogueSong[]> {
  const answer = await readJson<{ response?: { sections?: Array<{ hits?: Array<{ result?: GeniusHit }> }> } }>(
    http.getText(`https://genius.com/api/search/song?per_page=5&q=${encodeURIComponent(query)}`, {
      timeoutMs,
      headers: { ...GENIUS_HEADERS, Accept: 'application/json' },
    })
  );
  return (answer.response?.sections ?? [])
    .flatMap((section) => section.hits ?? [])
    .flatMap(({ result }) =>
      result?.title && result.url?.startsWith('https://genius.com/') && !result.instrumental
        ? [
            {
              id: result.url,
              title: result.title,
              // "Genius Romanizations" and "Genius English Translations" are the artist of their pages.
              artist: result.primary_artist?.name ?? result.artist_names ?? '',
              album: null,
              durationSec: null,
            },
          ]
        : []
    );
}

/** Inner HTML of every `<div>` whose opening tag carries `attribute`. */
function divsWith(html: string, attribute: string): Array<{ from: number; to: number; inner: string }> {
  const found: Array<{ from: number; to: number; inner: string }> = [];
  const openRe = new RegExp(`<div\\b[^>]*\\b${attribute}[^>]*>`, 'g');
  for (let open = openRe.exec(html); open; open = openRe.exec(html)) {
    const start = open.index + open[0].length;
    const tagRe = /<(\/?)div\b[^>]*>/g;
    tagRe.lastIndex = start;
    let depth = 1;
    for (let tag = tagRe.exec(html); tag; tag = tagRe.exec(html)) {
      depth += tag[1] ? -1 : 1;
      if (depth > 0) continue;
      found.push({ from: open.index, to: tagRe.lastIndex, inner: html.slice(start, tag.index) });
      openRe.lastIndex = tagRe.lastIndex;
      break;
    }
  }
  return found;
}

/** The words on a Genius page, without headings, notes and the "42 Contributors" bar. */
export function parseGeniusPage(html: string): string | null {
  const text = divsWith(html, 'data-lyrics-container="true"')
    .map(({ inner }) => {
      let kept = '';
      let at = 0;
      for (const { from, to } of divsWith(inner, 'data-exclude-from-selection="true"')) {
        kept += inner.slice(at, from);
        at = to;
      }
      return kept + inner.slice(at);
    })
    .join('<br/>')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  // Headings come in every language here: [Chorus], [Припев], [식케이 "OK OK OK" 가사].
  return usableLyrics(decodeEntities(text).replace(/^\s*\[[^\]\n]*\]\s*$/gm, ''));
}

export async function fetchGeniusLyrics(song: CatalogueSong, http: HttpClient, timeoutMs: number): Promise<string | null> {
  const { status, body } = await http.getText(song.id, { timeoutMs, headers: { ...GENIUS_HEADERS, Accept: 'text/html' } });
  if (status !== 200) throw new HttpStatusError(status);
  return parseGeniusPage(body);
}
