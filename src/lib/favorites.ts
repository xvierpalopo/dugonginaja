const FAVORITES_KEY = 'dugongin-favorite-tracks-v1';

export interface FavoriteTrackRecord {
  key: string;
  title: string;
  artist: string;
  artworkUrl: string | null;
  durationSeconds: number;
  spotifyUri?: string | null;
  youtubeVideoId?: string | null;
  savedAt: number;
}

export function buildFavoriteTrackKey(input: {
  spotifyUri?: string | null;
  youtubeVideoId?: string | null;
  title: string;
  artist: string;
}): string {
  if (input.spotifyUri) return `sp:${input.spotifyUri}`;
  if (input.youtubeVideoId) return `yt:${input.youtubeVideoId}`;
  return `meta:${input.artist.toLowerCase().trim()}::${input.title.toLowerCase().trim()}`;
}

export function loadFavoriteTracks(): FavoriteTrackRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FavoriteTrackRecord[]) : [];
  } catch {
    return [];
  }
}

export function isTrackFavorited(key: string, list: FavoriteTrackRecord[]): boolean {
  return list.some((item) => item.key === key);
}

export function toggleFavoriteTrack(
  track: Omit<FavoriteTrackRecord, 'key' | 'savedAt'>
): { list: FavoriteTrackRecord[]; favorited: boolean; key: string } {
  const key = buildFavoriteTrackKey(track);
  const current = loadFavoriteTracks();
  const exists = current.some((item) => item.key === key);

  const next = exists
    ? current.filter((item) => item.key !== key)
    : [{ ...track, key, savedAt: Date.now() }, ...current].slice(0, 100);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }

  return { list: next, favorited: !exists, key };
}
