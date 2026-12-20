'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight, UserRound, X } from 'lucide-react';
import {
  DETAILS_SETTLE_DELAY_SEC,
  EASE_OUT,
  PRESS_SCALE,
} from '@/lib/motion';
import { MODE_PATHS } from '@/lib/routes';
import type { AppMode } from '@/lib/types';
import { GoogleLogoIcon } from './BrandIcons';
import { SpotifyIcon } from './icons/SpotifyIcon';
import { ArcModalDialog } from './MotionPrimitives';
import { HomeRecommendations } from './HomeRecommendations';
import { SpotifyCapabilityBadge, SpotifyPreLoginNotes } from './SpotifyCapabilityBadge';
import { useSpotify } from './providers/SpotifyProvider';

export function WelcomeView() {
  const router = useRouter();
  const {
    profile: spotifyProfile,
    isConfigured: isSpotifyConfigured,
    capability,
    connectSpotify: onConnectSpotify,
  } = useSpotify();
  const onEnterWorkspace = (targetMode: AppMode = 'karaoke') => router.push(MODE_PATHS[targetMode]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const openAuthModal = () => {
    setAuthNotice(null);
    setAuthModalOpen(true);
  };

  const handleSpotifyClick = () => {
    if (isSpotifyConfigured) {
      onConnectSpotify();
      return;
    }
    setAuthNotice(
      'Koneksi akun Spotify sedang disiapkan. Kamu tetap bisa mencari semua lagu dan memakai semua fitur lewat YouTube sekarang.'
    );
  };

  return (
    <div className="relative z-10 flex min-h-dvh flex-col overflow-x-clip px-4 sm:px-6">
      <div className="flex min-h-[78svh] flex-col items-center justify-center py-14 sm:py-16">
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
            <span className="text-xs font-semibold text-[#0E6370] dark:text-[#38BDF8]">
              Nyanyi Lepas, Bebas Belibet
            </span>
          </div>
        </div>

        {/* Full-Width Airy Editorial Headline */}
        <h1 className="font-display max-w-3xl text-4xl font-extrabold tracking-tight text-[var(--ink)] sm:text-6xl sm:leading-[1.08]">
          Nyanyi &amp; baca bahasa asing,{' '}
          <span className="text-[#0E6370] dark:text-[#38BDF8]">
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
          className="mt-4 text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400"
        >
          Tersedia: Korea · Jepang · Mandarin · Thailand · Filipina · Inggris · Spanyol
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
              className="ocean-glass ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2.5 px-7 py-3.5 text-sm font-semibold text-[var(--ink)] hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50 sm:w-auto"
            >
              <SpotifyIcon className="h-5 w-5" />
              <span>Masuk sebagai {spotifyProfile.displayName}</span>
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: PRESS_SCALE }}
              onClick={openAuthModal}
              className="ocean-glass ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold text-[var(--ink)] hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50 sm:w-auto"
            >
              <UserRound className="h-4 w-4 text-[#0E6370] dark:text-[#38BDF8]" />
              <span>Masuk / Daftar</span>
            </motion.button>
          )}
        </motion.div>

        {spotifyProfile ? (
          <div className="mt-5">
            <SpotifyCapabilityBadge capability={capability} />
          </div>
        ) : null}
      </motion.div>
      </div>

      {/* Personalized (Spotify) or daily-rotated (Guest) recommendation shelves */}
      <HomeRecommendations onRequestConnect={openAuthModal} />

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

        <div className="mt-4 space-y-2.5">
          <SpotifyPreLoginNotes />

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={handleSpotifyClick}
            className="ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2.5 border border-[#1DB954] bg-[#1DB954] px-5 py-3 text-sm font-bold tracking-wide text-[#000000] transition hover:bg-[#1ED760] dark:border-[#1DB954]/40 dark:bg-white/[0.05] dark:text-white dark:shadow-[0_0_20px_rgba(29,185,84,0.15)] dark:hover:border-[#1DB954]/70 dark:hover:bg-white/[0.09]"
          >
            <SpotifyIcon size={20} />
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
            className="ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2.5 border border-[var(--border-strong)] bg-[var(--surface-low)] px-5 py-3 text-sm font-semibold text-[var(--ink)] hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50"
          >
            <GoogleLogoIcon className="h-5 w-5" />
            <span>Lanjut dengan Google</span>
          </motion.button>

          {authNotice && (
            <div className="rounded-2xl border border-[#0E6370]/25 bg-[#0E6370]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink)] dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/10">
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
