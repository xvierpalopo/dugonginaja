import {
  normalizeComparableText,
  sanitizeArtistPrimary,
  sanitizeMusicTitle,
} from '../lyrics/sanitize-title';
import type {
  SourceLanguageSelection,
  SpotifyArtistItem,
  SpotifyTrackItem,
} from '../types';
import {
  CURATED_CATALOG,
  type CuratedTrackSeed,
  type RecommendedLangBucket,
} from './catalog';

export type RecommendationSource =
  | 'spotify-top-short'
  | 'spotify-top-medium'
  | 'spotify-recent'
  | 'spotify-saved'
  | 'spotify-artist-explore'
  | 'curated'
  | 'local-history';

export interface RecommendedTrack {
  id: string;
  title: string;
  artist: string;
  album?: string | null;
  durationSeconds: number;
  artworkUrl: string | null;
  youtubeVideoId?: string | null;
  spotifyUri?: string | null;
  lang: SourceLanguageSelection;
  langBucket: RecommendedLangBucket;
  reason: string;
  score: number;
  source: RecommendationSource;
}

export interface RecommendationShelf {
  id: string;
  title: string;
  subtitle: string;
  tracks: RecommendedTrack[];
}

export interface RecommendationResult {
  mode: 'spotify' | 'guest';
  dateSeed: string;
  shelves: RecommendationShelf[];
  degraded: boolean;
}

export interface LocalHistorySignal {
  title: string;
  mode: string;
  youtubeUrl?: string;
  sourceLang?: SourceLanguageSelection;
  updatedAt: number;
}

export interface SpotifyRecommendationSignals {
  topShort: SpotifyTrackItem[];
  topMedium: SpotifyTrackItem[];
  recentlyPlayed: SpotifyTrackItem[];
  savedTracks: SpotifyTrackItem[];
  topArtists: SpotifyArtistItem[];
  artistExploreTracks: SpotifyTrackItem[];
  partialFailure?: boolean;
}

export interface BuildRecommendationsInput {
  isSpotifyConnected: boolean;
  spotifyData?: SpotifyRecommendationSignals | null;
  localHistory?: LocalHistorySignal[];
  curatedCatalog?: readonly CuratedTrackSeed[];
  now?: Date;
  maxPerShelf?: number;
  maxPerArtist?: number;
}

const DEFAULT_MAX_PER_SHELF = 6;
const DEFAULT_MAX_PER_ARTIST = 2;

const HANGUL_RE = /[\u3130-\u318F\uAC00-\uD7AF]/;
const KANA_OR_KANJI_RE = /[\u3040-\u30FF\u4E00-\u9FFF]/;
const THAI_RE = /[\u0E00-\u0E7F]/;
const YT_ID_EXTRACT_RE = /(?:v=|youtu\.be\/|\/embed\/)([A-Za-z0-9_-]{11})/;

const JA_ARTISTS_RE =
  /\b(?:yoasobi|ado|kenshi yonezu|fujii kaze|radwimps|lisa|aimer|official hige|king gnu|eve|yorushika|vaundy|zutomayo|aimyon|hikaru utada|milet|tatsuya kitani|creepynuts|creepy nuts|mrs\.?\s*green apple|back number|kenshi)\b/i;
const KO_ARTISTS_RE =
  /\b(?:bts|blackpink|ros[eé]|jennie|lisa|jisoo|jungkook|jimin|suga|newjeans|iu|twice|seventeen|stray kids|aespa|ive|le sserafim|hearts2hearts|nct|exo|txt|enhypen|itzy|red velvet|bigbang|day6|babymonster|illit|kiss of life|taeyeon|g-idle|\(g\)i-dle|tws|riize|ateez)\b/i;
const ID_ARTISTS_RE =
  /\b(?:tulus|mahalini|sheila on 7|hindia|sal priadi|nadin amizah|pamungkas|juicy luicy|bernadya|rizky febian|dewa 19|noah|lyodra|tiara andini|ziva magnolya|raisa|afgan|yura yunita|feast|reality club|fiersa besari|kunto aji|payung teduh|fourtwnty|padi|slank|maliq|ran|isayana|isyana|rossa|judika|budi doremi|nyoman paul|nadhif basalamah|idgitaf|febi putri|ghea indrawari|fabio asher|anggi marito|keisya levronka|virgoun|andra)\b/i;
const TL_ARTISTS_RE =
  /\b(?:lola amour|tj monterde|ben&ben|bini|sb19|moira dela torre|zack tabudlo|arthur nery|cup of joe|maki|juan karlos|eraserheads|parokya ni edgar)\b/i;
const ES_ARTISTS_RE =
  /\b(?:luis fonsi|bad bunny|j balvin|shakira|rosalia|rosalía|karol g|rauw alejandro|maluma|daddy yankee|peso pluma|feid|ozuna|enrique iglesias)\b/i;

const LANG_LABEL_MAP: Record<RecommendedLangBucket, string> = {
  ja: 'Jepang',
  ko: 'Korea',
  en: 'Inggris',
  id: 'Indonesia',
  th: 'Thailand',
  tl: 'Tagalog',
  es: 'Spanyol',
};

function bucketToSourceLang(bucket: RecommendedLangBucket): SourceLanguageSelection {
  switch (bucket) {
    case 'ja':
      return 'ja';
    case 'ko':
      return 'ko';
    case 'id':
      return 'id';
    case 'th':
      return 'th';
    case 'tl':
      return 'tl';
    case 'es':
      return 'es';
    default:
      return 'en-us';
  }
}

export function formatDateSeed(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic daily shuffle so Guest shelves stay identical per day and refresh tomorrow. */
export function seededShuffle<T>(items: readonly T[], seedKey: string): T[] {
  const arr = [...items];
  const rand = mulberry32(hashString(seedKey));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function normalizeTrackArtistKey(artist: string): string {
  const primary = sanitizeArtistPrimary(artist);
  return normalizeComparableText(primary) || normalizeComparableText(artist) || 'unknown';
}

export function normalizeTrackIdentity(artist: string, title: string): string {
  const a = normalizeTrackArtistKey(artist);
  const t = normalizeComparableText(sanitizeMusicTitle(title)) || normalizeComparableText(title);
  return `${a}::${t}`;
}

export function inferTrackLangBucket(
  title: string,
  artist: string,
  hint?: SourceLanguageSelection
): RecommendedLangBucket {
  if (hint && hint !== 'auto') {
    if (hint === 'ja') return 'ja';
    if (hint === 'ko') return 'ko';
    if (hint === 'id') return 'id';
    if (hint === 'th') return 'th';
    if (hint === 'tl') return 'tl';
    if (hint === 'es') return 'es';
    if (hint.startsWith('en')) return 'en';
  }

  const combined = `${artist} ${title}`;
  if (HANGUL_RE.test(combined)) return 'ko';
  if (KANA_OR_KANJI_RE.test(combined)) return 'ja';
  if (THAI_RE.test(combined)) return 'th';
  if (JA_ARTISTS_RE.test(combined)) return 'ja';
  if (KO_ARTISTS_RE.test(combined)) return 'ko';
  if (ID_ARTISTS_RE.test(combined)) return 'id';
  if (TL_ARTISTS_RE.test(combined)) return 'tl';
  if (ES_ARTISTS_RE.test(combined)) return 'es';
  return 'en';
}

function extractYtIdFromHistory(youtubeUrl?: string): string | null {
  if (!youtubeUrl) return null;
  const match = YT_ID_EXTRACT_RE.exec(youtubeUrl);
  return match ? match[1] : null;
}

function splitHistoryArtistTitle(rawTitle: string): { title: string; artist: string } {
  const trimmed = rawTitle.trim();
  const dashIdx = trimmed.indexOf(' - ');
  if (dashIdx > 0) {
    return {
      title: trimmed.slice(0, dashIdx).trim(),
      artist: trimmed.slice(dashIdx + 3).trim() || 'Riwayat Lokal',
    };
  }
  return { title: trimmed, artist: 'Riwayat Lokal' };
}

interface HistoryIndex {
  byMetaKey: Map<string, number>;
  byTitleKey: Map<string, number>;
  byVideoId: Map<string, number>;
}

function buildHistoryIndex(history: LocalHistorySignal[]): HistoryIndex {
  const byMetaKey = new Map<string, number>();
  const byTitleKey = new Map<string, number>();
  const byVideoId = new Map<string, number>();

  for (const item of history) {
    if (item.mode !== 'karaoke' || !item.title?.trim()) continue;
    const ts = Number.isFinite(item.updatedAt) ? item.updatedAt : 0;
    const vid = extractYtIdFromHistory(item.youtubeUrl);
    if (vid) {
      const prev = byVideoId.get(vid) ?? 0;
      if (ts > prev) byVideoId.set(vid, ts);
    }

    const parsed = splitHistoryArtistTitle(item.title);
    const metaKey = normalizeTrackIdentity(parsed.artist, parsed.title);
    const prevMeta = byMetaKey.get(metaKey) ?? 0;
    if (ts > prevMeta) byMetaKey.set(metaKey, ts);

    const swappedKey = normalizeTrackIdentity(parsed.title, parsed.artist);
    const prevSwapped = byMetaKey.get(swappedKey) ?? 0;
    if (ts > prevSwapped) byMetaKey.set(swappedKey, ts);

    const normTitle = normalizeComparableText(sanitizeMusicTitle(parsed.title));
    if (normTitle.length >= 3) {
      const prevT = byTitleKey.get(normTitle) ?? 0;
      if (ts > prevT) byTitleKey.set(normTitle, ts);
    }
  }

  return { byMetaKey, byTitleKey, byVideoId };
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function computeAntiRepeatPenalty(
  artist: string,
  title: string,
  videoId: string | null | undefined,
  index: HistoryIndex,
  nowMs: number
): number {
  let latestTs = 0;
  if (videoId) {
    latestTs = Math.max(latestTs, index.byVideoId.get(videoId) ?? 0);
  }
  const metaKey = normalizeTrackIdentity(artist, title);
  latestTs = Math.max(latestTs, index.byMetaKey.get(metaKey) ?? 0);
  const normTitle = normalizeComparableText(sanitizeMusicTitle(title));
  if (normTitle.length >= 3 && latestTs === 0) {
    // Only fall back to bare-title match when artist wasn't cleanly matched.
    latestTs = Math.max(latestTs, index.byTitleKey.get(normTitle) ?? 0);
  }

  if (latestTs <= 0) return 0;
  const ageMs = Math.max(0, nowMs - latestTs);
  if (ageMs <= ONE_DAY_MS) return 32;
  if (ageMs <= 3 * ONE_DAY_MS) return 20;
  if (ageMs <= 7 * ONE_DAY_MS) return 10;
  return 0;
}

function multilingualSingabilityBoost(bucket: RecommendedLangBucket): number {
  if (bucket === 'ja' || bucket === 'ko' || bucket === 'th' || bucket === 'tl' || bucket === 'es') {
    return 10;
  }
  return 4;
}

function curatedToTrack(
  seed: CuratedTrackSeed,
  reason: string,
  score: number
): RecommendedTrack {
  return {
    id: `curated:${seed.id}`,
    title: seed.title,
    artist: seed.artist,
    durationSeconds: seed.durationSec,
    artworkUrl: `https://i.ytimg.com/vi/${seed.thumbnailVideoId}/hqdefault.jpg`,
    youtubeVideoId: seed.videoId,
    spotifyUri: null,
    lang: seed.lang,
    langBucket: seed.langBucket,
    reason,
    score,
    source: 'curated',
  };
}

function spotifyToTrack(
  track: SpotifyTrackItem,
  source: RecommendationSource,
  reason: string,
  score: number
): RecommendedTrack {
  const bucket = inferTrackLangBucket(track.title, track.artist);
  return {
    id: `sp:${track.id}`,
    title: track.title,
    artist: track.artist,
    album: track.album,
    durationSeconds: track.durationSeconds,
    artworkUrl: track.artworkUrl,
    youtubeVideoId: null,
    spotifyUri: track.uri,
    lang: bucketToSourceLang(bucket),
    langBucket: bucket,
    reason,
    score,
    source,
  };
}

/**
 * Deduplicates by Spotify ID/URI AND normalized artist+title, keeping the highest-scored
 * entry (merging artwork/videoId/spotifyUri if the winner is missing one).
 */
export function deduplicateTracks(tracks: RecommendedTrack[]): RecommendedTrack[] {
  const byId = new Map<string, RecommendedTrack>();
  const byMeta = new Map<string, RecommendedTrack>();
  const ordered: RecommendedTrack[] = [];

  for (const item of tracks) {
    const idKey = item.spotifyUri || item.youtubeVideoId || item.id;
    const metaKey = normalizeTrackIdentity(item.artist, item.title);
    const existing = byId.get(idKey) ?? byMeta.get(metaKey);

    if (!existing) {
      const copy = { ...item };
      byId.set(idKey, copy);
      byMeta.set(metaKey, copy);
      ordered.push(copy);
      continue;
    }

    if (item.score > existing.score) {
      existing.title = item.title;
      existing.artist = item.artist;
      existing.reason = item.reason;
      existing.score = item.score;
      existing.source = item.source;
      existing.lang = item.lang;
      existing.langBucket = item.langBucket;
    }
    if (!existing.artworkUrl && item.artworkUrl) existing.artworkUrl = item.artworkUrl;
    if (!existing.spotifyUri && item.spotifyUri) existing.spotifyUri = item.spotifyUri;
    if (!existing.youtubeVideoId && item.youtubeVideoId) existing.youtubeVideoId = item.youtubeVideoId;
    if (!existing.durationSeconds && item.durationSeconds) existing.durationSeconds = item.durationSeconds;
    byId.set(idKey, existing);
    byMeta.set(metaKey, existing);
  }

  return ordered;
}

/**
 * Selects up to `limit` tracks honoring strict per-artist cap (`maxPerArtist`) and
 * avoiding tracks already placed in earlier shelves when requested.
 */
function pickWithDiversity(
  candidates: RecommendedTrack[],
  limit: number,
  maxPerArtist: number,
  avoidMetaKeys: Set<string>,
  avoidIds: Set<string>
): RecommendedTrack[] {
  const artistCounts = new Map<string, number>();
  const picked: RecommendedTrack[] = [];
  const localMeta = new Set<string>();
  const localIds = new Set<string>();

  const tryPass = (skipAvoid: boolean) => {
    for (const item of candidates) {
      if (picked.length >= limit) break;
      const metaKey = normalizeTrackIdentity(item.artist, item.title);
      const idKey = item.spotifyUri || item.youtubeVideoId || item.id;
      if (localMeta.has(metaKey) || localIds.has(idKey)) continue;
      if (skipAvoid && (avoidMetaKeys.has(metaKey) || avoidIds.has(idKey))) continue;

      const artistKey = normalizeTrackArtistKey(item.artist);
      const count = artistCounts.get(artistKey) ?? 0;
      if (count >= maxPerArtist) continue;

      artistCounts.set(artistKey, count + 1);
      localMeta.add(metaKey);
      localIds.add(idKey);
      picked.push(item);
    }
  };

  tryPass(true);
  if (picked.length < limit) {
    // Allow cross-shelf reuse only if unique candidates ran out, still honoring artist cap.
    tryPass(false);
  }

  for (const item of picked) {
    avoidMetaKeys.add(normalizeTrackIdentity(item.artist, item.title));
    avoidIds.add(item.spotifyUri || item.youtubeVideoId || item.id);
  }

  return picked;
}

function buildGuestShelves(
  catalog: readonly CuratedTrackSeed[],
  history: LocalHistorySignal[],
  dateSeed: string,
  nowMs: number,
  maxPerShelf: number,
  maxPerArtist: number
): RecommendationShelf[] {
  const historyIndex = buildHistoryIndex(history);
  const usedMeta = new Set<string>();
  const usedIds = new Set<string>();

  // Map recent local karaoke history (when YouTube video ID is known) into optional cards.
  const localTracks: RecommendedTrack[] = [];
  for (const h of history) {
    if (h.mode !== 'karaoke') continue;
    const vid = extractYtIdFromHistory(h.youtubeUrl);
    if (!vid) continue;
    const parsed = splitHistoryArtistTitle(h.title);
    const bucket = inferTrackLangBucket(parsed.title, parsed.artist, h.sourceLang);
    localTracks.push({
      id: `hist:${vid}`,
      title: parsed.title,
      artist: parsed.artist,
      durationSeconds: 0,
      artworkUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      youtubeVideoId: vid,
      spotifyUri: null,
      lang: h.sourceLang && h.sourceLang !== 'auto' ? h.sourceLang : bucketToSourceLang(bucket),
      langBucket: bucket,
      reason: 'Pernah kamu nyanyiin',
      score: 44 - computeAntiRepeatPenalty(parsed.artist, parsed.title, vid, historyIndex, nowMs),
      source: 'local-history',
    });
  }

  const dailyAll = seededShuffle(catalog, `${dateSeed}::guest::pilihan`);
  const pilihanPool = deduplicateTracks([
    ...localTracks,
    ...dailyAll.map((seed, idx) => {
      const penalty = computeAntiRepeatPenalty(
        seed.artist,
        seed.title,
        seed.videoId,
        historyIndex,
        nowMs
      );
      const boost = multilingualSingabilityBoost(seed.langBucket);
      return curatedToTrack(
        seed,
        'Pilihan hari ini',
        50 - idx * 0.8 + boost - penalty
      );
    }),
  ]).sort((a, b) => b.score - a.score);

  const pilihanTracks = pickWithDiversity(
    pilihanPool,
    maxPerShelf,
    maxPerArtist,
    usedMeta,
    usedIds
  );

  const jpKrSeeds = seededShuffle(
    catalog.filter((c) => c.langBucket === 'ja' || c.langBucket === 'ko'),
    `${dateSeed}::guest::jpkr`
  );
  const jpKrPool = deduplicateTracks(
    jpKrSeeds.map((seed, idx) => ({
      ...curatedToTrack(
        seed,
        seed.langBucket === 'ja' ? 'Latihan Jepang' : 'Latihan Korea',
        50 - idx - computeAntiRepeatPenalty(seed.artist, seed.title, seed.videoId, historyIndex, nowMs) * 0.4
      ),
    }))
  ).sort((a, b) => b.score - a.score);

  const jpKrTracks = pickWithDiversity(
    jpKrPool,
    maxPerShelf,
    maxPerArtist,
    usedMeta,
    usedIds
  );

  const baratIndoSeeds = seededShuffle(
    catalog.filter((c) => c.langBucket === 'en' || c.langBucket === 'id'),
    `${dateSeed}::guest::baratindo`
  );
  const baratIndoPool = deduplicateTracks(
    baratIndoSeeds.map((seed, idx) => ({
      ...curatedToTrack(
        seed,
        seed.langBucket === 'id' ? 'Sing-along Indo' : 'Latihan Inggris',
        50 - idx - computeAntiRepeatPenalty(seed.artist, seed.title, seed.videoId, historyIndex, nowMs) * 0.4
      ),
    }))
  ).sort((a, b) => b.score - a.score);

  const baratIndoTracks = pickWithDiversity(
    baratIndoPool,
    maxPerShelf,
    maxPerArtist,
    usedMeta,
    usedIds
  );

  return [
    {
      id: 'pilihan-hari-ini',
      title: 'Pilihan Hari Ini',
      subtitle: 'Kurasi lintas bahasa yang berganti setiap hari.',
      tracks: pilihanTracks,
    },
    {
      id: 'tantangan-jp-kr',
      title: 'Tantangan Jepang & Korea',
      subtitle: 'Latih lirik J-Pop dan K-Pop dengan cara baca santai.',
      tracks: jpKrTracks,
    },
    {
      id: 'sing-along-barat-indo',
      title: 'Sing-Along Barat & Indo',
      subtitle: 'Lagu akrab buat pemanasan suara kapan saja.',
      tracks: baratIndoTracks,
    },
  ];
}

/**
 * Pure recommendation engine:
 * - Spotify connected with data: 3-shelf multi-signal hybrid ranking with anti-repeat penalty,
 *   multilingual singability boost, and strict artist diversity cap (max 2 per artist per shelf).
 * - Guest or empty/failed Spotify account: deterministic daily-seeded rotation over curated catalog
 *   combined with local DugonginAja karaoke history.
 */
export function buildRecommendations(input: BuildRecommendationsInput): RecommendationResult {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const dateSeed = formatDateSeed(now);
  const catalog = input.curatedCatalog ?? CURATED_CATALOG;
  const history = input.localHistory ?? [];
  const maxPerShelf = Math.max(1, input.maxPerShelf ?? DEFAULT_MAX_PER_SHELF);
  const maxPerArtist = Math.max(1, input.maxPerArtist ?? DEFAULT_MAX_PER_ARTIST);

  const sp = input.spotifyData;
  const hasAnySpotifySignal =
    input.isSpotifyConnected &&
    Boolean(sp) &&
    ((sp?.topShort.length ?? 0) > 0 ||
      (sp?.topMedium.length ?? 0) > 0 ||
      (sp?.recentlyPlayed.length ?? 0) > 0 ||
      (sp?.savedTracks.length ?? 0) > 0 ||
      (sp?.artistExploreTracks.length ?? 0) > 0);

  if (!hasAnySpotifySignal || !sp) {
    return {
      mode: 'guest',
      dateSeed,
      degraded: Boolean(input.isSpotifyConnected && sp && !hasAnySpotifySignal),
      shelves: buildGuestShelves(catalog, history, dateSeed, nowMs, maxPerShelf, maxPerArtist),
    };
  }

  const historyIndex = buildHistoryIndex(history);

  // Track which songs already sit in short-term top or recently played so Exploration stays fresh.
  const familiarIds = new Set<string>();
  const familiarMeta = new Set<string>();
  const signalCounts = new Map<string, number>();

  const markSignal = (t: SpotifyTrackItem, markFamiliar: boolean) => {
    const mKey = normalizeTrackIdentity(t.artist, t.title);
    signalCounts.set(mKey, (signalCounts.get(mKey) ?? 0) + 1);
    if (markFamiliar) {
      familiarIds.add(t.id);
      familiarIds.add(t.uri);
      familiarMeta.add(mKey);
    }
  };

  sp.topShort.forEach((t) => markSignal(t, true));
  sp.recentlyPlayed.forEach((t) => markSignal(t, true));
  sp.topMedium.forEach((t) => markSignal(t, false));
  sp.savedTracks.forEach((t) => markSignal(t, false));

  const topArtistNames = new Set(
    sp.topArtists.map((a) => normalizeTrackArtistKey(a.name))
  );

  // 1. Shelf: Pas Buat Kamu Nyanyiin (affinity + recency + anti-repeat + multilingual boost)
  const personalCandidates: RecommendedTrack[] = [];

  sp.topShort.forEach((t, idx) => {
    const bucket = inferTrackLangBucket(t.title, t.artist);
    const metaKey = normalizeTrackIdentity(t.artist, t.title);
    const overlap = (signalCounts.get(metaKey) ?? 1) >= 2 ? 8 : 0;
    const penalty = computeAntiRepeatPenalty(t.artist, t.title, null, historyIndex, nowMs);
    const score = Math.max(22, 52 - idx * 1.4) + overlap + multilingualSingabilityBoost(bucket) - penalty;
    personalCandidates.push(spotifyToTrack(t, 'spotify-top-short', 'Sering kamu putar', score));
  });

  sp.topMedium.forEach((t, idx) => {
    const bucket = inferTrackLangBucket(t.title, t.artist);
    const metaKey = normalizeTrackIdentity(t.artist, t.title);
    const overlap = (signalCounts.get(metaKey) ?? 1) >= 2 ? 8 : 0;
    const penalty = computeAntiRepeatPenalty(t.artist, t.title, null, historyIndex, nowMs);
    const score = Math.max(14, 34 - idx * 0.9) + overlap + multilingualSingabilityBoost(bucket) - penalty;
    personalCandidates.push(spotifyToTrack(t, 'spotify-top-medium', 'Favorit beberapa bulan ini', score));
  });

  sp.recentlyPlayed.forEach((t, idx) => {
    const bucket = inferTrackLangBucket(t.title, t.artist);
    const metaKey = normalizeTrackIdentity(t.artist, t.title);
    const overlap = (signalCounts.get(metaKey) ?? 1) >= 2 ? 8 : 0;
    const penalty = computeAntiRepeatPenalty(t.artist, t.title, null, historyIndex, nowMs);
    const score = Math.max(8, 24 - idx * 0.6) + overlap + multilingualSingabilityBoost(bucket) - penalty;
    personalCandidates.push(spotifyToTrack(t, 'spotify-recent', 'Baru saja kamu putar', score));
  });

  sp.savedTracks.forEach((t, idx) => {
    const bucket = inferTrackLangBucket(t.title, t.artist);
    const penalty = computeAntiRepeatPenalty(t.artist, t.title, null, historyIndex, nowMs);
    const score = Math.max(6, 18 - idx * 0.3) + multilingualSingabilityBoost(bucket) - penalty;
    personalCandidates.push(spotifyToTrack(t, 'spotify-saved', 'Dari Lagu Disukai', score));
  });

  const personalCuratedFill = seededShuffle(catalog, `${dateSeed}::sp::personal`).map((s, idx) =>
    curatedToTrack(s, 'Pilihan hari ini', 2 - idx * 0.05)
  );

  const personalPool = deduplicateTracks([...personalCandidates, ...personalCuratedFill]).sort(
    (a, b) => b.score - a.score
  );

  const usedMeta = new Set<string>();
  const usedIds = new Set<string>();
  const pasBuatKamu = pickWithDiversity(personalPool, maxPerShelf, maxPerArtist, usedMeta, usedIds);

  // 2. Shelf: Eksplorasi Mirip Seleramu (fresh artist tracks NOT in recent or topShort)
  const exploreCandidates: RecommendedTrack[] = [];
  sp.artistExploreTracks.forEach((t, idx) => {
    const metaKey = normalizeTrackIdentity(t.artist, t.title);
    if (familiarIds.has(t.id) || familiarIds.has(t.uri) || familiarMeta.has(metaKey)) {
      return;
    }
    const bucket = inferTrackLangBucket(t.title, t.artist);
    const penalty = computeAntiRepeatPenalty(t.artist, t.title, null, historyIndex, nowMs);
    const isTopArtist = topArtistNames.has(normalizeTrackArtistKey(t.artist));
    const score =
      (isTopArtist ? 44 : 36) - idx * 0.5 + multilingualSingabilityBoost(bucket) - penalty;
    exploreCandidates.push(
      spotifyToTrack(t, 'spotify-artist-explore', 'Dari artis favoritmu', score)
    );
  });

  // Backfill with unplayed saved/medium tracks (excluding topShort/recentlyPlayed when possible).
  for (const t of [...sp.savedTracks, ...sp.topMedium]) {
    const metaKey = normalizeTrackIdentity(t.artist, t.title);
    if (familiarIds.has(t.id) || familiarMeta.has(metaKey)) continue;
    const bucket = inferTrackLangBucket(t.title, t.artist);
    const penalty = computeAntiRepeatPenalty(t.artist, t.title, null, historyIndex, nowMs);
    exploreCandidates.push(
      spotifyToTrack(t, 'spotify-saved', 'Jarang kamu nyanyiin', 26 + multilingualSingabilityBoost(bucket) - penalty)
    );
  }

  // User preferred language buckets for curated fallback
  const bucketFreq = new Map<RecommendedLangBucket, number>();
  for (const t of [...sp.topShort, ...sp.topMedium, ...sp.recentlyPlayed]) {
    const b = inferTrackLangBucket(t.title, t.artist);
    bucketFreq.set(b, (bucketFreq.get(b) ?? 0) + 1);
  }

  const exploreCuratedFill = seededShuffle(catalog, `${dateSeed}::sp::explore`).map((s, idx) => {
    const affinity = (bucketFreq.get(s.langBucket) ?? 0) > 0 ? 10 : 0;
    return curatedToTrack(
      s,
      affinity > 0 ? `Cocok sama selera ${LANG_LABEL_MAP[s.langBucket]}` : 'Rekomendasi segar',
      12 + affinity - idx * 0.1
    );
  });

  const explorePool = deduplicateTracks([...exploreCandidates, ...exploreCuratedFill]).sort(
    (a, b) => b.score - a.score
  );
  const eksplorasi = pickWithDiversity(explorePool, maxPerShelf, maxPerArtist, usedMeta, usedIds);

  // 3. Shelf: Seru Buat Latihan Pelafalan (foreign / multilingual tracks from profile + curated top-up)
  const foreignUserCandidates: RecommendedTrack[] = [];
  for (const item of personalCandidates) {
    if (item.langBucket === 'id') continue;
    const label = `Latihan ${LANG_LABEL_MAP[item.langBucket]}`;
    foreignUserCandidates.push({
      ...item,
      reason: label,
      score:
        item.score +
        (item.langBucket === 'ja' || item.langBucket === 'ko' || item.langBucket === 'th' ? 14 : 6),
    });
  }
  for (const item of exploreCandidates) {
    if (item.langBucket === 'id') continue;
    foreignUserCandidates.push({
      ...item,
      reason: `Latihan ${LANG_LABEL_MAP[item.langBucket]}`,
      score: item.score + (item.langBucket === 'ja' || item.langBucket === 'ko' ? 10 : 4),
    });
  }

  const foreignCuratedFill = seededShuffle(
    catalog.filter((c) => c.langBucket !== 'id'),
    `${dateSeed}::sp::pelafalan`
  ).map((s, idx) =>
    curatedToTrack(
      s,
      `Latihan ${LANG_LABEL_MAP[s.langBucket]}`,
      (s.langBucket === 'ja' || s.langBucket === 'ko' ? 18 : 12) - idx * 0.15
    )
  );

  const pelafalanPool = deduplicateTracks([
    ...foreignUserCandidates,
    ...foreignCuratedFill,
  ]).sort((a, b) => b.score - a.score);
  const latihanPelafalan = pickWithDiversity(
    pelafalanPool,
    maxPerShelf,
    maxPerArtist,
    usedMeta,
    usedIds
  );

  return {
    mode: 'spotify',
    dateSeed,
    degraded: Boolean(sp.partialFailure),
    shelves: [
      {
        id: 'pas-buat-kamu',
        title: 'Pas Buat Kamu Nyanyiin',
        subtitle: 'Dipilih dari lagu yang sering kamu putar, tanpa yang barusan diulang.',
        tracks: pasBuatKamu,
      },
      {
        id: 'eksplorasi-mirip',
        title: 'Eksplorasi Mirip Seleramu',
        subtitle: 'Lagu segar dari artis favoritmu yang belum baru diputar.',
        tracks: eksplorasi,
      },
      {
        id: 'latihan-pelafalan',
        title: 'Seru Buat Latihan Pelafalan',
        subtitle: 'Campuran lagu lintas bahasa dari profilmu buat melatih lidah.',
        tracks: latihanPelafalan,
      },
    ],
  };
}
