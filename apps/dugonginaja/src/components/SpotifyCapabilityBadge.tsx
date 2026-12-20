'use client';

import { Check, Radio, Smartphone, Youtube } from 'lucide-react';
import {
  SPOTIFY_PRE_LOGIN_NOTES,
  type SpotifyPlaybackCapability,
} from '@/lib/spotify-capability';
import { SpotifyIcon } from './icons/SpotifyIcon';

interface SpotifyCapabilityBadgeProps {
  capability: SpotifyPlaybackCapability;
  className?: string;
}

/** Compact live status pill showing how audio currently routes (Spotify SDK vs YouTube). */
export function SpotifyCapabilityBadge({
  capability,
  className = '',
}: SpotifyCapabilityBadgeProps) {
  const isNativeSpotify = capability.audioEngine === 'spotify-sdk';
  const isMobileSpotify = capability.mode === 'spotify-mobile';
  const isGuest = capability.mode === 'guest-youtube';

  return (
    <span
      data-testid="spotify-capability-badge"
      title={capability.shortNote}
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight ${
        isNativeSpotify
          ? 'border-[#1DB954]/35 bg-[#1DB954]/14 text-[#0A5A28] dark:text-[#6EE79E]'
          : isGuest
            ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[var(--ink-muted)]'
            : 'border-[#0E6370]/30 bg-[#0E6370]/10 text-[#0E6370] dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/12 dark:text-[#7DD3FC]'
      } ${className}`}
    >
      {isGuest ? (
        <Youtube className="h-3.5 w-3.5 shrink-0 text-[#DC2626] dark:text-[#F87171]" />
      ) : isMobileSpotify ? (
        <span className="inline-flex shrink-0 items-center gap-1">
          <SpotifyIcon size={13} />
          <Smartphone className="h-3 w-3 shrink-0" />
        </span>
      ) : (
        <SpotifyIcon size={13} />
      )}
      <span className="truncate">{capability.badgeLabel}</span>
      {isNativeSpotify ? <Radio className="h-3 w-3 shrink-0" /> : null}
    </span>
  );
}

/** Concise pre-login transparency notes explaining Guest YouTube, sync, and audio routing. */
export function SpotifyPreLoginNotes({ className = '' }: { className?: string }) {
  return (
    <ul
      data-testid="spotify-pre-login-notes"
      className={`space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-low)] p-3.5 text-left text-xs leading-relaxed text-[var(--ink-muted)] ${className}`}
    >
      {SPOTIFY_PRE_LOGIN_NOTES.map((note) => (
        <li key={note} className="flex items-start gap-2">
          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#0E6370]/12 text-[#0E6370] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]">
            <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
          </span>
          <span>{note}</span>
        </li>
      ))}
    </ul>
  );
}
