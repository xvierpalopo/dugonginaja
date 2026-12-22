'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Disc3, Play, Sparkles } from 'lucide-react';
import { buildFavoriteTrackKey } from '@/lib/favorites';
import { formatClock } from '@/lib/lyrics/lrc-parser';
import {
  DETAILS_SETTLE_DELAY_SEC,
  EASE_OUT,
  LIST_STAGGER_SEC,
  PRESS_SCALE,
} from '@/lib/motion';
import {
  buildRecommendations,
  formatDateSeed,
  type RecommendedTrack,
} from '@/lib/recommendations/engine';
import {
  fetchSpotifyRecommendationsBundle,
  type SpotifyRecommendationsBundle,
} from '@/lib/spotify-auth';
import type { QueueTrackItem } from '@/lib/types';
import { ArtworkImage } from './ArtworkImage';
import { SpotifyCapabilityBadge } from './SpotifyCapabilityBadge';
import { useKaraokePlayer } from './providers/KaraokePlayerProvider';
import { usePreferences } from './providers/PreferencesProvider';
import { useSpotify } from './providers/SpotifyProvider';

interface HomeRecommendationsProps {
  onRequestConnect: () => void;
}

/** The page is built once, in UTC. Until it is hydrated both sides show the picks of this fixed day. */
const PRERENDER_DAY = '2026-01-01';
const noSubscription = () => () => {};
const today = () => formatDateSeed();
const prerenderDay = () => PRERENDER_DAY;

function trackToQueueItem(track: RecommendedTrack): QueueTrackItem {
  return {
    key: buildFavoriteTrackKey({
      spotifyUri: track.spotifyUri,
      youtubeVideoId: track.youtubeVideoId,
      title: track.title,
      artist: track.artist,
    }),
    title: track.title,
    artist: track.artist,
    durationSeconds: track.durationSeconds,
    artworkUrl: track.artworkUrl,
    spotifyUri: track.spotifyUri,
    youtubeVideoId: track.youtubeVideoId,
    lang: track.lang,
  };
}

export function HomeRecommendations({ onRequestConnect }: HomeRecommendationsProps) {
  const { historyItems } = usePreferences();
  const {
    isConnected,
    capability,
    markDevModeBlocked,
  } = useSpotify();
  const { handleSelectYouTubeResult, handlePlayTrackThroughRouter } = useKaraokePlayer();
  const reduceMotion = useReducedMotion();

  const [spotifyBundle, setSpotifyBundle] = useState<SpotifyRecommendationsBundle | null>(
    null
  );
  const [loadingSpotify, setLoadingSpotify] = useState(false);

  useEffect(() => {
    if (!isConnected) {
      setSpotifyBundle(null);
      setLoadingSpotify(false);
      return;
    }

    let active = true;
    setLoadingSpotify(true);
    fetchSpotifyRecommendationsBundle()
      .then((bundle) => {
        if (!active) return;
        if (bundle?.devModeBlocked) {
          markDevModeBlocked();
          setSpotifyBundle(null);
          return;
        }
        setSpotifyBundle(bundle);
      })
      .catch(() => {
        if (active) setSpotifyBundle(null);
      })
      .finally(() => {
        if (active) setLoadingSpotify(false);
      });

    return () => {
      active = false;
    };
  }, [isConnected, markDevModeBlocked]);

  const day = useSyncExternalStore(noSubscription, today, prerenderDay);
  const recommendationResult = useMemo(
    () =>
      buildRecommendations({
        now: day === PRERENDER_DAY ? new Date(2026, 0, 1) : new Date(),
        isSpotifyConnected: isConnected,
        spotifyData: spotifyBundle,
        localHistory: historyItems,
        maxPerShelf: 6,
        maxPerArtist: 2,
      }),
    [day, isConnected, spotifyBundle, historyItems]
  );

  const handleOpenTrack = (track: RecommendedTrack, shelfTracks: RecommendedTrack[]) => {
    const queueItems = shelfTracks.map(trackToQueueItem);
    if (track.youtubeVideoId) {
      void handleSelectYouTubeResult(
        {
          videoId: track.youtubeVideoId,
          title: `${track.artist} - ${track.title}`,
          author: track.artist,
          durationText: track.durationSeconds > 0 ? formatClock(track.durationSeconds) : '',
          durationSeconds: track.durationSeconds,
          views: 1_000_000,
          viewsText: track.reason,
          thumbnail: track.artworkUrl || `https://i.ytimg.com/vi/${track.youtubeVideoId}/hqdefault.jpg`,
          hqThumbnail: track.artworkUrl || `https://i.ytimg.com/vi/${track.youtubeVideoId}/hqdefault.jpg`,
          isOfficial: true,
        },
        { queueItems, lang: track.lang, openStage: true }
      );
      return;
    }

    void handlePlayTrackThroughRouter(
      {
        title: track.title,
        artist: track.artist,
        durationSeconds: track.durationSeconds,
        artworkUrl: track.artworkUrl,
        spotifyUri: track.spotifyUri ?? null,
      },
      { queueItems, lang: track.lang, openStage: true }
    );
  };

  return (
    <section
      aria-label="Rekomendasi lagu hari ini"
      data-testid="home-recommendations"
      className="mx-auto mt-14 w-full max-w-6xl space-y-10 pb-16 sm:mt-16 sm:space-y-12"
    >
      {/* Compact Playback Capability & Mode Strip */}
      <div className="ocean-glass flex flex-col gap-3 rounded-3xl p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <SpotifyCapabilityBadge capability={capability} />
            {loadingSpotify ? (
              <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                Menyiapkan rekomendasi…
              </span>
            ) : null}
          </div>
          <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
            {isConnected && recommendationResult.degraded
              ? 'Sebagian lagu dari Spotify, sisanya pilihan hari ini.'
              : capability.shortNote}
          </p>
        </div>

        {!isConnected ? (
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={onRequestConnect}
            className="ocean-pill-btn min-h-11 shrink-0 cursor-pointer whitespace-nowrap border border-[var(--border-strong)] bg-[var(--surface-low)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50"
          >
            Hubungkan Spotify
          </motion.button>
        ) : null}
      </div>

      {/* 3 Recommendation Shelves */}
      {recommendationResult.shelves.map((shelf, shelfIdx) => (
        <div
          key={shelf.id}
          data-testid={`rec-shelf-${shelf.id}`}
          className="space-y-4"
        >
          <div className="flex items-end justify-between gap-3 px-0.5">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold tracking-tight text-balance text-[var(--ink)] sm:text-xl">
                {shelf.title}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)] sm:text-[13px]">
                {shelf.subtitle}
              </p>
            </div>
            {shelfIdx === 0 ? (
              <span className="hidden shrink-0 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-low)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-muted)] sm:inline-flex">
                <Sparkles className="h-3 w-3 text-[#0E6370] dark:text-[#38BDF8]" />
                <span>{recommendationResult.mode === 'spotify' ? 'Personal' : 'Berganti tiap hari'}</span>
              </span>
            ) : null}
          </div>

          {/* Mobile horizontal snap rail, desktop clean 3-column grid */}
          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3">
            {shelf.tracks.map((track, idx) => (
              <motion.button
                key={`${shelf.id}-${track.id}`}
                type="button"
                data-testid={`rec-card-${shelf.id}-${idx}`}
                initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  transition: {
                    duration: reduceMotion ? 0 : 0.22,
                    delay: reduceMotion ? 0 : Math.min(idx, 6) * LIST_STAGGER_SEC,
                    ease: EASE_OUT,
                  },
                }}
                whileTap={{ scale: PRESS_SCALE }}
                onClick={() => handleOpenTrack(track, shelf.tracks)}
                className="ocean-glass group flex w-[76vw] max-w-[272px] shrink-0 snap-start cursor-pointer flex-col overflow-hidden rounded-3xl text-left transition-colors hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50 sm:w-auto sm:max-w-none"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-[#090A0F]">
                  <ArtworkImage
                    src={track.artworkUrl}
                    ytVideoId={track.youtubeVideoId ?? undefined}
                    alt={`${track.title} oleh ${track.artist}`}
                    loading={shelfIdx === 0 && idx < 3 ? 'eager' : 'lazy'}
                    className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 motion-reduce:transition-none"
                    fallback={
                      <div className="flex h-full w-full items-center justify-center bg-[#0B0D13] text-[#38BDF8]">
                        <Disc3 size={34} strokeWidth={1.75} />
                      </div>
                    }
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090A0F]/85 via-[#090A0F]/20 to-transparent" />
                  <span className="absolute top-2.5 left-2.5 max-w-[calc(100%-1.25rem)] truncate rounded-full border border-white/15 bg-[#090A0F]/75 px-2.5 py-0.5 text-[11px] font-semibold text-[#F8FAFC] backdrop-blur-md">
                    {track.reason}
                  </span>
                  {track.durationSeconds > 0 ? (
                    <span className="absolute right-2.5 bottom-2.5 rounded-full bg-[#090A0F]/80 px-2 py-0.5 text-[11px] text-[#F8FAFC] tabular-nums backdrop-blur-md">
                      {formatClock(track.durationSeconds)}
                    </span>
                  ) : null}
                  <span className="ocean-active-pill absolute bottom-2.5 left-2.5 flex h-9 w-9 items-center justify-center rounded-full shadow-lg transition-transform duration-200 ease-[cubic-bezier(0,0,0.2,1)] group-hover:scale-110 motion-reduce:transition-none">
                    <Play size={14} className="ml-0.5 fill-current" />
                  </span>
                </div>

                <div className="p-3.5 sm:p-4">
                  <p className="truncate text-sm font-bold text-[var(--ink)] sm:text-[15px]">
                    {track.title}
                  </p>
                  <motion.p
                    initial={reduceMotion ? false : { opacity: 0 }}
                    animate={{
                      opacity: 1,
                      transition: {
                        duration: reduceMotion ? 0 : 0.18,
                        delay: reduceMotion
                          ? 0
                          : Math.min(idx, 6) * LIST_STAGGER_SEC + DETAILS_SETTLE_DELAY_SEC,
                        ease: EASE_OUT,
                      },
                    }}
                    className="mt-0.5 truncate text-xs font-medium text-[var(--ink-muted)]"
                  >
                    {track.artist}
                  </motion.p>
                </div>
              </motion.button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
