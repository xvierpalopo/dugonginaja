import type { StudioTrack } from '../karaoke-contracts';
import { differInScript, matchSong, type SongQuery } from '../lyrics/track-match';
import { readJson, type HttpClient } from './http-ipv4';
import { TtlCache } from './ttl-cache';

/** Apple's search is only an anchor for the length: it must never hold up the page. */
export const STUDIO_TIMEOUT_MS = 2500;

interface ItunesSong {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  trackTimeMillis?: number;
  primaryGenreName?: string;
  artworkUrl100?: string;
}

const cache = new TtlCache<StudioTrack | null>(500);

/**
 * Local releases first, then the default US store. Japanese names are only found in the store of Japan;
 * Apple sells no songs in Korea, but its US store finds Korean artists under their Hangul names.
 */
function storesFor(term: string): string[] {
  if (/[\uac00-\ud7af]/.test(term)) return ['US', 'ID'];
  if (/[\u3040-\u30ff]/.test(term)) return ['JP', 'ID'];
  if (/[\u3400-\u9fff]/.test(term)) return ['JP', 'TW'];
  return ['ID', 'US'];
}

/**
 * Studio length of a song from the iTunes Search API (free, no key). Resolves to `null` when Apple does
 * not know the song or does not answer in time, and never throws.
 */
export async function fetchStudioTrack(
  song: SongQuery,
  http: HttpClient,
  timeoutMs = STUDIO_TIMEOUT_MS
): Promise<StudioTrack | null> {
  const term = [song.artist, song.title].filter(Boolean).join(' ');
  if (!term) return null;
  const key = term.toLowerCase();
  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  const deadline = Date.now() + Math.min(timeoutMs, STUDIO_TIMEOUT_MS);
  for (const country of storesFor(term)) {
    const remaining = deadline - Date.now();
    if (remaining < 200) return null;
    let songs: ItunesSong[];
    try {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=10&country=${country}`;
      const answer = await readJson<{ results?: ItunesSong[] }>(
        http.getText(url, { timeoutMs: remaining, headers: { Accept: 'application/json' } })
      );
      songs = Array.isArray(answer.results) ? answer.results : [];
    } catch {
      return null;
    }

    const best = songs
      .map((item, index) => ({
        item,
        index,
        match: matchSong(song, { title: item.trackName ?? '', artist: item.artistName ?? '' }),
      }))
      .filter(({ item, match, index }) => {
        if (!item.trackTimeMillis || match.title < 0.85) return false;
        if (match.artist === 'match') return true;
        // Asked for "코드 쿤스트 Kaylee", Apple puts "Kaylee" by "CODE KUNST" first: it knows both names.
        const isAlias = index === 0 && differInScript(song.artist, item.artistName ?? '');
        return match.title >= 0.95 && (match.artist === 'unknown' || isAlias);
      })
      .sort((a, b) => b.match.title - a.match.title || a.index - b.index)[0]?.item;
    if (!best) continue;

    const track: StudioTrack = {
      title: best.trackName ?? song.title,
      artist: best.artistName ?? song.artist,
      album: best.collectionName ?? null,
      durationSec: Math.round((best.trackTimeMillis ?? 0) / 1000),
      genre: best.primaryGenreName ?? null,
      artworkUrl: best.artworkUrl100?.replace(/\/\d+x\d+bb\./i, '/600x600bb.') ?? null,
    };
    cache.set(key, track, 24 * 3600_000);
    return track;
  }
  cache.set(key, null, 10 * 60_000);
  return null;
}
