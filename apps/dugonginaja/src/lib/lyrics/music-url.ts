import type { MusicProvider } from '../types';

const SPOTIFY_TRACK_URL_RE =
  /^https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]{22})(?:[/?#]|$)/i;
const SPOTIFY_URI_RE = /^spotify:track:([A-Za-z0-9]{22})$/i;
const SPOTIFY_SHORT_RE = /^https?:\/\/(?:spotify\.link|spotify\.app\.link)\/\S+/i;
const APPLE_MUSIC_URL_RE = /^https?:\/\/music\.apple\.com\/\S+/i;

export function extractSpotifyTrackId(input: string): string | null {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(SPOTIFY_TRACK_URL_RE);
  if (urlMatch) return urlMatch[1];
  const uriMatch = trimmed.match(SPOTIFY_URI_RE);
  if (uriMatch) return uriMatch[1];
  return null;
}

export function extractAppleTrackId(input: string): string | null {
  const trimmed = input.trim();
  if (!APPLE_MUSIC_URL_RE.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    const paramId = parsed.searchParams.get('i');
    if (paramId && /^\d{5,15}$/.test(paramId)) {
      return paramId;
    }
    const songMatch = parsed.pathname.match(/\/song\/[^/]+\/(\d{5,15})(?:\/|$)/i);
    if (songMatch) {
      return songMatch[1];
    }
    const trailingMatch = parsed.pathname.match(/\/(\d{6,15})(?:\/|$)/);
    if (trailingMatch && parsed.pathname.includes('/song/')) {
      return trailingMatch[1];
    }
    return null;
  } catch {
    return null;
  }
}

export function detectMusicPlatformUrl(
  raw: string
): { provider: MusicProvider; url: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (
    SPOTIFY_TRACK_URL_RE.test(trimmed) ||
    SPOTIFY_URI_RE.test(trimmed) ||
    SPOTIFY_SHORT_RE.test(trimmed)
  ) {
    const normalizedUrl = SPOTIFY_URI_RE.test(trimmed)
      ? `https://open.spotify.com/track/${trimmed.match(SPOTIFY_URI_RE)![1]}`
      : trimmed;
    return { provider: 'spotify', url: normalizedUrl };
  }

  if (APPLE_MUSIC_URL_RE.test(trimmed)) {
    return { provider: 'apple_music', url: trimmed };
  }

  return null;
}
