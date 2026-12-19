'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

const YT_THUMB_RE = /^https:\/\/i\.ytimg\.com\/vi(?:_webp)?\/([\w-]{11})\/(\w+)\.(?:jpg|webp)/;

/**
 * Tiers to try in order: the artwork URL itself; for a non-hqdefault YouTube thumb (e.g.
 * `maxresdefault`, which YouTube often 404s) its `hqdefault.jpg`; then the video's `hqdefault.jpg`.
 */
function buildArtworkCandidates(src: string | null | undefined, ytVideoId?: string): string[] {
  const list: string[] = [];
  const trimmed = src?.trim();
  if (trimmed) {
    list.push(trimmed);
    const yt = YT_THUMB_RE.exec(trimmed);
    if (yt && yt[2] !== 'hqdefault') {
      list.push(`https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`);
    }
  }
  const cleanId = ytVideoId?.trim();
  if (cleanId) {
    const hq = `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`;
    if (!list.includes(hq)) list.push(hq);
  }
  return list;
}

interface ArtworkImageProps {
  src: string | null | undefined;
  ytVideoId?: string;
  alt: string;
  className?: string;
  loading?: 'eager' | 'lazy';
  decoding?: 'async' | 'sync' | 'auto';
  fallback?: ReactNode;
}

/**
 * Resilient artwork image: resets error state synchronously when the source changes,
 * walks YouTube thumbnail fallbacks on error, and catches images that failed before hydration.
 */
export function ArtworkImage({
  src,
  ytVideoId,
  alt,
  className = 'h-full w-full object-cover',
  loading = 'eager',
  decoding = 'async',
  fallback = null,
}: ArtworkImageProps) {
  const sourceKey = `${src?.trim() ?? ''}|${ytVideoId?.trim() ?? ''}`;
  const candidates = useMemo(
    () => buildArtworkCandidates(src, ytVideoId),
    [src, ytVideoId]
  );
  const [state, setState] = useState<{ key: string; tier: number }>({
    key: sourceKey,
    tier: 0,
  });
  const tier = state.key === sourceKey ? state.tier : 0;
  const activeSrc = candidates[tier];
  const imgRef = useRef<HTMLImageElement>(null);

  const advanceTier = (failedTier: number) => {
    setState((prev) => {
      const current = prev.key === sourceKey ? prev.tier : 0;
      return current === failedTier ? { key: sourceKey, tier: current + 1 } : prev;
    });
  };

  // Catch SSR / pre-hydration image errors that never fire React's `onError`.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0 && activeSrc) {
      advanceTier(tier);
    }
  });

  if (!activeSrc) return <>{fallback}</>;

  return (
    <img
      key={activeSrc}
      ref={imgRef}
      src={activeSrc}
      alt={alt}
      loading={loading}
      decoding={decoding}
      className={className}
      onError={() => advanceTier(tier)}
    />
  );
}
