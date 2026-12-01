import type {
  PaginatedSpotifyPlaylists,
  PaginatedSpotifyTracks,
  SpotifyCurrentlyPlaying,
  SpotifyPlaylistItem,
  SpotifyTrackItem,
  SpotifyUserProfile,
} from './types';

export const SPOTIFY_SCOPES = [
  'user-read-private',
  'user-read-email',
  'streaming',
  'user-read-playback-state',
  'user-read-currently-playing',
  'user-modify-playback-state',
  'user-library-read',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-read-recently-played',
  'user-top-read',
].join(' ');

export const SPOTIFY_AUTH_EVENT = 'dugongin-spotify-auth-change';

const TOKEN_STORAGE_KEY = 'dugongin-spotify-tokens-v1';
const PROFILE_STORAGE_KEY = 'dugongin-spotify-profile-v1';
const VERIFIER_SESSION_KEY = 'dugongin-spotify-pkce-verifier';
const STATE_SESSION_KEY = 'dugongin-spotify-pkce-state';

interface StoredSpotifyTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

interface RawSpotifyTrack {
  id?: string | null;
  uri?: string | null;
  name?: string | null;
  duration_ms?: number | null;
  artists?: { name?: string }[];
  album?: {
    name?: string | null;
    images?: { url?: string }[];
  };
}

let inflightRefresh: Promise<string | null> | null = null;

export function getSpotifyClientId(): string {
  return (process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID ?? '').trim();
}

export function isSpotifyConfigured(): boolean {
  return getSpotifyClientId().length > 0;
}

export function getSpotifyRedirectUri(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/auth/spotify/callback`;
}

function emitAuthChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SPOTIFY_AUTH_EVENT));
  }
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function generateRandomString(byteLen = 64): string {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return base64UrlEncode(arr);
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

function readStoredTokens(): StoredSpotifyTokens | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSpotifyTokens>;
    if (!parsed.accessToken || !parsed.expiresAt) return null;
    return {
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken ?? '',
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

function saveStoredTokens(tokens: StoredSpotifyTokens): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
  } catch {
    // Ignore storage quota issues
  }
}

export function getStoredSpotifyProfile(): SpotifyUserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SpotifyUserProfile>;
    if (!parsed.id || !parsed.displayName) return null;
    return {
      id: parsed.id,
      displayName: parsed.displayName,
      avatarUrl: parsed.avatarUrl ?? null,
      product: parsed.product ?? 'free',
      isPremium: Boolean(parsed.isPremium),
    };
  } catch {
    return null;
  }
}

function saveStoredProfile(profile: SpotifyUserProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors
  }
}

export function disconnectSpotify(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(PROFILE_STORAGE_KEY);
    window.sessionStorage.removeItem(VERIFIER_SESSION_KEY);
    window.sessionStorage.removeItem(STATE_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
  emitAuthChange();
}

export async function startSpotifyLogin(): Promise<void> {
  const clientId = getSpotifyClientId();
  if (!clientId || typeof window === 'undefined') {
    throw new Error('Koneksi Spotify belum diaktifkan.');
  }

  const verifier = generateRandomString(64);
  const state = generateRandomString(24);
  const challenge = await generateCodeChallenge(verifier);

  window.sessionStorage.setItem(VERIFIER_SESSION_KEY, verifier);
  window.sessionStorage.setItem(STATE_SESSION_KEY, state);

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: getSpotifyRedirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
    scope: SPOTIFY_SCOPES,
    show_dialog: 'true',
  });

  window.location.assign(`https://accounts.spotify.com/authorize?${params.toString()}`);
}

/** Drops the stale session (old scopes) and restarts login; show_dialog forces Spotify's consent screen. */
export async function disconnectAndReauthorizeSpotify(): Promise<void> {
  disconnectSpotify();
  await startSpotifyLogin();
}

export async function fetchSpotifyProfile(accessToken: string): Promise<SpotifyUserProfile> {
  const res = await fetch('https://api.spotify.com/v1/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error('Gagal membaca profil Spotify.');
  }
  const data = (await res.json()) as {
    id?: string;
    display_name?: string;
    images?: { url?: string }[];
    product?: string;
  };
  const product = (data.product ?? 'free').toLowerCase();
  return {
    id: data.id ?? 'spotify-user',
    displayName: data.display_name || data.id || 'Pengguna Spotify',
    avatarUrl: data.images?.[0]?.url ?? null,
    product,
    isPremium: product === 'premium',
  };
}

export async function completeSpotifyCallback(
  code: string,
  state: string | null
): Promise<SpotifyUserProfile> {
  const clientId = getSpotifyClientId();
  if (!clientId || typeof window === 'undefined') {
    throw new Error('Koneksi Spotify belum diaktifkan.');
  }

  const expectedState = window.sessionStorage.getItem(STATE_SESSION_KEY);
  const verifier = window.sessionStorage.getItem(VERIFIER_SESSION_KEY);
  if (!verifier || (expectedState && state !== expectedState)) {
    throw new Error('Sesi masuk Spotify tidak valid atau kedaluwarsa. Coba hubungkan lagi.');
  }

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: getSpotifyRedirectUri(),
    code_verifier: verifier,
  });

  const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!tokenRes.ok) {
    throw new Error('Tidak dapat menyelesaikan masuk Spotify. Coba lagi sebentar.');
  }

  const tokenData = (await tokenRes.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };

  const expiresInMs = Math.max(60, Number(tokenData.expires_in ?? 3600)) * 1000;
  saveStoredTokens({
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token ?? '',
    expiresAt: Date.now() + expiresInMs,
  });

  window.sessionStorage.removeItem(VERIFIER_SESSION_KEY);
  window.sessionStorage.removeItem(STATE_SESSION_KEY);

  const profile = await fetchSpotifyProfile(tokenData.access_token);
  saveStoredProfile(profile);
  emitAuthChange();
  return profile;
}

async function refreshSpotifyToken(refreshToken: string): Promise<string | null> {
  const clientId = getSpotifyClientId();
  if (!clientId || !refreshToken) {
    disconnectSpotify();
    return null;
  }

  try {
    const body = new URLSearchParams({
      client_id: clientId,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    });

    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    if (!res.ok) {
      if (res.status === 400 || res.status === 401) {
        disconnectSpotify();
      }
      return null;
    }

    const data = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    };

    const expiresInMs = Math.max(60, Number(data.expires_in ?? 3600)) * 1000;
    saveStoredTokens({
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      expiresAt: Date.now() + expiresInMs,
    });
    return data.access_token;
  } catch {
    return null;
  }
}

export async function getValidSpotifyToken(): Promise<string | null> {
  const stored = readStoredTokens();
  if (!stored) return null;

  // Refresh quietly 60 seconds before expiry
  if (Date.now() < stored.expiresAt - 60_000) {
    return stored.accessToken;
  }

  if (!stored.refreshToken) {
    disconnectSpotify();
    return null;
  }

  if (!inflightRefresh) {
    inflightRefresh = refreshSpotifyToken(stored.refreshToken).finally(() => {
      inflightRefresh = null;
    });
  }
  return inflightRefresh;
}

function mapSpotifyTrack(raw: RawSpotifyTrack | null | undefined): SpotifyTrackItem | null {
  if (!raw || !raw.id || !raw.uri || !raw.name) return null;
  const images = raw.album?.images ?? [];
  const artworkUrl = images[0]?.url ?? images[1]?.url ?? null;
  const artist = (raw.artists ?? [])
    .map((a) => a.name)
    .filter(Boolean)
    .join(', ');

  return {
    id: raw.id,
    uri: raw.uri,
    title: raw.name,
    artist: artist || 'Artis Tidak Diketahui',
    album: raw.album?.name ?? null,
    durationSeconds: Math.round((raw.duration_ms ?? 0) / 1000),
    artworkUrl,
  };
}

async function fetchSpotifyWeb(pathOrUrl: string): Promise<Response | null> {
  const token = await getValidSpotifyToken();
  if (!token) return null;

  const url = pathOrUrl.startsWith('https://api.spotify.com/')
    ? pathOrUrl
    : `https://api.spotify.com/v1${pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    const refreshed = await getValidSpotifyToken();
    if (!refreshed) return null;
    return fetch(url, {
      headers: { Authorization: `Bearer ${refreshed}` },
    });
  }
  return res;
}

export async function fetchSpotifyCurrentlyPlaying(): Promise<SpotifyCurrentlyPlaying | null> {
  const res = await fetchSpotifyWeb('/me/player/currently-playing');
  if (!res || res.status === 204 || !res.ok) return null;

  const data = (await res.json()) as {
    is_playing?: boolean;
    progress_ms?: number | null;
    item?: RawSpotifyTrack | null;
    currently_playing_type?: string;
  };
  if (data.currently_playing_type && data.currently_playing_type !== 'track') {
    return null;
  }
  const track = mapSpotifyTrack(data.item);
  if (!track) return null;

  return {
    track,
    isPlaying: Boolean(data.is_playing),
    progressMs: Math.max(0, Number(data.progress_ms ?? 0)),
    fetchedAtMs: Date.now(),
  };
}

export async function fetchSpotifyRecentlyPlayed(
  nextUrl?: string | null
): Promise<PaginatedSpotifyTracks> {
  const endpoint = nextUrl || '/me/player/recently-played?limit=50';
  const res = await fetchSpotifyWeb(endpoint);
  if (!res || !res.ok) {
    throw new Error('Gagal memuat lagu yang baru diputar.');
  }
  const data = (await res.json()) as {
    items?: { track?: RawSpotifyTrack }[];
    next?: string | null;
    total?: number;
  };
  const seen = new Set<string>();
  const items: SpotifyTrackItem[] = [];
  for (const row of data.items ?? []) {
    const mapped = mapSpotifyTrack(row.track);
    if (mapped && !seen.has(mapped.id)) {
      seen.add(mapped.id);
      items.push(mapped);
    }
  }
  return {
    items,
    nextUrl: data.next ?? null,
    total: Number(data.total ?? items.length),
  };
}

export async function fetchSpotifySavedTracks(
  nextUrl?: string | null
): Promise<PaginatedSpotifyTracks> {
  const endpoint = nextUrl || '/me/tracks?limit=50';
  const res = await fetchSpotifyWeb(endpoint);
  if (!res || !res.ok) {
    throw new Error('Gagal memuat daftar lagu disukai.');
  }
  const data = (await res.json()) as {
    items?: { track?: RawSpotifyTrack }[];
    next?: string | null;
    total?: number;
  };
  const items = (data.items ?? [])
    .map((row) => mapSpotifyTrack(row.track))
    .filter((x): x is SpotifyTrackItem => x !== null);
  return {
    items,
    nextUrl: data.next ?? null,
    total: Number(data.total ?? items.length),
  };
}

export async function fetchSpotifyPlaylists(
  nextUrl?: string | null
): Promise<PaginatedSpotifyPlaylists> {
  const endpoint = nextUrl || '/me/playlists?limit=50';
  const res = await fetchSpotifyWeb(endpoint);
  if (!res || !res.ok) {
    throw new Error('Gagal memuat playlist Spotify.');
  }
  const data = (await res.json()) as {
    items?: {
      id?: string;
      name?: string;
      owner?: { display_name?: string };
      tracks?: { total?: number };
      items?: { total?: number };
      images?: { url?: string }[];
    }[];
    next?: string | null;
    total?: number;
  };
  const items: SpotifyPlaylistItem[] = (data.items ?? [])
    .filter((pl): pl is NonNullable<typeof pl> & { id: string; name: string } =>
      Boolean(pl?.id && pl?.name)
    )
    .map((pl) => ({
      id: pl.id,
      name: pl.name,
      ownerName: pl.owner?.display_name || 'Spotify',
      trackCount: Number(pl.tracks?.total ?? pl.items?.total ?? 0),
      artworkUrl: pl.images?.[0]?.url ?? null,
    }));

  return {
    items,
    nextUrl: data.next ?? null,
    total: Number(data.total ?? items.length),
  };
}

/** Spotify failure with the HTTP status, so the UI can tell "log in again" (401) from "not allowed" (403). */
export class SpotifyApiError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
  }
}

/** Accepts a bare ID, a spotify:playlist: URI or an open.spotify.com URL and returns the 22-char base62 ID. */
export function sanitizeSpotifyId(rawId: string): string {
  if (!rawId) return '';
  const match = rawId.match(/([a-zA-Z0-9]{22})/);
  return match ? match[1] : rawId.trim();
}

export async function fetchSpotifyPlaylistTracks(
  playlistId: string,
  nextUrl?: string | null
): Promise<PaginatedSpotifyTracks> {
  const stored = readStoredTokens();
  const tokenStr = stored?.accessToken?.trim();
  if (!tokenStr || tokenStr === 'null' || tokenStr === 'undefined') {
    throw new SpotifyApiError('Token tidak ditemukan, silakan hubungkan ulang akun', 401);
  }
  const cleanId = sanitizeSpotifyId(playlistId);
  if (!nextUrl && !cleanId) throw new SpotifyApiError('ID playlist tidak valid.', 400);

  const res = await fetchSpotifyWeb(
    nextUrl || `/playlists/${encodeURIComponent(cleanId)}/tracks?limit=50`
  );
  if (!res) {
    throw new SpotifyApiError('Token tidak ditemukan, silakan hubungkan ulang akun', 401);
  }
  if (!res.ok) {
    const errorBody = await res.text().catch(() => '');
    let message = `Spotify API error (${res.status})`;
    try {
      const parsed = JSON.parse(errorBody);
      if (parsed?.error?.message) message = parsed.error.message;
    } catch {
      // Body was not JSON; keep the status-based message
    }
    throw new SpotifyApiError(message, res.status);
  }
  // Playlist rows wrap the track as `track` (legacy) or `item`; episodes, local files and removed tracks have no id/uri and are dropped
  const data = (await res.json()) as {
    items?: { track?: RawSpotifyTrack | null; item?: RawSpotifyTrack | null }[];
    next?: string | null;
    total?: number;
  };
  const items = (data.items ?? [])
    .map((row) => mapSpotifyTrack(row?.track ?? row?.item))
    .filter((x): x is SpotifyTrackItem => x !== null);
  return {
    items,
    nextUrl: data.next ?? null,
    total: Number(data.total ?? items.length),
  };
}

export async function fetchSpotifyTopTracks(limit = 12): Promise<SpotifyTrackItem[]> {
  try {
    const res = await fetchSpotifyWeb(`/me/top/tracks?limit=${limit}&time_range=short_term`);
    if (res && res.ok) {
      const data = (await res.json()) as { items?: RawSpotifyTrack[] };
      const topItems = (data.items ?? [])
        .map((row) => mapSpotifyTrack(row))
        .filter((x): x is SpotifyTrackItem => x !== null);
      if (topItems.length > 0) return topItems;
    }
  } catch {
    // Gracefully fallback if user-top-read isn't granted on existing token
  }

  try {
    const recent = await fetchSpotifyRecentlyPlayed();
    if (recent.items.length > 0) return recent.items.slice(0, limit);
  } catch {
    // Continue fallback
  }

  try {
    const saved = await fetchSpotifySavedTracks();
    return saved.items.slice(0, limit);
  } catch {
    return [];
  }
}
