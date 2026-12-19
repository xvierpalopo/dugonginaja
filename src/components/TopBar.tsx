'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGroup, motion } from 'framer-motion';
import {
  FileText,
  History,
  LogOut,
  Mic2,
  MonitorPlay,
  Moon,
  Radio,
  Sun,
  User,
  X,
} from 'lucide-react';
import { PRESS_SCALE } from '@/lib/motion';
import { MODE_PATHS, modeFromPathname } from '@/lib/routes';
import type { AppMode } from '@/lib/types';
import { ArtworkImage } from './ArtworkImage';
import { SpotifyIcon } from './icons/SpotifyIcon';
import {
  ArcModalDialog,
  BlurSwapIcon,
  LAYOUT_MORPH_TRANSITION,
} from './MotionPrimitives';
import { usePreferences } from './providers/PreferencesProvider';
import { useSpotify } from './providers/SpotifyProvider';

interface TopBarProps {
  onFollowCurrentlyPlaying: () => void;
}

const APP_MODES: { value: AppMode; label: string }[] = [
  { value: 'karaoke', label: 'Karaoke' },
  { value: 'dokumen', label: 'Teks' },
  { value: 'teleprompter', label: 'Teleprompter' },
];

/**
 * Persistent top bar. The active tab comes straight from the URL and navigation is plain `<Link>`s.
 * Must not subscribe to the playback clock (useKaraokeTime) or it would re-render ~10x/s.
 */
export default function TopBar({ onFollowCurrentlyPlaying }: TopBarProps) {
  const mode = modeFromPathname(usePathname());
  const { theme, toggleTheme: onToggleTheme, historyItems, setHistoryOpen } = usePreferences();
  const {
    profile: spotifyProfile,
    isConfigured: isSpotifyConfigured,
    currentlyPlaying,
    connectSpotify: onConnectSpotify,
    disconnect: onDisconnectSpotify,
  } = useSpotify();
  const historyCount = historyItems.length;
  const onOpenHistory = () => setHistoryOpen(true);
  const [accountOpen, setAccountOpen] = useState(false);
  const [infoNote, setInfoNote] = useState<string | null>(null);

  const handleSpotifyConnectClick = () => {
    if (isSpotifyConfigured) {
      setInfoNote(null);
      setAccountOpen(false);
      onConnectSpotify();
      return;
    }
    setInfoNote(
      'Koneksi Spotify sedang disiapkan. Kamu tetap bisa mencari semua lagu sebagai Tamu.'
    );
  };

  return (
    <>
      <header className="sticky top-0 z-40 pt-2.5 sm:pt-3">
        <div className="mx-auto w-full max-w-7xl px-3 sm:px-6">
          <div className="ocean-glass flex h-16 items-center justify-between gap-3 rounded-full px-3.5 sm:px-5">
            {/* Brand */}
            <motion.div whileTap={{ scale: PRESS_SCALE }} className="shrink-0">
              <Link
                href="/"
                className="flex cursor-pointer items-center gap-2.5 rounded-full py-1 pr-2 transition-opacity hover:opacity-85"
                title="Kembali ke beranda utama"
              >
                <img
                  src="/logo.jpeg"
                  alt="DugonginAja"
                  className="brand-logo h-8 w-8 rounded-xl"
                />
                <span className="font-display text-sm font-extrabold tracking-tight text-[var(--ink)] sm:text-base">
                  DugonginAja
                </span>
              </Link>
            </motion.div>

            {/* Center Segmented Pill Switcher with Shared layoutId (Rules 9 & 20) */}
            <LayoutGroup id="main-header-tabs">
              <nav
                aria-label="Mode Utama"
                className="hidden items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-low)] p-1 md:flex"
              >
                {APP_MODES.map((item) => {
                  const active = mode === item.value;
                  return (
                    <Link
                      key={item.value}
                      href={MODE_PATHS[item.value]}
                      aria-current={active ? 'page' : undefined}
                      className={`ocean-pill-btn relative inline-block cursor-pointer px-4 py-1.5 text-xs font-semibold tracking-tight transition-colors ${
                        active
                          ? 'text-[#F8FAFC] dark:text-[#090A0F]'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {active ? (
                        <motion.span
                          layoutId="activeNavPill"
                          transition={LAYOUT_MORPH_TRANSITION}
                          className="ocean-active-pill absolute inset-0 rounded-full"
                        />
                      ) : null}
                      <span className="relative z-10">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </LayoutGroup>

            {/* Right Controls: History (available on mobile & desktop) + Theme + Account */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: PRESS_SCALE }}
                onClick={onOpenHistory}
                className="ocean-pill-btn relative inline-flex h-9 cursor-pointer items-center gap-1.5 border border-[var(--border)] bg-[var(--surface-low)] px-2.5 text-xs font-medium text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] md:px-3"
                aria-label="Buka riwayat"
                title="Riwayat Bacaan"
              >
                <History className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Riwayat</span>
                {historyCount > 0 && (
                  <span className="rounded-full bg-[#FF5733] px-1.5 py-0.2 text-[10px] font-bold text-white">
                    {historyCount}
                  </span>
                )}
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: PRESS_SCALE }}
                onClick={onToggleTheme}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-low)] text-[var(--ink-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
                aria-label={theme === 'dark' ? 'Ubah ke mode terang' : 'Ubah ke mode gelap'}
                title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
              >
                <BlurSwapIcon iconKey={theme}>
                  {theme === 'dark' ? (
                    <Sun className="h-4 w-4" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                </BlurSwapIcon>
              </motion.button>

              {spotifyProfile ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: PRESS_SCALE }}
                  onClick={() => setAccountOpen(true)}
                  className="ocean-pill-btn flex h-9 cursor-pointer items-center gap-2 border border-[#1DB954]/40 bg-[#1DB954]/15 py-1 pr-3 pl-1 text-xs font-semibold text-[#071B2B] hover:bg-[#1DB954]/25 dark:text-white"
                >
                  <ArtworkImage
                    src={spotifyProfile.avatarUrl}
                    alt={spotifyProfile.displayName}
                    className="h-7 w-7 rounded-full object-cover"
                    fallback={
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1DB954]/25 text-[11px] font-bold text-[#1DB954]">
                        {spotifyProfile.displayName.slice(0, 1).toUpperCase()}
                      </span>
                    }
                  />
                  <span className="hidden max-w-[96px] truncate sm:inline">
                    {spotifyProfile.displayName}
                  </span>
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  whileTap={{ scale: PRESS_SCALE }}
                  onClick={() => {
                    setInfoNote(null);
                    setAccountOpen(true);
                  }}
                  aria-label="Akun Spotify"
                  className="ocean-pill-btn flex h-9 cursor-pointer items-center gap-1.5 border border-[var(--border)] bg-[var(--surface-low)] px-3 text-xs font-semibold text-[var(--ink)] hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50"
                >
                  <User className="h-3.5 w-3.5 text-[#0E6370] dark:text-[#94A3B8]" />
                  <span className="hidden sm:inline">Akun</span>
                </motion.button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Centered Z-50 Account / Spotify Dialog (never clips inside header or overlaps workspace) */}
      <ArcModalDialog
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        ariaLabel="Hubungkan Spotify"
      >
        {spotifyProfile ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3.5 dark:border-white/10">
              <div className="flex min-w-0 items-center gap-3">
                <ArtworkImage
                  src={spotifyProfile.avatarUrl}
                  alt={spotifyProfile.displayName}
                  className="h-11 w-11 shrink-0 rounded-full object-cover"
                  fallback={
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1DB954]/20 text-sm font-bold text-[#1DB954]">
                      {spotifyProfile.displayName.slice(0, 1).toUpperCase()}
                    </div>
                  }
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[var(--ink)]">
                    {spotifyProfile.displayName}
                  </p>
                  <span className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-[#1DB954]/30 bg-[#1DB954]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#071B2B] dark:text-white">
                    <SpotifyIcon className="h-3.5 w-3.5" />
                    <span>
                      {spotifyProfile.product === 'premium'
                        ? 'Spotify Premium'
                        : 'Spotify Gratis'}
                    </span>
                  </span>
                </div>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: PRESS_SCALE }}
                onClick={() => setAccountOpen(false)}
                aria-label="Tutup dialog akun"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" />
              </motion.button>
            </div>

            {currentlyPlaying?.track ? (
              <motion.button
                type="button"
                whileTap={{ scale: PRESS_SCALE }}
                onClick={() => {
                  setAccountOpen(false);
                  onFollowCurrentlyPlaying();
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-2xl border border-[#1DB954]/30 bg-[#1DB954]/10 p-3 text-left transition hover:bg-[#1DB954]/18"
              >
                <Radio className="h-4 w-4 shrink-0 text-[#1DB954]" />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold text-[#1DB954]">
                    Sedang Diputar
                  </p>
                  <p className="truncate text-xs font-semibold text-[var(--ink)]">
                    {currentlyPlaying.track.title}
                  </p>
                </div>
              </motion.button>
            ) : null}

            <motion.button
              type="button"
              whileTap={{ scale: PRESS_SCALE }}
              onClick={() => {
                setAccountOpen(false);
                onDisconnectSpotify();
              }}
              className="ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2 border border-[var(--border)] px-4 py-2.5 text-xs font-semibold text-[var(--ink-muted)] transition hover:border-red-400/40 hover:text-red-500"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Putuskan Spotify</span>
            </motion.button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-[var(--ink)]">
                  Hubungkan Spotify
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                  Sinkronkan playlist favorit dan lagu yang sedang diputar di aplikasimu.
                </p>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: PRESS_SCALE }}
                onClick={() => setAccountOpen(false)}
                aria-label="Tutup dialog akun"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" />
              </motion.button>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleSpotifyConnectClick}
              className="ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2.5 border border-[#1DB954] bg-[#1DB954] px-4 py-3 text-sm font-bold tracking-wide text-[#000000] transition hover:bg-[#1ED760] dark:border-[#1DB954]/40 dark:bg-white/[0.05] dark:text-white dark:shadow-[0_0_20px_rgba(29,185,84,0.15)] dark:hover:border-[#1DB954]/70 dark:hover:bg-white/[0.09]"
            >
              <SpotifyIcon size={20} />
              <span>Hubungkan Akun Spotify</span>
            </motion.button>

            {infoNote ? (
              <p className="rounded-2xl border border-[#0E6370]/25 bg-[#0E6370]/10 px-3 py-2 text-[11px] leading-relaxed text-[var(--ink)] dark:border-[#38BDF8]/25 dark:bg-[#38BDF8]/10">
                {infoNote}
              </p>
            ) : null}
          </div>
        )}
      </ArcModalDialog>
    </>
  );
}

/**
 * Clean 3-tab mobile navigation fixed to viewport bottom (< 768px).
 */
export function MobileBottomNav() {
  const mode = modeFromPathname(usePathname());
  return (
    <nav
      aria-label="Navigasi Bawah"
      data-testid="mobile-bottom-nav"
      className="fixed inset-x-0 bottom-0 z-[44] h-[calc(4rem+env(safe-area-inset-bottom,0px))] border-t border-[var(--border)] bg-[#FFFDF9]/92 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom,0px)] backdrop-blur-2xl md:hidden dark:border-white/10 dark:bg-[#090A0F]/90"
    >
      <LayoutGroup id="mobile-nav-tabs">
        <div className="mx-auto grid h-16 max-w-md grid-cols-3 items-center gap-1.5">
          {(
            [
              { id: 'karaoke', label: 'Karaoke', Icon: Mic2 },
              { id: 'dokumen', label: 'Teks', Icon: FileText },
              { id: 'teleprompter', label: 'Teleprompter', Icon: MonitorPlay },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <Link
                key={id}
                href={MODE_PATHS[id]}
                aria-current={active ? 'page' : undefined}
                className={`ocean-pill-btn relative flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-semibold ${
                  active
                    ? 'text-[#F8FAFC]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="activeMobileNavPill"
                    transition={LAYOUT_MORPH_TRANSITION}
                    className="ocean-active-pill absolute inset-x-2 inset-y-1 rounded-full"
                  />
                ) : null}
                <Icon className="relative z-10 h-4 w-4" />
                <span className="relative z-10">{label}</span>
              </Link>
            );
          })}
        </div>
      </LayoutGroup>
    </nav>
  );
}
