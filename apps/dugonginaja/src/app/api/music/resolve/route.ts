import dns from 'node:dns';
import https from 'node:https';
import { NextResponse } from 'next/server';
import {
  detectMusicPlatformUrl,
  extractAppleTrackId,
  extractSpotifyTrackId,
} from '@/lib/lyrics/music-url';
import type { ResolvedMusicTrack } from '@/lib/types';

dns.setDefaultResultOrder('ipv4first');

function fetchUrlIpv4(
  targetUrl: string,
  timeoutMs = 10000,
  redirectsLeft = 5,
  userAgent = 'Mozilla/5.0'
): Promise<{ status: number; finalUrl: string; body: string }> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      targetUrl,
      {
        family: 4,
        timeout: timeoutMs,
        headers: {
          'User-Agent': userAgent,
          Accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      },
      (res) => {
        const status = res.statusCode ?? 502;
        const location = res.headers.location;
        if (
          location &&
          status >= 300 &&
          status < 400 &&
          redirectsLeft > 0
        ) {
          res.resume();
          const nextUrl = new URL(location, targetUrl).toString();
          fetchUrlIpv4(nextUrl, timeoutMs, redirectsLeft - 1, userAgent)
            .then(resolve)
            .catch(reject);
          return;
        }

        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status,
            finalUrl: targetUrl,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('ETIMEDOUT: music link lookup timed out after 10000ms'));
    });
    req.on('error', (err) => reject(err));
  });
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&#x27;/gi, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function readMetaContent(html: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const forwardRe = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  const reverseRe = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
    'i'
  );
  const match = html.match(forwardRe) ?? html.match(reverseRe);
  return match ? decodeHtmlEntities(match[1]) : '';
}

async function resolveAppleMusicTrack(rawUrl: string): Promise<ResolvedMusicTrack | null> {
  const trackId = extractAppleTrackId(rawUrl);
  if (!trackId) return null;

  const lookupUrl = `https://itunes.apple.com/lookup?id=${encodeURIComponent(trackId)}&entity=song`;
  const { status, body } = await fetchUrlIpv4(lookupUrl, 10000);
  if (status < 200 || status >= 300) {
    throw new Error(`Apple Music lookup HTTP ${status}`);
  }

  const json = JSON.parse(body) as {
    results?: Array<{
      wrapperType?: string;
      trackId?: number;
      trackName?: string;
      artistName?: string;
      collectionName?: string;
      trackTimeMillis?: number;
      artworkUrl100?: string;
      artworkUrl60?: string;
    }>;
  };

  const results = Array.isArray(json.results) ? json.results : [];
  const item = results.find((r) => r.wrapperType === 'track' || r.trackName) ?? results[0];
  if (!item || !item.trackName) return null;

  const baseArt = item.artworkUrl100 || item.artworkUrl60 || null;
  const artworkUrl = baseArt
    ? baseArt.replace(/\/\d+x\d+bb\./i, '/600x600bb.')
    : null;

  return {
    provider: 'apple_music',
    trackId: String(item.trackId ?? trackId),
    spotifyUri: null,
    title: item.trackName,
    artist: item.artistName || 'Artis Tidak Diketahui',
    album: item.collectionName ?? null,
    durationSeconds: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 0,
    artworkUrl,
  };
}

async function resolveSpotifyTrack(rawUrl: string): Promise<ResolvedMusicTrack | null> {
  let trackId = extractSpotifyTrackId(rawUrl);

  if (!trackId) {
    const redirectRes = await fetchUrlIpv4(rawUrl, 10000, 6);
    trackId = extractSpotifyTrackId(redirectRes.finalUrl);
  }

  if (!trackId) return null;

  const canonicalUrl = `https://open.spotify.com/track/${trackId}`;
  const oembedUrl = `https://open.spotify.com/oembed?url=${encodeURIComponent(canonicalUrl)}`;

  const [oembedSettled, htmlSettled] = await Promise.allSettled([
    fetchUrlIpv4(oembedUrl, 10000, 5, 'Mozilla/5.0'),
    fetchUrlIpv4(canonicalUrl, 10000, 5, 'Mozilla/5.0'),
  ]);

  let oembedTitle = '';
  let oembedArt = '';
  if (oembedSettled.status === 'fulfilled' && oembedSettled.value.status < 300) {
    try {
      const ojson = JSON.parse(oembedSettled.value.body) as {
        title?: string;
        thumbnail_url?: string;
      };
      oembedTitle = (ojson.title ?? '').trim();
      oembedArt = (ojson.thumbnail_url ?? '').trim();
    } catch {
      // Ignore malformed oEmbed JSON and rely on meta tags
    }
  }

  let htmlBody =
    htmlSettled.status === 'fulfilled' && htmlSettled.value.status < 300
      ? htmlSettled.value.body
      : '';

  if (htmlBody && !readMetaContent(htmlBody, 'og:description')) {
    try {
      const fbHtml = await fetchUrlIpv4(
        canonicalUrl,
        10000,
        5,
        'facebookexternalhit/1.1'
      );
      if (fbHtml.status < 300 && fbHtml.body) {
        htmlBody = fbHtml.body;
      }
    } catch {
      // Ignore retry error
    }
  }

  let ogTitle = '';
  let ogDesc = '';
  let ogImage = '';
  let durationSec = 0;
  let titleTagArtist = '';

  if (htmlBody) {
    const html = htmlBody;
    ogTitle = readMetaContent(html, 'og:title');
    ogDesc = readMetaContent(html, 'og:description');
    ogImage = readMetaContent(html, 'og:image');
    const durRaw = readMetaContent(html, 'music:duration');
    const parsedDur = Number(durRaw);
    if (Number.isFinite(parsedDur) && parsedDur > 0) {
      durationSec = Math.round(parsedDur);
    }

    const titleTagMatch = html.match(/<title>([^<]+)<\/title>/i);
    if (titleTagMatch) {
      const decoded = decodeHtmlEntities(titleTagMatch[1]);
      const byMatch = decoded.match(/\s+-\s+(?:song and lyrics|song|lagu)\s+by\s+(.+?)\s*\|\s*Spotify$/i);
      if (byMatch) {
        titleTagArtist = byMatch[1].trim();
      }
    }
  }

  const descParts = ogDesc
    .split(/\s*[·•]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);

  const artistFromDesc = descParts[0] ?? '';
  const albumFromDesc =
    descParts.length >= 3 && !/^(song|lagu|\d{4})$/i.test(descParts[1])
      ? descParts[1]
      : null;

  const finalTitle = ogTitle || oembedTitle;
  if (!finalTitle) return null;

  return {
    provider: 'spotify',
    trackId,
    spotifyUri: `spotify:track:${trackId}`,
    title: finalTitle,
    artist: titleTagArtist || artistFromDesc || 'Artis Tidak Diketahui',
    album: albumFromDesc,
    durationSeconds: durationSec,
    artworkUrl: ogImage || oembedArt || null,
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawUrl = (searchParams.get('url') ?? '').trim();

  if (!rawUrl) {
    return NextResponse.json(
      { error: 'Tautan lagu tidak boleh kosong.' },
      { status: 400 }
    );
  }

  const detected = detectMusicPlatformUrl(rawUrl);
  if (!detected) {
    return NextResponse.json(
      { error: 'Format tautan Spotify atau Apple Music tidak dikenali.' },
      { status: 400 }
    );
  }

  try {
    const resolved =
      detected.provider === 'apple_music'
        ? await resolveAppleMusicTrack(detected.url)
        : await resolveSpotifyTrack(detected.url);

    if (!resolved) {
      return NextResponse.json(
        {
          error:
            detected.provider === 'apple_music'
              ? 'Pastikan tautan mengarah ke lagu Apple Music tertentu, bukan hanya halaman album.'
              : 'Lagu tidak ditemukan dari tautan tersebut.',
        },
        { status: 404 }
      );
    }

    return NextResponse.json(resolved, {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[api/music/resolve] Error:', msg);
    const isTimeout = msg.includes('ETIMEDOUT') || msg.includes('timed out');
    return NextResponse.json(
      {
        error: isTimeout
          ? 'Permintaan informasi lagu kehabisan waktu. Coba lagi sebentar.'
          : 'Gagal mengambil detail lagu dari tautan tersebut.',
      },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
