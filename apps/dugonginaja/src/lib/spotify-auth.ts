import type {
  PaginatedSpotifyPlaylists,
  PaginatedSpotifyTracks,
  SpotifyArtistItem,
  SpotifyCurrentlyPlaying,
  SpotifyPlaylistItem,
  SpotifyTrackItem,
  SpotifyUserProfile,
} from './types';
import {
  isSpotifyDevModeError,
  type SpotifyAuthErrorKind,
} from './spotify-capability';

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
const PKCE_STORAGE_KEY = 'dugongin-spotify-pkce-v1';
const LEGACY_VERIFIER_SESSION_KEY = 'dugongin-spotify-pkce-verifier';
const LEGACY_STATE_SESSION_KEY = 'dugongin-spotify-pkce-state';
const RECS_CACHE_KEY = 'dugongin-spotify-recs-cache-v1';

const PKCE_TTL_MS = 10 * 60 * 1000;
const TOKEN_REFRESH_LEEWAY_MS = 120_000;
export const SPOTIFY_RECS_CACHE_TTL_MS = 15 * 60 * 1000;

interface StoredPkceState {
  verifier: string;
  state: string;
  redirectUri: string;
  createdAt: number;
}

export interface SpotifyRecommendationsBundle {
  topShort: SpotifyTrackItem[];
  topMedium: SpotifyTrackItem[];
  recentlyPlayed: SpotifyTrackItem[];
  savedTracks: SpotifyTrackItem[];
  topArtists: SpotifyArtistItem[];
  artistExploreTracks: SpotifyTrackItem[];
  partialFailure: boolean;
  devModeBlocked: boolean;
  fetchedAtMs: number;
}

interface StoredRecsCache {
  userId: string;
  bundle: SpotifyRecommendationsBundle;
}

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
let memoryRecsCache: StoredRecsCache | null = null;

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

function clearPkceStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PKCE_STORAGE_KEY);
    window.sessionStorage.removeItem(LEGACY_VERIFIER_SESSION_KEY);
    window.sessionStorage.removeItem(LEGACY_STATE_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
  try {
    window.localStorage.removeItem(PKCE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function savePkceState(payload: StoredPkceState): void {
  if (typeof window === 'undefined') return;
  const serialized = JSON.stringify(payload);
  try {
    window.sessionStorage.setItem(PKCE_STORAGE_KEY, serialized);
  } catch {
    // Fall back to localStorage below
  }
  try {
    // Mirror to localStorage with short TTL so mobile redirect tab switches survive.
    window.localStorage.setItem(PKCE_STORAGE_KEY, serialized);
  } catch {
    // Ignore quota issues
  }
}

function readPkceState(): StoredPkceState | null {
  if (typeof window === 'undefined') return null;
  const sources: Array<() => string | null> = [
    () => {
      try {
        return window.sessionStorage.getItem(PKCE_STORAGE_KEY);
      } catch {
        return null;
      }
    },
    () => {
      try {
        return window.localStorage.getItem(PKCE_STORAGE_KEY);
      } catch {
        return null;
      }
    },
  ];

  for (const read of sources) {
    const raw = read();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as Partial<StoredPkceState>;
      if (
        typeof parsed.verifier === 'string' &&
        parsed.verifier.length > 0 &&
        typeof parsed.state === 'string' &&
        parsed.state.length > 0 &&
        typeof parsed.createdAt === 'number' &&
        Date.now() - parsed.createdAt <= PKCE_TTL_MS &&
        Date.now() - parsed.createdAt >= -60_000
      ) {
        return {
          verifier: parsed.verifier,
          state: parsed.state,
          redirectUri:
            typeof parsed.redirectUri === 'string' && parsed.redirectUri
              ? parsed.redirectUri
              : getSpotifyRedirectUri(),
          createdAt: parsed.createdAt,
        };
      }
    } catch {
      // Ignore malformed JSON and try next store
    }
  }
  return null;
}

export function getStoredSpotifyTokenExpiry(): number | null {
  return readStoredTokens()?.expiresAt ?? null;
}

export function clearSpotifyRecsCache(): void {
  memoryRecsCache = null;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(RECS_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function disconnectSpotify(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(PROFILE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  clearPkceStorage();
  clearSpotifyRecsCache();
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
  const redirectUri = getSpotifyRedirectUri();

  savePkceState({
    verifier,
    state,
    redirectUri,
    createdAt: Date.now(),
  });

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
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

async function parseSpotifyErrorMessage(res: Response, fallback: string): Promise<string> {
  const text = await res.text().catch(() => '');
  if (!text) return fallback;
  try {
    const parsed = JSON.parse(text) as {
      error?: { message?: string } | string;
      error_description?: string;
    };
    if (typeof parsed.error === 'object' && parsed.error?.message) {
      return parsed.error.message;
    }
    if (parsed.error_description) return parsed.error_description;
    if (typeof parsed.error === 'string' && parsed.error) return parsed.error;
  } catch {
    if (text.length < 240) return text;
  }
  return fallback;
}

export async function fetchSpotifyProfile(accessToken: string): Promise<SpotifyUserProfile> {
  const res = await fetch('https://api.spotify.com/v1/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const rawMsg = await parseSpotifyErrorMessage(res, 'Gagal membaca profil Spotify.');
    if (isSpotifyDevModeError(res.status, rawMsg)) {
      throw new SpotifyApiError(
        'Akun Spotify ini belum terdaftar di daftar akses beta.',
        403,
        'dev-mode-forbidden'
      );
    }
    if (res.status === 401) {
      throw new SpotifyApiError('Sesi Spotify tidak valid.', 401, 'unauthorized');
    }
    throw new SpotifyApiError(rawMsg, res.status);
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

  const pkce = readPkceState();
  clearPkceStorage();

  if (!pkce || !pkce.verifier || !state || state !== pkce.state) {
    throw new SpotifyApiError(
      'Sesi masuk Spotify tidak valid atau kedaluwarsa. Coba hubungkan lagi.',
      400,
      'invalid-state'
    );
  }

  // Only reuse the stored redirect_uri when it belongs to the active origin.
  const activeRedirectUri = getSpotifyRedirectUri();
  const redirectUri = pkce.redirectUri.startsWith(window.location.origin)
    ? pkce.redirectUri
    : activeRedirectUri;

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    code_verifier: pkce.verifier,
  });

  const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!tokenRes.ok) {
    const rawMsg = await parseSpotifyErrorMessage(
      tokenRes,
      'Tidak dapat menyelesaikan masuk Spotify. Coba lagi sebentar.'
    );
    if (isSpotifyDevModeError(tokenRes.status, rawMsg)) {
      disconnectSpotify();
      throw new SpotifyApiError(
        'Akun Spotify ini belum terdaftar di daftar akses beta.',
        403,
        'dev-mode-forbidden'
      );
    }
    throw new SpotifyApiError(rawMsg, tokenRes.status, 'token-exchange');
  }

  const tokenData = (await tokenRes.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };

  let profile: SpotifyUserProfile;
  try {
    profile = await fetchSpotifyProfile(tokenData.access_token);
  } catch (err) {
    // Do not keep tokens for a rejected (e.g. Dev Mode 403) account.
    disconnectSpotify();
    throw err;
  }

  const expiresInMs = Math.max(60, Number(tokenData.expires_in ?? 3600)) * 1000;
  saveStoredTokens({
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token ?? '',
    expiresAt: Date.now() + expiresInMs,
  });
  saveStoredProfile(profile);
  clearSpotifyRecsCache();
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

function forceRefreshSpotifyToken(refreshToken: string): Promise<string | null> {
  if (!inflightRefresh) {
    inflightRefresh = refreshSpotifyToken(refreshToken).finally(() => {
      inflightRefresh = null;
    });
  }
  return inflightRefresh;
}

export async function getValidSpotifyToken(forceRefresh = false): Promise<string | null> {
  const stored = readStoredTokens();
  if (!stored) return null;

  // Refresh quietly 2 minutes before expiry unless explicitly forced.
  if (!forceRefresh && Date.now() < stored.expiresAt - TOKEN_REFRESH_LEEWAY_MS) {
    return stored.accessToken;
  }

  if (!stored.refreshToken) {
    disconnectSpotify();
    return null;
  }

  return forceRefreshSpotifyToken(stored.refreshToken);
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
    // Force a refresh even if local clock thinks the token is still valid.
    const refreshed = await getValidSpotifyToken(true);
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
    const status = res?.status ?? 0;
    const msg = res
      ? await parseSpotifyErrorMessage(res, 'Gagal memuat lagu yang baru diputar.')
      : 'Token tidak ditemukan, silakan hubungkan ulang akun';
    throw new SpotifyApiError(
      msg,
      status,
      isSpotifyDevModeError(status, msg) ? 'dev-mode-forbidden' : undefined
    );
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
    const status = res?.status ?? 0;
    const msg = res
      ? await parseSpotifyErrorMessage(res, 'Gagal memuat daftar lagu disukai.')
      : 'Token tidak ditemukan, silakan hubungkan ulang akun';
    throw new SpotifyApiError(
      msg,
      status,
      isSpotifyDevModeError(status, msg) ? 'dev-mode-forbidden' : undefined
    );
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
    const status = res?.status ?? 0;
    const msg = res
      ? await parseSpotifyErrorMessage(res, 'Gagal memuat playlist Spotify.')
      : 'Token tidak ditemukan, silakan hubungkan ulang akun';
    throw new SpotifyApiError(
      msg,
      status,
      isSpotifyDevModeError(status, msg) ? 'dev-mode-forbidden' : undefined
    );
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

/** Spotify failure with HTTP status and optional error kind for Dev Mode / auth routing. */
export class SpotifyApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: SpotifyAuthErrorKind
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

export async function fetchSpotifyTopTracksByRange(
  timeRange: 'short_term' | 'medium_term',
  limit = 20
): Promise<SpotifyTrackItem[]> {
  const res = await fetchSpotifyWeb(
    `/me/top/tracks?limit=${Math.min(50, Math.max(1, limit))}&time_range=${timeRange}`
  );
  if (!res || !res.ok) {
    const status = res?.status ?? 0;
    const msg = res ? await parseSpotifyErrorMessage(res, 'Gagal memuat lagu favorit Spotify.') : 'Token Spotify tidak tersedia.';
    throw new SpotifyApiError(
      msg,
      status,
      isSpotifyDevModeError(status, msg) ? 'dev-mode-forbidden' : undefined
    );
  }
  const data = (await res.json()) as { items?: RawSpotifyTrack[] };
  return (data.items ?? [])
    .map((row) => mapSpotifyTrack(row))
    .filter((x): x is SpotifyTrackItem => x !== null);
}

export async function fetchSpotifyTopArtists(limit = 5): Promise<SpotifyArtistItem[]> {
  const res = await fetchSpotifyWeb(
    `/me/top/artists?limit=${Math.min(20, Math.max(1, limit))}&time_range=short_term`
  );
  if (!res || !res.ok) {
    const status = res?.status ?? 0;
    const msg = res ? await parseSpotifyErrorMessage(res, 'Gagal memuat artis favorit Spotify.') : 'Token Spotify tidak tersedia.';
    throw new SpotifyApiError(
      msg,
      status,
      isSpotifyDevModeError(status, msg) ? 'dev-mode-forbidden' : undefined
    );
  }
  const data = (await res.json()) as {
    items?: {
      id?: string;
      name?: string;
      genres?: string[];
      images?: { url?: string }[];
    }[];
  };
  return (data.items ?? [])
    .filter((a): a is NonNullable<typeof a> & { id: string; name: string } =>
      Boolean(a?.id && a?.name)
    )
    .map((a) => ({
      id: a.id,
      name: a.name,
      genres: Array.isArray(a.genres) ? a.genres : [],
      artworkUrl: a.images?.[0]?.url ?? null,
    }));
}

export async function searchSpotifyTracksByArtist(
  artistName: string,
  limit = 8
): Promise<SpotifyTrackItem[]> {
  const clean = artistName.replace(/["']/g, ' ').trim();
  if (!clean) return [];
  const q = encodeURIComponent(`artist:"${clean}"`);
  const res = await fetchSpotifyWeb(
    `/search?type=track&q=${q}&limit=${Math.min(20, Math.max(1, limit))}`
  );
  if (!res || !res.ok) {
    return [];
  }
  const data = (await res.json()) as {
    tracks?: { items?: RawSpotifyTrack[] };
  };
  return (data.tracks?.items ?? [])
    .map((row) => mapSpotifyTrack(row))
    .filter((x): x is SpotifyTrackItem => x !== null);
}

function readCachedRecsBundle(userId: string): SpotifyRecommendationsBundle | null {
  const now = Date.now();
  if (
    memoryRecsCache &&
    memoryRecsCache.userId === userId &&
    now - memoryRecsCache.bundle.fetchedAtMs < SPOTIFY_RECS_CACHE_TTL_MS
  ) {
    return memoryRecsCache.bundle;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(RECS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredRecsCache;
    if (
      parsed &&
      parsed.userId === userId &&
      parsed.bundle &&
      typeof parsed.bundle.fetchedAtMs === 'number' &&
      now - parsed.bundle.fetchedAtMs < SPOTIFY_RECS_CACHE_TTL_MS
    ) {
      memoryRecsCache = parsed;
      return parsed.bundle;
    }
  } catch {
    // Ignore cache read issues
  }
  return null;
}

function writeCachedRecsBundle(userId: string, bundle: SpotifyRecommendationsBundle): void {
  const entry: StoredRecsCache = { userId, bundle };
  memoryRecsCache = entry;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECS_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Ignore storage quota issues
  }
}

/**
 * Multi-signal Spotify recommendation fetch using active non-deprecated endpoints only.
 * Never calls /v1/recommendations, /v1/audio-features, or /v1/artists/{id}/related-artists.
 */
export async function fetchSpotifyRecommendationsBundle(
  opts?: { force?: boolean }
): Promise<SpotifyRecommendationsBundle | null> {
  const profile = getStoredSpotifyProfile();
  const userId = profile?.id;
  if (!userId) return null;

  if (!opts?.force) {
    const cached = readCachedRecsBundle(userId);
    if (cached) return cached;
  }

  const settled = await Promise.allSettled([
    fetchSpotifyTopTracksByRange('short_term', 20),
    fetchSpotifyTopTracksByRange('medium_term', 20),
    fetchSpotifyRecentlyPlayed(),
    fetchSpotifyTopArtists(5),
    fetchSpotifySavedTracks(),
  ]);

  let partialFailure = false;
  let devModeBlocked = false;

  const inspectRejection = (reason: unknown) => {
    partialFailure = true;
    if (
      reason instanceof SpotifyApiError &&
      (reason.code === 'dev-mode-forbidden' || reason.status === 403)
    ) {
      if (isSpotifyDevModeError(reason.status, reason.message) || reason.code === 'dev-mode-forbidden') {
        devModeBlocked = true;
      }
    }
  };

  const topShort = settled[0].status === 'fulfilled' ? settled[0].value : (inspectRejection(settled[0].reason), []);
  const topMedium = settled[1].status === 'fulfilled' ? settled[1].value : (inspectRejection(settled[1].reason), []);
  const recentlyPlayed =
    settled[2].status === 'fulfilled' ? settled[2].value.items.slice(0, 25) : (inspectRejection(settled[2].reason), []);
  const topArtists = settled[3].status === 'fulfilled' ? settled[3].value : (inspectRejection(settled[3].reason), []);
  const savedTracks =
    settled[4].status === 'fulfilled' ? settled[4].value.items.slice(0, 25) : (inspectRejection(settled[4].reason), []);

  // Derive top 2-3 seed artists from topArtists, falling back to frequent artists in user tracks.
  const seedArtistNames: string[] = [];
  const seenArtists = new Set<string>();
  const pushSeedArtist = (name: string) => {
    const primary = name.split(',')[0]?.trim();
    if (!primary) return;
    const norm = primary.toLowerCase();
    if (seenArtists.has(norm)) return;
    seenArtists.add(norm);
    seedArtistNames.push(primary);
  };

  for (const a of topArtists) {
    pushSeedArtist(a.name);
    if (seedArtistNames.length >= 3) break;
  }
  if (seedArtistNames.length < 2) {
    for (const t of [...topShort, ...topMedium, ...recentlyPlayed]) {
      pushSeedArtist(t.artist);
      if (seedArtistNames.length >= 3) break;
    }
  }

  let artistExploreTracks: SpotifyTrackItem[] = [];
  if (!devModeBlocked && seedArtistNames.length > 0) {
    const exploreSettled = await Promise.allSettled(
      seedArtistNames.slice(0, 3).map((name) => searchSpotifyTracksByArtist(name, 8))
    );
    for (const row of exploreSettled) {
      if (row.status === 'fulfilled') {
        artistExploreTracks = artistExploreTracks.concat(row.value);
      } else {
        partialFailure = true;
      }
    }
  }

  const bundle: SpotifyRecommendationsBundle = {
    topShort,
    topMedium,
    recentlyPlayed,
    savedTracks,
    topArtists,
    artistExploreTracks,
    partialFailure,
    devModeBlocked,
    fetchedAtMs: Date.now(),
  };

  if (!devModeBlocked && (topShort.length > 0 || topMedium.length > 0 || recentlyPlayed.length > 0 || savedTracks.length > 0)) {
    writeCachedRecsBundle(userId, bundle);
  }
  return bundle;
}

export async function fetchSpotifyTopTracks(limit = 12): Promise<SpotifyTrackItem[]> {
  try {
    const topItems = await fetchSpotifyTopTracksByRange('short_term', limit);
    if (topItems.length > 0) return topItems;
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
