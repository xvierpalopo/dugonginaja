'use client';

import { useState } from 'react';
import {
  ArrowRight,
  Music2,
  UserRound,
  X,
} from 'lucide-react';
import type { AppMode, SpotifyUserProfile } from '@/lib/types';

interface WelcomeViewProps {
  onEnterWorkspace: (targetMode?: AppMode) => void;
  spotifyProfile: SpotifyUserProfile | null;
  isSpotifyConfigured: boolean;
  onConnectSpotify: () => void;
}

export function WelcomeView({
  onEnterWorkspace,
  spotifyProfile,
  isSpotifyConfigured,
  onConnectSpotify,
}: WelcomeViewProps) {
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const handleSpotifyClick = () => {
    if (isSpotifyConfigured) {
      onConnectSpotify();
      return;
    }
    setAuthNotice(
      'Koneksi akun Spotify sedang disiapkan. Kamu tetap bisa mencari semua lagu dan memakai semua fitur sebagai Tamu sekarang.'
    );
  };

  return (
    <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center px-6 py-16">
      <div className="animate-dugong-in mx-auto flex w-full max-w-4xl flex-col items-center text-center">
        {/* Emblem + Wordmark */}
        <div className="mb-8 flex items-center gap-3.5">
          <img
            src="/logo.jpeg"
            alt="Logo DugonginAja"
            className="brand-logo h-14 w-14 rounded-2xl"
          />
          <div className="text-left">
            <span className="font-display block text-xl font-extrabold tracking-tight text-[var(--ink)]">
              DugonginAja
            </span>
            <span className="text-xs font-semibold text-[#0E6370] dark:text-[#B9E4E8]">
              Panduan Baca Lirik &amp; Teks Asing
            </span>
          </div>
        </div>

        {/* Full-Width Airy Editorial Headline */}
        <h1 className="font-display max-w-3xl text-4xl font-extrabold tracking-tight text-[var(--ink)] sm:text-6xl sm:leading-[1.08]">
          Nyanyi &amp; baca bahasa asing,{' '}
          <span className="text-[#0E6370] dark:text-[#67E8F9]">
            semudah baca bahasa Indonesia.
          </span>
        </h1>

        <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--ink-muted)] sm:text-lg">
          Ketik lirik atau tempel tautan lagu favoritmu. Korea, Jepang, Thailand, Filipina, Mandarin,
          Inggris, hingga Spanyol langsung terbaca santai sesuai irama.
        </p>

        {/* Primary & Secondary Pill CTAs */}
        <div className="mt-9 flex w-full flex-col items-center justify-center gap-3.5 sm:w-auto sm:flex-row">
          <button
            type="button"
            onClick={() => onEnterWorkspace('karaoke')}
            className="ocean-pill-btn ocean-active-pill flex w-full cursor-pointer items-center justify-center gap-2 px-8 py-3.5 text-sm font-bold sm:w-auto"
          >
            <span>Coba Langsung</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          {spotifyProfile ? (
            <button
              type="button"
              onClick={() => onEnterWorkspace('karaoke')}
              className="ocean-glass ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2.5 px-7 py-3.5 text-sm font-semibold text-[var(--ink)] hover:border-[#0E6370]/50 sm:w-auto"
            >
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              <span>Masuk sebagai {spotifyProfile.displayName}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAuthNotice(null);
                setAuthModalOpen(true);
              }}
              className="ocean-glass ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold text-[var(--ink)] hover:border-[#0E6370]/50 sm:w-auto"
            >
              <UserRound className="h-4 w-4 text-[#0E6370] dark:text-[#B9E4E8]" />
              <span>Masuk / Daftar</span>
            </button>
          )}
        </div>

        {/* Clean Minimal Mode Quick Links */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-2.5 text-xs font-semibold text-[var(--ink-muted)]">
          <button
            type="button"
            onClick={() => onEnterWorkspace('karaoke')}
            className="ocean-pill-btn cursor-pointer border border-[var(--border)] bg-[var(--surface-low)] px-4 py-1.5 text-[var(--ink)] hover:border-[#0E6370]/50"
          >
            Karaoke Sinkron
          </button>
          <button
            type="button"
            onClick={() => onEnterWorkspace('dokumen')}
            className="ocean-pill-btn cursor-pointer border border-[var(--border)] bg-[var(--surface-low)] px-4 py-1.5 text-[var(--ink)] hover:border-[#0E6370]/50"
          >
            Mode Teks
          </button>
          <button
            type="button"
            onClick={() => onEnterWorkspace('teleprompter')}
            className="ocean-pill-btn cursor-pointer border border-[var(--border)] bg-[var(--surface-low)] px-4 py-1.5 text-[var(--ink)] hover:border-[#0E6370]/50"
          >
            Teleprompter
          </button>
        </div>
      </div>

      {/* Auth / Masuk Modal */}
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071B2B]/55 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Masuk ke DugonginAja"
        >
          <div className="ocean-glass animate-dugong-in w-full max-w-md rounded-3xl p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                  Hubungkan Akun Musikmu
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                  Putar playlist pribadimu atau langsung coba semua fitur tanpa login.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                aria-label="Tutup jendela masuk"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={handleSpotifyClick}
                className="ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2.5 bg-[#1DB954] px-5 py-3 text-sm font-semibold text-[#071B2B] shadow-sm transition hover:brightness-105"
              >
                <Music2 className="h-4 w-4" />
                <span>Masuk dengan Spotify</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setAuthNotice(
                    'Login Google segera hadir. Kamu bisa lanjut sebagai Tamu tanpa batas sekarang juga.'
                  )
                }
                className="ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2.5 border border-[var(--border-strong)] bg-[var(--surface-low)] px-5 py-3 text-sm font-semibold text-[var(--ink)] hover:border-[#0E6370]/45"
              >
                <span className="text-sm font-bold text-[#0E6370] dark:text-[#B9E4E8]">G</span>
                <span>Lanjut dengan Google</span>
              </button>

              {authNotice && (
                <div className="rounded-2xl border border-[#167D8D]/30 bg-[#167D8D]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink)]">
                  {authNotice}
                </div>
              )}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalOpen(false);
                    onEnterWorkspace('karaoke');
                  }}
                  className="ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2 border border-transparent bg-[var(--surface-subtle)] px-5 py-2.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--border-strong)]"
                >
                  <span>Lanjut sebagai Tamu</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
