'use client';

import { useState } from 'react';
import {
  ArrowRight,
  BookOpenText,
  FileText,
  Headphones,
  Mic2,
  MonitorPlay,
  Music2,
  Sparkles,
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
    <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center px-4 py-10 sm:px-6">
      <div className="ocean-glass animate-dugong-in relative w-full max-w-3xl overflow-hidden rounded-[2rem] p-6 sm:p-11">
        {/* Soft ambient shimmer glow inside hero card */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-[#167D8D]/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-[#B9E4E8]/28 blur-3xl"
        />

        <div className="relative z-10 flex flex-col items-center text-center">
          {/* Emblem + Wordmark */}
          <div className="mb-6 flex items-center gap-3">
            <img
              src="/logo.jpeg"
              alt="Logo DugonginAja"
              className="brand-logo h-12 w-12 rounded-2xl"
            />
            <div className="text-left">
              <span className="font-display block text-lg font-extrabold tracking-tight text-[var(--ink)]">
                DugonginAja
              </span>
              <span className="text-xs font-medium text-[#167D8D] dark:text-[#B9E4E8]">
                Panduan Baca Lirik &amp; Teks Asing
              </span>
            </div>
          </div>

          {/* Headline */}
          <h1 className="font-display max-w-2xl text-3xl font-extrabold tracking-tight text-[var(--ink)] sm:text-5xl sm:leading-[1.1]">
            Nyanyi &amp; baca bahasa asing,{' '}
            <span className="text-[#167D8D] dark:text-[#B9E4E8]">
              semudah baca bahasa Indonesia.
            </span>
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base">
            Tempel tautan lagu favoritmu atau ketik naskah Inggris, Korea, Jepang, Spanyol,
            Prancis, hingga Jerman. Langsung jadi panduan lafal santai di perambanmu.
          </p>

          {/* Primary & Secondary CTAs */}
          <div className="mt-8 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
            <button
              type="button"
              onClick={() => onEnterWorkspace('karaoke')}
              className="ocean-pill-btn ocean-active-pill flex w-full items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold sm:w-auto"
            >
              <span>Coba Langsung</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            {spotifyProfile ? (
              <button
                type="button"
                onClick={() => onEnterWorkspace('karaoke')}
                className="ocean-pill-btn flex w-full items-center justify-center gap-2.5 border border-[var(--border-strong)] bg-[var(--surface-low)] px-6 py-3.5 text-sm font-semibold text-[var(--ink)] hover:border-[#167D8D]/50 sm:w-auto"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>Masuk sebagai {spotifyProfile.displayName}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthNotice(null);
                  setAuthModalOpen(true);
                }}
                className="ocean-pill-btn flex w-full items-center justify-center gap-2 border border-[var(--border-strong)] bg-[var(--surface-low)] px-6 py-3.5 text-sm font-semibold text-[var(--ink)] hover:border-[#167D8D]/50 sm:w-auto"
              >
                <UserRound className="h-4 w-4 text-[#167D8D] dark:text-[#B9E4E8]" />
                <span>Masuk / Daftar</span>
              </button>
            )}
          </div>

          {/* 3 Compact Feature Cards */}
          <div className="mt-9 grid w-full grid-cols-1 gap-3 text-left sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onEnterWorkspace('karaoke')}
              className="group rounded-2xl border border-[var(--border)] bg-[var(--surface-low)] p-4 transition-all hover:-translate-y-0.5 hover:border-[#167D8D]/40"
            >
              <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-[#167D8D]/12 text-[#167D8D] dark:bg-[#B9E4E8]/15 dark:text-[#B9E4E8]">
                <Headphones className="h-4 w-4" />
              </div>
              <p className="text-sm font-bold text-[var(--ink)]">Karaoke Sinkron</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                Video musik + lirik santai per bait yang ikut berjalan otomatis.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onEnterWorkspace('dokumen')}
              className="group rounded-2xl border border-[var(--border)] bg-[var(--surface-low)] p-4 transition-all hover:-translate-y-0.5 hover:border-[#167D8D]/40"
            >
              <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-[#167D8D]/12 text-[#167D8D] dark:bg-[#B9E4E8]/15 dark:text-[#B9E4E8]">
                <FileText className="h-4 w-4" />
              </div>
              <p className="text-sm font-bold text-[var(--ink)]">Mode Teks</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                Ubah artikel, kutipan, atau lirik mentah &amp; edit pelafalan tiap kata.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onEnterWorkspace('teleprompter')}
              className="group rounded-2xl border border-[var(--border)] bg-[var(--surface-low)] p-4 transition-all hover:-translate-y-0.5 hover:border-[#167D8D]/40"
            >
              <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-[#167D8D]/12 text-[#167D8D] dark:bg-[#B9E4E8]/15 dark:text-[#B9E4E8]">
                <MonitorPlay className="h-4 w-4" />
              </div>
              <p className="text-sm font-bold text-[var(--ink)]">Teleprompter</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                Layar baca gelap berfokus tinggi dengan jeda napas untuk MC &amp; presentasi.
              </p>
            </button>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#167D8D] dark:text-[#B9E4E8]" />
              Tanpa wajib akun
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BookOpenText className="h-3.5 w-3.5 text-[#167D8D] dark:text-[#B9E4E8]" />
              Mendukung Inggris, Korea, Jepang, Spanyol, Prancis &amp; Jerman
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mic2 className="h-3.5 w-3.5 text-[#167D8D] dark:text-[#B9E4E8]" />
              Dengarkan pelafalan kata langsung
            </span>
          </div>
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
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                aria-label="Tutup jendela masuk"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={handleSpotifyClick}
                className="ocean-pill-btn flex w-full items-center justify-center gap-2.5 bg-[#1DB954] px-5 py-3 text-sm font-semibold text-[#071B2B] shadow-sm transition hover:brightness-105"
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
                className="ocean-pill-btn flex w-full items-center justify-center gap-2.5 border border-[var(--border-strong)] bg-[var(--surface-low)] px-5 py-3 text-sm font-semibold text-[var(--ink)] hover:border-[#167D8D]/45"
              >
                <span className="text-sm font-bold text-[#167D8D] dark:text-[#B9E4E8]">G</span>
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
                  className="ocean-pill-btn flex w-full items-center justify-center gap-2 border border-transparent bg-[var(--surface-subtle)] px-5 py-2.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--border-strong)]"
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
