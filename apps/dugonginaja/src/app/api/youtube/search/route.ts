import { NextResponse } from 'next/server';
import { rankVideos, type ScoredVideo } from '@/lib/karaoke-video-score';
import { parseSongQuery } from '@/lib/lyrics/track-match';
import { ipv4Http } from '@/lib/server/http-ipv4';
import { cacheHeader, numberParam, textParam } from '@/lib/server/request-params';
import { searchVideos, studioLengthFrom, verifyEmbeds } from '@/lib/server/youtube-resolver';
import type { YouTubeSearchResult } from '@/lib/types';

const MAX_RESULTS = 10;
/** Somebody is typing and waiting: check only what they are most likely to press, and briefly. */
const CHECKED_RESULTS = 4;
const EMBED_TIMEOUT_MS = 900;

const ALREADY_SPECIFIC_RE =
  /\b(official|audio|video|lyrics?|lirik|mv|m\/v|live|karaoke|instrumental|remix|slowed|sped\s*up|nightcore|cover)\b/i;

const pad = (n: number) => String(n).padStart(2, '0');
function clockText(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(totalSec % 60)}` : `${m}:${pad(totalSec % 60)}`;
}

const viewsText = (views: number): string =>
  `${new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(views)} views`;

const toResult = ({ hit, category }: ScoredVideo): YouTubeSearchResult => ({
  videoId: hit.videoId,
  title: hit.title,
  author: hit.channelName,
  thumbnail: `https://i.ytimg.com/vi/${hit.videoId}/mqdefault.jpg`,
  hqThumbnail: `https://i.ytimg.com/vi/${hit.videoId}/hqdefault.jpg`,
  durationSeconds: hit.durationSec,
  durationText: clockText(hit.durationSec),
  views: hit.views ?? 0,
  viewsText: viewsText(hit.views ?? 0),
  isOfficial: category !== 'fallback',
  category,
});

/** Search list for browsing. `/api/youtube/resolve` picks the video for one known song. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = textParam(searchParams, 'q');
  if (!query) {
    return NextResponse.json(
      { error: 'Kata kunci pencarian YouTube tidak boleh kosong.' },
      { status: 400 }
    );
  }

  const plainQuery = query.replace(/\s+official\s+audio$/i, '');
  const { hits, error, partial } = await searchVideos(
    ALREADY_SPECIFIC_RE.test(query) ? [query] : [query, `${query} official audio`],
    plainQuery
  );
  if (error) {
    console.error('[api/youtube/search] Search failed:', error.message);
    const isTimeout = error.message.includes('ETIMEDOUT');
    return NextResponse.json(
      {
        error: isTimeout
          ? 'YouTube terlalu lama menjawab. Coba lagi sebentar.'
          : 'Video belum bisa dicari. Coba lagi sebentar.',
      },
      { status: isTimeout ? 504 : 502 }
    );
  }

  const song = parseSongQuery({ query: plainQuery });
  const ranked = rankVideos(hits, {
    song,
    durationSec: numberParam(searchParams, 'duration') ?? studioLengthFrom(hits, song),
  });
  // Somebody browsing may want another version after all, so those stay listed, below the real thing.
  const listed = ranked.filter((v) => v.hit.durationSec >= 40 && v.hit.durationSec <= 900);
  const checked = await verifyEmbeds(listed, CHECKED_RESULTS, ipv4Http, EMBED_TIMEOUT_MS);
  const results = [...checked.map(({ video }) => video), ...listed.slice(CHECKED_RESULTS)].slice(0, MAX_RESULTS);
  return NextResponse.json({ results: results.map(toResult) }, { headers: cacheHeader(results.length > 0 && !partial ? 300 : 0) });
}
