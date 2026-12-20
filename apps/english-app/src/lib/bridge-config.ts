import { buildKaraokeLink, isSafeBridgeBaseUrl, type KaraokeLinkPayload } from '@dugongin/bridge';

const DEFAULT_DUGONG_ORIGIN = 'http://localhost:3000';

export function getDugongKaraokeBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_DUGONGINAJA_URL?.trim();
  if (configured && isSafeBridgeBaseUrl(configured)) {
    const clean = configured.replace(/\/+$/, '');
    return `${clean}/karaoke`;
  }
  return `${DEFAULT_DUGONG_ORIGIN}/karaoke`;
}

export function buildDugongKaraokeHref(payload: Omit<KaraokeLinkPayload, 'origin'>): string {
  return buildKaraokeLink(getDugongKaraokeBaseUrl(), {
    ...payload,
    origin: 'english-app',
  });
}
