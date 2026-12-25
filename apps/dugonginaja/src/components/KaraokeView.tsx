'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { ArrowRight, ChevronDown, Disc3, FileText, Play, Radio, Search, X } from 'lucide-react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { buildFavoriteTrackKey } from '@/lib/favorites';
import { detectSmartYouTubeId, fetchLyricsResilient } from '@/lib/lyrics/find-lyrics';
import { formatClock } from '@/lib/lyrics/lrc-parser';
import { detectMusicPlatformUrl } from '@/lib/lyrics/music-url';
import { DEMO_LRC_TRACKS } from '@/lib/lyrics/samples';
import { isYouTubeId, stagePath } from '@/lib/routes';
import {
  DETAILS_SETTLE_DELAY_SEC,
  EASE_IN,
  EASE_OUT,
  LIST_STAGGER_SEC,
  PRESS_SCALE,
  VIEW_ENTER,
  VIEW_EXIT,
} from '@/lib/motion';
import { describeNetworkError, isNetworkFailure } from '@/lib/network-errors';
import {
  KARAOKE_POPULAR_CARDS,
  type CuratedTrackSeed,
} from '@/lib/recommendations/catalog';
import { fetchSpotifyTopTracks } from '@/lib/spotify-auth';
import type {
  LrclibTrack,
  QueueTrackItem,
  SpotifyTrackItem,
  YouTubeSearchResult,
} from '@/lib/types';
import { ArtworkImage } from './ArtworkImage';
import { SpotifyIcon } from './icons/SpotifyIcon';
import { KaraokeStage } from './karaoke/KaraokeStage';
import { ArcModalDialog, LAYOUT_MORPH_TRANSITION, RubberBandContainer } from './MotionPrimitives';
import { useKaraokePlayer } from './providers/KaraokePlayerProvider';
import { useSpotify } from './providers/SpotifyProvider';
import SpotifyLibrarySection from './SpotifyLibrarySection';
import { SpotifyCapabilityBadge } from './SpotifyCapabilityBadge';

const CATEGORY_CHIP = {
  official_audio: 'Audio Resmi',
  official_lyric: 'Lyric Video',
  official_mv: 'Video Musik',
} as const;

type PopularSongCard = CuratedTrackSeed;

const POPULAR_SONG_CARDS: readonly PopularSongCard[] = KARAOKE_POPULAR_CARDS;

const CATEGORY_CHIPS = [
  'Semua',
  'K-Pop',
  'J-Pop',
  'T-Pop',
  'OPM',
  'Barat',
  'Indo',
  'Latin',
] as const;

type CategoryFilter = (typeof CATEGORY_CHIPS)[number];

type RecommendedCard =
  | {
      kind: 'popular';
      trackKey: string;
      card: PopularSongCard;
    }
  | {
      kind: 'spotify';
      trackKey: string;
      track: SpotifyTrackItem;
    };

interface KaraokeViewProps {
  onSpeakWord: (text: string) => void;
  onSwitchToTeleprompter?: () => void;
}

export default function KaraokeView({
  onSpeakWord,
  onSwitchToTeleprompter,
}: KaraokeViewProps) {
  const {
    isConnected: isSpotifyConnected,
    currentlyPlaying: spotifyCurrentlyPlaying,
    capability: spotifyCapability,
  } = useSpotify();
  const player = useKaraokePlayer();
  const {
    isStage,
    openStage,
    rawLyricsText,
    trackMeta,
    versionMatches,
    displayLines,
    lyricsSelectError,
    setLyricsSelectError,
    setYtError,
    handleSelectLrclibTrack,
    handleSelectYouTubeResult,
    handleResolveMusicUrl,
    handleSelectSpotifyTrack,
    handleEnterCompanionMode,
    handleLoadYouTube,
    handleLoadDemo,
    handleApplyPaste,
  } = player;

  const router = useRouter();
  const searchParams = useSearchParams();

  // Routing: Stage = `/karaoke/[videoId]`; Home = `/karaoke`; Results = `/karaoke?q=...`.
  // The URL is the source of truth, so browser Back from results lands on Home and from the stage on results.
  // A link from DugonginBahasa that names the recording goes straight to its stage, without a search.
  const linkedVideoId = searchParams.get('videoId');
  const toStage = !isStage && isYouTubeId(linkedVideoId);
  useEffect(() => {
    if (toStage) router.replace(stagePath(linkedVideoId));
  }, [toStage, linkedVideoId, router]);
  const urlQuery = toStage ? '' : (searchParams.get('q') ?? '').trim();
  const viewState: 'home' | 'results' | 'stage' = isStage ? 'stage' : urlQuery ? 'results' : 'home';
  // The `q` we last wrote to the URL ourselves (lets us tell our own writes from back/forward/deep links).
  const lastWrittenQueryRef = useRef(urlQuery);
  const isStageRef = useRef(isStage);
  isStageRef.current = isStage;

  const [searchQuery, setSearchQuery] = useState(urlQuery);
  const searchQueryRef = useRef(searchQuery);
  searchQueryRef.current = searchQuery;

  const navigateBrowse = useCallback(
    (query: string) => {
      const next = query.trim();
      const href = next ? `/karaoke?q=${encodeURIComponent(next)}` : '/karaoke';
      if (isStageRef.current) {
        lastWrittenQueryRef.current = next;
        router.push(href);
        return;
      }
      if (next === lastWrittenQueryRef.current) return;
      const hadQuery = Boolean(lastWrittenQueryRef.current);
      lastWrittenQueryRef.current = next;
      // First step into a search is a new history entry; refining or clearing it replaces that entry.
      if (!hadQuery && next) router.push(href);
      else router.replace(href);
    },
    [router]
  );

  const setViewState = useCallback(
    (next: 'home' | 'results' | 'stage') => {
      if (next === 'stage') openStage();
      else if (next === 'results') navigateBrowse(searchQueryRef.current);
      else navigateBrowse('');
    },
    [openStage, navigateBrowse]
  );

  // Back / forward / deep link changed `?q=`: mirror it into the input (the debounced effect re-runs the search).
  useEffect(() => {
    if (isStage || urlQuery === lastWrittenQueryRef.current) return;
    lastWrittenQueryRef.current = urlQuery;
    setSearchQuery(urlQuery);
  }, [urlQuery, isStage]);

  const [homeTab, setHomeTab] = useState<'popular' | 'spotify'>('popular');
  const [popularCategory, setPopularCategory] = useState<CategoryFilter>('Semua');
  const [spotifyTopTracks, setSpotifyTopTracks] = useState<SpotifyTrackItem[]>([]);

  const [ytFilter, setYtFilter] = useState<'all' | 'official'>('all');
  const [ytResults, setYtResults] = useState<YouTubeSearchResult[]>([]);
  const [previewResult, setPreviewResult] = useState<YouTubeSearchResult | null>(null);
  const [ytSearching, setYtSearching] = useState(false);
  const [ytSearchError, setYtSearchError] = useState<string | null>(null);
  const [lyricsOnlyOpen, setLyricsOnlyOpen] = useState(false);
  const [lyricsOnlyTracks, setLyricsOnlyTracks] = useState<LrclibTrack[]>([]);
  const [lyricsOnlyLoading, setLyricsOnlyLoading] = useState(false);
  const [lyricsOnlyError, setLyricsOnlyError] = useState<string | null>(null);

  const searchAbortRef = useRef<AbortController | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Text and filter of the search that is running or done, so the same one is not sent twice. */
  const searchKeyRef = useRef('');
  /** Text the results on screen belong to; until it matches the input, "not found" would be a lie. */
  const [answeredQuery, setAnsweredQuery] = useState('');
  const online = useOnlineStatus();

  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  // Part 5.3: Load user's Spotify top tracks dynamically when connected
  useEffect(() => {
    if (!isSpotifyConnected) {
      setSpotifyTopTracks([]);
      return;
    }
    let active = true;
    fetchSpotifyTopTracks(8)
      .then((tracks) => {
        if (active) setSpotifyTopTracks(tracks);
      })
      .catch(() => {
        if (active) setSpotifyTopTracks([]);
      });
    return () => {
      active = false;
    };
  }, [isSpotifyConnected]);

  const runYouTubeSearch = useCallback(
    async (q: string, filter: 'all' | 'official' = ytFilter) => {
      const trimmed = q.trim();
      const vid = detectSmartYouTubeId(trimmed);
      const musicLink = detectMusicPlatformUrl(trimmed);
      if (vid || musicLink) {
        setYtResults([]);
        setYtSearchError(null);
        setYtSearching(false);
        return;
      }
      if (!trimmed) {
        setYtResults([]);
        setYtSearchError(null);
        setYtSearching(false);
        navigateBrowse('');
        return;
      }

      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      searchKeyRef.current = `${filter}:${trimmed}`;

      navigateBrowse(trimmed);
      setLyricsOnlyOpen(false);
      setLyricsOnlyError(null);
      setLyricsSelectError(null);
      setYtSearching(true);
      setYtSearchError(null);

      const effectiveQuery =
        filter === 'official' ? `${trimmed} official audio` : trimmed;

      try {
        const res = await fetch(
          `/api/youtube/search?q=${encodeURIComponent(effectiveQuery)}`,
          { signal: controller.signal }
        );
        const data = (await res.json()) as {
          results?: YouTubeSearchResult[];
          error?: string;
        };

        if (!res.ok) {
          const errMsg = data.error ?? `Gagal mencari video YouTube (status ${res.status}).`;
          setYtSearchError(errMsg);
          setYtResults([]);
          return;
        }

        setYtResults(Array.isArray(data.results) ? data.results : []);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setYtSearchError(
          describeNetworkError(err, 'Gagal menghubungi layanan pencarian YouTube.')
        );
        setYtResults([]);
      } finally {
        if (!controller.signal.aborted) {
          setYtSearching(false);
          setAnsweredQuery(trimmed);
        }
      }
    },
    [ytFilter, navigateBrowse, setLyricsSelectError]
  );

  useEffect(() => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }

    const trimmed = searchQuery.trim();
    if (
      trimmed.length < 2 ||
      detectSmartYouTubeId(trimmed) ||
      detectMusicPlatformUrl(trimmed)
    ) {
      searchAbortRef.current?.abort();
      searchKeyRef.current = '';
      setYtSearching(false);
      if (!trimmed) {
        setYtResults([]);
        setYtSearchError(null);
      }
      return;
    }
    // Enter, a filter or "Cari sendiri" already sent this one.
    if (searchKeyRef.current === `${ytFilter}:${trimmed}`) return;

    searchTimerRef.current = setTimeout(() => {
      runYouTubeSearch(trimmed, ytFilter);
    }, 420);

    return () => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
    };
  }, [searchQuery, ytFilter, runYouTubeSearch]);

  // A song was opened while a search was still waiting: it must not pull the user off the stage.
  useEffect(() => {
    if (!isStage) return;
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = null;
    searchAbortRef.current?.abort();
    setYtSearching(false);
  }, [isStage]);

  // Back online: repeat the search that failed, without waiting for a tap.
  useEffect(() => {
    if (online && ytSearchError && viewState === 'results') void runYouTubeSearch(searchQueryRef.current);
    // Only the connection coming back is a reason to search again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  useEffect(() => {
    setPreviewResult(ytResults.length > 0 ? ytResults[0] : null);
  }, [ytResults]);

  // All embed candidates failed: reopen the search list pre-filled with the current track.
  const handleManualSourceSearch = useCallback(() => {
    const q = `${trackMeta.artist} ${trackMeta.title}`.trim();
    setYtError(null);
    if (q.length >= 2) {
      setSearchQuery(q);
      runYouTubeSearch(q, ytFilter);
    } else {
      setViewState('home');
    }
  }, [trackMeta.artist, trackMeta.title, setYtError, runYouTubeSearch, ytFilter, setViewState]);

  const handleManualLyricsOnlySearch = useCallback(async () => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    setLyricsOnlyOpen(true);
    setLyricsOnlyLoading(true);
    setLyricsOnlyError(null);
    setLyricsSelectError(null);

    try {
      const outcome = await fetchLyricsResilient(trimmed);
      setLyricsOnlyTracks(outcome.tracks);
      setLyricsOnlyError(outcome.error);
    } catch (err) {
      setLyricsOnlyError(
        isNetworkFailure(err)
          ? describeNetworkError(err, 'Gagal mengambil lirik lagu ini.')
          : 'Gagal mengambil lirik lagu ini.'
      );
      setLyricsOnlyTracks([]);
    } finally {
      setLyricsOnlyLoading(false);
    }
  }, [searchQuery, setLyricsSelectError]);

  const handleSmartSearchChange = (nextVal: string) => {
    const vid = detectSmartYouTubeId(nextVal);
    if (vid) {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
      searchAbortRef.current?.abort();
      setYtResults([]);
      setYtSearchError(null);
      setYtSearching(false);
      setSearchQuery('');
      lastWrittenQueryRef.current = '';
      handleLoadYouTube(nextVal);
      router.push(stagePath(vid));
      return;
    }

    const musicLink = detectMusicPlatformUrl(nextVal);
    if (musicLink) {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
      searchAbortRef.current?.abort();
      setYtResults([]);
      setYtSearchError(null);
      setYtSearching(false);
      setSearchQuery('');
      lastWrittenQueryRef.current = '';
      handleResolveMusicUrl(musicLink.url);
      return;
    }

    setSearchQuery(nextVal);
  };

  const popularQueueItems = useMemo<QueueTrackItem[]>(
    () =>
      POPULAR_SONG_CARDS.map((card) => ({
        key: `yt:${card.videoId}`,
        title: card.title,
        artist: card.artist,
        durationSeconds: card.durationSec,
        artworkUrl: `https://i.ytimg.com/vi/${card.thumbnailVideoId}/hqdefault.jpg`,
        youtubeVideoId: card.videoId,
        lang: card.lang,
      })),
    []
  );

  const handleSelectPopularCard = useCallback(
    (card: PopularSongCard) => {
      handleSelectYouTubeResult(
        {
          videoId: card.videoId,
          title: `${card.artist} - ${card.title}`,
          author: card.artist,
          durationText: card.durationText,
          durationSeconds: card.durationSec,
          views: 1000000,
          viewsText: 'Populer',
          thumbnail: `https://i.ytimg.com/vi/${card.thumbnailVideoId}/hqdefault.jpg`,
          hqThumbnail: `https://i.ytimg.com/vi/${card.thumbnailVideoId}/hqdefault.jpg`,
          isOfficial: true,
        },
        { queueItems: popularQueueItems, lang: card.lang }
      );
    },
    [handleSelectYouTubeResult, popularQueueItems]
  );

  const youtubeQueueItems = useMemo<QueueTrackItem[]>(
    () =>
      ytResults.map((item) => ({
        key: `yt:${item.videoId}`,
        title: item.title,
        artist: item.author,
        durationSeconds: item.durationSeconds,
        artworkUrl: item.hqThumbnail || item.thumbnail || null,
        youtubeVideoId: item.videoId,
      })),
    [ytResults]
  );

  // Merge user's Spotify Top Tracks dynamically into "Semua" recommendations when connected (Part 5.3)
  const recommendedCards = useMemo<RecommendedCard[]>(() => {
    const basePopular =
      popularCategory === 'Semua'
        ? POPULAR_SONG_CARDS
        : POPULAR_SONG_CARDS.filter((c) => c.category === popularCategory);

    const popularItems: RecommendedCard[] = basePopular.map((card) => ({
      kind: 'popular',
      trackKey: buildFavoriteTrackKey({
        youtubeVideoId: card.videoId,
        title: card.title,
        artist: card.artist,
      }),
      card,
    }));

    if (!isSpotifyConnected || popularCategory !== 'Semua' || spotifyTopTracks.length === 0) {
      return popularItems;
    }

    const seenKeys = new Set(
      POPULAR_SONG_CARDS.map((c) => `${c.artist.toLowerCase()}::${c.title.toLowerCase()}`)
    );
    const spotifyCards: RecommendedCard[] = [];
    for (const track of spotifyTopTracks) {
      const k = `${track.artist.toLowerCase()}::${track.title.toLowerCase()}`;
      if (seenKeys.has(k)) continue;
      seenKeys.add(k);
      spotifyCards.push({
        kind: 'spotify',
        trackKey: buildFavoriteTrackKey({
          spotifyUri: track.uri,
          title: track.title,
          artist: track.artist,
        }),
        track,
      });
      if (spotifyCards.length >= 6) break;
    }

    return [...spotifyCards.slice(0, 3), ...popularItems.slice(0, 6), ...spotifyCards.slice(3), ...popularItems.slice(6)];
  }, [popularCategory, isSpotifyConnected, spotifyTopTracks]);

  const hasLoadedSong = displayLines.length > 0 || versionMatches.length > 0;

  return (
    <section
      aria-label="Mode Karaoke dan Lirik Tersinkronisasi"
      className={
        viewState === 'stage'
          ? 'relative flex h-dvh w-full flex-col overflow-hidden'
          : 'relative flex min-h-[calc(100dvh-76px)] flex-col bg-transparent'
      }
    >
      {/* Top Ocean Glass Search Bar (Home & Results aligned with TopBar max-w-7xl) */}
      {viewState !== 'stage' ? (
        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 pt-5 pb-2 sm:px-6">
          <div className="ocean-glass flex flex-col items-stretch gap-2.5 rounded-3xl p-2.5 md:flex-row md:items-center">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (searchTimerRef.current) {
                  clearTimeout(searchTimerRef.current);
                  searchTimerRef.current = null;
                }
                const trimmed = searchQuery.trim();
                if (!trimmed) return;
                if (detectSmartYouTubeId(trimmed) || detectMusicPlatformUrl(trimmed)) {
                  handleSmartSearchChange(trimmed);
                } else {
                  runYouTubeSearch(trimmed, ytFilter);
                }
              }}
              className="relative min-w-0 flex-1"
            >
              <div className="flex items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface-low)] px-4 py-2 transition-colors focus-within:border-[#0E6370]/60 dark:focus-within:border-[#38BDF8]/60 focus-within:bg-[var(--surface)]">
                <Search
                  size={16}
                  strokeWidth={1.75}
                  className="shrink-0 text-[#0E6370] dark:text-[#38BDF8]"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => handleSmartSearchChange(e.target.value)}
                  onFocus={() => {
                    if (
                      searchQuery.trim().length >= 2 &&
                      !detectSmartYouTubeId(searchQuery) &&
                      !detectMusicPlatformUrl(searchQuery) &&
                      (ytResults.length > 0 || ytSearchError)
                    ) {
                      setViewState('results');
                    }
                  }}
                  placeholder="Cari lagu atau tempel tautan…"
                  aria-label="Cari lagu, atau tempel link YouTube, Spotify, Apple Music"
                  className="-my-3 h-11 w-full bg-transparent text-base [&::-webkit-search-cancel-button]:appearance-none text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                />
                {searchQuery ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    onClick={() => {
                      if (searchTimerRef.current) {
                        clearTimeout(searchTimerRef.current);
                        searchTimerRef.current = null;
                      }
                      searchAbortRef.current?.abort();
                      setSearchQuery('');
                      setYtResults([]);
                      setYtSearchError(null);
                      setYtSearching(false);
                      setLyricsOnlyOpen(false);
                      setViewState('home');
                    }}
                    aria-label="Bersihkan pencarian"
                    className="-my-2 -mr-3 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  >
                    <X size={18} strokeWidth={2} />
                  </motion.button>
                ) : null}
              </div>
            </form>

            <div className="flex min-w-0 shrink-0 items-center gap-2 max-md:[&>*]:min-w-0 max-md:[&>*]:flex-1 max-md:[&>*]:justify-center">
              {searchQuery.trim().length > 0 ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: PRESS_SCALE }}
                  onClick={() => {
                    if (searchTimerRef.current) {
                      clearTimeout(searchTimerRef.current);
                      searchTimerRef.current = null;
                    }
                    const trimmed = searchQuery.trim();
                    if (detectSmartYouTubeId(trimmed) || detectMusicPlatformUrl(trimmed)) {
                      handleSmartSearchChange(trimmed);
                    } else {
                      runYouTubeSearch(trimmed, ytFilter);
                    }
                  }}
                  className="ocean-pill-btn ocean-active-pill inline-flex h-11 cursor-pointer items-center gap-1.5 px-4 text-sm font-semibold"
                >
                  <span>Cari</span>
                  <ArrowRight size={13} strokeWidth={1.75} />
                </motion.button>
              ) : hasLoadedSong ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: PRESS_SCALE }}
                  onClick={() => setViewState('stage')}
                  className="ocean-pill-btn ocean-active-pill inline-flex h-11 cursor-pointer items-center gap-1.5 px-3.5 text-sm font-semibold"
                >
                  <span className="max-w-[140px] truncate">Buka: {trackMeta.title}</span>
                  <ArrowRight size={13} strokeWidth={1.75} />
                </motion.button>
              ) : null}

                <motion.button
                  type="button"
                  whileTap={{ scale: PRESS_SCALE }}
                  onClick={() => setPasteOpen(true)}
                  data-testid="karaoke-home-paste-btn"
                  className="ocean-pill-btn inline-flex h-11 cursor-pointer items-center gap-1.5 border border-[var(--border)] bg-[var(--surface-low)] px-3.5 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50"
                >
                  <FileText size={13} strokeWidth={1.75} className="text-[#0E6370] dark:text-[#38BDF8]" />
                  <span className="truncate">Tempel Lirik</span>
                </motion.button>

              {/* On a phone the row has room for two labels once there is something to search for. */}
              <label className={`relative inline-flex shrink-0 items-center ${searchQuery.trim() ? 'max-md:hidden' : ''}`}>
                <span className="sr-only">Pilih contoh lagu demo</span>
                <select
                  aria-label="Pilih contoh lagu demo"
                  value=""
                  onChange={(e) => {
                    const demo = DEMO_LRC_TRACKS.find((d) => d.id === e.target.value);
                    if (demo) handleLoadDemo(demo);
                  }}
                  className="h-11 w-full cursor-pointer appearance-none md:w-[150px] rounded-full border border-[var(--border)] bg-[var(--surface-low)] pr-8 pl-3.5 text-sm font-semibold leading-normal text-[var(--ink)] hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50 focus:outline-none"
                >
                  <option value="" disabled>
                    Contoh lagu
                  </option>
                  {DEMO_LRC_TRACKS.map((demo) => (
                    <option key={demo.id} value={demo.id}>
                      {demo.shortLabel}: {demo.title}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  strokeWidth={1.75}
                  className="pointer-events-none absolute right-2.5 text-[var(--ink-muted)]"
                />
              </label>
            </div>
          </div>
        </div>
      ) : null}

      <AnimatePresence mode="popLayout" initial={false}>
        {viewState === 'home' ? (
          <motion.div
            key="karaoke-stage-home"
            data-testid="karaoke-home"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0, transition: VIEW_ENTER }}
            exit={{ opacity: 0, y: -4, transition: VIEW_EXIT }}
            className="relative z-10 mx-auto w-full max-w-7xl flex-1 space-y-7 px-4 pt-5 pb-[calc(10rem+env(safe-area-inset-bottom,0px))] sm:px-6 md:pb-28"
          >
            {/* Hero Editorial Header */}
            <div className="text-center sm:text-left">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--ink)] sm:text-3xl">
                Nyanyi Lagu Favorit,{' '}
                <span className="text-[#0E6370] dark:text-[#38BDF8]">
                  Lafalkan dengan Santai
                </span>
              </h1>
              <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
                Pilih lagu, lalu baca liriknya sambil jalan.
              </p>
            </div>

            {/* Live "Sedang Diputar" Floating Pill when Spotify is active */}
            {spotifyCurrentlyPlaying ? (
              <div
                data-testid="spotify-live-banner"
                className="ocean-glass flex flex-wrap items-center justify-between gap-3 rounded-3xl border-[#1DB954]/35 px-4 py-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <ArtworkImage
                    src={spotifyCurrentlyPlaying.track.artworkUrl}
                    alt={spotifyCurrentlyPlaying.track.title}
                    className="h-11 w-11 shrink-0 rounded-2xl object-cover"
                    fallback={
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1DB954]/15 text-[#1DB954]">
                        <Radio size={18} strokeWidth={1.75} />
                      </div>
                    }
                  />
                  <div className="min-w-0">
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#1DB954] uppercase">
                      <SpotifyIcon className="h-3.5 w-3.5" />
                      <span>Sedang diputar di Spotify</span>
                    </p>
                    <p className="truncate text-sm font-bold text-[var(--ink)]">
                      {spotifyCurrentlyPlaying.track.title} — {spotifyCurrentlyPlaying.track.artist}
                    </p>
                  </div>
                </div>

                <motion.button
                  type="button"
                  whileTap={{ scale: PRESS_SCALE }}
                  onClick={() => handleEnterCompanionMode(spotifyCurrentlyPlaying)}
                  className="ocean-pill-btn ocean-active-pill inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 px-4 text-sm font-semibold"
                >
                  <span>Ikuti Lirik</span>
                  <ArrowRight size={13} strokeWidth={1.75} />
                </motion.button>
              </div>
            ) : null}

            {/* Primary Switcher + Morphing Category Chips (Rules 9, 19, 20) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
              <LayoutGroup id="karaoke-home-tabs">
                <div className="inline-flex gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-low)] p-1">
                  <button
                    type="button"
                    aria-pressed={homeTab === 'popular'}
                    onClick={() => setHomeTab('popular')}
                    className={`ocean-pill-btn relative h-11 cursor-pointer px-4 text-sm font-semibold ${
                      homeTab === 'popular'
                        ? 'text-[#F8FAFC] dark:text-[#090A0F]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {homeTab === 'popular' ? (
                      <motion.span
                        layoutId="homeSourceTabPill"
                        transition={LAYOUT_MORPH_TRANSITION}
                        className="ocean-active-pill absolute inset-0 rounded-full"
                      />
                    ) : null}
                    <span className="relative z-10">Lagu Populer</span>
                  </button>

                  {isSpotifyConnected ? (
                    <button
                      type="button"
                      aria-pressed={homeTab === 'spotify'}
                      onClick={() => setHomeTab('spotify')}
                      className={`ocean-pill-btn relative h-11 cursor-pointer px-4 text-sm font-semibold ${
                        homeTab === 'spotify'
                          ? 'text-[#F8FAFC] dark:text-[#090A0F]'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {homeTab === 'spotify' ? (
                        <motion.span
                          layoutId="homeSourceTabPill"
                          transition={LAYOUT_MORPH_TRANSITION}
                          className="ocean-active-pill absolute inset-0 rounded-full"
                        />
                      ) : null}
                      <span className="relative z-10">Dari Spotify Kamu</span>
                    </button>
                  ) : null}
                </div>
              </LayoutGroup>
              {isSpotifyConnected ? (
                <SpotifyCapabilityBadge capability={spotifyCapability} />
              ) : null}
              </div>

              {homeTab === 'popular' ? (
                <RubberBandContainer
                  axis="x"
                  className="max-w-full overflow-x-auto pb-1 sm:pb-0"
                >
                  <LayoutGroup id="karaoke-categories">
                    <div className="flex items-center gap-1.5">
                      {CATEGORY_CHIPS.map((cat) => {
                        const active = popularCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setPopularCategory(cat)}
                            className={`ocean-pill-btn relative shrink-0 cursor-pointer px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                              active
                                ? 'text-[#0E6370] dark:text-[#38BDF8]'
                                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                            }`}
                          >
                            {active ? (
                              <motion.span
                                layoutId="activeCategoryPill"
                                transition={LAYOUT_MORPH_TRANSITION}
                                className="absolute inset-0 rounded-full bg-[#0E6370]/15 ring-1 ring-[#0E6370]/40 dark:bg-[#38BDF8]/15 dark:ring-[#38BDF8]/40"
                              />
                            ) : null}
                            <span className="relative z-10">{cat}</span>
                          </button>
                        );
                      })}
                    </div>
                  </LayoutGroup>
                </RubberBandContainer>
              ) : null}
            </div>

            {homeTab === 'spotify' && isSpotifyConnected ? (
              <SpotifyLibrarySection onSelectTrack={handleSelectSpotifyTrack} />
            ) : (
              <div className="space-y-7">
                {/* Overlapping Category Crossfade + Staggered 30ms Grid + 40ms Detail Settle */}
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div
                    key={`cat-grid-${popularCategory}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1, transition: { duration: 0.18, ease: EASE_OUT } }}
                    exit={{ opacity: 0, transition: { duration: 0.144, ease: EASE_IN } }}
                    className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
                  >
                    {recommendedCards.map((item, idx) => {
                      const isPopular = item.kind === 'popular';
                      const cardTitle = isPopular ? item.card.title : item.track.title;
                      const cardArtist = isPopular ? item.card.artist : item.track.artist;
                      const cardArt = isPopular
                        ? `https://i.ytimg.com/vi/${item.card.thumbnailVideoId}/hqdefault.jpg`
                        : item.track.artworkUrl;
                      const cardDur = isPopular
                        ? item.card.durationText
                        : formatClock(item.track.durationSeconds);

                      return (
                        <motion.button
                          key={item.trackKey}
                          type="button"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{
                            opacity: 1,
                            y: 0,
                            transition: {
                              duration: 0.22,
                              delay: Math.min(idx, 12) * LIST_STAGGER_SEC,
                              ease: EASE_OUT,
                            },
                          }}
                          whileTap={{ scale: PRESS_SCALE }}
                          onClick={() => {
                            if (item.kind === 'popular') {
                              handleSelectPopularCard(item.card);
                            } else {
                              handleSelectSpotifyTrack(item.track, spotifyTopTracks);
                            }
                          }}
                          className="ocean-glass group flex cursor-pointer flex-col overflow-hidden rounded-3xl text-left transition-colors hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50"
                        >
                          <div className="relative aspect-video w-full overflow-hidden bg-[#090A0F]">
                            <ArtworkImage
                              src={cardArt}
                              ytVideoId={isPopular ? item.card.thumbnailVideoId : undefined}
                              alt={`${cardTitle} oleh ${cardArtist}`}
                              loading="eager"
                              className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 motion-reduce:transition-none"
                              fallback={
                                <div className="flex h-full w-full items-center justify-center bg-[#0B0D13] text-[#38BDF8]">
                                  <Disc3 size={36} />
                                </div>
                              }
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#090A0F]/90 via-[#090A0F]/25 to-transparent" />
                            {item.kind === 'popular' ? (
                              <span className="absolute top-3 left-3 rounded-full border border-white/10 bg-[#090A0F]/75 px-2.5 py-0.5 text-xs font-semibold text-[#F59E0B] backdrop-blur-md">
                                {item.card.category}
                              </span>
                            ) : (
                              <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full border border-[#1DB954]/30 bg-[#090A0F]/80 px-2.5 py-0.5 text-xs font-semibold text-[#1DB954] backdrop-blur-md">
                                <SpotifyIcon className="h-3 w-3" />
                                <span>Top Spotify Kamu</span>
                              </span>
                            )}
                            <span className="absolute right-3 bottom-3 rounded-full bg-[#090A0F]/80 px-2.5 py-0.5 text-xs tabular-nums text-[#F8FAFC] backdrop-blur-md">
                              {cardDur}
                            </span>
                            <span className="ocean-active-pill absolute bottom-3 left-3 flex h-9 w-9 items-center justify-center rounded-full shadow-lg transition-transform duration-200 ease-[cubic-bezier(0,0,0.2,1)] group-hover:scale-110 motion-reduce:transition-none">
                              <Play size={15} className="ml-0.5 fill-current" />
                            </span>
                          </div>

                          <div className="flex flex-1 flex-col justify-between p-4">
                            <div>
                              <p className="truncate text-base font-bold text-[var(--ink)]">
                                {cardTitle}
                              </p>
                              <motion.p
                                initial={{ opacity: 0 }}
                                animate={{
                                  opacity: 1,
                                  transition: {
                                    duration: 0.18,
                                    delay:
                                      Math.min(idx, 12) * LIST_STAGGER_SEC +
                                      DETAILS_SETTLE_DELAY_SEC,
                                    ease: EASE_OUT,
                                  },
                                }}
                                className="truncate text-xs font-medium text-[var(--ink-muted)]"
                              >
                                {cardArtist}
                              </motion.p>
                            </div>
                            <motion.p
                              initial={{ opacity: 0 }}
                              animate={{
                                opacity: 1,
                                transition: {
                                  duration: 0.18,
                                  delay:
                                    Math.min(idx, 12) * LIST_STAGGER_SEC +
                                    DETAILS_SETTLE_DELAY_SEC,
                                  ease: EASE_OUT,
                                },
                              }}
                              className="mt-3 truncate rounded-2xl border border-[var(--border)] bg-[var(--surface-low)] px-3 py-2 text-xs font-medium italic text-[#0E6370] dark:text-[#F8FAFC]"
                            >
                              {item.kind === 'popular'
                                ? `"${item.card.previewLine}"`
                                : item.track.album || 'Rekomendasi dari akun Spotify kamu'}
                            </motion.p>
                          </div>
                        </motion.button>
                      );
                    })}
                  </motion.div>
                </AnimatePresence>

                {isSpotifyConnected ? (
                  <div className="space-y-3 border-t border-[var(--border)] pt-4">
                    <h2 className="font-display text-sm font-bold tracking-tight text-[var(--ink)]">
                      Dari Spotify Kamu
                    </h2>
                    <SpotifyLibrarySection onSelectTrack={handleSelectSpotifyTrack} />
                  </div>
                ) : null}

                {/* Teleprompter Feature Callout Banner */}
                <div className="ocean-glass flex flex-col items-start justify-between gap-4 rounded-3xl p-5 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#090A0F] text-[#38BDF8] shadow-md">
                      <FileText className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="font-display text-base font-bold text-[var(--ink)]">
                        Mau baca naskah pidato?
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        Teleprompter menggulir teksnya untukmu.
                      </p>
                    </div>
                  </div>
                  {onSwitchToTeleprompter ? (
                    <motion.button
                      type="button"
                      whileTap={{ scale: PRESS_SCALE }}
                      onClick={onSwitchToTeleprompter}
                      className="ocean-pill-btn inline-flex shrink-0 cursor-pointer items-center gap-2 border border-[var(--border-strong)] bg-[var(--surface-low)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[#0E6370]/50 dark:hover:border-[#38BDF8]/50"
                    >
                      <span>Buka Teleprompter</span>
                      <ArrowRight size={13} />
                    </motion.button>
                  ) : null}
                </div>
              </div>
            )}
          </motion.div>
        ) : viewState === 'results' ? (
          <motion.div
            key="karaoke-stage-results"
            data-testid="karaoke-youtube-results"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0, transition: VIEW_ENTER }}
            exit={{ opacity: 0, y: -4, transition: VIEW_EXIT }}
            className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 pt-3 pb-[calc(10rem+env(safe-area-inset-bottom,0px))] sm:px-6 md:pb-28"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
              <div>
                <h2 className="font-display text-lg font-bold tracking-tight text-[var(--ink)]">
                  Hasil Pencarian Musik
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  Pilih satu untuk mulai bernyanyi.
                </p>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: PRESS_SCALE }}
                onClick={() => setViewState('stage')}
                className="ocean-pill-btn cursor-pointer border border-[var(--border-strong)] bg-[var(--surface-low)] px-4 py-1.5 text-sm font-semibold text-[var(--ink)] hover:border-[#0E6370]/50 dark:hover:border-[#38BDF8]/50"
              >
                Kembali ke Panggung
              </motion.button>
            </div>

            <LayoutGroup id="yt-result-filters">
              <div className="flex flex-wrap items-center gap-2 py-3.5">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'official', label: 'Versi resmi' },
                  ] as const
                ).map((opt) => {
                  const active = ytFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setYtFilter(opt.id);
                        if (searchQuery.trim().length >= 2) void runYouTubeSearch(searchQuery, opt.id);
                      }}
                      className={`ocean-pill-btn relative h-11 cursor-pointer px-3.5 text-sm font-semibold transition-colors ${
                        active
                          ? 'text-[#F8FAFC]'
                          : 'border border-[var(--border)] bg-[var(--surface-low)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {active ? (
                        <motion.span
                          layoutId="ytResultFilterPill"
                          transition={LAYOUT_MORPH_TRANSITION}
                          className="ocean-active-pill absolute inset-0 rounded-full"
                        />
                      ) : null}
                      <span className="relative z-10">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>

            {ytSearching || (!ytSearchError && ytResults.length === 0 && searchQuery.trim().length >= 2 && answeredQuery !== searchQuery.trim()) ? (
              <div className="space-y-3 pt-2" aria-label="Memuat hasil YouTube">
                {[0, 1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="ocean-glass flex motion-safe:animate-pulse items-center gap-4 rounded-3xl p-3"
                  >
                    <div className="h-4 w-6 shrink-0 rounded bg-[var(--surface-subtle)]" />
                    <div className="aspect-video w-[132px] shrink-0 rounded-2xl bg-[var(--surface-subtle)] sm:w-[164px]" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-3/4 rounded bg-[var(--surface-subtle)]" />
                      <div className="h-3 w-1/2 rounded bg-[var(--surface-low)]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : ytSearchError ? (
              <div className="ocean-glass mt-2 space-y-3 rounded-3xl p-5">
                <p className="text-sm font-semibold text-[#0E6370] dark:text-[#F8FAFC]">
                  {ytSearchError}
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    onClick={() => runYouTubeSearch(searchQuery, ytFilter)}
                    className="ocean-pill-btn ocean-active-pill h-11 cursor-pointer px-4 text-sm font-semibold"
                  >
                    Coba Lagi
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    onClick={handleManualLyricsOnlySearch}
                    className="ocean-pill-btn h-11 cursor-pointer border border-[var(--border-strong)] bg-[var(--surface-low)] px-4 text-sm font-semibold text-[var(--ink)]"
                  >
                    Cari hanya lirik
                  </motion.button>
                </div>
              </div>
            ) : ytResults.length === 0 ? (
              <div className="ocean-glass mt-2 space-y-2 rounded-3xl p-7 text-center">
                {searchQuery.trim().length < 2 ? (
                  <p className="text-base font-semibold text-[var(--ink)]">Ketik minimal dua huruf.</p>
                ) : (
                  <>
                    <p className="text-base font-semibold text-[var(--ink)]">
                      Belum ada video musik yang cocok untuk &ldquo;{searchQuery.trim()}&rdquo;.
                    </p>
                    <p className="text-sm text-pretty text-[var(--ink-muted)]">
                      Coba tulis judul dan penyanyinya, atau cari liriknya saja di bawah.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 items-start gap-5 pt-1 lg:grid-cols-[minmax(0,1.4fr)_340px]">
                {/* Left Column: Staggered 30ms Ranked Results (Rule 3 & Rule 6) */}
                <ol data-testid="youtube-results-list" className="space-y-2.5">
                  {ytResults.map((item, idx) => {
                    const isPreviewed = previewResult?.videoId === item.videoId;
                    return (
                      <motion.li
                        key={item.videoId}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{
                          opacity: 1,
                          y: 0,
                          transition: {
                            duration: 0.2,
                            delay: Math.min(idx, 15) * LIST_STAGGER_SEC,
                            ease: EASE_OUT,
                          },
                        }}
                      >
                        <motion.button
                          type="button"
                          whileTap={{ scale: PRESS_SCALE }}
                          onMouseEnter={() => setPreviewResult(item)}
                          onFocus={() => setPreviewResult(item)}
                          onClick={() =>
                            handleSelectYouTubeResult(item, {
                              queueItems: youtubeQueueItems,
                              rawSearchQuery: searchQuery,
                            })
                          }
                          className={`ocean-glass flex w-full cursor-pointer items-center gap-3 rounded-3xl p-2.5 text-left transition-colors sm:gap-4 sm:p-3 ${
                            isPreviewed
                              ? 'border-[#0E6370]/55 ring-1 ring-[#0E6370]/30 dark:border-[#38BDF8]/55 dark:ring-[#38BDF8]/30'
                              : 'hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/45'
                          }`}
                        >
                          <span className="w-6 shrink-0 text-center text-xs font-semibold text-[#D97706] tabular-nums dark:text-[#F59E0B]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>

                          <div className="relative aspect-video w-[124px] shrink-0 overflow-hidden rounded-2xl bg-[#090A0F] sm:w-[158px]">
                            <ArtworkImage
                              src={item.thumbnail}
                              ytVideoId={item.videoId}
                              alt={item.title}
                              loading="eager"
                              className="h-full w-full object-cover"
                              fallback={
                                <div className="flex h-full w-full items-center justify-center bg-[#0B0D13] text-[#38BDF8]">
                                  <Disc3 size={22} />
                                </div>
                              }
                            />
                            <span className="absolute right-1.5 bottom-1.5 rounded-full bg-[#090A0F]/85 px-2 py-0.5 text-[10px] font-medium text-[#F8FAFC] tabular-nums">
                              {item.durationText}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="line-clamp-2 text-sm font-bold leading-snug text-[var(--ink)]">
                              {item.title}
                            </p>
                            <motion.div
                              initial={{ opacity: 0 }}
                              animate={{
                                opacity: 1,
                                transition: {
                                  duration: 0.18,
                                  delay:
                                    Math.min(idx, 15) * LIST_STAGGER_SEC +
                                    DETAILS_SETTLE_DELAY_SEC,
                                  ease: EASE_OUT,
                                },
                              }}
                              className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)]"
                            >
                              <span className="max-w-[210px] truncate">{item.author}</span>
                              <span>·</span>
                              <span className="tabular-nums">{item.viewsText}</span>
                              {item.category && item.category !== 'fallback' ? (
                                <span className="rounded-full bg-[var(--accent-tint)] px-2 py-0.5 text-xs font-semibold text-[var(--accent)]">
                                  {CATEGORY_CHIP[item.category]}
                                </span>
                              ) : null}
                            </motion.div>
                          </div>
                        </motion.button>
                      </motion.li>
                    );
                  })}
                </ol>

                {/* Right Column: Sticky Obsidian Glass Preview Card */}
                {previewResult ? (
                  <aside className="ocean-glass-dark sticky top-24 hidden rounded-3xl p-4 text-[#F8FAFC] lg:block">
                    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[#090A0F]">
                      <ArtworkImage
                        src={previewResult.hqThumbnail || previewResult.thumbnail}
                        ytVideoId={previewResult.videoId}
                        alt={previewResult.title}
                        className="h-full w-full object-cover"
                        fallback={
                          <div className="flex h-full w-full items-center justify-center bg-[#0B0D13] text-[#38BDF8]">
                            <Disc3 size={32} />
                          </div>
                        }
                      />
                      <span className="absolute right-2.5 bottom-2.5 rounded-full bg-[#090A0F]/85 px-2.5 py-0.5 text-xs tabular-nums text-[#F8FAFC]">
                        {previewResult.durationText}
                      </span>
                    </div>

                    <div className="mt-4 space-y-1.5">
                      <span className="inline-block rounded-full bg-[#F59E0B]/20 px-2.5 py-0.5 text-xs font-semibold text-[#F59E0B]">
                        Pratinjau Pilihan
                      </span>
                      <h3 className="line-clamp-2 font-display text-base font-bold leading-snug text-[#F8FAFC]">
                        {previewResult.title}
                      </h3>
                      <p className="text-xs text-[#94A3B8]">
                        {previewResult.author} · {previewResult.viewsText}
                      </p>
                    </div>

                    <motion.button
                      type="button"
                      whileTap={{ scale: PRESS_SCALE }}
                      onClick={() =>
                        handleSelectYouTubeResult(previewResult, {
                          queueItems: youtubeQueueItems,
                          rawSearchQuery: searchQuery,
                        })
                      }
                      className="ocean-pill-btn ocean-active-pill mt-5 flex w-full cursor-pointer items-center justify-center gap-2 py-3 text-xs font-bold"
                    >
                      <Play size={14} className="fill-current" />
                      <span>Nyanyikan Lagu Ini</span>
                    </motion.button>
                  </aside>
                ) : null}
              </div>
            )}

            {/* Explicit bottom fallback: Lyrics-only search */}
            <div className="mt-6 space-y-3 border-t border-[var(--border)] pt-4">
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={handleManualLyricsOnlySearch}
                  className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--ink-muted)] underline underline-offset-4 transition-colors hover:text-[#0E6370] dark:hover:text-[#38BDF8]"
                >
                  Hanya cari lirik tanpa video YouTube
                </button>
              </div>

              {lyricsOnlyOpen && lyricsSelectError ? (
                <p role="alert" className="text-center text-sm font-medium text-[var(--ink)]">
                  {lyricsSelectError}
                </p>
              ) : null}
              {lyricsOnlyOpen ? (
                <div className="ocean-glass overflow-hidden rounded-3xl">
                  {lyricsOnlyLoading ? (
                    <p className="px-4 py-3 text-xs text-[var(--ink-muted)]">
                      Mencari lirik lagu...
                    </p>
                  ) : lyricsOnlyError ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                      <p className="text-xs font-medium text-[#0E6370] dark:text-[#94A3B8]">
                        {lyricsOnlyError}
                      </p>
                      <button
                        type="button"
                        onClick={handleManualLyricsOnlySearch}
                        className="ocean-pill-btn ocean-active-pill h-11 cursor-pointer px-3.5 text-sm font-semibold"
                      >
                        Coba Lagi
                      </button>
                    </div>
                  ) : lyricsOnlyTracks.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-[var(--ink-muted)]">
                      Belum ada lirik yang cocok untuk &ldquo;{searchQuery.trim()}&rdquo;.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[var(--border)]">
                      {lyricsOnlyTracks.map((track, idx) => {
                        const hasSync = Boolean(track.syncedLyrics);
                        return (
                          <motion.li
                            key={track.id}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{
                              opacity: 1,
                              y: 0,
                              transition: {
                                duration: 0.18,
                                delay: Math.min(idx, 12) * LIST_STAGGER_SEC,
                                ease: EASE_OUT,
                              },
                            }}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                handleSelectLrclibTrack(track, lyricsOnlyTracks, false)
                              }
                              className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-low)]"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[var(--ink)]">
                                  {track.trackName}
                                </p>
                                <p className="truncate text-xs text-[var(--ink-muted)]">
                                  {track.artistName}
                                  {track.duration ? ` · ${formatClock(track.duration)}` : ''}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                  hasSync
                                    ? 'bg-[#0E6370]/15 text-[#0E6370] dark:bg-[#38BDF8]/15 dark:text-[#38BDF8]'
                                    : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)]'
                                }`}
                              >
                                {track.instrumental
                                  ? 'Instrumental'
                                  : hasSync
                                    ? 'Tersinkron'
                                    : 'Teks Polos'}
                              </span>
                            </button>
                          </motion.li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>
          </motion.div>
        ) : (
          <KaraokeStage
            key="karaoke-stage-fullscreen"
            onSpeak={onSpeakWord}
            onHome={() => setViewState('home')}
            onSearch={() => setViewState(ytResults.length > 0 ? 'results' : 'home')}
            onPaste={() => setPasteOpen(true)}
            onFindVideo={handleManualSourceSearch}
          />
        )}
      </AnimatePresence>

      {/* Manual Lyrics Modal via ArcModalDialog (Rules 1, 7, 10, 13, 15) */}
      <ArcModalDialog
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        ariaLabel="Tempel Lirik Sendiri"
        panelClassName="bg-[#FFFDF9]/95 dark:bg-[#0B0D13]/95 border border-[var(--border)] dark:border-white/15 shadow-2xl rounded-2xl p-6 max-w-lg w-full mx-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--ink)]">
              Tempel Lirik Sendiri
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Lirik biasa atau yang sudah ada waktunya, dua-duanya bisa.
            </p>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => setPasteOpen(false)}
            className="-mr-2 h-11 shrink-0 cursor-pointer rounded-full px-3 text-sm font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            Tutup
          </motion.button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rawLyricsText.trim() ? (
            <button
              type="button"
              onClick={() => setPasteText(rawLyricsText)}
              className="cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50"
            >
              Muat lirik saat ini
            </button>
          ) : null}
          {pasteText ? (
            <button
              type="button"
              onClick={() => setPasteText('')}
              className="cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1 text-xs font-semibold text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)]"
            >
              Kosongkan
            </button>
          ) : null}
        </div>

        <textarea
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          rows={7}
          placeholder="[00:12.35] Baris lirik pertama&#10;[00:16.80] Baris lirik kedua&#10;&#10;Atau tempel lirik biasa, satu baris per baris…"
          className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-low)] p-3 text-base text-[var(--ink)] md:text-sm focus:border-[#0E6370] dark:focus:border-[#38BDF8] focus:outline-none"
        />

        <div className="flex items-center justify-end gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => setPasteOpen(false)}
            className="ocean-pill-btn h-11 cursor-pointer border border-[var(--border)] px-4 text-sm font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            Batal
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => {
              handleApplyPaste(pasteText);
              setPasteOpen(false);
            }}
            disabled={!pasteText.trim()}
            className="ocean-pill-btn ocean-active-pill h-11 cursor-pointer px-5 text-sm font-semibold disabled:opacity-40"
          >
            Terapkan Lirik
          </motion.button>
        </div>
      </ArcModalDialog>

    </section>
  );
}
