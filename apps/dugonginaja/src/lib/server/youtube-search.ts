import type { VideoHit } from '../karaoke-video-score';
import { readJson, type HttpClient } from './http-ipv4';
import { TtlCache } from './ttl-cache';

export type Json = Record<string, unknown>;

/** Every object stored under `key`, at any depth. YouTube moves its lists around, the items stay the same. */
export function collect(node: unknown, key: string, found: Json[] = []): Json[] {
  if (Array.isArray(node)) {
    for (const item of node) collect(item, key, found);
  } else if (node && typeof node === 'object') {
    for (const [name, value] of Object.entries(node)) {
      if (name === key && value && typeof value === 'object') found.push(value as Json);
      else collect(value, key, found);
    }
  }
  return found;
}

export function textOf(node: unknown): string {
  const { simpleText, runs } = (node ?? {}) as { simpleText?: string; runs?: { text?: string }[] };
  return (simpleText ?? (Array.isArray(runs) ? runs.map((r) => r.text ?? '').join('') : '')).trim();
}

/** "4:22" → 262, "1:01:39" → 3699, anything else → 0. */
export function parseClock(text: string): number {
  if (!/^\d+(?::\d{1,2}){1,2}$/.test(text.trim())) return 0;
  return text.trim().split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

/** "334M views" → 334000000, "1,234 views" → 1234. */
export function parseCount(text: string): number {
  const match = text.replace(/,/g, '').match(/([\d.]+)\s*([KMB])?/i);
  if (!match) return 0;
  const scale = { K: 1e3, M: 1e6, B: 1e9 }[(match[2] ?? '').toUpperCase()] ?? 1;
  return Math.round(Number(match[1]) * scale) || 0;
}

export function parseWebSearch(payload: unknown): VideoHit[] {
  return collect(payload, 'videoRenderer').flatMap((video) => {
    const videoId = video.videoId;
    const title = textOf(video.title);
    if (typeof videoId !== 'string' || !title) return [];
    const badges = collect(video.ownerBadges, 'metadataBadgeRenderer').map((b) => `${b.style} ${b.tooltip}`);
    const owner = video.ownerText ?? video.longBylineText;
    const collaborators = collect(owner, 'listItemViewModel')
      .map((item) => String((item.title as { content?: string } | undefined)?.content ?? '').trim())
      .filter(Boolean);
    return [
      {
        videoId,
        title,
        channelName: textOf(owner) || 'YouTube',
        durationSec: parseClock(textOf(video.lengthText)),
        description: collect(video.detailedMetadataSnippets, 'snippetText').map(textOf).join(' '),
        views: parseCount(textOf(video.viewCountText) || textOf(video.shortViewCountText)),
        artistBadge: badges.some((b) => /VERIFIED_ARTIST|Official Artist/i.test(b)),
        verifiedBadge: badges.some((b) => /VERIFIED/i.test(b)),
        ...(collaborators.length > 0 ? { collaborators } : {}),
      },
    ];
  });
}

/** Rows of YouTube Music's "Songs" shelf: `Title`, then `Artist • Album • 3:09`. */
export function parseMusicSearch(payload: unknown): VideoHit[] {
  return collect(payload, 'musicResponsiveListItemRenderer').flatMap((row) => {
    const type = collect(row, 'watchEndpointMusicConfig')[0]?.musicVideoType;
    const videoId = (row.playlistItemData as { videoId?: string } | undefined)?.videoId;
    if (type !== 'MUSIC_VIDEO_TYPE_ATV' || !videoId) return [];
    const columns = collect(row.flexColumns, 'text').map(textOf);
    const details = (columns[1] ?? '').split(' • ');
    const title = columns[0] ?? '';
    if (!title || details.length < 2) return [];
    return [
      {
        videoId,
        title,
        channelName: `${details[0]} - Topic`,
        durationSec: parseClock(details[details.length - 1]),
        views: parseCount(columns[2] ?? ''),
        isStudioAudio: true,
      },
    ];
  });
}

const WEB_CLIENT = { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'en', gl: 'ID' };
export const MUSIC_CLIENT = { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'ID' };
export const MUSIC_HEADERS = { Origin: 'https://music.youtube.com', Referer: 'https://music.youtube.com/' };
/** YouTube Music's own "Songs" filter. */
const MUSIC_SONGS_FILTER = 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D';

export async function searchWeb(query: string, http: HttpClient, timeoutMs: number): Promise<VideoHit[]> {
  return parseWebSearch(
    await readJson(
      http.postJson(
        'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
        { context: { client: WEB_CLIENT }, query },
        { timeoutMs }
      )
    )
  );
}

/** The label's studio uploads ("- Topic"), with artist and length as separate fields. */
export async function searchMusic(query: string, http: HttpClient, timeoutMs: number): Promise<VideoHit[]> {
  const hits = parseMusicSearch(
    await readJson(
      http.postJson(
        'https://music.youtube.com/youtubei/v1/search?prettyPrint=false',
        { context: { client: MUSIC_CLIENT }, query, params: MUSIC_SONGS_FILTER },
        { timeoutMs, headers: MUSIC_HEADERS }
      )
    )
  );
  return hits.map((hit, i) => (i === 0 ? { ...hit, isTopMusicResult: true } : hit));
}

/** Second route to the same results, for when YouTube's own search answers with an error. */
export async function searchBackup(query: string, timeoutMs: number): Promise<VideoHit[]> {
  const { default: search } = await import('yt-search');
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`ETIMEDOUT: yt-search after ${timeoutMs}ms`)), timeoutMs);
  });
  try {
    const { videos = [] } = await Promise.race([search(query), timeout]);
    return videos.flatMap((v) =>
      v.videoId && v.title
        ? [
            {
              videoId: v.videoId,
              title: v.title.trim(),
              channelName: v.author?.name?.trim() || 'YouTube',
              durationSec: Number(v.seconds) || 0,
              views: Number(v.views) || 0,
            },
          ]
        : []
    );
  } finally {
    clearTimeout(timer);
  }
}

const embedCache = new TtlCache<boolean>(2000);

/**
 * Whether other sites may play this video. YouTube's oEmbed answers 401/403 when the owner turned
 * embedding off (player error 101/150) and 400/404 when the video is gone (error 100).
 */
export async function checkEmbeddable(
  videoId: string,
  http: HttpClient,
  timeoutMs: number
): Promise<boolean | null> {
  const cached = embedCache.get(videoId);
  if (cached !== undefined) return cached;
  try {
    const watchUrl = encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`);
    const { status } = await http.getText(`https://www.youtube.com/oembed?url=${watchUrl}&format=json`, { timeoutMs });
    const answer = status === 200 ? true : [400, 401, 403, 404].includes(status) ? false : null;
    if (answer !== null) embedCache.set(videoId, answer, 6 * 3600_000);
    return answer;
  } catch {
    return null;
  }
}
