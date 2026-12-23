import { containsPhrase, foldText, looseSongTitle } from '../lyrics/track-match';
import { dropTitleRow, usableLyrics, type CatalogueSong } from './catalogue-song';
import { readJson, type HttpClient } from './http-ipv4';
import { decodeEntities } from './youtube-captions';

/** QQ Music only answers its own pages. */
const QQ_HEADERS = { Referer: 'https://y.qq.com/', Accept: 'application/json' };

interface QQSong {
  songmid?: string;
  songname?: string;
  albumname?: string;
  interval?: number;
  singer?: Array<{ name?: string }>;
}

export async function searchQQ(query: string, http: HttpClient, timeoutMs: number): Promise<CatalogueSong[]> {
  const params = new URLSearchParams({ w: query, format: 'json', n: '8', p: '1', cr: '1', t: '0' });
  const answer = await readJson<{ code?: number; data?: { song?: { list?: QQSong[] } } }>(
    http.getText(`https://c.y.qq.com/soso/fcgi-bin/client_search_cp?${params}`, { timeoutMs, headers: QQ_HEADERS })
  );
  const list = answer.data?.song?.list;
  if (!Array.isArray(list)) throw new Error('QQ Music: unreadable answer');
  return list.flatMap((song) =>
    song.songmid && song.songname
      ? [
          {
            id: song.songmid,
            title: decodeEntities(song.songname).trim(),
            artist: (song.singer ?? []).map((s) => decodeEntities(s.name ?? '').trim()).filter(Boolean).join(', '),
            album: song.albumname || null,
            durationSec: song.interval || null,
          },
        ]
      : []
  );
}

export async function fetchQQLrc(song: CatalogueSong, http: HttpClient, timeoutMs: number): Promise<string | null> {
  const params = new URLSearchParams({ songmid: song.id, format: 'json', nobase64: '1', g_tk: '5381' });
  const answer = await readJson<{ retcode?: number; lyric?: string }>(
    http.getText(`https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?${params}`, { timeoutMs, headers: QQ_HEADERS })
  );
  const lyrics = usableLyrics(decodeEntities(answer.lyric ?? ''));
  return lyrics && dropTitleRow(lyrics, (words) => containsPhrase(foldText(words), foldText(looseSongTitle(song.title))));
}
