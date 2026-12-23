import { foldText } from '../lyrics/track-match';
import { dropTitleRow, usableLyrics, type CatalogueSong } from './catalogue-song';
import { readJson, type HttpClient } from './http-ipv4';

interface KugouCandidate {
  id?: string;
  accesskey?: string;
  singer?: string;
  song?: string;
  duration?: number;
}

/** Kugou needs an id and a key to download; both travel in `CatalogueSong.id`. */
export async function searchKugou(
  artist: string,
  title: string,
  durationSec: number,
  http: HttpClient,
  timeoutMs: number
): Promise<CatalogueSong[]> {
  const params = new URLSearchParams({
    ver: '1',
    man: 'yes',
    client: 'pc',
    keyword: `${artist} - ${title}`,
    duration: durationSec > 0 ? String(Math.round(durationSec * 1000)) : '',
    hash: '',
  });
  const answer = await readJson<{ candidates?: KugouCandidate[] }>(
    http.getText(`https://lyrics.kugou.com/search?${params}`, { timeoutMs })
  );
  return (answer.candidates ?? []).flatMap((c) =>
    c.id && c.accesskey && c.song
      ? [
          {
            id: `${c.id}:${c.accesskey}`,
            title: c.song,
            artist: c.singer ?? '',
            album: null,
            durationSec: c.duration ? Math.round(c.duration / 1000) : null,
          },
        ]
      : []
  );
}

export function cleanKugouLyrics(raw: string, title: string): string | null {
  const cleaned = usableLyrics(raw);
  return cleaned && dropTitleRow(cleaned, (words) => foldText(words).includes(foldText(title)));
}

export async function fetchKugouLrc(
  song: CatalogueSong,
  http: HttpClient,
  timeoutMs: number
): Promise<string | null> {
  const [id, accesskey] = song.id.split(':');
  const params = new URLSearchParams({ ver: '1', client: 'pc', id, accesskey, fmt: 'lrc', charset: 'utf8' });
  const answer = await readJson<{ content?: string }>(
    http.getText(`https://lyrics.kugou.com/download?${params}`, { timeoutMs })
  );
  if (!answer.content) return null;
  return cleanKugouLyrics(Buffer.from(answer.content, 'base64').toString('utf8').replace(/^\ufeff/, ''), song.title);
}
