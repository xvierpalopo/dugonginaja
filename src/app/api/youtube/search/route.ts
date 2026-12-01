import dns from 'node:dns';
import https from 'node:https';
import { NextResponse } from 'next/server';
import type { YouTubeSearchResult } from '@/lib/types';

dns.setDefaultResultOrder('ipv4first');

interface RawCandidate extends YouTubeSearchResult {
  isOfficialChannel: boolean;
  isOfficialTitle: boolean;
}

const NOISE_TITLE_RE =
  /\b(reaction|reacts\s+to|podcast|tutorial|guitar\s+lesson|piano\s+lesson|interview|explained|review|breakdown|unboxing|vlog|1\s*hour|full\s*album)\b/i;
const LIVE_OR_KARAOKE_TITLE_RE =
  /\b(karaoke|instrumental|minus\s*one|live|concert|vevo\s*certified|fancam|session|cover|acoustic|sped\s*up|slowed|nightcore|remix|the\s+first\s+take|home\s+take|choreography|dance\s+practice)\b/i;
const STUDIO_AUDIO_RE =
  /\b(official\s*audio|provided\s+to\s+youtube|auto-generated\s+by\s+youtube)\b/i;
const TOPIC_AUTHOR_RE = /\s-\sTopic$/i;
const LYRIC_VIDEO_RE =
  /\b((official\s*)?lyrics?(\s*video)?|color\s*coded|lirik|letra)\b/i;
const EASY_LYRICS_RE = /\beasy\s*lyrics?\b/i;
const OFFICIAL_MV_RE =
  /\b(official\s*(music\s*)?video|m\/v|\bmv\b|special\s+anime)\b/i;
const OFFICIAL_TITLE_RE =
  /\b(official\s*music\s*video|official\s*audio|official\s*video|official\s*lyric\s*video|m\/v|mv)\b/i;
const OFFICIAL_AUTHOR_RE = /(\s-\sTopic$|VEVO$|\bofficial\b)/i;

function postJsonIpv4(
  url: string,
  payload: unknown,
  timeoutMs = 10000
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const rawBody = JSON.stringify(payload);
    const req = https.request(
      url,
      {
        method: 'POST',
        family: 4,
        timeout: timeoutMs,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(rawBody),
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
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
      req.destroy(new Error('ETIMEDOUT: YouTube search timeout after 10000ms'));
    });
    req.on('error', (err) => reject(err));
    req.write(rawBody);
    req.end();
  });
}

function parseDurationText(text: string): number {
  const parts = text
    .trim()
    .split(':')
    .map((p) => Number(p.replace(/[^\d]/g, '')));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function formatDurationSeconds(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function parseViewsCount(rawText: string): number {
  if (!rawText) return 0;
  const cleaned = rawText.toUpperCase().replace(/VIEWS?/g, '').trim();
  const compactMatch = cleaned.match(/([\d.,]+)\s*([KMB])\b/);
  if (compactMatch) {
    const base = Number(compactMatch[1].replace(/,/g, ''));
    const mult =
      compactMatch[2] === 'B'
        ? 1_000_000_000
        : compactMatch[2] === 'M'
          ? 1_000_000
          : 1_000;
    return Number.isFinite(base) ? Math.round(base * mult) : 0;
  }
  const digits = cleaned.replace(/[^\d]/g, '');
  const n = Number(digits);
  return Number.isFinite(n) ? n : 0;
}

function formatViewsText(views: number): string {
  if (!views || views <= 0) return '0 views';
  if (views >= 1_000_000_000) return `${(views / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B views`;
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, '')}M views`;
  if (views >= 1_000) return `${Math.round(views / 1_000)}K views`;
  return `${views} views`;
}

function extractText(obj: unknown): string {
  if (!obj || typeof obj !== 'object') return '';
  const rec = obj as { simpleText?: string; runs?: { text?: string }[] };
  if (typeof rec.simpleText === 'string') return rec.simpleText;
  if (Array.isArray(rec.runs)) {
    return rec.runs.map((r) => r.text ?? '').join('');
  }
  return '';
}

async function searchViaInnerTube(query: string): Promise<RawCandidate[]> {
  const { status, body } = await postJsonIpv4(
    'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
    {
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: '2.20250101.00.00',
          hl: 'en',
          gl: 'ID',
        },
      },
      query,
    },
    10000
  );

  if (status < 200 || status >= 300) {
    throw new Error(`InnerTube HTTP ${status}`);
  }

  const json = JSON.parse(body) as {
    contents?: {
      twoColumnSearchResultsRenderer?: {
        primaryContents?: {
          sectionListRenderer?: {
            contents?: Array<{
              itemSectionRenderer?: {
                contents?: Array<{ videoRenderer?: Record<string, unknown> }>;
              };
            }>;
          };
        };
      };
    };
  };

  const sections =
    json?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
      ?.contents ?? [];

  const candidates: RawCandidate[] = [];

  for (const sec of sections) {
    const items = sec?.itemSectionRenderer?.contents ?? [];
    for (const item of items) {
      const vr = item?.videoRenderer;
      if (!vr || typeof vr.videoId !== 'string') continue;

      const videoId = vr.videoId;
      const title = extractText(vr.title).trim();
      const author = extractText(vr.ownerText || vr.longBylineText).trim();
      const durationText = extractText(vr.lengthText).trim();
      const durationSeconds = parseDurationText(durationText);
      const rawViews = extractText(vr.viewCountText) || extractText(vr.shortViewCountText);
      const views = parseViewsCount(rawViews);

      const ownerBadges = Array.isArray(vr.ownerBadges) ? vr.ownerBadges : [];
      const hasArtistBadge = ownerBadges.some((b) => {
        const badge = (b as { metadataBadgeRenderer?: { style?: string; tooltip?: string } })
          ?.metadataBadgeRenderer;
        const style = String(badge?.style ?? '');
        const tip = String(badge?.tooltip ?? '');
        return /ARTIST/i.test(style) || /Official Artist/i.test(tip);
      });

      const isOfficialChannel = hasArtistBadge || OFFICIAL_AUTHOR_RE.test(author);
      const isOfficialTitle = OFFICIAL_TITLE_RE.test(title);

      candidates.push({
        videoId,
        title,
        author: author || 'YouTube',
        thumbnail: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
        hqThumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        durationSeconds,
        durationText: durationText || formatDurationSeconds(durationSeconds),
        views,
        viewsText: formatViewsText(views),
        isOfficial: isOfficialChannel || isOfficialTitle,
        isOfficialChannel,
        isOfficialTitle,
      });
    }
  }

  return candidates;
}

async function searchViaYtSearch(query: string): Promise<RawCandidate[]> {
  const ytsMod = await import('yt-search');
  const yts = (ytsMod as { default?: (q: string) => Promise<{ videos?: unknown[] }> }).default ??
    (ytsMod as unknown as (q: string) => Promise<{ videos?: unknown[] }>);
  const res = await Promise.race([
    yts(query),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('ETIMEDOUT: yt-search timeout after 10000ms')), 10000)
    ),
  ]);

  const videos = Array.isArray(res?.videos) ? res.videos : [];
  return videos
    .map((v): RawCandidate | null => {
      const rec = v as {
        videoId?: string;
        title?: string;
        seconds?: number;
        timestamp?: string;
        views?: number;
        author?: { name?: string };
      };
      if (!rec.videoId || !rec.title) return null;
      const author = String(rec.author?.name ?? 'YouTube').trim();
      const title = String(rec.title).trim();
      const durationSeconds = Number(rec.seconds ?? 0);
      const views = Number(rec.views ?? 0);
      const isOfficialChannel = OFFICIAL_AUTHOR_RE.test(author);
      const isOfficialTitle = OFFICIAL_TITLE_RE.test(title);
      return {
        videoId: rec.videoId,
        title,
        author,
        thumbnail: `https://i.ytimg.com/vi/${rec.videoId}/mqdefault.jpg`,
        hqThumbnail: `https://i.ytimg.com/vi/${rec.videoId}/hqdefault.jpg`,
        durationSeconds,
        durationText: rec.timestamp || formatDurationSeconds(durationSeconds),
        views,
        viewsText: formatViewsText(views),
        isOfficial: isOfficialChannel || isOfficialTitle,
        isOfficialChannel,
        isOfficialTitle,
      };
    })
    .filter((x): x is RawCandidate => x !== null);
}

function rankAndFilter(candidates: RawCandidate[], query: string): YouTubeSearchResult[] {
  const wantsKaraoke = /\b(karaoke|instrumental|minus\s*one)\b/i.test(query);
  const wantsLive = /\b(live|concert|fancam|session)\b/i.test(query);
  const wantsNoise = NOISE_TITLE_RE.test(query);

  const deduped = new Map<string, { item: RawCandidate; rawIndex: number }>();
  for (let idx = 0; idx < candidates.length; idx++) {
    const item = candidates[idx];
    if (!item.videoId || !item.title) continue;
    if (item.durationSeconds < 60 || item.durationSeconds > 600) continue;
    if (!deduped.has(item.videoId)) {
      deduped.set(item.videoId, { item, rawIndex: idx });
    }
  }

  const allValid = Array.from(deduped.values());
  let filtered = wantsNoise
    ? allValid
    : allValid.filter(({ item }) => !NOISE_TITLE_RE.test(item.title));

  if (filtered.length < 4 && allValid.length >= 4) {
    filtered = allValid;
  }

  const stopwords = new Set([
    'the',
    'and',
    'for',
    'with',
    'from',
    'official',
    'audio',
    'video',
    'lyrics',
    'karaoke',
    'instrumental',
  ]);
  const queryTerms = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopwords.has(t));
  const longestTerm =
    queryTerms.length > 0
      ? [...queryTerms].sort((a, b) => b.length - a.length)[0]
      : '';
  const finalTerm = queryTerms.length > 0 ? queryTerms[queryTerms.length - 1] : '';

  const fullLenDurations = filtered
    .map(({ item }) => item.durationSeconds)
    .filter((d) => d >= 135 && d <= 420);
  const lyricDurations = filtered
    .filter(
      ({ item }) =>
        item.durationSeconds >= 135 &&
        item.durationSeconds <= 420 &&
        (TOPIC_AUTHOR_RE.test(item.author) ||
          STUDIO_AUDIO_RE.test(item.title) ||
          (LYRIC_VIDEO_RE.test(item.title) && !EASY_LYRICS_RE.test(item.title))) &&
        !LIVE_OR_KARAOKE_TITLE_RE.test(item.title)
    )
    .map(({ item }) => item.durationSeconds);

  const studioBaselineSec =
    lyricDurations.length > 0
      ? Math.min(...lyricDurations)
      : fullLenDurations.length > 0
        ? Math.min(...fullLenDurations)
        : 0;
  const hasFullLength = fullLenDurations.length > 0;

  const scored = filtered.map(({ item, rawIndex }) => {
    const titleLower = item.title.toLowerCase();
    const posBonus = Math.max(0, 40 - rawIndex * 3);
    const titleSongBonus =
      (longestTerm && titleLower.includes(longestTerm)) ||
      (finalTerm && titleLower.includes(finalTerm))
        ? 25
        : 0;

    let score = 10 * Math.log10(Math.max(0, item.views) + 1) + posBonus + titleSongBonus;
    const isEasy = EASY_LYRICS_RE.test(item.title);
    const isTopicOrAudio =
      TOPIC_AUTHOR_RE.test(item.author) ||
      STUDIO_AUDIO_RE.test(item.title) ||
      /\bofficial\s+lyric\s+video\b/i.test(item.title);
    const isCleanLyric = LYRIC_VIDEO_RE.test(item.title) && !isEasy;
    const isMv = OFFICIAL_MV_RE.test(item.title);

    if (isTopicOrAudio) {
      score += 90;
    } else if (isCleanLyric) {
      score += 75;
    } else if (isEasy) {
      score += 38;
    } else if (isMv) {
      score += 10;
    }

    if (
      studioBaselineSec > 0 &&
      item.durationSeconds > studioBaselineSec + 8 &&
      !wantsLive
    ) {
      // Long MV intros or cinematic cuts shift lyrics out of sync -> push below studio-timed tracks
      score -= 60;
    }

    if (hasFullLength && item.durationSeconds < 120) {
      // TV-size / short clips should not beat full studio songs
      score -= 65;
    }

    if (
      !wantsKaraoke &&
      !wantsLive &&
      (LIVE_OR_KARAOKE_TITLE_RE.test(item.title) || LIVE_OR_KARAOKE_TITLE_RE.test(item.author))
    ) {
      score -= 65;
    }
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, 10).map(({ item }) => ({
    videoId: item.videoId,
    title: item.title,
    author: item.author,
    thumbnail: item.thumbnail,
    hqThumbnail: item.hqThumbnail,
    durationSeconds: item.durationSeconds,
    durationText: item.durationText,
    views: item.views,
    viewsText: item.viewsText,
    isOfficial: item.isOfficial,
  }));
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get('q') ?? '').trim();

  if (!query) {
    return NextResponse.json(
      { error: 'Kata kunci pencarian YouTube tidak boleh kosong.' },
      { status: 400 }
    );
  }

  let primaryError: string | null = null;
  let candidates: RawCandidate[] = [];

  try {
    candidates = await searchViaInnerTube(query);
  } catch (err) {
    primaryError = err instanceof Error ? err.message : String(err);
    console.error('[api/youtube/search] InnerTube failed:', primaryError);
  }

  if (candidates.length === 0) {
    try {
      candidates = await searchViaYtSearch(query);
    } catch (err) {
      const backupErr = err instanceof Error ? err.message : String(err);
      console.error('[api/youtube/search] yt-search backup failed:', backupErr);
      const isTimeout =
        backupErr.includes('ETIMEDOUT') || (primaryError ?? '').includes('ETIMEDOUT');
      return NextResponse.json(
        {
          error: isTimeout
            ? 'Permintaan ke YouTube habis waktu (10 detik). Coba lagi sebentar.'
            : `Gagal mencari video YouTube (${primaryError ?? backupErr}).`,
        },
        { status: isTimeout ? 504 : 502 }
      );
    }
  }

  const results = rankAndFilter(candidates, query);

  return NextResponse.json(
    { results },
    {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    }
  );
}
