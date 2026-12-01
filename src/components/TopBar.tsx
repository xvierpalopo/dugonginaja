'use client';

import { useEffect, useRef, useState } from 'react';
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
} from 'lucide-react';
import { PRESS_SCALE } from '@/lib/motion';
import type {
  AppMode,
  SpotifyCurrentlyPlaying,
  SpotifyUserProfile,
} from '@/lib/types';
import { SpotifyLogoIcon } from './BrandIcons';
import {
  BlurSwapIcon,
  LAYOUT_MORPH_TRANSITION,
  TriggerPopover,
} from './MotionPrimitives';

interface TopBarProps {
  mode: AppMode;
  onChangeMode: (mode: AppMode) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  historyCount: number;
  onOpenHistory: () => void;
  spotifyProfile: SpotifyUserProfile | null;
  isSpotifyConfigured: boolean;
  currentlyPlaying: SpotifyCurrentlyPlaying | null;
  onConnectSpotify: () => void;
  onDisconnectSpotify: () => void;
  onFollowCurrentlyPlaying: () => void;
  onReturnWelcome?: () => void;
}

const APP_MODES: { value: AppMode; label: string }[] = [
  { value: 'karaoke', label: 'Karaoke' },
  { value: 'dokumen', label: 'Teks' },
  { value: 'teleprompter', label: 'Teleprompter' },
];

export default function TopBar({
  mode,
  onChangeMode,
  theme,
  onToggleTheme,
  historyCount,
  onOpenHistory,
  spotifyProfile,
  isSpotifyConfigured,
  currentlyPlaying,
  onConnectSpotify,
  onDisconnectSpotify,
  onFollowCurrentlyPlaying,
  onReturnWelcome,
}: TopBarProps) {
  const [accountOpen, setAccountOpen] = useState(false);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);
  const accountTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
        setAccountOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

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
    <header className="sticky top-0 z-30 pt-2.5 sm:pt-3">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
        <div className="ocean-glass flex h-16 items-center justify-between gap-3 rounded-full px-3.5 sm:px-5">
          {/* Brand */}
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => {
              if (onReturnWelcome) {
                onReturnWelcome();
              } else {
                onChangeMode('karaoke');
              }
            }}
            className="flex shrink-0 cursor-pointer items-center gap-2.5 rounded-full py-1 pr-2 transition-opacity hover:opacity-85"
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
          </motion.button>

          {/* Center Segmented Pill Switcher with Shared layoutId (Rules 9 & 20) */}
          <LayoutGroup id="main-header-tabs">
            <nav
              aria-label="Mode Utama"
              className="hidden items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-low)] p-1 md:flex"
            >
              {APP_MODES.map((item) => {
                const active = mode === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => onChangeMode(item.value)}
                    className={`ocean-pill-btn relative cursor-pointer px-4 py-1.5 text-xs font-semibold tracking-tight transition-colors ${
                      active
                        ? 'text-[#F8FAFC]'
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
                  </button>
                );
              })}
            </nav>
          </LayoutGroup>

          {/* Right Controls: History + Theme + Profile (no pulsing header track status) */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: PRESS_SCALE }}
              onClick={onOpenHistory}
              className="ocean-pill-btn relative hidden cursor-pointer items-center gap-1.5 border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] md:inline-flex"
              aria-label="Buka riwayat"
            >
              <History className="h-3.5 w-3.5" />
              <span>Riwayat</span>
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

            {/* Spotify Profile Pill + Trigger-Originated Popover (Rules 2, 10, 11, 12, 15) */}
            <div className="relative" ref={accountRef}>
              {spotifyProfile ? (
                <motion.button
                  ref={accountTriggerRef}
                  type="button"
                  whileTap={{ scale: PRESS_SCALE }}
                  onClick={() => setAccountOpen((prev) => !prev)}
                  className="ocean-pill-btn flex cursor-pointer items-center gap-2 border border-[#1DB954]/40 bg-[#1DB954]/10 py-1 pr-3 pl-1 text-xs font-semibold text-[var(--ink)] hover:bg-[#1DB954]/18"
                >
                  {spotifyProfile.avatarUrl ? (
                    <img
                      src={spotifyProfile.avatarUrl}
                      alt={spotifyProfile.displayName}
                      className="h-7 w-7 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1DB954] text-[11px] font-bold text-[#090A0F]">
                      {spotifyProfile.displayName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden max-w-[96px] truncate sm:inline">
                    {spotifyProfile.displayName}
                  </span>
                </motion.button>
              ) : (
                <motion.button
                  ref={accountTriggerRef}
                  type="button"
                  whileTap={{ scale: PRESS_SCALE }}
                  onClick={() => {
                    setInfoNote(null);
                    setAccountOpen((prev) => !prev);
                  }}
                  className="ocean-pill-btn flex cursor-pointer items-center gap-1.5 border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[#14B8A6]/45"
                >
                  <User className="h-3.5 w-3.5 text-[#0E6370] dark:text-[#94A3B8]" />
                  <span className="hidden sm:inline">Akun</span>
                </motion.button>
              )}

              <TriggerPopover
                open={accountOpen}
                triggerRef={accountTriggerRef}
                fallbackOrigin="top right"
                ariaLabel="Menu Akun"
                className="ocean-glass absolute right-0 z-50 mt-2.5 w-72 rounded-3xl p-4 shadow-2xl"
              >
                {spotifyProfile ? (
                  <>
                    <div className="flex items-center gap-3 border-b border-[var(--border)] pb-3">
                      {spotifyProfile.avatarUrl ? (
                        <img
                          src={spotifyProfile.avatarUrl}
                          alt={spotifyProfile.displayName}
                          className="h-10 w-10 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1DB954] text-sm font-bold text-[#090A0F]">
                          {spotifyProfile.displayName.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[var(--ink)]">
                          {spotifyProfile.displayName}
                        </p>
                        <span className="mt-0.5 inline-flex items-center gap-1.5 rounded-full bg-[#1DB954]/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <SpotifyLogoIcon className="h-3 w-3" />
                          <span>
                            {spotifyProfile.product === 'premium'
                              ? 'Spotify Premium'
                              : 'Spotify Gratis'}
                          </span>
                        </span>
                      </div>
                    </div>

                    {currentlyPlaying?.track && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: PRESS_SCALE }}
                        onClick={() => {
                          setAccountOpen(false);
                          onFollowCurrentlyPlaying();
                        }}
                        className="mt-3 flex w-full cursor-pointer items-center gap-2.5 rounded-2xl border border-[#1DB954]/30 bg-[#1DB954]/10 p-2.5 text-left transition hover:bg-[#1DB954]/18"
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
                    )}

                    <motion.button
                      type="button"
                      whileTap={{ scale: PRESS_SCALE }}
                      onClick={() => {
                        setAccountOpen(false);
                        onDisconnectSpotify();
                      }}
                      className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--ink-muted)] transition hover:border-red-400/40 hover:text-red-500"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Putuskan Spotify</span>
                    </motion.button>
                  </>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <p className="text-sm font-bold text-[var(--ink)]">
                        Hubungkan Spotify
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                        Sinkronkan playlist favorit dan lagu yang sedang diputar di aplikasimu.
                      </p>
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: PRESS_SCALE }}
                      onClick={handleSpotifyConnectClick}
                      className="ocean-pill-btn flex w-full cursor-pointer items-center justify-center gap-2 bg-[#1DB954] px-4 py-2.5 text-xs font-bold text-[#090A0F] transition hover:brightness-105"
                    >
                      <SpotifyLogoIcon className="h-5 w-5" />
                      <span>Hubungkan Akun Spotify</span>
                    </motion.button>
                    {infoNote && (
                      <p className="rounded-2xl border border-[#14B8A6]/25 bg-[#14B8A6]/10 px-3 py-2 text-[11px] leading-relaxed text-[var(--ink)]">
                        {infoNote}
                      </p>
                    )}
                  </div>
                )}
              </TriggerPopover>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

interface MobileBottomNavProps {
  mode: AppMode;
  onChangeMode: (mode: AppMode) => void;
  historyCount: number;
  onOpenHistory: () => void;
}

export function MobileBottomNav({
  mode,
  onChangeMode,
  historyCount,
  onOpenHistory,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Navigasi Bawah"
      className="fixed inset-x-0 bottom-0 z-30 px-3 pb-3 md:hidden"
    >
      <LayoutGroup id="mobile-nav-tabs">
        <div className="ocean-glass mx-auto grid max-w-md grid-cols-4 items-center gap-1 rounded-full p-1.5">
          {(
            [
              { id: 'karaoke', label: 'Karaoke', Icon: Mic2 },
              { id: 'dokumen', label: 'Teks', Icon: FileText },
              { id: 'teleprompter', label: 'Prompter', Icon: MonitorPlay },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeMode(id)}
                className={`ocean-pill-btn relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold ${
                  active
                    ? 'text-[#F8FAFC]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="activeMobileNavPill"
                    transition={LAYOUT_MORPH_TRANSITION}
                    className="ocean-active-pill absolute inset-0 rounded-full"
                  />
                ) : null}
                <Icon className="relative z-10 h-4 w-4" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenHistory}
            className="ocean-pill-btn relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            <div className="relative">
              <History className="h-4 w-4" />
              {historyCount > 0 && (
                <span className="absolute -top-1 -right-2 rounded-full bg-[#FF5733] px-1 text-[9px] font-bold text-white">
                  {historyCount}
                </span>
              )}
            </div>
            <span>Riwayat</span>
          </button>
        </div>
      </LayoutGroup>
    </nav>
  );
}
