import { readJson, type HttpClient } from './http-ipv4';

/** A song in a lyrics catalogue, before anybody checked that it is the right one. */
export interface CatalogueSong {
  id: string;
  title: string;
  artist: string;
  album: string | null;
  durationSec: number | null;
}

interface NetEaseSong {
  id?: number;
  name?: string;
  duration?: number;
  dt?: number;
  artists?: Array<{ name?: string }>;
  ar?: Array<{ name?: string }>;
  album?: { name?: string };
  al?: { name?: string };
}

const NETEASE_HEADERS = {
  Referer: 'https://music.163.com/',
  Accept: 'application/json',
};

const TIME_TAG = '(?:\\[\\d{1,3}:\\d{2}(?:[.:]\\d{1,3})?\\]\\s*)*';
const NETEASE_CREDIT_LINE_RE = new RegExp(
  `^${TIME_TAG}(?:(?:作?词|作?曲|编曲|作詞|編曲|制作人?|監制|监制|混音|母带|录音|出品|发行|策划|统筹|和声|吉他|贝斯|鼓|弦乐|配唱|演唱|原唱|OP|SP|ISRC)[^:：\\[\\]]{0,16}` +
    `|(?:lyrics?|composed|written|arranged|produced|mixed|mastered)(?:\\s+by)?)\\s*[:：]`,
  'i'
);
/** "Instrumental, please enjoy" / "no lyrics yet". */
const NO_LYRICS_RE = /纯音乐，请欣赏|純音樂|暂无歌词|暫無歌詞|此歌曲为没有填词的纯音乐/;

/**
 * Strips NetEase JSON metadata rows and leading CJK credit tags from raw LRC text.
 */
export function cleanNetEaseLyrics(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !(line.startsWith('{') && line.endsWith('}')) && !NETEASE_CREDIT_LINE_RE.test(line))
    .join('\n');
}

/** `null` when the text is only a "no lyrics" notice or too short to sing. */
export function usableLyrics(raw: string | null | undefined): string | null {
  if (!raw || NO_LYRICS_RE.test(raw)) return null;
  const cleaned = cleanNetEaseLyrics(raw);
  const sung = cleaned.split('\n').filter((line) => line.replace(/\[[^\]]*\]/g, '').trim());
  return sung.length >= 3 ? cleaned : null;
}

export async function searchNetEase(query: string, http: HttpClient, timeoutMs: number): Promise<CatalogueSong[]> {
  // `/api/search/get/web` now answers with an encrypted blob; these two still return plain JSON.
  const deadline = Date.now() + timeoutMs;
  const path = `?s=${encodeURIComponent(query)}&type=1&offset=0&limit=10`;
  let failure: unknown = null;
  for (const endpoint of ['https://music.163.com/api/search/get', 'https://music.163.com/api/cloudsearch/pc']) {
    const remaining = deadline - Date.now();
    if (remaining < 200) break;
    try {
      const answer = await readJson<{ result?: { songs?: NetEaseSong[] } | string }>(
        http.getText(endpoint + path, { timeoutMs: remaining, headers: NETEASE_HEADERS })
      );
      if (!answer.result || typeof answer.result === 'string') throw new Error('NetEase: unreadable answer');
      return (answer.result.songs ?? []).flatMap((song) => {
        if (!song.id || !song.name) return [];
        const ms = song.duration ?? song.dt ?? 0;
        return [
          {
            id: String(song.id),
            title: song.name.trim(),
            artist: (song.artists ?? song.ar ?? []).map((a) => a.name?.trim()).filter(Boolean).join(', '),
            album: song.album?.name ?? song.al?.name ?? null,
            durationSec: ms > 0 ? Math.round(ms / 1000) : null,
          },
        ];
      });
    } catch (err) {
      failure = err;
    }
  }
  throw failure ?? new Error('ETIMEDOUT: NetEase search');
}

export async function fetchNetEaseLrc(id: string, http: HttpClient, timeoutMs: number): Promise<string | null> {
  const answer = await readJson<{ lrc?: { lyric?: string }; nolyric?: boolean; uncollected?: boolean }>(
    http.getText(`https://music.163.com/api/song/lyric?id=${encodeURIComponent(id)}&lv=1&kv=1&tv=-1`, {
      timeoutMs,
      headers: NETEASE_HEADERS,
    })
  );
  return answer.nolyric || answer.uncollected ? null : usableLyrics(answer.lrc?.lyric);
}
