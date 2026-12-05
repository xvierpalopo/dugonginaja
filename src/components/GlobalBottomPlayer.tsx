'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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
import { formatClock } from '@/lib/lyrics/lrc-parser';
import { EASE_OUT, PRESS_SCALE, SUCCESS_PULSE_ANIMATE } from '@/lib/motion';
import { SpotifyIcon } from './icons/SpotifyIcon';
import {
  BlurSwapIcon,
  ElasticScrubber,
  LAYOUT_MORPH_TRANSITION,
} from './MotionPrimitives';
import { useKaraokePlayer, useKaraokeTime } from './providers/KaraokePlayerProvider';
import { usePreferences } from './providers/PreferencesProvider';

const YT_THUMB_RE = /^https:\/\/i\.ytimg\.com\/vi(?:_webp)?\/([\w-]{11})\/(\w+)\.(?:jpg|webp)/;

/**
 * Tiers to try, in order: the artwork itself; for a YouTube thumbnail that is not already `hqdefault`
 * (e.g. `maxresdefault`, which YouTube often 404s) its `hqdefault.jpg`; then the playing video's `hqdefault.jpg`.
 * After the last one fails the music icon takes over.
 */
function thumbnailCandidates(artworkUrl: string | null, ytVideoId: string): string[] {
  const list: string[] = [];
  if (artworkUrl) {
    list.push(artworkUrl);
    const yt = YT_THUMB_RE.exec(artworkUrl);
    if (yt && yt[2] !== 'hqdefault') list.push(`https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`);
  }
  if (ytVideoId) {
    const hq = `https://i.ytimg.com/vi/${ytVideoId}/hqdefault.jpg`;
    if (!list.includes(hq)) list.push(hq);
  }
  return list;
}

/**
 * Artwork that never goes blank: walks the fallback tiers on `onError`, ends on the music icon.
 * Mount it with a `key` derived from the source so the tier resets whenever the song or video changes.
 */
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
  const candidates = useMemo(() => thumbnailCandidates(artworkUrl, ytVideoId), [artworkUrl, ytVideoId]);
  const [tier, setTier] = useState(0);
  const src = candidates[tier];
  const imgRef = useRef<HTMLImageElement>(null);

  // The dock is server-rendered: an image that already failed before React hydrated never reaches `onError`.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) setTier((t) => t + 1);
  }, [src]);

  if (!src) {
    return (
      <div className="flex h-full w-full items-center justify-center text-[#0E6370] dark:text-[#38BDF8]">
        <Disc3 size={iconSize} strokeWidth={1.75} />
      </div>
    );
  }
  return (
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      className="h-full w-full object-cover"
      onError={() => setTier((t) => t + 1)}
    />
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
  const playbackTime = useKaraokeTime();
  const trackKey = player.currentTrackKey;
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

  if (!visible) return null;

  const safeDuration = Math.max(1, durationSec);
  const progressRatio = Math.max(0, Math.min(1, playbackTime / safeDuration));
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
      className={`fixed inset-x-0 bottom-0 z-40 pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] transition-[translate] duration-200 ease-out motion-reduce:transition-none ${
        collapsed
          ? 'pointer-events-none translate-y-[130%]'
          : isStage
            ? 'translate-y-0 pb-[env(safe-area-inset-bottom,0px)] md:pb-0'
            : '-translate-y-16 md:translate-y-0'
      } ${
        isLight
          ? 'border-t border-[var(--border)] bg-[#FFFDF9]/92 text-[#071B2B] backdrop-blur-2xl shadow-[0_-10px_32px_-12px_rgba(7,27,43,0.12)]'
          : 'border-t border-white/10 bg-[#090A0F]/88 text-[#F8FAFC] backdrop-blur-2xl shadow-[0_-14px_40px_-14px_rgba(0,0,0,0.78)]'
      }`}
    >
      {/* Mobile subtle top timeline hairline */}
      <div className="h-[2px] w-full overflow-hidden bg-black/10 md:hidden dark:bg-white/10">
        <div
          className="h-full bg-[#0D9488] transition-[width] duration-150 ease-linear dark:bg-[#38BDF8]"
          style={{ width: `${(progressRatio * 100).toFixed(2)}%` }}
        />
      </div>

      {/* Compact Mobile Dock (< 768px) */}
      <div className="flex h-14 items-center justify-between gap-2.5 px-3 md:hidden">
        <button
          type="button"
          onClick={isStage ? onCloseStage : onOpenStage}
          aria-label={isStage ? 'Tutup Panggung Karaoke' : 'Buka Lirik Penuh'}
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
            <p className="truncate text-[11px] leading-tight text-[var(--ink-muted)] mt-0.5">
              {artist}
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {isStage && hasYouTubeAudio && onToggleYtVisible ? (
            <motion.button
              type="button"
              onClick={onToggleYtVisible}
              whileTap={{ scale: PRESS_SCALE }}
              aria-label={ytVisible ? 'Sembunyikan Video' : 'Lihat Video'}
              title={ytVisible ? 'Sembunyikan Video' : 'Lihat Video'}
              className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                ytVisible
                  ? 'border-[#0E6370]/45 bg-[#0E6370]/15 text-[#0E6370] dark:border-[#38BDF8]/45 dark:bg-[#38BDF8]/18 dark:text-[#38BDF8]'
                  : 'border-[var(--border)] bg-[var(--surface-low)] text-[var(--ink-muted)]'
              }`}
            >
              <BlurSwapIcon iconKey={ytVisible ? 'm-vid-on' : 'm-vid-off'}>
                {ytVisible ? (
                  <Eye size={15} strokeWidth={1.9} />
                ) : (
                  <EyeOff size={15} strokeWidth={1.9} />
                )}
              </BlurSwapIcon>
            </motion.button>
          ) : null}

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
            onClick={handlePrimaryAction}
            whileTap={{ scale: PRESS_SCALE }}
            aria-label={isStage ? 'Tutup Panggung' : 'Buka Lirik Penuh'}
            className={`ocean-pill-btn inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 px-3 text-[11px] font-bold ${
              isStage
                ? 'border border-[var(--border)] bg-[var(--surface-low)] text-[var(--ink)]'
                : 'ocean-active-pill shadow-sm'
            }`}
          >
            {isStage ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            <span>{isStage ? 'Tutup' : 'Lirik'}</span>
          </motion.button>

          <motion.button
            type="button"
            data-testid="dock-collapse"
            onClick={() => setCollapsed(true)}
            whileTap={{ scale: PRESS_SCALE }}
            aria-label="Kecilkan pemutar"
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] dark:hover:bg-white/[0.08]"
          >
            <ChevronDown size={18} strokeWidth={1.9} />
          </motion.button>
        </div>
      </div>

      {/* Persistent Desktop Dock (>= 768px) */}
      <div className="mx-auto hidden h-[76px] w-full max-w-[1600px] items-center gap-3 px-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(240px,380px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(280px,420px)_minmax(0,1fr)] lg:gap-4 lg:px-7">
        {/* Left: Uniform 48x48 Thumbnail + Title/Artist + Bookmark Heart */}
        <div className="flex min-w-0 items-center gap-3 overflow-hidden">
          <motion.button
            type="button"
            layoutId={`track-artwork-${trackKey}`}
            transition={LAYOUT_MORPH_TRANSITION}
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
            className={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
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
        <div className="flex min-w-0 w-full flex-col items-center justify-center gap-0.5">
          <div className="flex items-center gap-2 lg:gap-3">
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

            {onSeekRelative ? (
              <motion.button
                type="button"
                onClick={() => onSeekRelative(-5)}
                whileTap={{ scale: PRESS_SCALE }}
                aria-label="Mundur 5 detik"
                title="Mundur 5 detik"
                className="hidden h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] lg:inline-flex"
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
              className="ocean-active-pill flex h-9 w-9 cursor-pointer items-center justify-center rounded-full shadow-md transition hover:brightness-110 disabled:opacity-40"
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
                className="hidden h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] lg:inline-flex"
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
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] disabled:pointer-events-none disabled:opacity-35"
            >
              <SkipForward size={16} strokeWidth={1.85} />
            </motion.button>
          </div>

          <div className="flex w-full items-center gap-2">
            <span className="w-9 shrink-0 text-right text-[11px] text-[var(--ink-muted)] tabular-nums">
              {formatClock(playbackTime)}
            </span>
            <ElasticScrubber
              value={Math.min(playbackTime, safeDuration)}
              min={0}
              max={safeDuration}
              step={0.1}
              disabled={seekDisabled}
              onChange={onSeek}
              ariaLabel="Posisi waktu lagu"
              isLight={isLight}
              className="min-w-0 flex-1"
            />
            <span className="w-9 shrink-0 text-[11px] text-[var(--ink-muted)] tabular-nums">
              {formatClock(durationSec)}
            </span>
          </div>
        </div>

        {/* Right: Source Badge + Volume + Conditional Lihat Video + Buka/Tutup Panggung */}
        <div className="flex min-w-0 items-center justify-end gap-2 overflow-hidden">
          {!isStage ? (
            <span
              data-testid="dock-source-badge"
              className={`hidden xl:inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                sourceBadge === 'Spotify SDK'
                  ? 'border-[#1DB954]/35 bg-[#1DB954]/12 text-[#1DB954]'
                  : 'border-[var(--border)] bg-[var(--surface-low)] text-[var(--ink-muted)]'
              }`}
            >
              {sourceBadge === 'Spotify SDK' ? (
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
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] dark:hover:bg-white/[0.08]"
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
              className={`ocean-pill-btn inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border px-3 text-xs font-semibold transition-colors ${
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
              <span className="hidden lg:inline">
                {ytVisible ? 'Sembunyikan' : 'Lihat Video'}
              </span>
            </motion.button>
          ) : null}

          <motion.button
            type="button"
            data-testid="dock-stage-toggle"
            onClick={handlePrimaryAction}
            whileTap={{ scale: PRESS_SCALE }}
            className={`ocean-pill-btn inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-3.5 text-xs font-bold shadow-md transition-colors ${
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
                    <span>Tutup Panggung</span>
                  </>
                ) : (
                  <>
                    <Maximize2 size={13} strokeWidth={2} />
                    <span>Buka Lirik Penuh</span>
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
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] dark:hover:bg-white/[0.08]"
          >
            <ChevronDown size={17} strokeWidth={1.9} />
          </motion.button>
        </div>
      </div>
    </motion.aside>

    {/* Compact pill. Mounted at all times; shown by translate + opacity only. */}
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] transition-[translate] duration-200 ease-out motion-reduce:transition-none md:justify-end md:px-6 md:pb-4 ${
        isStage
          ? 'translate-y-0 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]'
          : '-translate-y-16 pb-3 md:translate-y-0'
      }`}
    >
      <div
        data-testid="global-bottom-player-pill"
        aria-label="Pemutar musik (diperkecil)"
        aria-hidden={!collapsed}
        inert={!collapsed}
        className={`flex max-w-[calc(100vw-1.5rem)] items-center gap-1.5 rounded-full border p-1.5 pr-2 shadow-lg backdrop-blur-2xl transition-[translate,opacity] duration-200 ease-out motion-reduce:transition-none ${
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
          className="flex min-w-0 cursor-pointer items-center gap-2 rounded-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E6370] dark:focus-visible:ring-[#38BDF8]"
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
          className="ocean-active-pill flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full disabled:opacity-40"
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
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-black/5 hover:text-[var(--ink)] dark:hover:bg-white/[0.08]"
        >
          <ChevronUp size={17} strokeWidth={1.9} />
        </button>
      </div>
    </div>
    </>
  );
}
