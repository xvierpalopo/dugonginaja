'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, UserRound, X } from 'lucide-react';
import {
  DETAILS_SETTLE_DELAY_SEC,
  EASE_OUT,
  PRESS_SCALE,
} from '@/lib/motion';
import type { AppMode, SpotifyUserProfile } from '@/lib/types';
import { GoogleLogoIcon, SpotifyLogoIcon } from './BrandIcons';
import { ArcModalDialog } from './MotionPrimitives';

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
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{
          opacity: 1,
          y: 0,
          transition: { duration: 0.24, ease: EASE_OUT },
        }}
        className="mx-auto flex w-full max-w-4xl flex-col items-center text-center"
      >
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
            <span className="text-xs font-semibold text-[#0E6370] dark:text-[#94A3B8]">
              Panduan Baca Lirik &amp; Teks Asing
            </span>
          </div>
        </div>

        {/* Full-Width Airy Editorial Headline */}
        <h1 className="font-display max-w-3xl text-4xl font-extrabold tracking-tight text-[var(--ink)] sm:text-6xl sm:leading-[1.08]">
          Nyanyi &amp; baca bahasa asing,{' '}
          <span className="text-[#0E6370] dark:text-[#14B8A6]">
            semudah baca bahasa Indonesia.
          </span>
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{
            opacity: 1,
            y: 0,
            transition: {
              duration: 0.22,
              delay: DETAILS_SETTLE_DELAY_SEC,
              ease: EASE_OUT,
            },
          }}
          className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--ink-muted)] sm:text-lg"
        >
          Ketik lirik atau tempel tautan lagu favoritmu. Korea, Jepang, Thailand, Filipina, Mandarin,
          Inggris, hingga Spanyol langsung terbaca santai sesuai irama.
        </motion.p>

        {/* Primary & Secondary Pill CTAs */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{
            opacity: 1,
            y: 0,
            transition: {
              duration: 0.22,
              delay: DETAILS_SETTLE_DELAY_SEC * 2,
              ease: EASE_OUT,
            },
          }}
          className="mt-9 flex w-full flex-col items-center justify-center gap-3.5 sm:w-auto sm:flex-row"
        >
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => onEnterWorkspace('karaoke')}
            className="ocean-pill-btn ocean-active-pill flex w-full cursor-pointer items-center justify-center gap-2 px-8 py-3.5 text-sm font-bold sm:w-auto"
          >
            <span>Coba Langsung</span>
            <ArrowRight className="h-4 w-4" />
          </motion.button>

          {spotifyProfile ? (
            <motion.button
              type="button"
              whileTap={{ scale: PRESS_SCALE }}
              onClick={() => onEnterWorkspace('karaoke')}
              className="ocean-glass ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2.5 px-7 py-3.5 text-sm font-semibold text-[var(--ink)] hover:border-[#14B8A6]/45 sm:w-auto"
            >
              <SpotifyLogoIcon className="h-5 w-5" />
              <span>Masuk sebagai {spotifyProfile.displayName}</span>
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: PRESS_SCALE }}
              onClick={() => {
                setAuthNotice(null);
                setAuthModalOpen(true);
              }}
              className="ocean-glass ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold text-[var(--ink)] hover:border-[#14B8A6]/45 sm:w-auto"
            >
              <UserRound className="h-4 w-4 text-[#0E6370] dark:text-[#94A3B8]" />
              <span>Masuk / Daftar</span>
            </motion.button>
          )}
        </motion.div>

        {/* Clean Minimal Mode Quick Links */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{
            opacity: 1,
            y: 0,
            transition: {
              duration: 0.22,
              delay: DETAILS_SETTLE_DELAY_SEC * 3,
              ease: EASE_OUT,
            },
          }}
          className="mt-10 flex flex-wrap items-center justify-center gap-2.5 text-xs font-semibold text-[var(--ink-muted)]"
        >
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => onEnterWorkspace('karaoke')}
            className="ocean-pill-btn cursor-pointer border border-[var(--border)] bg-[var(--surface-low)] px-4 py-1.5 text-[var(--ink)] hover:border-[#14B8A6]/50"
          >
            Karaoke Sinkron
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => onEnterWorkspace('dokumen')}
            className="ocean-pill-btn cursor-pointer border border-[var(--border)] bg-[var(--surface-low)] px-4 py-1.5 text-[var(--ink)] hover:border-[#14B8A6]/50"
          >
            Mode Teks
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => onEnterWorkspace('teleprompter')}
            className="ocean-pill-btn cursor-pointer border border-[var(--border)] bg-[var(--surface-low)] px-4 py-1.5 text-[var(--ink)] hover:border-[#14B8A6]/50"
          >
            Teleprompter
          </motion.button>
        </motion.div>
      </motion.div>

      {/* Auth / Masuk Arc Modal (Rules 1, 7, 10, 13, 15) */}
      <ArcModalDialog
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        ariaLabel="Masuk ke DugonginAja"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              Hubungkan Akun Musikmu
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
              Putar playlist pribadimu atau langsung coba semua fitur tanpa login.
            </p>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => setAuthModalOpen(false)}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
            aria-label="Tutup jendela masuk"
          >
            <X className="h-4 w-4" />
          </motion.button>
        </div>

        <div className="mt-5 space-y-2.5">
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={handleSpotifyClick}
            className="ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2 bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/40 px-5 py-3 text-sm font-semibold text-[#071B2B] dark:text-white transition"
          >
            <SpotifyLogoIcon className="h-5 w-5" />
            <span>Masuk dengan Spotify</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() =>
              setAuthNotice(
                'Login Google segera hadir. Kamu bisa lanjut sebagai Tamu tanpa batas sekarang juga.'
              )
            }
            className="ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2.5 border border-[var(--border-strong)] bg-[var(--surface-low)] px-5 py-3 text-sm font-semibold text-[var(--ink)] hover:border-[#14B8A6]/45"
          >
            <GoogleLogoIcon className="h-5 w-5" />
            <span>Lanjut dengan Google</span>
          </motion.button>

          {authNotice && (
            <div className="rounded-2xl border border-[#14B8A6]/30 bg-[#14B8A6]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink)]">
              {authNotice}
            </div>
          )}

          <div className="pt-2">
            <motion.button
              type="button"
              whileTap={{ scale: PRESS_SCALE }}
              onClick={() => {
                setAuthModalOpen(false);
                onEnterWorkspace('karaoke');
              }}
              className="ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2 border border-transparent bg-[var(--surface-subtle)] px-5 py-2.5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--border-strong)]"
            >
              <span>Lanjut sebagai Tamu</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </motion.button>
          </div>
        </div>
      </ArcModalDialog>
    </div>
  );
}
