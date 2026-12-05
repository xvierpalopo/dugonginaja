import { NextResponse } from 'next/server';
import { postJsonIpv4 } from '@/lib/server/http-ipv4';
import type { YouTubeSearchResult } from '@/lib/types';

interface RawCandidate extends YouTubeSearchResult {
  description: string;
  hasArtistBadge: boolean;
  hasVerifiedBadge: boolean;
  isOfficialChannel: boolean;
  isOfficialTitle: boolean;
}

const NOISE_TITLE_RE =
  /\b(podcast|tutorial|guitar\s+lesson|piano\s+lesson|interview|explained|review|breakdown|unboxing|vlog|1\s*hour|full\s*album)\b/i;

// Section 2A: Severe negative penalties (-250 pts) for modified & junk tracks
const MODIFIED_PENALTY_RE =
  /\b(tiktok|tik\s*tok|speed\s*up|sped\s*up|slowed|reverb|nightcore|daycore|bass\s*boosted|remix|mashup|edit|slowed\s*\+\s*reverb|pitch\s*shifted)\b/i;
const JUNK_PENALTY_RE =
  /\b(vietsub|terjemahan|sub\s*indo|karaoke|instrumental|backing\s*track|minus\s*one|reaction|parody)\b/i;
const DESC_MODIFIED_RE =
  /\b(speed\s*up|sped\s*up|slowed\s*\+?\s*reverb|nightcore|daycore|bass\s*boosted|pitch\s*shifted|tiktok\s*(?:version|edit|remix|audio|sound|trend)|vietsub|terjemahan|sub\s*indo|minus\s*one|parody)\b/i;
const ALT_VERSION_RE =
  /\b(acoustic|live|concert|fancam|session|cover|unplugged|piano\s*version|guitar\s*version)\b/i;

// Section 2B: Studio & official boosts
const TOPIC_AUTHOR_RE = /\s-\sTopic$/i;
const VEVO_AUTHOR_RE = /vevo$/i;
// Embed-friendliness weights: Topic / audio / lyric uploads embed reliably, VEVO and MVs often do not.
const VEVO_PENALTY = 160;
const TOPIC_BONUS = 140;
const AUDIO_OR_LYRIC_BONUS = 100; // Topic / official (non-VEVO) artist channel
const FAN_AUDIO_OR_LYRIC_BONUS = 45; // fan or generic upload
const UNVERIFIED_ARTIST_NAME_BONUS = 50;

const MV_PENALTY = 15;
const VEVO_OR_OFFICIAL_RE = /(VEVO$|\bOfficial\b)/i;
const LYRIC_OR_FAN_CHANNEL_RE = /\b(lyrics?|karaoke|nightcore|slowed|music\s*hub|vibes?)\b/i;
const OFFICIAL_AUDIO_RE =
  /\b(official\s*audio|provided\s+to\s+youtube|auto-generated\s+by\s+youtube)\b/i;
const GENERIC_AUDIO_RE = /\baudio\b/i;
const CLEAN_LYRIC_VIDEO_RE =
  /\b((official\s*)?lyrics?(\s*video)?|color\s*coded|lirik|letra)\b/i;
const OFFICIAL_MV_RE =
  /\b(official\s*(music\s*)?video|m\/v|\bmv\b)\b/i;
const OFFICIAL_TITLE_RE =
  /\b(official\s*music\s*video|official\s*audio|official\s*video|official\s*lyric\s*video|m\/v|mv)\b/i;
const QUERY_ALREADY_QUALIFIED_RE =
  /\b(official|audio|video|lyrics?|lyric|mv|m\/v|live|karaoke|instrumental|remix|slowed|sped\s*up|nightcore)\b/i;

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
  if (views >= 1_000_000_000) {
    return `${(views / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B views`;
  }
  if (views >= 1_000_000) {
    return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, '')}M views`;
  }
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

function extractDescriptionFromRenderer(vr: Record<string, unknown>): string {
  const parts: string[] = [];
  const snippet = extractText(vr.descriptionSnippet);
  if (snippet) parts.push(snippet);

  const detailed = Array.isArray(vr.detailedMetadataSnippets)
    ? vr.detailedMetadataSnippets
    : [];
  for (const entry of detailed) {
    const rec = entry as { snippetText?: unknown };
    const text = extractText(rec?.snippetText);
    if (text) parts.push(text);
  }
  return parts.join(' ').trim();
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
    { timeoutMs: 10000 }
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
      const description = extractDescriptionFromRenderer(vr);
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
        return /VERIFIED_ARTIST/i.test(style) || /Official Artist/i.test(tip);
      });
      const hasVerifiedBadge = ownerBadges.some((b) => {
        const badge = (b as { metadataBadgeRenderer?: { style?: string; tooltip?: string } })
          ?.metadataBadgeRenderer;
        const style = String(badge?.style ?? '');
        const tip = String(badge?.tooltip ?? '');
        return /VERIFIED/i.test(style) || /Verified/i.test(tip);
      });

      const isOfficialChannel =
        hasArtistBadge ||
        TOPIC_AUTHOR_RE.test(author) ||
        (VEVO_OR_OFFICIAL_RE.test(author) && !LYRIC_OR_FAN_CHANNEL_RE.test(author));
      const isOfficialTitle = OFFICIAL_TITLE_RE.test(title);

      candidates.push({
        videoId,
        title,
        author: author || 'YouTube',
        description,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
        hqThumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        durationSeconds,
        durationText: durationText || formatDurationSeconds(durationSeconds),
        views,
        viewsText: formatViewsText(views),
        isOfficial: isOfficialChannel || isOfficialTitle,
        hasArtistBadge,
        hasVerifiedBadge,
        isOfficialChannel,
        isOfficialTitle,
      });
    }
  }

  return candidates;
}

async function searchViaYtSearch(query: string): Promise<RawCandidate[]> {
  const ytsMod = await import('yt-search');
  const yts =
    (ytsMod as { default?: (q: string) => Promise<{ videos?: unknown[] }> }).default ??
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
        description?: string;
        seconds?: number;
        timestamp?: string;
        views?: number;
        author?: { name?: string };
      };
      if (!rec.videoId || !rec.title) return null;
      const author = String(rec.author?.name ?? 'YouTube').trim();
      const title = String(rec.title).trim();
      const description = String(rec.description ?? '').trim();
      const durationSeconds = Number(rec.seconds ?? 0);
      const views = Number(rec.views ?? 0);
      const isOfficialChannel =
        TOPIC_AUTHOR_RE.test(author) ||
        (VEVO_OR_OFFICIAL_RE.test(author) && !LYRIC_OR_FAN_CHANNEL_RE.test(author));
      const isOfficialTitle = OFFICIAL_TITLE_RE.test(title);
      return {
        videoId: rec.videoId,
        title,
        author,
        description,
        thumbnail: `https://i.ytimg.com/vi/${rec.videoId}/mqdefault.jpg`,
        hqThumbnail: `https://i.ytimg.com/vi/${rec.videoId}/hqdefault.jpg`,
        durationSeconds,
        durationText: rec.timestamp || formatDurationSeconds(durationSeconds),
        views,
        viewsText: formatViewsText(views),
        isOfficial: isOfficialChannel || isOfficialTitle,
        hasArtistBadge: false,
        hasVerifiedBadge: false,
        isOfficialChannel,
        isOfficialTitle,
      };
    })
    .filter((x): x is RawCandidate => x !== null);
}

function medianNumber(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function hasDisallowedModification(
  item: Pick<RawCandidate, 'title' | 'author' | 'description'>,
  userQuery: string
): boolean {
  const titleAndAuthor = `${item.title} ${item.author}`;
  const modMatch = titleAndAuthor.match(MODIFIED_PENALTY_RE);
  if (modMatch && !new RegExp(`\\b${modMatch[1].replace(/\s+/g, '\\s*')}\\b`, 'i').test(userQuery)) {
    return true;
  }
  const junkMatch = titleAndAuthor.match(JUNK_PENALTY_RE);
  if (junkMatch && !new RegExp(`\\b${junkMatch[1].replace(/\s+/g, '\\s*')}\\b`, 'i').test(userQuery)) {
    return true;
  }
  const descMatch = item.description.match(DESC_MODIFIED_RE);
  if (descMatch && !new RegExp(`\\b${descMatch[1].replace(/\s+/g, '\\s*')}\\b`, 'i').test(userQuery)) {
    return true;
  }
  return false;
}

function rankAndFilter(
  candidates: RawCandidate[],
  query: string,
  expectedDurationSec = 0
): YouTubeSearchResult[] {
  const wantsNoise = NOISE_TITLE_RE.test(query);

  const deduped = new Map<string, { item: RawCandidate; rawIndex: number }>();
  for (let idx = 0; idx < candidates.length; idx++) {
    const item = candidates[idx];
    if (!item.videoId || !item.title) continue;
    if (item.durationSeconds < 60 || item.durationSeconds > 600) continue;

    const existing = deduped.get(item.videoId);
    if (!existing) {
      deduped.set(item.videoId, { item, rawIndex: idx });
    } else {
      existing.item.hasArtistBadge = existing.item.hasArtistBadge || item.hasArtistBadge;
      existing.item.hasVerifiedBadge = existing.item.hasVerifiedBadge || item.hasVerifiedBadge;
      existing.item.isOfficialChannel = existing.item.isOfficialChannel || item.isOfficialChannel;
      existing.item.isOfficial = existing.item.isOfficial || item.isOfficial;
      if (!existing.item.description && item.description) {
        existing.item.description = item.description;
      }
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
    'lyric',
    'karaoke',
    'instrumental',
  ]);
  const queryTerms = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stopwords.has(t));

  // Estimate studio baseline length when caller doesn't pass explicit duration
  const cleanAudioDurations = filtered
    .filter(({ item }) => {
      if (hasDisallowedModification(item, query)) return false;
      if (ALT_VERSION_RE.test(item.title) && !ALT_VERSION_RE.test(query)) return false;
      if (item.durationSeconds < 110 || item.durationSeconds > 450) return false;
      return (
        TOPIC_AUTHOR_RE.test(item.author) ||
        OFFICIAL_AUDIO_RE.test(item.title) ||
        GENERIC_AUDIO_RE.test(item.title) ||
        (item.isOfficialChannel && !OFFICIAL_MV_RE.test(item.title))
      );
    })
    .map(({ item }) => item.durationSeconds);

  const cleanGeneralDurations = filtered
    .filter(({ item }) => {
      return (
        !hasDisallowedModification(item, query) &&
        !(ALT_VERSION_RE.test(item.title) && !ALT_VERSION_RE.test(query)) &&
        item.durationSeconds >= 110 &&
        item.durationSeconds <= 450
      );
    })
    .map(({ item }) => item.durationSeconds);

  const targetLengthSec =
    expectedDurationSec > 0
      ? expectedDurationSec
      : cleanAudioDurations.length > 0
        ? medianNumber(cleanAudioDurations)
        : medianNumber(cleanGeneralDurations);

  const hasFullLength = cleanGeneralDurations.length > 0;
  const wantsAltVersion = ALT_VERSION_RE.test(query);

  const scored = filtered.map(({ item, rawIndex }) => {
    const titleLower = item.title.toLowerCase();
    const authorLower = item.author.toLowerCase();

    const matchedTermsCount = queryTerms.filter(
      (term) => titleLower.includes(term) || authorLower.includes(term)
    ).length;
    const termCoverageRatio =
      queryTerms.length > 0 ? matchedTermsCount / queryTerms.length : 1;

    const queryRelevanceBonus = Math.round(termCoverageRatio * 35);
    const posBonus = Math.max(0, 20 - rawIndex);
    // Bounded log-view tiebreaker so high-view TikTok edits can never outscore studio audio
    const viewBonus = Math.min(28, 3 * Math.log10(Math.max(0, item.views) + 1));

    let score = queryRelevanceBonus + posBonus + viewBonus;

    // Section 2A: Heavy -250 penalty for modified or junk variations
    const isPenalized = hasDisallowedModification(item, query);
    if (isPenalized) {
      score -= 250;
    }

    // Demote alternate acoustic/live/cover versions unless explicitly searched
    if (!wantsAltVersion && ALT_VERSION_RE.test(item.title)) {
      score -= 80;
    }

    // Section 2B: Studio & authentic track boosts.
    // VEVO is scored separately: its uploads are the most common source of embed-blocked
    // errors (YouTube player codes 101/150), so it is penalised instead of boosted.
    const isTopicChannel = TOPIC_AUTHOR_RE.test(item.author);
    const isVevoChannel = VEVO_AUTHOR_RE.test(item.author);
    // Verified = artist badge or an "Official" channel name. A channel that merely contains the
    // artist's name (e.g. "Playlist Bts") is only a weak hint and never counts as official.
    const isVerifiedArtistChannel =
      !isVevoChannel &&
      (item.hasArtistBadge ||
        (VEVO_OR_OFFICIAL_RE.test(item.author) && !LYRIC_OR_FAN_CHANNEL_RE.test(item.author)));
    const isNamedLikeArtist =
      !isVevoChannel &&
      !isVerifiedArtistChannel &&
      matchedTermsCount > 0 &&
      queryTerms.some(
        (term) =>
          term.length >= 3 &&
          authorLower.includes(term) &&
          !LYRIC_OR_FAN_CHANNEL_RE.test(item.author) &&
          item.views >= 20_000
      );

    if (isVevoChannel) {
      score -= VEVO_PENALTY;
    } else if (isVerifiedArtistChannel && !isPenalized) {
      score += 120;
    } else if (isNamedLikeArtist && !isPenalized) {
      score += UNVERIFIED_ARTIST_NAME_BONUS;
    } else if (item.hasVerifiedBadge && !isPenalized) {
      score += 15;
    }

    // Embed-friendly boosts only count when the result really is the searched song
    // (otherwise "Artist - Other Song (Audio)" would beat the right video).
    const matchesQuery = termCoverageRatio > 0.5;
    if (isTopicChannel && !isPenalized && matchesQuery) {
      score += TOPIC_BONUS;
    }

    // Topic uploads are auto-generated studio audio even when the title has no "audio" keyword.
    const isOfficialAudio =
      isTopicChannel || OFFICIAL_AUDIO_RE.test(item.title) || GENERIC_AUDIO_RE.test(item.title);
    const isCleanLyricVideo =
      CLEAN_LYRIC_VIDEO_RE.test(item.title) && !isPenalized && !/reaction|parody/i.test(item.title);
    const isMv = OFFICIAL_MV_RE.test(item.title);

    if (!isPenalized && matchesQuery && (isOfficialAudio || isCleanLyricVideo)) {
      score +=
        isTopicChannel || isVerifiedArtistChannel
          ? AUDIO_OR_LYRIC_BONUS
          : FAN_AUDIO_OR_LYRIC_BONUS;
    } else if (!isPenalized && isMv) {
      score -= MV_PENALTY;
    }

    if (
      targetLengthSec > 0 &&
      !isPenalized &&
      Math.abs(item.durationSeconds - targetLengthSec) <= 4
    ) {
      score += 60;
    }

    if (hasFullLength && item.durationSeconds < 110) {
      score -= 80;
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

function shouldEnhanceWithStudioQuery(rawQuery: string): boolean {
  if (/https?:\/\//i.test(rawQuery)) return false;
  if (QUERY_ALREADY_QUALIFIED_RE.test(rawQuery)) return false;
  const words = rawQuery.trim().split(/\s+/).filter(Boolean);
  return words.length > 0 && words.length <= 5 && rawQuery.trim().length <= 36;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get('q') ?? '').trim();
  const durationParam = Number(searchParams.get('duration') ?? 0);
  const expectedDurationSec =
    Number.isFinite(durationParam) && durationParam > 0 ? durationParam : 0;

  if (!query) {
    return NextResponse.json(
      { error: 'Kata kunci pencarian YouTube tidak boleh kosong.' },
      { status: 400 }
    );
  }

  const queries = shouldEnhanceWithStudioQuery(query)
    ? [query, `${query} official audio`]
    : [query];

  let primaryError: string | null = null;
  let candidates: RawCandidate[] = [];

  try {
    const settled = await Promise.allSettled(queries.map((q) => searchViaInnerTube(q)));
    for (const entry of settled) {
      if (entry.status === 'fulfilled') {
        candidates.push(...entry.value);
      } else if (!primaryError) {
        primaryError =
          entry.reason instanceof Error ? entry.reason.message : String(entry.reason);
      }
    }
  } catch (err) {
    primaryError = err instanceof Error ? err.message : String(err);
  }

  if (candidates.length === 0) {
    if (primaryError) {
      console.error('[api/youtube/search] InnerTube failed:', primaryError);
    }
    try {
      const settledBackup = await Promise.allSettled(queries.map((q) => searchViaYtSearch(q)));
      for (const entry of settledBackup) {
        if (entry.status === 'fulfilled') {
          candidates.push(...entry.value);
        }
      }
      if (candidates.length === 0) {
        const firstErr = settledBackup.find((s) => s.status === 'rejected');
        const backupMsg =
          firstErr && firstErr.status === 'rejected'
            ? firstErr.reason instanceof Error
              ? firstErr.reason.message
              : String(firstErr.reason)
            : primaryError ?? 'Hasil kosong';
        const isTimeout = backupMsg.includes('ETIMEDOUT');
        return NextResponse.json(
          {
            error: isTimeout
              ? 'Permintaan ke YouTube habis waktu (10 detik). Coba lagi sebentar.'
              : `Gagal mencari video YouTube (${backupMsg}).`,
          },
          { status: isTimeout ? 504 : 502 }
        );
      }
    } catch (err) {
      const backupErr = err instanceof Error ? err.message : String(err);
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

  const results = rankAndFilter(candidates, query, expectedDurationSec);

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
