import dns from 'node:dns';
import https from 'node:https';
import { NextResponse } from 'next/server';
import type { LrclibTrack } from '@/lib/types';

dns.setDefaultResultOrder('ipv4first');

interface RawLrclibItem {
  id: number;
  trackName?: string;
  name?: string;
  artistName?: string;
  albumName?: string | null;
  duration?: number | null;
  instrumental?: boolean;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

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

    req.on('timeout', () => {
      req.destroy(new Error('ETIMEDOUT: LRCLIB upstream timeout after 10000ms'));
    });
    req.on('error', (err) => {
      reject(err);
    });
  });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get('q') ?? '').trim();

  if (!query) {
    return NextResponse.json(
      { error: 'Kata kunci pencarian tidak boleh kosong.' },
      { status: 400 }
    );
  }

  const upstreamUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`;

  try {
    const { status, body } = await fetchJsonIpv4(upstreamUrl, 10000);

    if (status < 200 || status >= 300) {
      console.error('[api/lyrics/search] Upstream non-OK:', status, body.slice(0, 200));
      return NextResponse.json(
        {
          error: 'Layanan lirik sedang bermasalah. Coba lagi sebentar.',
          debugStatus: status,
        },
        { status: 502 }
      );
    }

    const rawList = JSON.parse(body) as RawLrclibItem[];
    const tracks: LrclibTrack[] = (Array.isArray(rawList) ? rawList : [])
      .slice(0, 35)
      .map((item) => ({
        id: Number(item.id),
        trackName: item.trackName || item.name || 'Tanpa Judul',
        artistName: item.artistName || 'Artis Tidak Diketahui',
        albumName: item.albumName ?? null,
        duration: typeof item.duration === 'number' ? item.duration : null,
        instrumental: Boolean(item.instrumental),
        syncedLyrics: item.syncedLyrics ?? null,
        plainLyrics: item.plainLyrics ?? null,
      }));

    return NextResponse.json(
      { tracks },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const isTimeout = message.includes('ETIMEDOUT') || message.includes('timeout');
    console.error('[api/lyrics/search] Request failed:', message);

    return NextResponse.json(
      {
        error: isTimeout
          ? 'Pencarian lirik terlalu lama. Coba lagi sebentar.'
          : 'Lirik belum bisa dicari. Coba lagi sebentar.',
        debugStatus: isTimeout ? 504 : 502,
      },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
