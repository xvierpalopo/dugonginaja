import { NextResponse } from 'next/server';
import type { LyricsResponse } from '@/lib/karaoke-contracts';
import { resolveLyrics, toLyricsResult } from '@/lib/server/lyrics-waterfall';
import { cacheHeader, numberParam, textParam, videoIdParam } from '@/lib/server/request-params';

/** GET /api/lyrics?title=&artist=&q=&duration=&videoId= → LyricsResponse */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = textParam(searchParams, 'title');
  const query = textParam(searchParams, 'q');
  const videoId = videoIdParam(searchParams);
  if (!title && !query && !videoId) {
    return NextResponse.json({ error: 'Judul lagu atau videoId wajib diisi.' }, { status: 400 });
  }

  const { best, degraded } = await resolveLyrics({
    title,
    query,
    artist: textParam(searchParams, 'artist'),
    durationSec: numberParam(searchParams, 'duration'),
    videoId,
  });
  const body: LyricsResponse = { lyrics: best ? toLyricsResult(best) : null, degraded };
  return NextResponse.json(body, {
    headers: cacheHeader(degraded ? 0 : best?.confidence === 'exact' ? 86_400 : 600),
  });
}
