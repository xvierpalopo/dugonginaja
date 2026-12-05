import type { AppMode } from './types';

/** Stage segment used when the active track has no YouTube video (lyrics-only, local file, Spotify companion). */
export const STAGE_LOCAL_ID = 'lokal';

const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function isYouTubeId(value: string | null | undefined): value is string {
  return typeof value === 'string' && YT_ID_RE.test(value);
}

export function isWelcomePath(pathname: string): boolean {
  return pathname === '/';
}

export function isAuthPath(pathname: string): boolean {
  return pathname === '/auth' || pathname.startsWith('/auth/');
}

/** `/karaoke/[videoId]` -> the dynamic segment, otherwise null. */
export function stageSegmentFromPath(pathname: string): string | null {
  const match = /^\/karaoke\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function isStagePath(pathname: string): boolean {
  return stageSegmentFromPath(pathname) !== null;
}

export function stagePath(videoId?: string | null): string {
  return `/karaoke/${isYouTubeId(videoId) ? videoId : STAGE_LOCAL_ID}`;
}

export function modeFromPathname(pathname: string): AppMode | null {
  if (pathname === '/teks' || pathname.startsWith('/teks/')) return 'dokumen';
  if (pathname === '/teleprompter' || pathname.startsWith('/teleprompter/')) return 'teleprompter';
  if (pathname === '/karaoke' || pathname.startsWith('/karaoke/')) return 'karaoke';
  return null;
}

export const MODE_PATHS: Record<AppMode, string> = {
  karaoke: '/karaoke',
  dokumen: '/teks',
  teleprompter: '/teleprompter',
};

/** Old `/?mode=...` deep links -> real routes. */
export function legacyModeRedirect(mode: string | null | undefined): string | null {
  if (mode === 'dokumen') return MODE_PATHS.dokumen;
  if (mode === 'teleprompter') return MODE_PATHS.teleprompter;
  if (mode === 'karaoke') return MODE_PATHS.karaoke;
  return null;
}
