'use client';

import { useRef, useState, type ReactNode } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  Disc3,
  Eye,
  EyeOff,
  Heart,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useHeightVar } from '@/hooks/useHeightVar';
import { formatClock } from '@/lib/lyrics/lrc-parser';
import { EASE_OUT, PRESS_SCALE, SUCCESS_PULSE_ANIMATE } from '@/lib/motion';
import { ArtworkImage } from './ArtworkImage';
import { SpotifyIcon } from './icons/SpotifyIcon';
import {
  BlurSwapIcon,
  ElasticScrubber,
} from './MotionPrimitives';
import { useKaraokePlayer, useKaraokeTime } from './providers/KaraokePlayerProvider';
import { usePreferences } from './providers/PreferencesProvider';

function Thumbnail({
  artworkUrl,
  ytVideoId,
  alt,
  iconSize,
}: {
  artworkUrl: string | null;
  ytVideoId: string;
  alt: string;
  iconSize: number;
}) {
  return (
    <ArtworkImage
      src={artworkUrl}
      ytVideoId={ytVideoId}
      alt={alt}
      fallback={
        <div className="flex h-full w-full items-center justify-center text-[#0E6370] dark:text-[#38BDF8]">
          <Disc3 size={iconSize} strokeWidth={1.75} />
        </div>
      }
    />
  );
}

/** Reads the clock, so the rest of the bar does not render while a song plays. */
function SeekBar({
  durationSec,
  disabled,
  onSeek,
  isLight,
}: {
  durationSec: number;
  disabled: boolean;
  onSeek: (seconds: number) => void;
  isLight: boolean;
}) {
  const playbackTime = useKaraokeTime();
  const end = Math.max(1, durationSec);
  return (
    <div className="flex w-full items-center gap-2 text-xs tabular-nums text-[var(--ink-muted)]">
      <span className="w-9 shrink-0 text-right">{formatClock(Math.min(playbackTime, end))}</span>
      <ElasticScrubber
        value={Math.min(playbackTime, end)}
        min={0}
        max={end}
        step={0.1}
        disabled={disabled}
        onChange={onSeek}
        ariaLabel="Posisi waktu lagu"
        isLight={isLight}
        className="min-w-0 flex-1"
      />
      <span className="w-9 shrink-0">{formatClock(durationSec)}</span>
    </div>
  );
}

function ProgressLine({ durationSec }: { durationSec: number }) {
  const ratio = Math.max(0, Math.min(1, useKaraokeTime() / Math.max(1, durationSec)));
  return (
    <div className="h-[2px] w-full overflow-hidden bg-black/10 md:hidden dark:bg-white/10">
      <div
        className="h-full w-full origin-left bg-[#0D9488] dark:bg-[#38BDF8]"
        style={{ transform: `scaleX(${ratio.toFixed(4)})` }}
      />
    </div>
  );
}

function DockButton({
  onClick,
  label,
  children,
  disabled = false,
  pressed,
  className = '',
  testId,
}: {
  onClick: () => void;
  label: string;
  children: ReactNode;
  disabled?: boolean;
  pressed?: boolean;
  className?: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={`inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full disabled:opacity-35 ${
        pressed ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
      } ${className}`}
    >
      {children}
    </button>
  );
}

export interface GlobalBottomPlayerProps {
  visible: boolean;
  isStage: boolean;
  /** Navigation actions are real route changes, wired by AppShell. */
  onOpenStage: () => void;
  onCloseStage: () => void;
}

/**
 * Single persistent bottom player bar shared across Home, Results, Teks,
 * Teleprompter, and Stage 3 fullscreen karaoke without unmounting.
 */
export default function GlobalBottomPlayer({
  visible,
  isStage,
  onOpenStage,
  onCloseStage,
}: GlobalBottomPlayerProps) {
  const { theme } = usePreferences();
  const player = useKaraokePlayer();
  const artworkUrl = player.trackMeta.artworkUrl || null;
  const ytVideoId = player.ytVideoId;
  // Changing song / video remounts <Thumbnail>, which resets its fallback tier.
  const thumbKey = `${artworkUrl ?? ''}|${ytVideoId}`;
  const title = player.trackMeta.title;
  const artist =
    player.syncSource === 'audio' && player.audioFileName
      ? player.audioFileName
      : player.trackMeta.artist;
  const { isPlaying, canPlayPause, durationSec, volume, muted } = player;
  const onTogglePlay = player.handleTogglePlay;
  const canPrev = player.canPrevTrack;
  const canNext = player.canNextTrack;
  const onPrevTrack = () => player.handlePrevTrack(!isStage);
  const onNextTrack = () => player.handleNextTrack(!isStage);
  const onSeekRelative = player.handleSeekRelative;
  const seekDisabled = player.syncSource === 'spotify_companion';
  const onSeek = player.handleSeekToTime;
  const onToggleMute = player.handleToggleMute;
  const onVolumeChange = player.handleVolumeSlider;
  const isFavorited = player.isCurrentFavorited;
  const onToggleFavorite = player.handleToggleFavorite;
  const sourceBadge = player.dockSourceBadge;
  const hasYouTubeAudio = player.syncSource === 'youtube' && Boolean(player.ytVideoId);
  const ytVisible = player.ytVisible;
  const { setYtVisible } = player;
  const onToggleYtVisible = () => setYtVisible((v) => !v);
  const isLight = theme === 'light';
  const [heartPulseNonce, setHeartPulseNonce] = useState(0);
  // Collapsed = compact pill. Pure presentation: audio / YouTube live in MediaHost and are never touched.
  const [collapsed, setCollapsed] = useState(false);
  const reduceMotion = useReducedMotion();
  // The stage keeps exactly this much room free below the lyrics.
  const barRef = useRef<HTMLElement | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  useHeightVar(barRef, '--dock-h', visible && !collapsed);
  useHeightVar(pillRef, '--dock-h', visible && collapsed);

  if (!visible) return null;

  const useMarquee = title.length > 22;

  const handleHeartClick = () => {
    setHeartPulseNonce((n) => n + 1);
    onToggleFavorite();
  };

  const handlePrimaryAction = () => {
    if (isStage) {
      onCloseStage();
    } else {
      onOpenStage();
    }
  };

  return (
    <>
    <motion.aside
      ref={barRef}
      key="global-bottom-player"
      data-testid="global-bottom-player"
      aria-label="Pemutar Musik Aktif"
      aria-hidden={collapsed}
      inert={collapsed}
      initial={reduceMotion ? false : { opacity: 0, y: 18 }}
      animate={{
        opacity: collapsed ? 0 : 1,
        y: 0,
        transition: { duration: reduceMotion ? 0 : 0.22, ease: EASE_OUT },
      }}
      // Only transform-class properties animate (translate + opacity), so it stays on the compositor.
      // The old `transition-[bottom]` re-laid the dock out on every Stage <-> page switch.
      className={`fixed inset-x-0 bottom-0 z-[42] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] transition-[translate] duration-200 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none ${
        collapsed
          ? 'pointer-events-none translate-y-[130%]'
          : isStage
            ? 'translate-y-0 pb-[env(safe-area-inset-bottom,0px)] md:pb-0'
            : '-translate-y-[calc(4rem+env(safe-area-inset-bottom,0px))] md:translate-y-0'
      } ${
        isLight
          ? 'border-t border-[var(--border)] bg-[#FFFDF9]/92 text-[#071B2B] backdrop-blur-2xl shadow-[0_-10px_32px_-12px_rgba(7,27,43,0.12)]'
          : 'border-t border-white/10 bg-[#090A0F]/88 text-[#F8FAFC] backdrop-blur-2xl shadow-[0_-14px_40px_-14px_rgba(0,0,0,0.78)]'
      }`}
    >
      {/* Phones: a seek bar on the stage, a thin progress line elsewhere */}
      {isStage ? (
        <div className="px-4 pt-1 md:hidden">
          <SeekBar durationSec={durationSec} disabled={seekDisabled} onSeek={onSeek} isLight={isLight} />
        </div>
      ) : (
        <ProgressLine durationSec={durationSec} />
      )}

      {/* Compact Mobile Dock (< 768px) */}
      {isStage ? (
        <div className="flex h-14 items-center justify-between gap-1 px-3 md:hidden">
          <DockButton
            onClick={hasYouTubeAudio ? onToggleYtVisible : handleHeartClick}
            label={hasYouTubeAudio ? (ytVisible ? 'Sembunyikan Video' : 'Lihat Video') : isFavorited ? 'Hapus dari favorit' : 'Simpan ke favorit'}
            pressed={hasYouTubeAudio ? ytVisible : isFavorited}
          >
            {hasYouTubeAudio ? (
              ytVisible ? <Eye size={20} /> : <EyeOff size={20} />
            ) : (
              <Heart size={20} className={isFavorited ? 'fill-current text-[#EF4444]' : ''} />
            )}
          </DockButton>
          <div className="flex items-center gap-1">
            <DockButton onClick={onPrevTrack} disabled={!canPrev} label="Lagu sebelumnya">
              <SkipBack size={20} />
            </DockButton>
            <DockButton onClick={() => onSeekRelative(-5)} disabled={seekDisabled} label="Mundur 5 detik" className="max-[359px]:hidden">
              <RotateCcw size={18} />
            </DockButton>
            <button
              type="button"
              disabled={!canPlayPause}
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Jeda musik' : 'Putar musik'}
              className="ocean-active-pill flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full disabled:opacity-40"
            >
              {isPlaying ? <Pause size={20} className="fill-current" /> : <Play size={20} className="ml-0.5 fill-current" />}
            </button>
            <DockButton onClick={() => onSeekRelative(5)} disabled={seekDisabled} label="Maju 5 detik" className="max-[359px]:hidden">
              <RotateCw size={18} />
            </DockButton>
            <DockButton onClick={onNextTrack} disabled={!canNext} label="Lagu berikutnya">
              <SkipForward size={20} />
            </DockButton>
          </div>
          <DockButton onClick={() => setCollapsed(true)} label="Kecilkan pemutar" testId="dock-collapse">
            <ChevronDown size={20} />
          </DockButton>
        </div>
      ) : (
      <div className="flex h-14 items-center justify-between gap-2.5 px-3 md:hidden">
        <button
          type="button"
          onClick={onOpenStage}
          aria-label="Buka Lirik Penuh"
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left focus:outline-none"
        >
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#0B0D13] shadow-sm">
            <Thumbnail key={thumbKey} artworkUrl={artworkUrl} ytVideoId={ytVideoId} alt={title} iconSize={18} />
          </div>

          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="overflow-hidden whitespace-nowrap">
              <p
                className={`text-[13px] font-bold leading-tight text-[var(--ink)] ${
                  useMarquee ? 'dugong-marquee inline-block pr-8' : 'truncate'
                }`}
              >
                {title}
              </p>
            </div>
            <p className="truncate text-xs leading-tight text-[var(--ink-muted)] mt-0.5">
              {artist}
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <motion.button
            type="button"
            disabled={!canPlayPause}
            onClick={onTogglePlay}
            whileTap={canPlayPause ? { scale: PRESS_SCALE } : undefined}
            aria-label={isPlaying ? 'Jeda musik' : 'Putar musik'}
            className="ocean-active-pill flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full shadow-md disabled:opacity-40"
          >
            <BlurSwapIcon iconKey={isPlaying ? 'm-pause' : 'm-play'}>
              {isPlaying ? (
                <Pause size={16} strokeWidth={2} className="fill-current" />
              ) : (
                <Play size={16} strokeWidth={2} className="ml-0.5 fill-current" />
              )}
            </BlurSwapIcon>
          </motion.button>

          <motion.button
            type="button"
            onClick={onOpenStage}
            whileTap={{ scale: PRESS_SCALE }}
            aria-label="Buka Lirik Penuh"
            className="ocean-pill-btn ocean-active-pill hidden h-11 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap px-3 text-sm font-bold min-[360px]:inline-flex"
          >
            <Maximize2 size={14} />
            <span>Lirik</span>
          </motion.button>

          <motion.button
            type="button"
            data-testid="dock-collapse"
            onClick={() => setCollapsed(true)}
            whileTap={{ scale: PRESS_SCALE }}
            aria-label="Kecilkan pemutar"
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] dark:hover:bg-white/[0.08]"
          >
            <ChevronDown size={18} strokeWidth={1.9} />
          </motion.button>
        </div>
      </div>
      )}

      {/* Persistent Desktop Dock (>= 768px) */}
      <div className="mx-auto hidden h-[76px] w-full max-w-[1600px] items-center gap-3 px-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(240px,380px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(280px,420px)_minmax(0,1fr)] lg:gap-4 lg:px-7">
        {/* Left: Uniform 48x48 Thumbnail + Title/Artist + Bookmark Heart */}
        <div className="flex min-w-0 items-center gap-3 overflow-hidden">
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={handlePrimaryAction}
            title={isStage ? 'Tutup Panggung' : 'Buka Lirik Penuh'}
            className="relative h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-white/10 bg-[#0B0D13] shadow-sm"
          >
            <Thumbnail key={thumbKey} artworkUrl={artworkUrl} ytVideoId={ytVideoId} alt={title} iconSize={20} />
          </motion.button>

          <div className="min-w-0 flex-1 overflow-hidden">
            <p className="truncate text-sm font-bold leading-snug text-[var(--ink)]">
              {title}
            </p>
            <p className="truncate text-xs leading-snug text-[var(--ink-muted)]">
              {artist}
            </p>
          </div>

          <motion.button
            key={`heart-${heartPulseNonce}`}
            type="button"
            onClick={handleHeartClick}
            whileTap={{ scale: PRESS_SCALE }}
            animate={
              heartPulseNonce > 0 && isFavorited
                ? SUCCESS_PULSE_ANIMATE
                : { scale: 1, opacity: 1 }
            }
            aria-pressed={isFavorited}
            aria-label={isFavorited ? 'Hapus dari favorit' : 'Simpan ke favorit'}
            title={isFavorited ? 'Tersimpan di Favorit' : 'Simpan ke Favorit'}
            className={`inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
              isFavorited
                ? 'text-[#EF4444]'
                : 'text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] dark:hover:bg-white/[0.08]'
            }`}
          >
            <BlurSwapIcon iconKey={isFavorited ? 'liked' : 'unliked'}>
              <Heart
                size={16}
                strokeWidth={1.8}
                className={isFavorited ? 'fill-current' : ''}
              />
            </BlurSwapIcon>
          </motion.button>
        </div>

        {/* Center: Bounded Transport + 1:1 Scrubber */}
        <div className="flex min-w-0 w-full flex-col items-center justify-center">
          <div className="flex items-center gap-2 lg:gap-3">
            <motion.button
              type="button"
              disabled={!canPrev}
              onClick={onPrevTrack}
              whileTap={canPrev ? { scale: PRESS_SCALE } : undefined}
              aria-label="Lagu sebelumnya"
              title="Lagu sebelumnya"
              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] disabled:pointer-events-none disabled:opacity-35"
            >
              <SkipBack size={16} strokeWidth={1.85} />
            </motion.button>

            {onSeekRelative ? (
              <motion.button
                type="button"
                onClick={() => onSeekRelative(-5)}
                whileTap={{ scale: PRESS_SCALE }}
                aria-label="Mundur 5 detik"
                title="Mundur 5 detik"
                className="hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] lg:inline-flex"
              >
                <RotateCcw size={14} strokeWidth={1.85} />
              </motion.button>
            ) : null}

            <motion.button
              type="button"
              disabled={!canPlayPause}
              onClick={onTogglePlay}
              whileTap={canPlayPause ? { scale: PRESS_SCALE } : undefined}
              aria-label={isPlaying ? 'Jeda musik' : 'Putar musik'}
              className="ocean-active-pill flex h-11 w-11 cursor-pointer items-center justify-center rounded-full shadow-md hover:brightness-110 disabled:opacity-40"
            >
              <BlurSwapIcon iconKey={isPlaying ? 'pause' : 'play'}>
                {isPlaying ? (
                  <Pause size={15} strokeWidth={2} className="fill-current" />
                ) : (
                  <Play size={15} strokeWidth={2} className="ml-0.5 fill-current" />
                )}
              </BlurSwapIcon>
            </motion.button>

            {onSeekRelative ? (
              <motion.button
                type="button"
                onClick={() => onSeekRelative(5)}
                whileTap={{ scale: PRESS_SCALE }}
                aria-label="Maju 5 detik"
                title="Maju 5 detik"
                className="hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] lg:inline-flex"
              >
                <RotateCw size={14} strokeWidth={1.85} />
              </motion.button>
            ) : null}

            <motion.button
              type="button"
              disabled={!canNext}
              onClick={onNextTrack}
              whileTap={canNext ? { scale: PRESS_SCALE } : undefined}
              aria-label="Lagu berikutnya"
              title="Lagu berikutnya"
              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] disabled:pointer-events-none disabled:opacity-35"
            >
              <SkipForward size={16} strokeWidth={1.85} />
            </motion.button>
          </div>

          <SeekBar durationSec={durationSec} disabled={seekDisabled} onSeek={onSeek} isLight={isLight} />
        </div>

        {/* Right: Source Badge + Volume + Conditional Lihat Video + Buka/Tutup Panggung */}
        <div className="flex min-w-0 items-center justify-end gap-2 overflow-hidden">
          {!isStage ? (
            <span
              data-testid="dock-source-badge"
              className={`hidden xl:inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${
                sourceBadge === 'Spotify Premium'
                  ? 'border-[#1DB954]/35 bg-[#1DB954]/12 text-[#1DB954]'
                  : 'border-[var(--border)] bg-[var(--surface-low)] text-[var(--ink-muted)]'
              }`}
            >
              {sourceBadge === 'Spotify Premium' ? (
                <SpotifyIcon className="h-3.5 w-3.5" />
              ) : null}
              <span>{sourceBadge}</span>
            </span>
          ) : null}

          <div className="flex shrink-0 items-center gap-1.5">
            <motion.button
              type="button"
              onClick={onToggleMute}
              whileTap={{ scale: PRESS_SCALE }}
              aria-label={muted || volume === 0 ? 'Bunyikan' : 'Bisukan'}
              title={muted || volume === 0 ? 'Bunyikan' : 'Bisukan'}
              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] dark:hover:bg-white/[0.08]"
            >
              <BlurSwapIcon iconKey={muted || volume === 0 ? 'vol-off' : 'vol-on'}>
                {muted || volume === 0 ? (
                  <VolumeX size={15} strokeWidth={1.75} />
                ) : (
                  <Volume2 size={15} strokeWidth={1.75} />
                )}
              </BlurSwapIcon>
            </motion.button>

            <ElasticScrubber
              value={muted ? 0 : volume}
              min={0}
              max={100}
              step={1}
              onChange={onVolumeChange}
              ariaLabel="Volume pemutar"
              isLight={isLight}
              className="hidden w-16 xl:block"
            />
          </div>

          {isStage && hasYouTubeAudio && onToggleYtVisible ? (
            <motion.button
              type="button"
              onClick={onToggleYtVisible}
              whileTap={{ scale: PRESS_SCALE }}
              aria-label={ytVisible ? 'Sembunyikan Video' : 'Lihat Video'}
              title={ytVisible ? 'Sembunyikan Video' : 'Lihat Video'}
              className={`ocean-pill-btn inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border px-3 text-sm font-semibold transition-colors ${
                ytVisible
                  ? 'border-[#0E6370]/45 bg-[#0E6370]/15 text-[#0E6370] dark:border-[#38BDF8]/45 dark:bg-[#38BDF8]/18 dark:text-[#38BDF8]'
                  : 'border-[var(--border)] bg-[var(--surface-low)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <BlurSwapIcon iconKey={ytVisible ? 'd-vid-on' : 'd-vid-off'}>
                {ytVisible ? (
                  <Eye size={14} strokeWidth={1.85} />
                ) : (
                  <EyeOff size={14} strokeWidth={1.85} />
                )}
              </BlurSwapIcon>
              <span className="hidden xl:inline">
                {ytVisible ? 'Sembunyikan' : 'Lihat Video'}
              </span>
            </motion.button>
          ) : null}

          <motion.button
            type="button"
            data-testid="dock-stage-toggle"
            onClick={handlePrimaryAction}
            aria-label={isStage ? 'Tutup Panggung' : 'Buka Lirik Penuh'}
            whileTap={{ scale: PRESS_SCALE }}
            className={`ocean-pill-btn inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-3.5 text-sm font-bold shadow-md transition-colors ${
              isStage
                ? 'border border-[var(--border-strong)] bg-[var(--surface-high)] text-[var(--ink)] hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50'
                : 'ocean-active-pill'
            }`}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={isStage ? 'cta-close' : 'cta-open'}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.16, ease: EASE_OUT } }}
                exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
                className="inline-flex items-center gap-1.5"
              >
                {isStage ? (
                  <>
                    <Minimize2 size={13} strokeWidth={2} />
                    <span className="hidden xl:inline">Tutup Panggung</span>
                  </>
                ) : (
                  <>
                    <Maximize2 size={13} strokeWidth={2} />
                    <span>
                    Buka Lirik<span className="hidden xl:inline"> Penuh</span>
                  </span>
                  </>
                )}
              </motion.span>
            </AnimatePresence>
          </motion.button>

          <motion.button
            type="button"
            data-testid="dock-collapse-desktop"
            onClick={() => setCollapsed(true)}
            whileTap={{ scale: PRESS_SCALE }}
            aria-label="Kecilkan pemutar"
            title="Kecilkan pemutar"
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] dark:hover:bg-white/[0.08]"
          >
            <ChevronDown size={17} strokeWidth={1.9} />
          </motion.button>
        </div>
      </div>
    </motion.aside>

    {/* Compact pill. Mounted at all times; shown by translate + opacity only. */}
    <div
      ref={pillRef}
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-[42] flex justify-center pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] transition-[translate] duration-200 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none md:justify-end md:px-6 md:pb-4 ${
        isStage
          ? 'translate-y-0 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]'
          : '-translate-y-[calc(4rem+env(safe-area-inset-bottom,0px))] pb-3 md:translate-y-0'
      }`}
    >
      <div
        data-testid="global-bottom-player-pill"
        aria-label="Pemutar musik (diperkecil)"
        aria-hidden={!collapsed}
        inert={!collapsed}
        className={`flex max-w-[calc(100vw-1.5rem)] items-center gap-1.5 rounded-full border p-1.5 pr-2 shadow-lg backdrop-blur-2xl transition-[translate,opacity] duration-200 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none ${
          collapsed ? 'pointer-events-auto translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
        } ${
          isLight
            ? 'border-[var(--border)] bg-[#FFFDF9]/92 text-[#071B2B]'
            : 'border-white/10 bg-[#090A0F]/88 text-[#F8FAFC]'
        }`}
      >
        <button
          type="button"
          data-testid="dock-expand"
          onClick={() => setCollapsed(false)}
          aria-label="Perluas pemutar"
          title="Perluas pemutar"
          className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-full pl-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E6370] dark:focus-visible:ring-[#38BDF8]"
        >
          <span className="h-8 w-8 shrink-0 overflow-hidden rounded-full border border-white/10 bg-[#0B0D13]">
            <Thumbnail key={`pill-${thumbKey}`} artworkUrl={artworkUrl} ytVideoId={ytVideoId} alt="" iconSize={15} />
          </span>
          <span className="max-w-[9.5rem] truncate pr-1 text-xs font-semibold text-[var(--ink)] sm:max-w-[13rem]">
            {title}
          </span>
        </button>

        <button
          type="button"
          disabled={!canPlayPause}
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Jeda musik' : 'Putar musik'}
          className="ocean-active-pill flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full disabled:opacity-40"
        >
          {isPlaying ? (
            <Pause size={13} strokeWidth={2} className="fill-current" />
          ) : (
            <Play size={13} strokeWidth={2} className="ml-0.5 fill-current" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label="Perluas pemutar"
          className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] dark:hover:bg-white/[0.08]"
        >
          <ChevronUp size={17} strokeWidth={1.9} />
        </button>
      </div>
    </div>
    </>
  );
}
