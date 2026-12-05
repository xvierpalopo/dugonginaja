import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Panggung Karaoke — DugonginAja' };

/**
 * Karaoke Stage 3 (`/karaoke/[videoId]`). Rendered by KaraokeView via ../layout.tsx.
 * Warm navigation (same video as the active track) keeps playing; cold loads / refreshes / back-forward
 * to another id are loaded by KaraokePlayerProvider (cue only, no autoplay).
 */
export default function KaraokeStagePage() {
  return null;
}
