'use client';

import type { ReactNode } from 'react';
import { ArrowUpRight, ChevronDown, Download, LogOut, X } from 'lucide-react';
import { SORAMIMI_TARGET_CHOICES, isValidSoramimiLang } from '@dugongin/phonetic-engine/phonetics/soramimi';
import { LEARN_APP_URL } from '@/lib/cross-app';
import { ArtworkImage } from './ArtworkImage';
import { ProfileIcon } from './icons/AppIcons';
import { SpotifyIcon } from './icons/SpotifyIcon';
import { ArcModalDialog } from './MotionPrimitives';
import { SpotifyCapabilityBadge } from './SpotifyCapabilityBadge';
import { usePreferences } from './providers/PreferencesProvider';
import { useSpotify } from './providers/SpotifyProvider';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-bold text-[var(--ink)]">{title}</h3>
      {children}
    </section>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-1 rounded-full bg-[var(--surface-subtle)] p-1">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          aria-pressed={value === opt.id}
          onClick={() => onChange(opt.id)}
          className={`min-h-11 cursor-pointer whitespace-nowrap rounded-full px-3 text-sm font-semibold ${
            value === opt.id ? 'ocean-active-pill' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl bg-[var(--surface-subtle)] px-4 text-left text-sm font-medium text-[var(--ink)]"
    >
      <span>{label}</span>
      <span
        aria-hidden="true"
        className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 ${
          on ? 'bg-[#0D9488] dark:bg-[#38BDF8]' : 'bg-[var(--border-strong)]'
        }`}
      >
        <span
          className={`h-5 w-5 rounded-full bg-white transition-transform duration-150 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none ${
            on ? 'translate-x-5' : ''
          }`}
        />
      </span>
    </button>
  );
}

const THEMES = [
  { id: 'light', label: 'Terang' },
  { id: 'dark', label: 'Gelap' },
] as const;
const MODES = [
  { id: 'reading', label: 'Cara baca' },
  { id: 'soramimi', label: 'Plesetan' },
] as const;
const STYLES = [
  { id: 'santai', label: 'Santai' },
  { id: 'rapi', label: 'Rapi' },
] as const;

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  onConnectSpotify: () => void;
  onFollowCurrentlyPlaying: () => void;
}

/** App-wide settings: a bottom sheet on phones, a centred dialog from tablet up. */
export function SettingsDialog({
  open,
  onClose,
  onConnectSpotify,
  onFollowCurrentlyPlaying,
}: SettingsDialogProps) {
  const prefs = usePreferences();
  const { profile, capability, currentlyPlaying, disconnect } = useSpotify();
  const dictCount = Object.keys(prefs.customDict).length;

  return (
    <ArcModalDialog
      open={open}
      onClose={onClose}
      ariaLabel="Pengaturan"
      backdropClassName="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      panelClassName="max-h-[88dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl border border-[var(--border)] bg-[#FFFDF9] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-3xl dark:border-white/15 dark:bg-[#0B0D13]"
    >
      <div className="sticky top-0 z-10 -mx-5 flex items-center justify-between gap-3 bg-[#FFFDF9] px-5 pt-4 pb-2 dark:bg-[#0B0D13]">
        <h2 className="font-display text-lg font-bold text-[var(--ink)]">Pengaturan</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pengaturan"
          className="-mr-2 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
        >
          <X className="h-5 w-5" strokeWidth={2.25} />
        </button>
      </div>

      <div className="space-y-6 pt-1">
        <Section title="Akun">
          {profile ? (
            <div className="space-y-2">
              <div className="flex items-center gap-3 rounded-2xl bg-[var(--surface-subtle)] p-3">
                <ArtworkImage
                  src={profile.avatarUrl}
                  alt=""
                  className="h-11 w-11 shrink-0 rounded-full object-cover"
                  fallback={<ProfileIcon className="h-11 w-11" />}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[var(--ink)]">{profile.displayName}</p>
                  <SpotifyCapabilityBadge capability={capability} className="mt-1" />
                </div>
              </div>
              {currentlyPlaying?.track ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onFollowCurrentlyPlaying();
                  }}
                  className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl bg-[#1DB954]/12 px-4 py-2 text-left"
                >
                  <SpotifyIcon size={20} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--ink)]">
                    Ikuti {currentlyPlaying.track.title}
                  </span>
                </button>
              ) : null}
              <button
                type="button"
                data-testid="spotify-disconnect"
                onClick={disconnect}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[var(--border-strong)] px-4 text-sm font-semibold text-[var(--ink)] hover:border-red-500/50 hover:text-red-600 dark:hover:text-red-400"
              >
                <LogOut className="h-4 w-4" strokeWidth={2.25} />
                Putuskan Spotify
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onConnectSpotify}
              className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl bg-[var(--surface-subtle)] px-4 py-2 text-left"
            >
              <SpotifyIcon size={24} />
              <span className="text-sm font-semibold text-[var(--ink)]">Hubungkan Spotify</span>
            </button>
          )}
        </Section>

        <Section title="Bacaan">
          <Choice label="Jenis bacaan" value={prefs.displayMode} options={MODES} onChange={prefs.setDisplayMode} />
          {prefs.displayMode === 'soramimi' ? (
            <label className="relative block">
              <span className="sr-only">Plesetkan ke bahasa</span>
              <select
                value={prefs.soramimiTargetLang}
                onChange={(e) => {
                  if (isValidSoramimiLang(e.target.value)) prefs.setSoramimiTargetLang(e.target.value);
                }}
                className="min-h-12 w-full cursor-pointer appearance-none rounded-2xl bg-[var(--surface-subtle)] pr-10 pl-4 text-base font-medium text-[var(--ink)] sm:text-sm"
              >
                {SORAMIMI_TARGET_CHOICES.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    Plesetan {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
              />
            </label>
          ) : (
            <Choice label="Gaya baca" value={prefs.readingStyle} options={STYLES} onChange={prefs.setReadingStyle} />
          )}
          <Toggle label="Tampilkan arti" on={prefs.showTranslation} onToggle={prefs.toggleShowTranslation} />
        </Section>

        <Section title="Tampilan">
          <Choice
            label="Tema"
            value={prefs.theme}
            options={THEMES}
            onChange={(next) => {
              if (next !== prefs.theme) prefs.toggleTheme();
            }}
          />
          <Toggle label="Latar bergerak" on={prefs.particlesEnabled} onToggle={prefs.toggleParticles} />
        </Section>

        <Section title="Belajar bahasanya">
          <a
            href={LEARN_APP_URL}
            className="flex min-h-14 items-center gap-3 rounded-2xl bg-[var(--surface-subtle)] px-4 py-2 text-[var(--ink)]"
          >
            <img src="/logo.jpeg" alt="" className="h-9 w-9 rounded-xl object-cover" />
            <span className="min-w-0 flex-1 text-sm font-semibold">Belajar di DugonginBahasa</span>
            <ArrowUpRight className="h-5 w-5 text-[var(--accent)]" strokeWidth={2.25} />
          </a>
        </Section>

        <div className="space-y-2 border-t border-[var(--border)] pt-4">
          <p className="text-xs text-pretty text-[var(--ink-muted)]">
            Riwayat, favorit, dan kamusmu tersimpan di perangkat ini.
          </p>
          {dictCount > 0 ? (
            <button
              type="button"
              onClick={prefs.exportCustomDict}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border border-[var(--border-strong)] px-4 text-sm font-semibold text-[var(--ink)]"
            >
              <Download className="h-4 w-4" strokeWidth={2.25} />
              Unduh kamus ({dictCount})
            </button>
          ) : null}
        </div>
      </div>
    </ArcModalDialog>
  );
}
