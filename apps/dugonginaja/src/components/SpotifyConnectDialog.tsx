'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { SpotifyIcon } from './icons/SpotifyIcon';
import { ArcModalDialog } from './MotionPrimitives';
import { SpotifyPreLoginNotes } from './SpotifyCapabilityBadge';
import { useSpotify } from './providers/SpotifyProvider';

/** The one place a login starts. Spotify is the only account this app can really connect to. */
export function SpotifyConnectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { isConfigured, connectSpotify } = useSpotify();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setBusy(false);
    setNotice(null);
    // Coming back with the browser's Back button restores this page as it was: free the button again.
    const onPageShow = () => setBusy(false);
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [open]);

  const connect = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await connectSpotify();
    } catch {
      setBusy(false);
      setNotice('Spotify belum bisa dibuka dari browser ini. Coba lagi, atau lanjut lewat YouTube.');
    }
  };

  return (
    <ArcModalDialog open={open} onClose={onClose} ariaLabel="Hubungkan Spotify">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-balance text-[var(--ink)]">
              Hubungkan Spotify
            </h2>
            <p className="mt-1 text-sm text-pretty text-[var(--ink-muted)]">
              Bawa playlist dan lagu favoritmu ke sini.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="-mt-1.5 -mr-1.5 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
          >
            <X className="h-5 w-5" strokeWidth={2.25} />
          </button>
        </div>

        <SpotifyPreLoginNotes />

        {isConfigured ? (
          <button
            type="button"
            data-testid="spotify-connect"
            onClick={() => void connect()}
            disabled={busy}
            className="ocean-pill-btn flex min-h-12 w-full cursor-pointer items-center justify-center gap-2.5 whitespace-nowrap bg-[#1DB954] px-5 text-sm font-bold text-black hover:bg-[#1ED760] disabled:opacity-60"
          >
            <SpotifyIcon size={20} />
            <span>{busy ? 'Membuka Spotify…' : 'Hubungkan Spotify'}</span>
          </button>
        ) : (
          <p
            role="status"
            className="rounded-2xl bg-[var(--surface-subtle)] px-3.5 py-3 text-sm text-pretty text-[var(--ink)]"
          >
            Spotify belum tersedia di sini. Semua lagu tetap bisa diputar lewat YouTube.
          </p>
        )}

        {notice ? (
          <p
            role="alert"
            className="rounded-2xl bg-[var(--surface-subtle)] px-3.5 py-3 text-sm text-pretty text-[var(--ink)]"
          >
            {notice}
          </p>
        ) : null}

        <button
          type="button"
          onClick={onClose}
          className="ocean-pill-btn min-h-11 w-full cursor-pointer whitespace-nowrap px-5 text-sm font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
        >
          Lanjut tanpa Spotify
        </button>
      </div>
    </ArcModalDialog>
  );
}
