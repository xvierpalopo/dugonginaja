import { createCipheriv, createHash } from 'node:crypto';
import { usableLyrics, type CatalogueSong } from './catalogue-song';
import { readJson, type HttpClient } from './http-ipv4';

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
interface SearchAnswer {
  result?: { songs?: NetEaseSong[] } | string;
}
interface LyricAnswer {
  lrc?: { lyric?: string };
  nolyric?: boolean;
  uncollected?: boolean;
}

const NETEASE_HEADERS = {
  Referer: 'https://music.163.com/',
  Accept: 'application/json',
};

/** The desktop app wraps its requests in this well-known envelope; it is a format, not a secret. */
const EAPI_KEY = 'e82ckenh8dichen8';
const EAPI_MARK = '36cd479b6b5';

/** Form field for the app's own `/eapi/` address, which answers when the public one is encrypted or closed. */
export function eapiParams(path: string, data: object): string {
  const text = JSON.stringify(data);
  const digest = createHash('md5').update(`nobody${path}use${text}md5forencrypt`).digest('hex');
  const cipher = createCipheriv('aes-128-ecb', EAPI_KEY, null);
  const sealed = cipher.update(`${path}-${EAPI_MARK}-${text}-${EAPI_MARK}-${digest}`, 'utf8', 'hex') + cipher.final('hex');
  return sealed.toUpperCase();
}

type Ask<T> = (timeoutMs: number) => Promise<T>;

const publicApi =
  <T>(path: string, params: Record<string, string>, http: HttpClient): Ask<T> =>
  (timeoutMs) =>
    readJson<T>(http.getText(`https://music.163.com${path}?${new URLSearchParams(params)}`, { timeoutMs, headers: NETEASE_HEADERS }));

const appApi =
  <T>(path: string, data: object, http: HttpClient): Ask<T> =>
  (timeoutMs) =>
    readJson<T>(
      http.postForm(
        `https://interface3.music.163.com${path.replace('/api/', '/eapi/')}`,
        { params: eapiParams(path, data) },
        { timeoutMs, headers: NETEASE_HEADERS }
      )
    );

/** Asks one address after the other until one gives an answer `read` can use (it throws when it cannot). */
async function firstReadable<T, R>(asks: Array<Ask<T>>, read: (answer: T) => R, timeoutMs: number): Promise<R> {
  const deadline = Date.now() + timeoutMs;
  let failure: unknown = null;
  for (const ask of asks) {
    const remaining = deadline - Date.now();
    if (remaining < 200) break;
    try {
      return read(await ask(remaining));
    } catch (err) {
      failure = err;
    }
  }
  throw failure ?? new Error('ETIMEDOUT: NetEase');
}

export async function searchNetEase(query: string, http: HttpClient, timeoutMs: number): Promise<CatalogueSong[]> {
  const params = { s: query, type: '1', offset: '0', limit: '10' };
  return firstReadable<SearchAnswer, CatalogueSong[]>(
    [
      publicApi('/api/search/get', params, http),
      publicApi('/api/cloudsearch/pc', params, http),
      appApi('/api/cloudsearch/pc', { ...params, total: true }, http),
    ],
    ({ result }) => {
      // An encrypted answer is one long string.
      if (!result || typeof result === 'string') throw new Error('NetEase: unreadable answer');
      return (result.songs ?? []).flatMap((song) => {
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
    },
    timeoutMs
  );
}

export async function fetchNetEaseLrc(id: string, http: HttpClient, timeoutMs: number): Promise<string | null> {
  return firstReadable<LyricAnswer, string | null>(
    [
      publicApi('/api/song/lyric', { id, lv: '1', kv: '1', tv: '-1' }, http),
      appApi('/api/song/lyric/v1', { id: Number(id), cp: false, tv: 0, lv: 0, rv: 0, kv: 0, yv: 0, ytv: 0, yrv: 0 }, http),
    ],
    (answer) => {
      if (answer.nolyric || answer.uncollected) return null;
      if (typeof answer.lrc?.lyric !== 'string') throw new Error('NetEase: unreadable answer');
      return usableLyrics(answer.lrc.lyric);
    },
    timeoutMs
  );
}
