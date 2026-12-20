import dns from 'node:dns';
import https from 'node:https';
import { NextResponse } from 'next/server';
import { extractYouTubeVideoId } from '@/lib/lyrics/lrc-parser';
import { cleanYouTubeTitle } from '@/lib/lyrics/youtube-title';

dns.setDefaultResultOrder('ipv4first');

function fetchJsonIpv4(url: string, timeoutMs = 10000): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        family: 4,
        timeout: timeoutMs,
        headers: {
          'User-Agent': 'DugonginAja/1.0.0 (https://dugonginaja.vercel.app)',
          Accept: 'application/json',
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 502,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('ETIMEDOUT: YouTube oEmbed timeout')));
    req.on('error', (err) => reject(err));
  });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawInput = (searchParams.get('videoId') ?? searchParams.get('url') ?? '').trim();
  const videoId = extractYouTubeVideoId(rawInput);

  if (!videoId) {
    return NextResponse.json(
      { error: 'URL atau ID video YouTube tidak valid.' },
      { status: 400 }
    );
  }

  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
    `https://www.youtube.com/watch?v=${videoId}`
  )}&format=json`;

  try {
    const { status, body } = await fetchJsonIpv4(oembedUrl, 10000);
    if (status < 200 || status >= 300) {
      console.error('[api/youtube/meta] oEmbed non-OK:', status, body.slice(0, 200));
      return NextResponse.json(
        { error: `Metadata YouTube tidak tersedia (status ${status}).` },
        { status: 502 }
      );
    }

    const payload = JSON.parse(body) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };

    const cleaned = cleanYouTubeTitle(
      payload.title ?? '',
      payload.author_name ?? ''
    );

    return NextResponse.json(
      {
        videoId,
        thumbnailUrl: payload.thumbnail_url ?? null,
        ...cleaned,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[api/youtube/meta] Error:', msg);
    return NextResponse.json(
      { error: `Gagal mengambil judul video YouTube (${msg}).` },
      { status: 502 }
    );
  }
}
