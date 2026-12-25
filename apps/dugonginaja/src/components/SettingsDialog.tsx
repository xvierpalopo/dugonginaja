'use client';

import { ArrowUpRight, Download, LogOut, X } from 'lucide-react';
import { LICENSES_PATH, OPEN_SOURCE } from '@dugongin/bridge';
import { SORAMIMI_TARGET_CHOICES, isValidSoramimiLang } from '@dugongin/phonetic-engine/phonetics/soramimi';
import { LEARN_APP_URL } from '@/lib/cross-app';
import { ArtworkImage } from './ArtworkImage';
import { ProfileIcon } from './icons/AppIcons';
import { SpotifyIcon } from './icons/SpotifyIcon';
import { ArcModalDialog } from './MotionPrimitives';
import { Choice, Section, SelectField, Toggle } from './SettingsControls';
import { SpotifyCapabilityBadge } from './SpotifyCapabilityBadge';
import { usePreferences } from './providers/PreferencesProvider';
import { useSpotify } from './providers/SpotifyProvider';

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
            <SelectField
              label="Plesetkan ke bahasa"
              value={prefs.soramimiTargetLang}
              options={SORAMIMI_TARGET_CHOICES.map(({ id, label }) => ({ id, label: `Plesetan ${label}` }))}
              onChange={(next) => {
                if (isValidSoramimiLang(next)) prefs.setSoramimiTargetLang(next);
              }}
            />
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

        <Section title="Kode terbuka">
          <p className="text-sm text-pretty text-[var(--ink-muted)]">Cara baca dihitung di perangkatmu dengan proyek berikut.</p>
          <ul data-testid="open-source">
            {OPEN_SOURCE.map(({ name, license, url }) => (
              <li key={name}>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center justify-between gap-3 text-sm font-semibold text-[var(--ink)] underline-offset-4 hover:underline"
                >
                  <span className="min-w-0">{name}</span>
                  <span className="shrink-0 text-xs font-medium text-[var(--ink-muted)]">{license}</span>
                </a>
              </li>
            ))}
          </ul>
          <a
            href={LICENSES_PATH}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--accent)]"
          >
            Baca semua lisensi
            <ArrowUpRight className="h-4 w-4" strokeWidth={2.25} />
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
