'use client';

import { useEffect, useRef, useState } from 'react';
import {
  FileText,
  History,
  LogOut,
  Mic2,
  MonitorPlay,
  Moon,
  Music,
  Radio,
  Sun,
  User,
} from 'lucide-react';
import type {
  AppMode,
  SpotifyCurrentlyPlaying,
  SpotifyUserProfile,
} from '@/lib/types';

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

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
        setAccountOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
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
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="ocean-glass mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 rounded-full px-3 sm:px-5">
        {/* Brand */}
        <button
          type="button"
          onClick={() => {
            if (onReturnWelcome) {
              onReturnWelcome();
            } else {
              onChangeMode('karaoke');
            }
          }}
          className="flex shrink-0 items-center gap-2.5 rounded-full py-1 pr-2 transition-opacity hover:opacity-85"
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
        </button>

        {/* Center Segmented Pill Switcher (Desktop & Tablet) */}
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
                className={`ocean-pill-btn px-4 py-1.5 text-xs font-semibold tracking-tight transition-all ${
                  active
                    ? 'ocean-active-pill'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Live Spotify badge + History + Theme + Profile */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {currentlyPlaying?.track && (
            <button
              type="button"
              onClick={onFollowCurrentlyPlaying}
              className="hidden max-w-[190px] items-center gap-2 rounded-full border border-[#1DB954]/35 bg-[#1DB954]/12 px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition hover:bg-[#1DB954]/20 lg:inline-flex"
              title="Ikuti lagu yang sedang diputar di Spotify"
            >
              <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#1DB954]" />
              <span className="truncate">
                {currentlyPlaying.track.title}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenHistory}
            className="ocean-pill-btn relative hidden items-center gap-1.5 border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] md:inline-flex"
            aria-label="Buka riwayat"
          >
            <History className="h-3.5 w-3.5" />
            <span>Riwayat</span>
            {historyCount > 0 && (
              <span className="rounded-full bg-[#167D8D] px-1.5 py-0.2 text-[10px] font-bold text-[#FFFDF9]">
                {historyCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-low)] text-[var(--ink-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
            aria-label={theme === 'dark' ? 'Ubah ke mode terang' : 'Ubah ke mode gelap'}
            title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Spotify Profile Pill */}
          <div className="relative" ref={accountRef}>
            {spotifyProfile ? (
              <button
                type="button"
                onClick={() => setAccountOpen((prev) => !prev)}
                className="ocean-pill-btn flex items-center gap-2 border border-[#1DB954]/40 bg-[#1DB954]/10 py-1 pr-3 pl-1 text-xs font-semibold text-[var(--ink)] hover:bg-[#1DB954]/18"
              >
                {spotifyProfile.avatarUrl ? (
                  <img
                    src={spotifyProfile.avatarUrl}
                    alt={spotifyProfile.displayName}
                    className="h-7 w-7 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1DB954] text-[11px] font-bold text-[#071B2B]">
                    {spotifyProfile.displayName.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden max-w-[96px] truncate sm:inline">
                  {spotifyProfile.displayName}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setInfoNote(null);
                  setAccountOpen((prev) => !prev);
                }}
                className="ocean-pill-btn flex items-center gap-1.5 border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[#167D8D]/45"
              >
                <User className="h-3.5 w-3.5 text-[#167D8D] dark:text-[#B9E4E8]" />
                <span className="hidden sm:inline">Akun</span>
              </button>
            )}

            {accountOpen && (
              <div className="ocean-glass animate-dugong-in absolute right-0 mt-2.5 w-72 rounded-3xl p-4">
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
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1DB954] text-sm font-bold text-[#071B2B]">
                          {spotifyProfile.displayName.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[var(--ink)]">
                          {spotifyProfile.displayName}
                        </p>
                        <span className="mt-0.5 inline-flex items-center rounded-full bg-[#1DB954]/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          {spotifyProfile.product === 'premium'
                            ? 'Spotify Premium'
                            : 'Spotify Gratis'}
                        </span>
                      </div>
                    </div>

                    {currentlyPlaying?.track && (
                      <button
                        type="button"
                        onClick={() => {
                          setAccountOpen(false);
                          onFollowCurrentlyPlaying();
                        }}
                        className="mt-3 flex w-full items-center gap-2.5 rounded-2xl border border-[#1DB954]/30 bg-[#1DB954]/10 p-2.5 text-left transition hover:bg-[#1DB954]/18"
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
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        onDisconnectSpotify();
                      }}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--ink-muted)] transition hover:border-red-400/40 hover:text-red-500"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Putuskan Spotify</span>
                    </button>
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
                    <button
                      type="button"
                      onClick={handleSpotifyConnectClick}
                      className="ocean-pill-btn flex w-full items-center justify-center gap-2 bg-[#1DB954] px-4 py-2.5 text-xs font-bold text-[#071B2B] transition hover:brightness-105"
                    >
                      <Music className="h-3.5 w-3.5" />
                      <span>Hubungkan Akun Spotify</span>
                    </button>
                    {infoNote && (
                      <p className="rounded-2xl border border-[#167D8D]/25 bg-[#167D8D]/10 px-3 py-2 text-[11px] leading-relaxed text-[var(--ink)]">
                        {infoNote}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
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
      <div className="ocean-glass mx-auto grid max-w-md grid-cols-4 items-center gap-1 rounded-full p-1.5">
        <button
          type="button"
          onClick={() => onChangeMode('karaoke')}
          className={`ocean-pill-btn flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold ${
            mode === 'karaoke'
              ? 'ocean-active-pill'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          <Mic2 className="h-4 w-4" />
          <span>Karaoke</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeMode('dokumen')}
          className={`ocean-pill-btn flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold ${
            mode === 'dokumen'
              ? 'ocean-active-pill'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          <FileText className="h-4 w-4" />
          <span>Teks</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeMode('teleprompter')}
          className={`ocean-pill-btn flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold ${
            mode === 'teleprompter'
              ? 'ocean-active-pill'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          <MonitorPlay className="h-4 w-4" />
          <span>Prompter</span>
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          className="ocean-pill-btn relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
        >
          <div className="relative">
            <History className="h-4 w-4" />
            {historyCount > 0 && (
              <span className="absolute -top-1 -right-2 rounded-full bg-[#167D8D] px-1 text-[9px] font-bold text-[#FFFDF9]">
                {historyCount}
              </span>
            )}
          </div>
          <span>Riwayat</span>
        </button>
      </div>
    </nav>
  );
}
