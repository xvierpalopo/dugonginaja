'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import {
  DETAILS_SETTLE_DELAY_SEC,
  EASE_OUT,
  PRESS_SCALE,
} from '@/lib/motion';
import { announceNavigation } from '@/hooks/usePendingPath';
import { MODE_PATHS } from '@/lib/routes';
import type { AppMode } from '@/lib/types';
import { SpotifyIcon } from './icons/SpotifyIcon';
import { SingerLineup } from './SingerLineup';
import { HomeRecommendations } from './HomeRecommendations';
import { SpotifyCapabilityBadge } from './SpotifyCapabilityBadge';
import { SpotifyConnectDialog } from './SpotifyConnectDialog';
import { useSpotify } from './providers/SpotifyProvider';

export function WelcomeView() {
  const router = useRouter();
  const { profile: spotifyProfile, capability } = useSpotify();
  const onEnterWorkspace = (targetMode: AppMode = 'karaoke') => {
    announceNavigation(MODE_PATHS[targetMode]);
    router.push(MODE_PATHS[targetMode]);
  };
  const [connectOpen, setConnectOpen] = useState(false);

  return (
    <div className="relative z-10 flex min-h-dvh flex-col overflow-x-clip px-4 sm:px-6">
      <div className="flex min-h-[78svh] flex-col items-center justify-center py-8 sm:py-12">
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
        <div className="mb-5 flex items-center gap-3.5">
          <img
            src="/logo.jpeg"
            alt="Logo DugonginAja"
            className="brand-logo h-14 w-14 rounded-2xl"
          />
          <div className="text-left">
            <span className="font-display block text-xl font-extrabold tracking-tight text-[var(--ink)]">
              DugonginAja
            </span>
            <span className="text-xs font-semibold whitespace-nowrap text-[#0E6370] dark:text-[#38BDF8]">
              Nyanyi Lepas, Bebas Belibet
            </span>
          </div>
        </div>

        <SingerLineup />

        {/* Full-Width Airy Editorial Headline */}
        <h1 className="font-display max-w-3xl text-4xl font-extrabold tracking-tight text-balance text-[var(--ink)] sm:text-6xl sm:leading-[1.08]">
          Nyanyi lagu asing{' '}
          <span className="text-[#0E6370] dark:text-[#38BDF8]">
            semudah baca Indonesia.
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
          className="mt-4 max-w-md text-sm font-medium text-balance text-[var(--ink-muted)]"
        >
          Korea, Jepang, Mandarin, Thailand, Filipina, Inggris, Spanyol, dan lainnya.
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
            className="ocean-pill-btn ocean-active-pill flex w-full cursor-pointer whitespace-nowrap items-center justify-center gap-2 px-8 py-3.5 text-sm font-bold sm:w-auto"
          >
            <span>Mulai bernyanyi</span>
            <ArrowRight className="h-4 w-4" />
          </motion.button>

          {spotifyProfile ? (
            <motion.button
              type="button"
              whileTap={{ scale: PRESS_SCALE }}
              onClick={() => onEnterWorkspace('karaoke')}
              className="ocean-glass ocean-pill-btn flex w-full cursor-pointer whitespace-nowrap items-center justify-center gap-2.5 px-7 py-3.5 text-sm font-semibold text-[var(--ink)] hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50 sm:w-auto"
            >
              <SpotifyIcon className="h-5 w-5" />
              <span className="truncate">Lanjut sebagai {spotifyProfile.displayName}</span>
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: PRESS_SCALE }}
              onClick={() => setConnectOpen(true)}
              className="ocean-glass ocean-pill-btn flex w-full cursor-pointer whitespace-nowrap items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold text-[var(--ink)] hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50 sm:w-auto"
            >
              <SpotifyIcon className="h-5 w-5" />
              <span>Hubungkan Spotify</span>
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
      <HomeRecommendations onRequestConnect={() => setConnectOpen(true)} />

      <SpotifyConnectDialog open={connectOpen} onClose={() => setConnectOpen(false)} />
    </div>
  );
}
