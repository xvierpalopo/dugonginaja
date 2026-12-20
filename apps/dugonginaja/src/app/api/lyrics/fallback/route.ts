import dns from 'node:dns';
import https from 'node:https';
import { NextResponse } from 'next/server';
import type { LrclibTrack } from '@/lib/types';

dns.setDefaultResultOrder('ipv4first');

function fetchJsonIpv4(url: string, timeoutMs = 8000): Promise<{ status: number; body: string }> {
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
    req.on('timeout', () => req.destroy(new Error('ETIMEDOUT: lyrics.ovh timeout')));
    req.on('error', (err) => reject(err));
  });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const artist = (searchParams.get('artist') ?? '').trim();
  const title = (searchParams.get('title') ?? '').trim();

  if (!artist || !title) {
    return NextResponse.json(
      { error: 'Parameter artist dan title wajib diisi.' },
      { status: 400 }
    );
  }

  const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`;

  try {
    const { status, body } = await fetchJsonIpv4(url, 8000);
    if (status < 200 || status >= 300) {
      return NextResponse.json({ tracks: [] }, { status: 200 });
    }
    const parsed = JSON.parse(body) as { lyrics?: string };
    const plain = (parsed.lyrics ?? '').trim();
    if (!plain) {
      return NextResponse.json({ tracks: [] }, { status: 200 });
    }

    const track: LrclibTrack = {
      id: Date.now(),
      trackName: title,
      artistName: artist,
      albumName: null,
      duration: null,
      instrumental: false,
      syncedLyrics: null,
      plainLyrics: plain,
    };

    return NextResponse.json({ tracks: [track] }, { status: 200 });
  } catch (err) {
    console.error('[api/lyrics/fallback] Error:', err);
    return NextResponse.json({ tracks: [] }, { status: 200 });
  }
}
