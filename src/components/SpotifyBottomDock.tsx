'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Disc3,
  Heart,
  Maximize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatClock } from '@/lib/lyrics/lrc-parser';
import {
  EASE_IN,
  EASE_OUT,
  PRESS_SCALE,
  SUCCESS_PULSE_ANIMATE,
} from '@/lib/motion';
import { SpotifyLogoIcon } from './BrandIcons';
import {
  BlurSwapIcon,
  ElasticScrubber,
  LAYOUT_MORPH_TRANSITION,
} from './MotionPrimitives';

export interface SpotifyBottomDockProps {
  visible: boolean;
  theme: 'light' | 'dark';
  trackKey: string;
  artworkUrl: string | null;
  title: string;
  artist: string;
  isPlaying: boolean;
  canPlayPause: boolean;
  onTogglePlay: () => void;
  canPrev: boolean;
  canNext: boolean;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  playbackTime: number;
  durationSec: number;
  seekDisabled?: boolean;
  onSeek: (seconds: number) => void;
  volume: number;
  muted: boolean;
  onToggleMute: () => void;
  onVolumeChange: (val: number) => void;
  isFavorited: boolean;
  onToggleFavorite: () => void;
  sourceBadge: 'Spotify SDK' | 'YouTube Audio' | 'File Lokal' | 'Timer Lirik';
  onOpenStage: () => void;
}

export default function SpotifyBottomDock({
  visible,
  theme,
  trackKey,
  artworkUrl,
  title,
  artist,
  isPlaying,
  canPlayPause,
  onTogglePlay,
  canPrev,
  canNext,
  onPrevTrack,
  onNextTrack,
  playbackTime,
  durationSec,
  seekDisabled = false,
  onSeek,
  volume,
  muted,
  onToggleMute,
  onVolumeChange,
  isFavorited,
  onToggleFavorite,
  sourceBadge,
  onOpenStage,
}: SpotifyBottomDockProps) {
  const isLight = theme === 'light';
  const [heartPulseNonce, setHeartPulseNonce] = useState(0);

  const handleHeartClick = () => {
    setHeartPulseNonce((n) => n + 1);
    onToggleFavorite();
  };

  return (
    <AnimatePresence>
      {visible ? (
        <motion.aside
          key="spotify-bottom-dock"
          data-testid="spotify-bottom-dock"
          aria-label="Pemutar Musik Aktif"
          initial={{ opacity: 0, y: 18 }}
          animate={{
            opacity: 1,
            y: 0,
            transition: { duration: 0.22, ease: EASE_OUT },
          }}
          exit={{
            opacity: 0,
            y: 14,
            transition: { duration: 0.176, ease: EASE_IN },
          }}
          className="pointer-events-none fixed inset-x-0 bottom-[74px] z-30 px-3 sm:px-6 md:bottom-0 md:pb-3"
        >
          <div
            className={`pointer-events-auto mx-auto w-full max-w-7xl rounded-3xl px-3.5 py-2.5 sm:px-5 ${
              isLight
                ? 'ocean-glass text-[#071B2B] shadow-[0_14px_40px_-10px_rgba(7,27,43,0.16)]'
                : 'ocean-glass-dark border-white/[0.08] bg-[#090A0F]/90 text-[#F8FAFC]'
            }`}
          >
            <div className="grid grid-cols-1 items-center gap-2.5 md:grid-cols-[minmax(0,1fr)_minmax(280px,460px)_minmax(0,1fr)] md:gap-4">
              {/* Left Section: 48x48 Album Art + Title/Artist + Bookmark Heart */}
              <div className="flex min-w-0 items-center justify-between gap-3 md:justify-start">
                <div className="flex min-w-0 items-center gap-3">
                  <motion.button
                    type="button"
                    layoutId={`track-artwork-${trackKey}`}
                    transition={LAYOUT_MORPH_TRANSITION}
                    whileTap={{ scale: PRESS_SCALE }}
                    onClick={onOpenStage}
                    title="Buka Panggung Karaoke"
                    className="relative h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-white/10 bg-[#0B0D13] shadow-sm"
                  >
                    {artworkUrl ? (
                      <img
                        src={artworkUrl}
                        alt={title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#14B8A6]">
                        <Disc3 size={20} strokeWidth={1.75} />
                      </div>
                    )}
                  </motion.button>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold leading-snug text-[var(--ink)]">
                      {title}
                    </p>
                    <p className="truncate text-xs text-[var(--ink-muted)]">
                      {artist}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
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
                    aria-label={
                      isFavorited ? 'Hapus dari favorit' : 'Simpan ke favorit'
                    }
                    title={
                      isFavorited ? 'Tersimpan di Favorit' : 'Simpan ke Favorit'
                    }
                    className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors ${
                      isFavorited
                        ? 'text-[#EF4444]'
                        : 'text-[var(--ink-muted)] hover:bg-white/[0.08] hover:text-[var(--ink)]'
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

                  {/* Compact Mobile Open Stage Button */}
                  <motion.button
                    type="button"
                    onClick={onOpenStage}
                    whileTap={{ scale: PRESS_SCALE }}
                    className="ocean-pill-btn ocean-active-pill inline-flex h-8 cursor-pointer items-center gap-1 px-3 text-[11px] font-bold md:hidden"
                  >
                    <Maximize2 size={12} />
                    <span>Lirik</span>
                  </motion.button>
                </div>
              </div>

              {/* Center Section: Prev / Play-Pause / Next + Elastic 1:1 Scrubber */}
              <div className="flex w-full flex-col items-center gap-0.5">
                <div className="flex items-center gap-3.5">
                  <motion.button
                    type="button"
                    disabled={!canPrev}
                    onClick={onPrevTrack}
                    whileTap={canPrev ? { scale: PRESS_SCALE } : undefined}
                    aria-label="Lagu sebelumnya"
                    title="Lagu sebelumnya"
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] disabled:pointer-events-none disabled:opacity-35"
                  >
                    <SkipBack size={16} strokeWidth={1.85} />
                  </motion.button>

                  <motion.button
                    type="button"
                    disabled={!canPlayPause}
                    onClick={onTogglePlay}
                    whileTap={canPlayPause ? { scale: PRESS_SCALE } : undefined}
                    aria-label={isPlaying ? 'Jeda musik' : 'Putar musik'}
                    className="ocean-active-pill flex h-9 w-9 cursor-pointer items-center justify-center rounded-full shadow-md transition hover:brightness-110 disabled:opacity-40"
                  >
                    <BlurSwapIcon iconKey={isPlaying ? 'pause' : 'play'}>
                      {isPlaying ? (
                        <Pause size={15} strokeWidth={2} className="fill-current" />
                      ) : (
                        <Play
                          size={15}
                          strokeWidth={2}
                          className="ml-0.5 fill-current"
                        />
                      )}
                    </BlurSwapIcon>
                  </motion.button>

                  <motion.button
                    type="button"
                    disabled={!canNext}
                    onClick={onNextTrack}
                    whileTap={canNext ? { scale: PRESS_SCALE } : undefined}
                    aria-label="Lagu berikutnya"
                    title="Lagu berikutnya"
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] disabled:pointer-events-none disabled:opacity-35"
                  >
                    <SkipForward size={16} strokeWidth={1.85} />
                  </motion.button>
                </div>

                <div className="flex w-full items-center gap-2">
                  <span className="w-9 shrink-0 text-right font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                    {formatClock(playbackTime)}
                  </span>
                  <ElasticScrubber
                    value={Math.min(playbackTime, Math.max(1, durationSec))}
                    min={0}
                    max={Math.max(1, durationSec)}
                    step={0.1}
                    disabled={seekDisabled}
                    onChange={onSeek}
                    ariaLabel="Posisi waktu lagu"
                    isLight={isLight}
                    className="flex-1"
                  />
                  <span className="w-9 shrink-0 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                    {formatClock(durationSec)}
                  </span>
                </div>
              </div>

              {/* Right Section: Buka Lirik Penuh + Volume + Source Badge */}
              <div className="hidden items-center justify-end gap-2.5 md:flex">
                <span
                  data-testid="dock-source-badge"
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                    sourceBadge === 'Spotify SDK'
                      ? 'border-[#1DB954]/35 bg-[#1DB954]/12 text-[#1DB954]'
                      : 'border-[var(--border)] bg-[var(--surface-low)] text-[var(--ink-muted)]'
                  }`}
                >
                  {sourceBadge === 'Spotify SDK' ? (
                    <SpotifyLogoIcon className="h-3.5 w-3.5" />
                  ) : null}
                  <span>{sourceBadge}</span>
                </span>

                <div className="flex items-center gap-1.5">
                  <motion.button
                    type="button"
                    onClick={onToggleMute}
                    whileTap={{ scale: PRESS_SCALE }}
                    aria-label={muted || volume === 0 ? 'Bunyikan' : 'Bisukan'}
                    title={muted || volume === 0 ? 'Bunyikan' : 'Bisukan'}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-white/[0.08] hover:text-[var(--ink)]"
                  >
                    <BlurSwapIcon
                      iconKey={muted || volume === 0 ? 'vol-off' : 'vol-on'}
                    >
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
                    ariaLabel="Volume dock bawah"
                    isLight={isLight}
                    className="w-20"
                  />
                </div>

                <motion.button
                  type="button"
                  onClick={onOpenStage}
                  whileTap={{ scale: PRESS_SCALE }}
                  className="ocean-pill-btn ocean-active-pill inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 px-3.5 text-xs font-bold shadow-md"
                >
                  <Maximize2 size={13} strokeWidth={2} />
                  <span>Buka Lirik Penuh</span>
                </motion.button>
              </div>
            </div>
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}
