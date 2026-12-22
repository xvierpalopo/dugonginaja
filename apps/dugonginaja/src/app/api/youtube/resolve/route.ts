import { NextResponse } from 'next/server';
import { cacheHeader, numberParam, textParam } from '@/lib/server/request-params';
import { resolveYoutubeCandidates } from '@/lib/server/youtube-resolver';

/** GET /api/youtube/resolve?title=&artist=&q=&duration=&limit= → YoutubeResolveResponse */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = textParam(searchParams, 'title');
  const query = textParam(searchParams, 'q');
  if (!title && !query) {
    return NextResponse.json({ error: 'Judul lagu tidak boleh kosong.' }, { status: 400 });
  }

  try {
    const result = await resolveYoutubeCandidates({
      title,
      query,
      artist: textParam(searchParams, 'artist'),
      durationSec: numberParam(searchParams, 'duration'),
      limit: numberParam(searchParams, 'limit'),
    });
    const verified =
      !result.partial && result.candidates.length > 0 && result.candidates.every((c) => c.embeddable);
    return NextResponse.json(result, { headers: cacheHeader(verified ? 3600 : 0) });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[api/youtube/resolve] Search failed:', message);
    const isTimeout = message.includes('ETIMEDOUT');
    return NextResponse.json(
      {
        error: isTimeout
          ? 'YouTube terlalu lama menjawab. Coba lagi sebentar.'
          : 'Video belum bisa dicari. Coba lagi sebentar.',
      },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
