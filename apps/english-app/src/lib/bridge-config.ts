import { buildKaraokeLink, isSafeBridgeBaseUrl, type KaraokeLinkPayload } from '@dugongin/bridge';
import { phraseLangFor } from '@/data/courses/registry';
import type { CourseMeta, LearningAccent } from './types';

const DEFAULT_DUGONG_ORIGIN = 'http://localhost:3000';

export function getDugongKaraokeBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_DUGONGINAJA_URL?.trim();
  if (configured && isSafeBridgeBaseUrl(configured)) {
    const clean = configured.replace(/\/+$/, '');
    return `${clean}/karaoke`;
  }
  return `${DEFAULT_DUGONG_ORIGIN}/karaoke`;
}

/** Front page of DugonginAja. */
export function dugonginAjaHomeUrl(): string {
  return getDugongKaraokeBaseUrl().replace(/\/karaoke$/, '/');
}

/** Karaoke in the language being learned, or null when DugonginAja cannot read that language yet. */
export function karaokeHrefFor(course: CourseMeta, accent: LearningAccent): string | null {
  return course.karaokeQuery
    ? buildDugongKaraokeHref({ query: course.karaokeQuery, sourceLang: phraseLangFor(course.id, accent) })
    : null;
}

/** The victory song of a character, ready to sing. */
export function karaokeHrefForSong({ title, artist, videoId }: { title: string; artist: string; videoId: string }): string {
  return buildDugongKaraokeHref({ query: `${artist} ${title}`, videoId, sourceLang: 'id' });
}

export function buildDugongKaraokeHref(payload: Omit<KaraokeLinkPayload, 'origin'>): string {
  return buildKaraokeLink(getDugongKaraokeBaseUrl(), {
    ...payload,
    origin: 'english-app',
  });
}
