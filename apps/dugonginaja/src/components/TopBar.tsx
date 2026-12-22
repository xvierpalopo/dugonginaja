'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGroup, motion } from 'framer-motion';
import { PRESS_SCALE } from '@/lib/motion';
import { MODE_PATHS, modeFromPathname } from '@/lib/routes';
import type { AppMode } from '@/lib/types';
import { ArtworkImage } from './ArtworkImage';
import {
  BookIcon,
  ClockIcon,
  KaraokeIcon,
  MoonIcon,
  ProfileIcon,
  SettingsIcon,
  SunIcon,
  TeleprompterIcon,
} from './icons/AppIcons';
import { BlurSwapIcon, LAYOUT_MORPH_TRANSITION } from './MotionPrimitives';
import { SettingsDialog } from './SettingsDialog';
import { SpotifyConnectDialog } from './SpotifyConnectDialog';
import { SpotifyIcon } from './icons/SpotifyIcon';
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
  const { theme, toggleTheme, historyItems, setHistoryOpen } = usePreferences();
  const { profile: spotifyProfile } = useSpotify();
  const historyCount = historyItems.length;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-40 pt-2.5 sm:pt-3">
        <div className="mx-auto w-full max-w-7xl px-3 sm:px-6">
          <div className="ocean-glass flex h-16 items-center justify-between gap-3 rounded-full px-3.5 sm:px-5">
            {/* Brand */}
            <motion.div whileTap={{ scale: PRESS_SCALE }} className="shrink-0">
              <Link
                href="/"
                className="flex cursor-pointer min-h-11 items-center gap-2.5 rounded-full pr-2 transition-opacity hover:opacity-85"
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
                      className={`ocean-pill-btn relative inline-flex cursor-pointer items-center justify-center whitespace-nowrap px-4 text-xs font-semibold tracking-tight transition-colors ${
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

            {/* Right controls: phones keep Riwayat and Pengaturan, the rest lives inside Pengaturan */}
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              <motion.button
                type="button"
                whileTap={{ scale: PRESS_SCALE }}
                onClick={() => setHistoryOpen(true)}
                className="relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--surface-subtle)]"
                aria-label={historyCount > 0 ? `Buka riwayat, ${historyCount} tersimpan` : 'Buka riwayat'}
                title="Riwayat"
              >
                <ClockIcon className="h-6 w-6" />
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: PRESS_SCALE }}
                onClick={toggleTheme}
                className="hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--surface-subtle)] sm:flex"
                aria-label={theme === 'dark' ? 'Ubah ke mode terang' : 'Ubah ke mode gelap'}
                title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
              >
                <BlurSwapIcon iconKey={theme}>
                  {theme === 'dark' ? <SunIcon className="h-6 w-6" /> : <MoonIcon className="h-6 w-6" />}
                </BlurSwapIcon>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: PRESS_SCALE }}
                onClick={() => setSettingsOpen(true)}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--surface-subtle)]"
                aria-label="Pengaturan"
                title="Pengaturan"
                data-testid="open-settings"
              >
                <SettingsIcon className="h-6 w-6" />
              </motion.button>

              {spotifyProfile ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: PRESS_SCALE }}
                  onClick={() => setSettingsOpen(true)}
                  aria-label={`Akun ${spotifyProfile.displayName}`}
                  className="hidden h-11 cursor-pointer items-center gap-2 rounded-full bg-[#1DB954]/15 pr-3.5 pl-1.5 text-xs font-semibold text-[var(--ink)] sm:flex"
                >
                  <ArtworkImage
                    src={spotifyProfile.avatarUrl}
                    alt=""
                    className="h-8 w-8 rounded-full object-cover"
                    fallback={<ProfileIcon className="h-8 w-8" />}
                  />
                  <span className="max-w-[96px] truncate">{spotifyProfile.displayName}</span>
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  whileTap={{ scale: PRESS_SCALE }}
                  onClick={() => setConnectOpen(true)}
                  className="ocean-pill-btn hidden h-11 cursor-pointer items-center gap-2 whitespace-nowrap border border-[var(--border-strong)] px-4 text-xs font-semibold text-[var(--ink)] sm:flex"
                >
                  <SpotifyIcon size={18} />
                  <span>Hubungkan</span>
                </motion.button>
              )}
            </div>
          </div>
        </div>
      </header>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onConnectSpotify={() => {
          setSettingsOpen(false);
          setConnectOpen(true);
        }}
        onFollowCurrentlyPlaying={onFollowCurrentlyPlaying}
      />
      <SpotifyConnectDialog open={connectOpen} onClose={() => setConnectOpen(false)} />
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
              { id: 'karaoke', label: 'Karaoke', Icon: KaraokeIcon },
              { id: 'dokumen', label: 'Teks', Icon: BookIcon },
              { id: 'teleprompter', label: 'Teleprompter', Icon: TeleprompterIcon },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <Link
                key={id}
                href={MODE_PATHS[id]}
                aria-current={active ? 'page' : undefined}
                className={`ocean-pill-btn relative flex min-h-14 cursor-pointer flex-col items-center justify-center gap-0.5 whitespace-nowrap py-1 text-xs font-semibold ${
                  active ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="activeMobileNavPill"
                    transition={LAYOUT_MORPH_TRANSITION}
                    className="absolute inset-x-1 inset-y-0.5 rounded-2xl bg-[var(--accent-tint)]"
                  />
                ) : null}
                <Icon className="relative z-10 h-6 w-6" />
                <span className="relative z-10">{label}</span>
              </Link>
            );
          })}
        </div>
      </LayoutGroup>
    </nav>
  );
}
