'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type TouchEvent,
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  Disc3,
  Download,
  FileAudio,
  FileText,
  Home,
  LocateFixed,
  Moon,
  Play,
  Radio,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
  Upload,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import {
  detectSmartYouTubeId,
  fetchLyricsResilient,
} from '@/hooks/usePersistentKaraokePlayer';
import { useSoramimi } from '@/hooks/useSoramimi';
import type { CustomDictMap } from '@/lib/custom-dict';
import {
  buildLrcSubtitle,
  buildSrtSubtitle,
  triggerTextDownload,
  type SubtitleFormat,
  type SubtitleLanguageMode,
} from '@/lib/export/subtitles';
import { buildFavoriteTrackKey } from '@/lib/favorites';
import { TARGET_SCRIPT_CHOICES } from '@/lib/languages';
import {
  SORAMIMI_TARGET_CHOICES,
  getSoramimiTargetOption,
  isSoramimiNonLatin,
  isValidSoramimiLang,
} from '@dugongin/phonetic-engine/phonetics/soramimi';
import { formatClock, formatOffset } from '@/lib/lyrics/lrc-parser';
import { detectMusicPlatformUrl } from '@/lib/lyrics/music-url';
import { resolveWordSpans, wordPlayState, type WordPlayState } from '@/lib/lyrics/word-timing';
import { DEMO_LRC_TRACKS } from '@/lib/lyrics/samples';
import { stagePath } from '@/lib/routes';
import {
  DETAILS_SETTLE_DELAY_SEC,
  EASE_IN,
  EASE_OUT,
  LIST_STAGGER_SEC,
  MODAL_ENTER,
  MODAL_EXIT,
  POPOVER_ENTER,
  POPOVER_EXIT,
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
  AlignedWord,
  LrclibTrack,
  ProcessedLyricLine,
  QueueTrackItem,
  ReadingStyle,
  SourceLanguageSelection,
  SpotifyCurrentlyPlaying,
  SpotifyTrackItem,
  TargetScript,
  YouTubeSearchResult,
} from '@/lib/types';
import { ArtworkImage } from './ArtworkImage';
import { SpotifyIcon } from './icons/SpotifyIcon';
import { InteractiveParticleField } from './InteractiveParticleField';
import { KaraokeWordSpan } from './KaraokeWordSpan';
import { LyricsFallbackCard } from './LyricsFallbackCard';
import MobileSheet from './MobileSheet';
import {
  ArcModalDialog,
  BlurSwapIcon,
  LAYOUT_MORPH_TRANSITION,
  RubberBandContainer,
  TriggerPopover,
} from './MotionPrimitives';
import { useKaraokePlayer, useKaraokeTime } from './providers/KaraokePlayerProvider';
import { usePreferences } from './providers/PreferencesProvider';
import { useSpotify } from './providers/SpotifyProvider';
import { useTranslations } from '@/hooks/useTranslations';
import { SoundwaveRibbon } from './SoundwaveRibbon';
import SpotifyLibrarySection from './SpotifyLibrarySection';
import { SpotifyCapabilityBadge } from './SpotifyCapabilityBadge';
import { WordOverridePopover } from './WordOverridePopover';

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
    theme,
    toggleTheme: onToggleTheme,
    readingStyle,
    toggleReadingStyle: onToggleReadingStyle,
    targetScript,
    changeTargetScript: onChangeTargetScript,
    displayMode,
    setDisplayMode,
    soramimiTargetLang,
    setSoramimiTargetLang,
    protectEntities,
    toggleProtectEntities: onToggleProtectEntities,
    convertEnglishInMixed,
    toggleConvertEnglishInMixed: onToggleConvertEnglishInMixed,
    showTranslation,
    toggleShowTranslation,
    translationTargetLang,
    setTranslationTargetLang,
    selectedLang,
    customDict,
    saveCustomWord: onSaveCustomWord,
    resetCustomWord: onResetCustomWord,
    clearAllCustomDict: onClearAllCustomDict,
    exportCustomDict: onExportCustomDict,
  } = usePreferences();
  const {
    isConnected: isSpotifyConnected,
    currentlyPlaying: spotifyCurrentlyPlaying,
    capability: spotifyCapability,
  } = useSpotify();
  const player = useKaraokePlayer();
  const playbackTime = useKaraokeTime();
  const {
    currentTrackKey,
    isStage,
    openStage,
    stageBackground,
    setStageBackground,
    setStageOverlayOpen,
    showOriginalAbove,
    setShowOriginalAbove,
    rawLyricsText,
    trackMeta,
    versionMatches,
    processedLines,
    displayLines,
    activeLineIdx,
    batchProgress,
    syncSource,
    durationSec,
    isPlaying,
    offsetSec,
    setOffsetSec,
    shiftOffsetSec,
    autoTempoScale,
    setAutoTempoScale,
    adaptiveSyncInfo,
    audioFileName,
    ytVideoId,
    lyricsRetry,
    handleRetryLyrics,
    ytError,
    setYtError,
    ytSourceFailed,
    ytFallbackNotice,
    handleTryOtherYtSource,
    ytStatus,
    resolvingLink,
    lyricsLoading,
    lyricsSelectError,
    setLyricsSelectError,
    dockSourceBadge,
    handleSelectLrclibTrack,
    handleSelectYouTubeResult,
    handleResolveMusicUrl,
    handleSelectSpotifyTrack,
    handleSwitchSpotifyToYouTube,
    handleEnterCompanionMode,
    handleLoadYouTube,
    handleLoadDemo,
    handleApplyPaste,
    handleLoadAudioFile,
    handleClearAudioFile,
    handleSeekToTime,
  } = player;

  const router = useRouter();
  const searchParams = useSearchParams();

  // Routing: Stage = `/karaoke/[videoId]`; Home = `/karaoke`; Results = `/karaoke?q=...`.
  // The URL is the source of truth, so browser Back from results lands on Home and from the stage on results.
  const urlQuery = (searchParams.get('q') ?? '').trim();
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

  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [versionMenuOpen, setVersionMenuOpen] = useState(false);
  const [versionSheetOpen, setVersionSheetOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lyricFontScale, setLyricFontScale] = useState<number>(1);
  const [editingWord, setEditingWord] = useState<{
    word: AlignedWord;
    rect: { top: number; left: number; width: number };
  } | null>(null);

  const downloadMenuRef = useRef<HTMLDivElement | null>(null);
  const downloadTriggerRef = useRef<HTMLButtonElement | null>(null);
  const versionMenuRef = useRef<HTMLDivElement | null>(null);
  const versionTriggerRef = useRef<HTMLButtonElement | null>(null);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);
  const settingsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileSettingsSheetRef = useRef<HTMLDivElement | null>(null);
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);

  const lineRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lastScrolledIdxRef = useRef<number>(-1);
  const lyricScrollerRef = useRef<HTMLDivElement | null>(null);
  const programmaticScrollUntilRef = useRef<number>(0);
  const touchStartYRef = useRef<number | null>(null);
  const [userScrollPaused, setUserScrollPaused] = useState(false);
  const [activeOffscreenDir, setActiveOffscreenDir] = useState<'above' | 'below' | null>(null);

  const adjustLyricFontScale = useCallback((delta: number) => {
    setLyricFontScale((prev) => {
      const next = Math.round((prev + delta) * 100) / 100;
      return Math.max(0.75, Math.min(1.45, next));
    });
  }, []);

  const handleLyricTouchStart = useCallback(
    (e: TouchEvent<HTMLDivElement>) => {
      if (e.touches.length !== 2) return;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = {
        dist: Math.hypot(dx, dy) || 1,
        scale: lyricFontScale,
      };
    },
    [lyricFontScale]
  );

  const handleLyricTouchMove = useCallback((e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 2 || !pinchStartRef.current) return;
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const currentDist = Math.hypot(dx, dy);
    const ratio = currentDist / pinchStartRef.current.dist;
    const clamped = Math.max(0.75, Math.min(1.45, pinchStartRef.current.scale * ratio));
    setLyricFontScale(Math.round(clamped * 100) / 100);
  }, []);

  const handleLyricTouchEnd = useCallback(() => {
    pinchStartRef.current = null;
  }, []);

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

  useEffect(() => {
    if (!downloadMenuOpen && !versionMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target as Node)) {
        setDownloadMenuOpen(false);
      }
      if (versionMenuRef.current && !versionMenuRef.current.contains(e.target as Node)) {
        setVersionMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDownloadMenuOpen(false);
        setVersionMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [downloadMenuOpen, versionMenuOpen]);

  useEffect(() => {
    setStageOverlayOpen(settingsOpen || pasteOpen || versionSheetOpen);
    return () => setStageOverlayOpen(false);
  }, [settingsOpen, pasteOpen, versionSheetOpen, setStageOverlayOpen]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      const inDesktopMenu = settingsMenuRef.current?.contains(target);
      const inMobileSheet = mobileSettingsSheetRef.current?.contains(target);
      if (!inDesktopMenu && !inMobileSheet) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettingsOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen]);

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
      setYtSearching(false);
      if (!trimmed) {
        setYtResults([]);
        setYtSearchError(null);
      }
      return;
    }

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

  useEffect(() => {
    setPreviewResult(ytResults.length > 0 ? ytResults[0] : null);
  }, [ytResults]);

  const scrollLineToCenter = useCallback((idx: number, smooth = true) => {
    const el = lineRefs.current[idx];
    if (!el) return;
    programmaticScrollUntilRef.current = performance.now() + (smooth ? 850 : 120);
    el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center' });
  }, []);

  const updateActiveOffscreenDir = useCallback(
    (idx: number) => {
      const scroller = lyricScrollerRef.current;
      const el = lineRefs.current[idx];
      if (!scroller || !el || idx < 0) {
        setActiveOffscreenDir(null);
        return;
      }
      const sRect = scroller.getBoundingClientRect();
      const lRect = el.getBoundingClientRect();
      if (lRect.bottom < sRect.top + 16) setActiveOffscreenDir('above');
      else if (lRect.top > sRect.bottom - 16) setActiveOffscreenDir('below');
      else setActiveOffscreenDir(null);
    },
    []
  );

  // Reset manual scroll pause when changing song.
  useEffect(() => {
    setUserScrollPaused(false);
    setActiveOffscreenDir(null);
    lastScrolledIdxRef.current = -1;
  }, [currentTrackKey]);

  // Detect manual scrolling (wheel, touch drag, scrollbar drag, keyboard/momentum scroll) to pause auto-scroll.
  useEffect(() => {
    if (viewState !== 'stage') return;
    const scroller = lyricScrollerRef.current;
    if (!scroller) return;

    const pauseAutoScroll = () => {
      setUserScrollPaused(true);
    };

    const onWheel = () => {
      pauseAutoScroll();
    };
    const onTouchStart = (e: globalThis.TouchEvent) => {
      if (e.touches.length === 1) {
        touchStartYRef.current = e.touches[0].clientY;
      } else {
        touchStartYRef.current = null;
      }
    };
    const onTouchMove = (e: globalThis.TouchEvent) => {
      if (e.touches.length !== 1 || touchStartYRef.current === null) return;
      if (Math.abs(e.touches[0].clientY - touchStartYRef.current) > 6) {
        pauseAutoScroll();
      }
    };
    const onTouchEnd = () => {
      touchStartYRef.current = null;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.target === scroller) {
        pauseAutoScroll();
      }
    };
    const onScroll = () => {
      if (performance.now() > programmaticScrollUntilRef.current) {
        pauseAutoScroll();
      }
      updateActiveOffscreenDir(activeLineIdx);
    };

    scroller.addEventListener('wheel', onWheel, { passive: true });
    scroller.addEventListener('touchstart', onTouchStart, { passive: true });
    scroller.addEventListener('touchmove', onTouchMove, { passive: true });
    scroller.addEventListener('touchend', onTouchEnd, { passive: true });
    scroller.addEventListener('touchcancel', onTouchEnd, { passive: true });
    scroller.addEventListener('pointerdown', onPointerDown, { passive: true });
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scroller.removeEventListener('wheel', onWheel);
      scroller.removeEventListener('touchstart', onTouchStart);
      scroller.removeEventListener('touchmove', onTouchMove);
      scroller.removeEventListener('touchend', onTouchEnd);
      scroller.removeEventListener('touchcancel', onTouchEnd);
      scroller.removeEventListener('pointerdown', onPointerDown);
      scroller.removeEventListener('scroll', onScroll);
    };
  }, [viewState, activeLineIdx, updateActiveOffscreenDir]);

  useEffect(() => {
    if (activeLineIdx < 0) {
      setActiveOffscreenDir(null);
      return;
    }
    if (userScrollPaused) {
      updateActiveOffscreenDir(activeLineIdx);
      return;
    }
    if (activeLineIdx === lastScrolledIdxRef.current) return;
    lastScrolledIdxRef.current = activeLineIdx;
    scrollLineToCenter(activeLineIdx, true);
  }, [activeLineIdx, userScrollPaused, scrollLineToCenter, updateActiveOffscreenDir]);

  const handleResumeAutoScroll = useCallback(() => {
    setUserScrollPaused(false);
    setActiveOffscreenDir(null);
    if (activeLineIdx >= 0) {
      lastScrolledIdxRef.current = activeLineIdx;
      scrollLineToCenter(activeLineIdx, true);
    }
  }, [activeLineIdx, scrollLineToCenter]);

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

  const handleDownloadSubtitle = (
    format: SubtitleFormat,
    langMode: SubtitleLanguageMode
  ) => {
    if (displayLines.length === 0) return;
    const baseName = (trackMeta.title || 'dugonginaja-lirik')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const suffix = langMode === 'bilingual' ? 'bilingual' : 'dugong';
    if (format === 'lrc') {
      const content = buildLrcSubtitle(displayLines, offsetSec, langMode, {
        title: trackMeta.title,
        artist: trackMeta.artist,
      });
      triggerTextDownload(`${baseName}-${suffix}.lrc`, content);
    } else {
      const content = buildSrtSubtitle(displayLines, offsetSec, langMode, durationSec);
      triggerTextDownload(`${baseName}-${suffix}.srt`, content);
    }
    setDownloadMenuOpen(false);
  };

  const handleClickLine = (line: ProcessedLyricLine, idx: number) => {
    if (trackMeta.isSynced) {
      const targetTime = Math.max(0, line.timeSec - offsetSec);
      handleSeekToTime(targetTime);
    }
    setUserScrollPaused(false);
    setActiveOffscreenDir(null);
    lastScrolledIdxRef.current = idx;
    scrollLineToCenter(idx, true);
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

  const interludeCountdown = useMemo(() => {
    if (!trackMeta.isSynced || displayLines.length === 0) return null;
    const lyricClock = playbackTime + offsetSec;

    if (activeLineIdx === -1) {
      const introDur = displayLines[0].timeSec;
      const remaining = introDur - lyricClock;
      if (introDur > 6.0 && remaining > 0.2) {
        const progress = Math.max(0, Math.min(1, lyricClock / introDur));
        return {
          beforeIndex: 0,
          filledDots: Math.min(3, Math.floor(progress * 3) + 1),
          remainingSec: Math.ceil(remaining),
        };
      }
      return null;
    }

    const nextIdx = activeLineIdx + 1;
    if (nextIdx < displayLines.length) {
      const gap = displayLines[nextIdx].timeSec - displayLines[activeLineIdx].timeSec;
      const remaining = displayLines[nextIdx].timeSec - lyricClock;
      if (gap > 6.0 && remaining > 0.2 && remaining <= gap - 1.2) {
        const elapsedInGap = gap - 1.2 - remaining;
        const totalWait = Math.max(1, gap - 1.2);
        const progress = Math.max(0, Math.min(1, elapsedInGap / totalWait));
        return {
          beforeIndex: nextIdx,
          filledDots: Math.min(3, Math.floor(progress * 3) + 1),
          remainingSec: Math.ceil(remaining),
        };
      }
    }
    return null;
  }, [trackMeta.isSynced, displayLines, activeLineIdx, playbackTime, offsetSec]);

  const lyricOriginalLines = useMemo(
    () => displayLines.map((l) => l.originalLine),
    [displayLines]
  );
  const {
    translations: lyricTranslations,
    status: lyricTranslationStatus,
  } = useTranslations(
    showTranslation && viewState === 'stage',
    lyricOriginalLines,
    selectedLang,
    translationTargetLang
  );

  const isSoramimi = displayMode === 'soramimi';
  const soramimiOpt = getSoramimiTargetOption(soramimiTargetLang);
  const soramimiIsNonLatin = isSoramimiNonLatin(soramimiTargetLang);
  const soramimi = useSoramimi(
    isSoramimi && viewState === 'stage',
    lyricOriginalLines,
    selectedLang,
    soramimiTargetLang,
    convertEnglishInMixed
  );

  const lyricSourceBadgeText = useMemo(() => {
    if (trackMeta.source === 'youtube-asr' || trackMeta.sourceLabel === 'YouTube Auto-Captions') {
      return 'Dari transkrip otomatis YouTube — mungkin kurang akurat';
    }
    if (trackMeta.source === 'youtube-manual' || trackMeta.sourceLabel === 'YouTube Captions') {
      return 'YouTube Captions';
    }
    if (trackMeta.source === 'netease' || trackMeta.sourceLabel === 'NetEase Cloud Music') {
      return 'NetEase Cloud Music';
    }
    if (trackMeta.source === 'youtube-description' || trackMeta.sourceLabel === 'Deskripsi YouTube') {
      return 'Deskripsi YouTube · Tanpa timestamp';
    }
    if (trackMeta.source === 'manual' || trackMeta.sourceLabel === 'Lirik Manual') {
      return 'Lirik Manual';
    }
    return null;
  }, [trackMeta.source, trackMeta.sourceLabel]);

  // Word-by-word highlight: real <mm:ss.xx> word timings when present, else proportional by word length
  const activeWordStates = useMemo<WordPlayState[]>(() => {
    if (activeLineIdx < 0 || activeLineIdx >= displayLines.length) return [];
    const line = displayLines[activeLineIdx];
    const words = line.tokens.flatMap((t) => (t.kind === 'word' ? [t.word.readingText] : []));
    const spans = resolveWordSpans(line, words, displayLines[activeLineIdx + 1]?.timeSec ?? null);
    const lyricClock = playbackTime + offsetSec;
    return spans.map((span) => wordPlayState(span, lyricClock));
  }, [activeLineIdx, displayLines, offsetSec, playbackTime]);

  const handleEditWord = useCallback((word: AlignedWord, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setEditingWord({ word, rect: { top: r.bottom, left: r.left, width: r.width } });
  }, []);

  const hasLoadedSong = displayLines.length > 0 || versionMatches.length > 0;
  const isLightStage = theme === 'light';
  const stageBackdropArt =
    trackMeta.artworkUrl ||
    (ytVideoId ? `https://i.ytimg.com/vi/${ytVideoId}/hqdefault.jpg` : null);

  const renderVersionOptions = () => (
    <>
      {versionMatches.map((m) => {
        const isCurrent = m.id === trackMeta.id;
        return (
          <button
            key={m.id}
            type="button"
            role="option"
            aria-selected={isCurrent}
            onClick={() => {
              handleSelectLrclibTrack(m, versionMatches, true);
              setVersionMenuOpen(false);
          setVersionSheetOpen(false);
            }}
            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
              isCurrent
                ? isLightStage
                  ? 'bg-[#0E6370]/15 font-bold text-[#0E6370]'
                  : 'bg-[#38BDF8]/20 font-bold text-[#F8FAFC] ring-1 ring-[#38BDF8]/40'
                : isLightStage
                  ? 'hover:bg-[#071B2B]/6'
                  : 'hover:bg-white/[0.07]'
            }`}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate">{m.trackName}</p>
              <p
                className={`truncate text-[10.5px] ${
                  isLightStage ? 'text-[#071B2B]/60' : 'text-[#94A3B8]'
                }`}
              >
                {m.artistName}
                {m.duration ? ` · ${formatClock(m.duration)}` : ''}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                  m.syncedLyrics
                    ? isLightStage
                      ? 'bg-[#0E6370]/15 text-[#0E6370]'
                      : 'bg-[#38BDF8]/15 text-[#38BDF8]'
                    : isLightStage
                      ? 'bg-[#071B2B]/10 text-[#071B2B]/60'
                      : 'bg-white/[0.08] text-[#94A3B8]'
                }`}
              >
                {m.syncedLyrics ? 'Sinkron' : 'Teks'}
              </span>
              {isCurrent ? (
                <Check size={13} className="shrink-0" />
              ) : null}
            </div>
          </button>
        );
      })}
    </>
  );

  const renderMobileQuickActions = () => {
    const chip = `flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3.5 py-3 text-left text-xs font-semibold ${
      isLightStage ? 'bg-[#EEF7F8] text-[#071B2B]' : 'bg-white/[0.06] text-[#F8FAFC]'
    }`;
    const dlItems: Array<[SubtitleFormat, SubtitleLanguageMode, string]> = [
      ['srt', 'dugong', 'SRT (Dugong)'],
      ['srt', 'bilingual', 'SRT (Bilingual)'],
      ['lrc', 'dugong', 'LRC (Dugong)'],
      ['lrc', 'bilingual', 'LRC (Bilingual)'],
    ];
    return (
      <div className="mb-4 space-y-3">
        {versionMatches.length > 1 ? (
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              setVersionSheetOpen(true);
            }}
            className={chip}
          >
            <span>Versi Lirik ({versionMatches.length})</span>
            <ChevronDown size={14} className="-rotate-90" />
          </button>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          {dlItems.map(([fmt, mode, label]) => (
            <button
              key={`${fmt}-${mode}`}
              type="button"
              disabled={displayLines.length === 0}
              onClick={() => {
                handleDownloadSubtitle(fmt, mode);
                setSettingsOpen(false);
              }}
              className={`${chip} disabled:opacity-40`}
            >
              <Download size={13} className="shrink-0" />
              <span className="flex-1">{label}</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onToggleTheme} className={chip}>
            <span>{isLightStage ? 'Mode Gelap' : 'Mode Terang'}</span>
            {isLightStage ? <Moon size={14} /> : <Sun size={14} />}
          </button>
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              setViewState(ytResults.length > 0 ? 'results' : 'home');
            }}
            className={chip}
          >
            <span>Cari Lagu Lain</span>
            <Search size={14} />
          </button>
        </div>
      </div>
    );
  };

  const renderStageSettingsBody = () => (
    <div className="space-y-4">
      {/* Ukuran Teks Lirik */}
      <div>
        <p
          className={`mb-2 text-[11px] font-bold tracking-wide uppercase ${
            isLightStage ? 'text-[#0E6370]' : 'text-[#94A3B8]'
          }`}
        >
          Ukuran Teks Lirik
        </p>
        <div
          className={`flex items-center justify-between gap-2 rounded-2xl p-1 ${
            isLightStage ? 'bg-[#EEF7F8]' : 'bg-white/[0.04]'
          }`}
        >
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => adjustLyricFontScale(-0.1)}
            aria-label="Perkecil ukuran teks"
            className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold ${
              isLightStage ? 'hover:bg-[#0E6370]/12' : 'hover:bg-white/[0.08]'
            }`}
          >
            A-
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => setLyricFontScale(1)}
            title="Reset ukuran teks ke 100%"
            className={`cursor-pointer rounded-xl px-3 py-1 text-xs font-bold tabular-nums ${
              isLightStage
                ? 'bg-white text-[#0E6370] shadow-xs'
                : 'bg-[#38BDF8]/15 text-[#38BDF8]'
            }`}
          >
            {Math.round(lyricFontScale * 100)}%
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => adjustLyricFontScale(0.1)}
            aria-label="Perbesar ukuran teks"
            className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold ${
              isLightStage ? 'hover:bg-[#0E6370]/12' : 'hover:bg-white/[0.08]'
            }`}
          >
            A+
          </motion.button>
        </div>
      </div>

      {/* Sync Offset */}
      <div
        className={`border-t pt-3 ${
          isLightStage ? 'border-[#071B2B]/10' : 'border-white/[0.08]'
        }`}
      >
        <p
          className={`mb-2 text-[11px] font-bold tracking-wide uppercase ${
            isLightStage ? 'text-[#0E6370]' : 'text-[#94A3B8]'
          }`}
        >
          Sinkronisasi Lirik (Offset)
        </p>
        <div
          className={`flex items-center justify-between gap-2 rounded-2xl p-1 ${
            isLightStage ? 'bg-[#EEF7F8]' : 'bg-white/[0.04]'
          }`}
        >
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => shiftOffsetSec(-0.5)}
            aria-label="Kurangi offset 0.5 detik"
            className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs tabular-nums ${
              isLightStage ? 'hover:bg-[#0E6370]/12' : 'hover:bg-white/[0.08]'
            }`}
          >
            -0.5s
          </motion.button>
          <motion.button
            type="button"
            data-testid="sync-offset-readout"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => setOffsetSec(0)}
            title="Klik untuk reset ke +0.0s"
            className={`cursor-pointer rounded-xl px-3 py-1 text-xs font-bold tabular-nums ${
              isLightStage
                ? 'bg-white text-[#0E6370] shadow-xs'
                : 'bg-[#38BDF8]/15 text-[#38BDF8]'
            }`}
          >
            {formatOffset(offsetSec)}
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => shiftOffsetSec(0.5)}
            aria-label="Tambah offset 0.5 detik"
            className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs tabular-nums ${
              isLightStage ? 'hover:bg-[#0E6370]/12' : 'hover:bg-white/[0.08]'
            }`}
          >
            +0.5s
          </motion.button>
        </div>

        <div className="mt-2 space-y-1.5">
          {adaptiveSyncInfo.hasDurationMismatch ? (
            <button
              type="button"
              aria-pressed={autoTempoScale}
              onClick={() => setAutoTempoScale((v) => !v)}
              className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs font-medium ${
                isLightStage
                  ? 'bg-[#EEF7F8] hover:bg-[#E2F1F3]'
                  : 'bg-white/[0.04] hover:bg-white/[0.08]'
              }`}
            >
              <span>
                Sesuaikan Tempo Otomatis ({adaptiveSyncInfo.recommendedScale}x)
              </span>
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  autoTempoScale
                    ? isLightStage
                      ? 'bg-[#0E6370]'
                      : 'bg-[#38BDF8]'
                    : isLightStage
                      ? 'bg-[#071B2B]/20'
                      : 'bg-white/20'
                }`}
              />
            </button>
          ) : null}
        </div>
      </div>

      {/* Tampilan & Gaya Baca */}
      <div
        className={`space-y-2.5 border-t pt-3 ${
          isLightStage ? 'border-[#071B2B]/10' : 'border-white/[0.08]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <p
            className={`text-[11px] font-bold tracking-wide uppercase ${
              isLightStage ? 'text-[#0E6370]' : 'text-[#94A3B8]'
            }`}
          >
            Tampilan &amp; Gaya Baca
          </p>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ${
              isLightStage
                ? 'bg-[#0E6370]/12 text-[#0E6370]'
                : 'bg-[#38BDF8]/15 text-[#38BDF8]'
            }`}
          >
            {dockSourceBadge}
          </span>
        </div>

        <div
          className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2 ${
            isLightStage ? 'bg-[#EEF7F8]' : 'bg-white/[0.04]'
          }`}
        >
          <span className="text-xs">Latar</span>
          <div
            className={`inline-flex rounded-full border p-0.5 ${
              isLightStage
                ? 'border-[#071B2B]/12 bg-white'
                : 'border-white/[0.08] bg-[#090A0F]'
            }`}
          >
            {(
              [
                { id: 'video_blur', label: 'Video Blur' },
                { id: 'ambient', label: 'Ambient' },
                { id: 'plain', label: 'Polos' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStageBackground(opt.id)}
                className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                  stageBackground === opt.id
                    ? 'ocean-active-pill'
                    : isLightStage
                      ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {syncSource === 'spotify' ? (
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              handleSwitchSpotifyToYouTube();
            }}
            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs font-medium ${
              isLightStage
                ? 'bg-[#EEF7F8] hover:bg-[#E2F1F3]'
                : 'bg-white/[0.04] hover:bg-white/[0.08]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Video
                size={14}
                className={isLightStage ? 'text-[#0E6370]' : 'text-[#94A3B8]'}
              />
              <span>Putar lewat Video YouTube</span>
            </span>
          </button>
        ) : null}

        <button
          type="button"
          aria-pressed={showOriginalAbove}
          onClick={() => setShowOriginalAbove((v) => !v)}
          className={`flex w-full cursor-pointer items-center justify-between rounded-2xl px-3 py-2 text-xs ${
            isLightStage
              ? 'bg-[#EEF7F8] hover:bg-[#E2F1F3]'
              : 'bg-white/[0.04] hover:bg-white/[0.08]'
          }`}
        >
          <span>Tampilkan Lirik Asli</span>
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              showOriginalAbove
                ? isLightStage
                  ? 'bg-[#0E6370]'
                  : 'bg-[#38BDF8]'
                : isLightStage
                  ? 'bg-[#071B2B]/20'
                  : 'bg-white/20'
            }`}
          />
        </button>

        <button
          type="button"
          aria-pressed={showTranslation}
          onClick={toggleShowTranslation}
          data-testid="karaoke-toggle-translation"
          className={`flex w-full cursor-pointer items-center justify-between rounded-2xl px-3 py-2 text-xs ${
            isLightStage
              ? 'bg-[#EEF7F8] hover:bg-[#E2F1F3]'
              : 'bg-white/[0.04] hover:bg-white/[0.08]'
          }`}
        >
          <span>Tampilkan Arti</span>
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              showTranslation
                ? isLightStage
                  ? 'bg-[#0E6370]'
                  : 'bg-[#38BDF8]'
                : isLightStage
                  ? 'bg-[#071B2B]/20'
                  : 'bg-white/20'
            }`}
          />
        </button>

        {showTranslation ? (
          <div
            className={`rounded-2xl px-3 py-2 ${
              isLightStage ? 'bg-[#EEF7F8]' : 'bg-white/[0.04]'
            }`}
          >
            <p
              className={`mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide ${
                isLightStage ? 'text-[#0E6370]' : 'text-[#94A3B8]'
              }`}
            >
              Bahasa Arti
            </p>
            <div
              className={`grid grid-cols-2 gap-1 rounded-full border p-0.5 ${
                isLightStage
                  ? 'border-[#071B2B]/12 bg-white'
                  : 'border-white/[0.08] bg-[#090A0F]'
              }`}
            >
              <button
                type="button"
                aria-pressed={translationTargetLang === 'id'}
                onClick={() => setTranslationTargetLang('id')}
                className={`cursor-pointer rounded-full py-1 text-[11px] font-semibold transition-colors ${
                  translationTargetLang === 'id'
                    ? 'ocean-active-pill'
                    : isLightStage
                      ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Indonesia
              </button>
              <button
                type="button"
                aria-pressed={translationTargetLang === 'en'}
                onClick={() => setTranslationTargetLang('en')}
                className={`cursor-pointer rounded-full py-1 text-[11px] font-semibold transition-colors ${
                  translationTargetLang === 'en'
                    ? 'ocean-active-pill'
                    : isLightStage
                      ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                English
              </button>
            </div>
          </div>
        ) : null}

        <div
          className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2 ${
            isLightStage ? 'bg-[#EEF7F8]' : 'bg-white/[0.04]'
          }`}
        >
          <span className="text-xs font-medium">Mode Teks</span>
          <div
            role="group"
            aria-label="Mode tampilan lirik"
            className={`inline-flex rounded-full border p-0.5 ${
              isLightStage
                ? 'border-[#071B2B]/12 bg-white'
                : 'border-white/[0.08] bg-[#090A0F]'
            }`}
          >
            <button
              type="button"
              data-testid="karaoke-settings-mode-reading"
              aria-pressed={!isSoramimi}
              onClick={() => setDisplayMode('reading')}
              className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                !isSoramimi
                  ? 'ocean-active-pill'
                  : isLightStage
                    ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Cara Baca
            </button>
            <button
              type="button"
              data-testid="karaoke-settings-mode-soramimi"
              aria-pressed={isSoramimi}
              onClick={() => setDisplayMode('soramimi')}
              className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                isSoramimi
                  ? 'ocean-active-pill'
                  : isLightStage
                    ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Plesetan
            </button>
          </div>
        </div>

        {isSoramimi ? (
          <fieldset
            className={`space-y-1.5 rounded-2xl px-3 py-2.5 ${
              isLightStage ? 'bg-[#EEF7F8]' : 'bg-white/[0.04]'
            }`}
          >
            <legend
              className={`text-[11px] font-bold tracking-wide uppercase ${
                isLightStage ? 'text-[#0E6370]' : 'text-[#94A3B8]'
              }`}
            >
              Target Bahasa Plesetan
            </legend>
            <div className="grid grid-cols-2 gap-1">
              {SORAMIMI_TARGET_CHOICES.map((opt) => {
                const active = soramimiTargetLang === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSoramimiTargetLang(opt.id)}
                    className={`flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1.5 text-left text-[11px] font-semibold transition-colors ${
                      active
                        ? isLightStage
                          ? 'bg-[#0E6370] text-white'
                          : 'bg-[#38BDF8] text-[#04101B]'
                        : isLightStage
                          ? 'bg-white/80 text-[#071B2B] hover:bg-white'
                          : 'bg-white/[0.05] text-[#F8FAFC] hover:bg-white/[0.1]'
                    }`}
                  >
                    <span aria-hidden="true">{opt.flag}</span>
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
            {soramimi.maxVariants > 1 ? (
              <button
                type="button"
                onClick={soramimi.cycleVariant}
                className={`mt-1.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                  isLightStage
                    ? 'bg-white text-[#0E6370] hover:bg-white/90'
                    : 'bg-white/[0.08] text-[#38BDF8] hover:bg-white/[0.12]'
                }`}
              >
                <RefreshCw size={11} strokeWidth={2} />
                <span>
                  Variasi Lain ({(soramimi.variantIndex % soramimi.maxVariants) + 1}/{soramimi.maxVariants})
                </span>
              </button>
            ) : null}
          </fieldset>
        ) : (
          <fieldset
            className={`space-y-1.5 rounded-2xl px-3 py-2.5 ${
              isLightStage ? 'bg-[#EEF7F8]' : 'bg-white/[0.04]'
            }`}
          >
            <legend
              className={`text-[11px] font-bold tracking-wide uppercase ${
                isLightStage ? 'text-[#0E6370]' : 'text-[#94A3B8]'
              }`}
            >
              Target Cara Baca
            </legend>
            <div className="space-y-1">
              {TARGET_SCRIPT_CHOICES.map((opt) => {
                const active = targetScript === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeTargetScript(opt.id)}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold transition-colors ${
                      active
                        ? isLightStage
                          ? 'bg-[#0E6370] text-white'
                          : 'bg-[#38BDF8] text-[#04101B]'
                        : isLightStage
                          ? 'bg-white/80 text-[#071B2B] hover:bg-white'
                          : 'bg-white/[0.05] text-[#F8FAFC] hover:bg-white/[0.1]'
                    }`}
                  >
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        <div
          className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2 ${
            isLightStage ? 'bg-[#EEF7F8]' : 'bg-white/[0.04]'
          }`}
        >
          <span className="text-xs">Gaya Baca</span>
          <div
            className={`inline-flex rounded-full border p-0.5 ${
              isLightStage
                ? 'border-[#071B2B]/12 bg-white'
                : 'border-white/[0.08] bg-[#090A0F]'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                if (readingStyle !== 'santai') onToggleReadingStyle();
              }}
              className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                readingStyle === 'santai'
                  ? 'ocean-active-pill'
                  : isLightStage
                    ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Santai
            </button>
            <button
              type="button"
              onClick={() => {
                if (readingStyle !== 'rapi') onToggleReadingStyle();
              }}
              className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                readingStyle === 'rapi'
                  ? 'ocean-active-pill'
                  : isLightStage
                    ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Rapi
            </button>
          </div>
        </div>

        <button
          type="button"
          aria-pressed={protectEntities}
          onClick={onToggleProtectEntities}
          className={`flex w-full cursor-pointer items-center justify-between rounded-2xl px-3 py-2 text-xs ${
            isLightStage
              ? 'bg-[#EEF7F8] hover:bg-[#E2F1F3]'
              : 'bg-white/[0.04] hover:bg-white/[0.08]'
          }`}
        >
          <span>Pertahankan Nama &amp; Merek</span>
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              protectEntities
                ? isLightStage
                  ? 'bg-[#0E6370]'
                  : 'bg-[#38BDF8]'
                : isLightStage
                  ? 'bg-[#071B2B]/20'
                  : 'bg-white/20'
            }`}
          />
        </button>

        <button
          type="button"
          aria-pressed={convertEnglishInMixed}
          onClick={onToggleConvertEnglishInMixed}
          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left text-xs ${
            isLightStage
              ? 'bg-[#EEF7F8] hover:bg-[#E2F1F3]'
              : 'bg-white/[0.04] hover:bg-white/[0.08]'
          }`}
        >
          <span>Ubah Teks Inggris di Lagu Campuran</span>
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              convertEnglishInMixed
                ? isLightStage
                  ? 'bg-[#0E6370]'
                  : 'bg-[#38BDF8]'
                : isLightStage
                  ? 'bg-[#071B2B]/20'
                  : 'bg-white/20'
            }`}
          />
        </button>
      </div>

      {/* Sumber Lirik & Audio Alternatif */}
      <div
        className={`space-y-2 border-t pt-3 ${
          isLightStage ? 'border-[#071B2B]/10' : 'border-white/[0.08]'
        }`}
      >
        <p
          className={`text-[11px] font-bold tracking-wide uppercase ${
            isLightStage ? 'text-[#0E6370]' : 'text-[#94A3B8]'
          }`}
        >
          Sumber Lirik &amp; Audio Alternatif
        </p>

        <button
          type="button"
          onClick={() => {
            setSettingsOpen(false);
            setPasteOpen(true);
          }}
          className={`flex w-full cursor-pointer items-center gap-2 rounded-2xl px-3 py-2 text-xs font-medium ${
            isLightStage
              ? 'bg-[#EEF7F8] hover:bg-[#E2F1F3]'
              : 'bg-white/[0.04] hover:bg-white/[0.08]'
          }`}
        >
          <FileText
            size={14}
            className={isLightStage ? 'text-[#0E6370]' : 'text-[#94A3B8]'}
          />
          <span>Tempel Lirik Sendiri</span>
        </button>

        <label
          className={`flex w-full cursor-pointer items-center gap-2 rounded-2xl px-3 py-2 text-xs font-medium ${
            isLightStage
              ? 'bg-[#EEF7F8] hover:bg-[#E2F1F3]'
              : 'bg-white/[0.04] hover:bg-white/[0.08]'
          }`}
        >
          <Upload
            size={14}
            className={`shrink-0 ${
              isLightStage ? 'text-[#0E6370]' : 'text-[#94A3B8]'
            }`}
          />
          <span className="truncate">Unggah File MP3 / Audio Lokal</span>
          <input
            type="file"
            accept="audio/*"
            onChange={(e) => {
              handleLoadAudioFile(e.target.files?.[0]);
              setSettingsOpen(false);
            }}
            className="sr-only"
          />
        </label>

        {syncSource === 'audio' && audioFileName ? (
          <button
            type="button"
            onClick={() => {
              handleClearAudioFile();
              setSettingsOpen(false);
            }}
            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs font-medium ${
              isLightStage
                ? 'bg-red-50 text-red-700 hover:bg-red-100'
                : 'bg-red-500/10 text-red-300 hover:bg-red-500/20'
            }`}
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <FileAudio size={14} className="shrink-0" />
              <span className="truncate">Hapus {audioFileName}</span>
            </span>
            <X size={14} className="shrink-0" />
          </button>
        ) : null}
      </div>
    </div>
  );

  return (
    <section
      aria-label="Mode Karaoke dan Lirik Tersinkronisasi"
      className={
        viewState === 'stage'
          ? `relative flex h-dvh w-full flex-col overflow-hidden transition-colors duration-300 ${
              isLightStage ? 'text-[#071B2B]' : 'text-[#F8FAFC]'
            }`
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
                  placeholder="Cari judul lagu, penyanyi, atau tempel tautan YouTube, Spotify, Apple Music..."
                  aria-label="Cari lagu, atau tempel link YouTube, Spotify, Apple Music"
                  className="w-full bg-transparent text-[13.5px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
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
                    className="cursor-pointer rounded-full p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] focus:outline-none"
                  >
                    <X size={14} strokeWidth={1.75} />
                  </motion.button>
                ) : null}
              </div>
            </form>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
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
                  className="ocean-pill-btn ocean-active-pill inline-flex h-9 cursor-pointer items-center gap-1.5 px-4 text-xs font-semibold"
                >
                  <span>Cari</span>
                  <ArrowRight size={13} strokeWidth={1.75} />
                </motion.button>
              ) : hasLoadedSong ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: PRESS_SCALE }}
                  onClick={() => setViewState('stage')}
                  className="ocean-pill-btn ocean-active-pill inline-flex h-9 cursor-pointer items-center gap-1.5 px-3.5 text-xs font-semibold"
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
                  className="ocean-pill-btn inline-flex h-9 cursor-pointer items-center gap-1.5 border border-[var(--border)] bg-[var(--surface-low)] px-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50"
                >
                  <FileText size={13} strokeWidth={1.75} className="text-[#0E6370] dark:text-[#38BDF8]" />
                  <span>Tempel Lirik Sendiri</span>
                </motion.button>

              <label className="relative inline-flex shrink-0 items-center">
                <span className="sr-only">Pilih contoh lagu demo</span>
                <select
                  aria-label="Pilih contoh lagu demo"
                  value={DEMO_LRC_TRACKS.find((d) => d.title === trackMeta.title)?.id ?? ''}
                  onChange={(e) => {
                    const demo = DEMO_LRC_TRACKS.find((d) => d.id === e.target.value);
                    if (demo) handleLoadDemo(demo);
                  }}
                  className="h-9 cursor-pointer appearance-none rounded-full border border-[var(--border)] bg-[var(--surface-low)] pr-8 pl-3.5 text-xs font-semibold leading-normal text-[var(--ink)] hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50 focus:outline-none"
                >
                  <option value="" disabled>
                    Contoh cepat...
                  </option>
                  {DEMO_LRC_TRACKS.map((demo) => (
                    <option key={demo.id} value={demo.id}>
                      {demo.shortLabel}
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
                Cari lagu populer atau tempel tautan musik untuk panduan baca yang otomatis mengikuti irama.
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
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#1DB954] uppercase">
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
                  className="ocean-pill-btn ocean-active-pill inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 px-4 text-xs font-semibold"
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
                    className={`ocean-pill-btn relative h-8 cursor-pointer px-4 text-xs font-semibold ${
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
                      className={`ocean-pill-btn relative h-8 cursor-pointer px-4 text-xs font-semibold ${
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
                            className={`ocean-pill-btn relative shrink-0 cursor-pointer px-3.5 py-1.5 text-xs font-semibold transition-colors ${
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
                              <span className="absolute top-3 left-3 rounded-full border border-white/10 bg-[#090A0F]/75 px-2.5 py-0.5 text-[11px] font-semibold text-[#F59E0B] backdrop-blur-md">
                                {item.card.category}
                              </span>
                            ) : (
                              <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full border border-[#1DB954]/30 bg-[#090A0F]/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#1DB954] backdrop-blur-md">
                                <SpotifyIcon className="h-3 w-3" />
                                <span>Top Spotify Kamu</span>
                              </span>
                            )}
                            <span className="absolute right-3 bottom-3 rounded-full bg-[#090A0F]/80 px-2.5 py-0.5 text-[11px] tabular-nums text-[#F8FAFC] backdrop-blur-md">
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
                        Perlu membaca naskah pidato atau MC?
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        Gunakan Mode Teleprompter berfokus tinggi dengan kecepatan gulir otomatis.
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
                  Pilih video musik di kiri untuk membuka panggung karaoke dan lirik otomatis.
                </p>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: PRESS_SCALE }}
                onClick={() => setViewState('stage')}
                className="ocean-pill-btn cursor-pointer border border-[var(--border-strong)] bg-[var(--surface-low)] px-4 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[#0E6370]/50 dark:hover:border-[#38BDF8]/50"
              >
                Kembali ke Panggung
              </motion.button>
            </div>

            <LayoutGroup id="yt-result-filters">
              <div className="flex flex-wrap items-center gap-2 py-3.5">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'official', label: 'Official / Studio Audio' },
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
                        if (searchQuery.trim().length >= 2) {
                          runYouTubeSearch(searchQuery, opt.id);
                        }
                      }}
                      className={`ocean-pill-btn relative h-8 cursor-pointer px-3.5 text-xs font-semibold transition-colors ${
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

            {ytSearching ? (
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
                    className="ocean-pill-btn ocean-active-pill h-9 cursor-pointer px-4 text-xs font-semibold"
                  >
                    Coba Lagi
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    onClick={handleManualLyricsOnlySearch}
                    className="ocean-pill-btn h-9 cursor-pointer border border-[var(--border-strong)] bg-[var(--surface-low)] px-4 text-xs font-semibold text-[var(--ink)]"
                  >
                    Cari hanya lirik
                  </motion.button>
                </div>
              </div>
            ) : ytResults.length === 0 ? (
              <div className="ocean-glass mt-2 space-y-2 rounded-3xl p-7 text-center">
                <p className="text-sm font-semibold text-[var(--ink)]">
                  Belum ada video musik yang cocok untuk &ldquo;{searchQuery.trim()}&rdquo;.
                </p>
                <p className="text-xs text-[var(--ink-muted)]">
                  Coba ubah filter di atas atau cari lirik langsung tanpa video di bawah.
                </p>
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
                              candidates: ytResults,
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
                              {item.isOfficial ? (
                                <span className="rounded-full bg-[#FF5733]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#E04322] dark:bg-[#FF5733]/20 dark:text-[#FF785A]">
                                  Official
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
                      <span className="absolute right-2.5 bottom-2.5 rounded-full bg-[#090A0F]/85 px-2.5 py-0.5 text-[11px] tabular-nums text-[#F8FAFC]">
                        {previewResult.durationText}
                      </span>
                    </div>

                    <div className="mt-4 space-y-1.5">
                      <span className="inline-block rounded-full bg-[#F59E0B]/20 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#F59E0B]">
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
                          candidates: ytResults,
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
                        className="ocean-pill-btn ocean-active-pill h-8 cursor-pointer px-3.5 text-[11px] font-semibold"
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
                                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ${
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
          /* Stage 3: Full-Viewport 100dvh Full-Bleed Ambient Backdrop + Soundwave + Point Cloud + Masked Lyrics */
          <motion.div
            key="karaoke-stage-fullscreen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: VIEW_ENTER }}
            exit={{ opacity: 0, transition: VIEW_EXIT }}
            className={`relative flex h-dvh w-full flex-col overflow-hidden pb-[calc(58px+env(safe-area-inset-bottom,0px))] md:pb-[76px] transition-colors duration-300 ${
              isLightStage ? 'bg-[#FFFDF9] text-[#071B2B]' : 'bg-[#090A0F] text-[#F8FAFC]'
            }`}
          >
            {/* Full-Bleed Fixed 100dvh Ambient Backdrop (never falls back to empty wall) */}
            {stageBackground !== 'plain' ? (
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 h-dvh w-screen z-0 overflow-hidden"
              >
                {/* Ambient aurora wave base (also vivid on demo tracks without artworkUrl) */}
                <div
                  className={`fixed inset-0 h-dvh w-screen motion-safe:animate-pulse ${
                    isLightStage
                      ? 'bg-[radial-gradient(circle_at_28%_22%,rgba(20,184,166,0.22),transparent_55%),radial-gradient(circle_at_75%_68%,rgba(245,158,11,0.14),transparent_52%),radial-gradient(circle_at_50%_50%,rgba(56,189,248,0.12),transparent_65%)]'
                      : 'bg-[radial-gradient(circle_at_28%_22%,rgba(20,184,166,0.26),transparent_55%),radial-gradient(circle_at_74%_68%,rgba(56,189,248,0.18),transparent_52%),radial-gradient(circle_at_50%_50%,rgba(99,102,241,0.14),transparent_68%)]'
                  }`}
                />

                {stageBackdropArt ? (
                  <ArtworkImage
                    src={stageBackdropArt}
                    ytVideoId={ytVideoId}
                    alt=""
                    className={`h-full w-full object-cover transition-[transform,opacity,filter] duration-700 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none ${
                      isLightStage
                        ? stageBackground === 'video_blur'
                          ? 'scale-125 blur-[72px] saturate-[1.4] brightness-[0.95] opacity-25'
                          : 'scale-110 blur-[56px] saturate-[1.3] brightness-[0.95] opacity-20'
                        : stageBackground === 'video_blur'
                          ? 'scale-125 blur-[72px] saturate-[1.8] brightness-[0.45] opacity-80'
                          : 'scale-110 blur-[56px] saturate-150 brightness-[0.42] opacity-65'
                    }`}
                  />
                ) : null}

                {/* Radial depth vignette for effortless lyric legibility */}
                <div
                  className={
                    isLightStage
                      ? 'fixed inset-0 bg-[radial-gradient(circle_at_center,rgba(255,253,249,0.50)_0%,rgba(255,253,249,0.88)_100%)]'
                      : 'fixed inset-0 bg-[radial-gradient(circle_at_center,rgba(9,10,15,0.24)_0%,rgba(9,10,15,0.80)_100%)]'
                  }
                />
              </div>
            ) : null}

            {/* Animated Soundwave Layer + live Antigravity field behind lyrics (memoized: playback ticks never re-render it) */}
            <SoundwaveRibbon isPlaying={isPlaying} theme={theme} />
            <InteractiveParticleField
              theme={theme}
              className="!absolute inset-0 z-[2]"
            />

            {/* Floating Stage Header (aligned to max-w-7xl) */}
            <header className="relative z-[45] shrink-0 px-3 pt-3 sm:px-6 sm:pt-4">
              <div
                className={`mx-auto flex max-w-7xl flex-nowrap items-center justify-between gap-2 rounded-full px-3.5 py-2 sm:px-5 md:flex-wrap ${
                  isLightStage ? 'ocean-glass text-[#071B2B]' : 'ocean-glass-dark text-[#F8FAFC]'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5 md:flex-none">
                  <motion.button
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    onClick={() => setViewState('home')}
                    title="Kembali ke Beranda Karaoke"
                    className={`ocean-pill-btn inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 border px-3 text-xs font-semibold ${
                      isLightStage
                        ? 'border-[#0E6370]/25 bg-[#0E6370]/10 text-[#0E6370] hover:bg-[#0E6370]/20'
                        : 'border-white/[0.08] bg-white/[0.04] text-[#F8FAFC] hover:bg-white/[0.10]'
                    }`}
                  >
                    <ArrowLeft size={13} strokeWidth={1.75} className="md:hidden" />
                    <Home size={13} strokeWidth={1.75} className="hidden md:block" />
                    <span>Beranda</span>
                  </motion.button>

                  <img
                    src="/logo.jpeg"
                    alt="DugonginAja"
                    className="brand-logo hidden h-8 w-8 shrink-0 rounded-xl sm:block"
                  />

                  <div className="min-w-0 flex-1 text-center md:flex-none md:text-left">
                    <p
                      className={`truncate font-display text-sm font-bold ${
                        isLightStage ? 'text-[#071B2B]' : 'text-[#F8FAFC]'
                      }`}
                    >
                      {trackMeta.title}
                    </p>
                    <p
                      className={`truncate text-[11px] ${
                        isLightStage ? 'text-[#071B2B]/65' : 'text-[#94A3B8]'
                      }`}
                    >
                      {trackMeta.artist} · {processedLines.length} baris
                      {lyricSourceBadgeText ? ` · ${trackMeta.sourceLabel ?? lyricSourceBadgeText}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                  {ytStatus || resolvingLink ? (
                    <span
                      className={`hidden max-w-[170px] truncate rounded-full px-2.5 py-1 text-[11px] font-medium md:inline-block ${
                        isLightStage
                          ? 'bg-[#0E6370]/12 text-[#0E6370]'
                          : 'bg-[#38BDF8]/15 text-[#38BDF8]'
                      }`}
                    >
                      {ytStatus || 'Menyiapkan lagu...'}
                    </span>
                  ) : null}

                  {/* Versi Dropdown with TriggerPopover (Rules 2, 10, 11, 12, 15) */}
                  {versionMatches.length > 1 ? (
                    <div ref={versionMenuRef} className="relative hidden md:block">
                      <motion.button
                        ref={versionTriggerRef}
                        type="button"
                        whileTap={{ scale: PRESS_SCALE }}
                        onClick={() => setVersionMenuOpen((v) => !v)}
                        aria-expanded={versionMenuOpen}
                        aria-haspopup="listbox"
                        className={`ocean-pill-btn inline-flex h-8 max-w-[170px] cursor-pointer items-center gap-1.5 border px-3 text-xs font-semibold ${
                          isLightStage
                            ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B] hover:border-[#0E6370]/45'
                            : 'border-white/[0.12] bg-[#0B0D13]/85 text-[#F8FAFC] hover:border-white/25'
                        }`}
                      >
                        <span className="truncate">
                          Versi ({versionMatches.length})
                        </span>
                        <ChevronDown size={12} strokeWidth={1.75} className="shrink-0" />
                      </motion.button>

                      <TriggerPopover
                        open={versionMenuOpen}
                        triggerRef={versionTriggerRef}
                        fallbackOrigin="top right"
                        role="listbox"
                        ariaLabel="Pilih versi lirik"
                        className={`absolute top-full right-0 z-50 mt-2 max-h-72 w-72 max-w-[calc(100vw-24px)] overflow-y-auto rounded-2xl border p-1.5 shadow-2xl backdrop-blur-2xl ${
                          isLightStage
                            ? 'border-[#167D8D]/25 bg-[#FFFDF9]/96 text-[#071B2B]'
                            : 'border-white/[0.08] bg-[#0B0D13]/95 text-[#F8FAFC]'
                        }`}
                      >
                        {renderVersionOptions()}
                      </TriggerPopover>
                    </div>
                  ) : null}

                  <div ref={downloadMenuRef} className="relative hidden md:block">
                    <motion.button
                      ref={downloadTriggerRef}
                      type="button"
                      whileTap={{ scale: PRESS_SCALE }}
                      onClick={() => setDownloadMenuOpen((v) => !v)}
                      disabled={displayLines.length === 0}
                      aria-expanded={downloadMenuOpen}
                      className={`ocean-pill-btn inline-flex h-8 cursor-pointer items-center gap-1.5 border px-3 text-xs font-semibold disabled:opacity-40 ${
                        isLightStage
                          ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B] hover:border-[#0E6370]/45'
                          : 'border-white/[0.12] bg-[#0B0D13]/85 text-[#F8FAFC] hover:border-white/25'
                      }`}
                    >
                      <Download
                        size={13}
                        strokeWidth={1.75}
                        className={isLightStage ? 'text-[#0E6370]' : 'text-[#94A3B8]'}
                      />
                      <span className="hidden sm:inline">Unduh</span>
                      <ChevronDown size={12} strokeWidth={1.75} />
                    </motion.button>

                    <TriggerPopover
                      open={downloadMenuOpen}
                      triggerRef={downloadTriggerRef}
                      fallbackOrigin="top right"
                      role="menu"
                      ariaLabel="Opsi unduh subtitel"
                      className={`absolute top-full right-0 z-50 mt-2 w-52 max-w-[calc(100vw-24px)] rounded-2xl border py-1.5 shadow-2xl backdrop-blur-2xl ${
                        isLightStage
                          ? 'border-[#167D8D]/25 bg-[#FFFDF9]/96 text-[#071B2B]'
                          : 'border-white/[0.08] bg-[#0B0D13]/95 text-[#F8FAFC]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleDownloadSubtitle('srt', 'dugong')}
                        className={`w-full cursor-pointer px-3.5 py-2 text-left text-xs ${
                          isLightStage ? 'hover:bg-[#0E6370]/10' : 'hover:bg-white/[0.08]'
                        }`}
                      >
                        Subtitel .SRT (Dugong)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadSubtitle('srt', 'bilingual')}
                        className={`w-full cursor-pointer px-3.5 py-2 text-left text-xs ${
                          isLightStage ? 'hover:bg-[#0E6370]/10' : 'hover:bg-white/[0.08]'
                        }`}
                      >
                        Subtitel .SRT (Bilingual)
                      </button>
                      <div
                        className={`my-1 border-t ${
                          isLightStage ? 'border-[#071B2B]/10' : 'border-white/[0.08]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => handleDownloadSubtitle('lrc', 'dugong')}
                        className={`w-full cursor-pointer px-3.5 py-2 text-left text-xs ${
                          isLightStage ? 'hover:bg-[#0E6370]/10' : 'hover:bg-white/[0.08]'
                        }`}
                      >
                        Lirik .LRC (Dugong)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadSubtitle('lrc', 'bilingual')}
                        className={`w-full cursor-pointer px-3.5 py-2 text-left text-xs ${
                          isLightStage ? 'hover:bg-[#0E6370]/10' : 'hover:bg-white/[0.08]'
                        }`}
                      >
                        Lirik .LRC (Bilingual)
                      </button>
                    </TriggerPopover>
                  </div>

                  {/* Quick Font Size Controls (A- / A+) */}
                  <div
                    className={`hidden items-center rounded-full border p-0.5 md:inline-flex ${
                      isLightStage
                        ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B]'
                        : 'border-white/[0.12] bg-[#0B0D13]/85 text-[#F8FAFC]'
                    }`}
                  >
                    <motion.button
                      type="button"
                      whileTap={{ scale: PRESS_SCALE }}
                      onClick={() => adjustLyricFontScale(-0.1)}
                      aria-label="Perkecil ukuran teks"
                      title="Perkecil ukuran teks"
                      className={`h-7 cursor-pointer rounded-full px-2 text-[11px] font-bold transition-colors ${
                        isLightStage ? 'hover:bg-[#0E6370]/12' : 'hover:bg-white/[0.08]'
                      }`}
                    >
                      A-
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: PRESS_SCALE }}
                      onClick={() => adjustLyricFontScale(0.1)}
                      aria-label="Perbesar ukuran teks"
                      title="Perbesar ukuran teks"
                      className={`h-7 cursor-pointer rounded-full px-2 text-[11px] font-bold transition-colors ${
                        isLightStage ? 'hover:bg-[#0E6370]/12' : 'hover:bg-white/[0.08]'
                      }`}
                    >
                      A+
                    </motion.button>
                  </div>

                  {/* Light / Dark Toggle with 160ms blur crossfade */}
                  <motion.button
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    onClick={onToggleTheme}
                    aria-label={isLightStage ? 'Ubah ke mode gelap' : 'Ubah ke mode terang'}
                    title={isLightStage ? 'Mode Gelap' : 'Mode Terang'}
                    className={`hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors md:flex ${
                      isLightStage
                        ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B] hover:border-[#0E6370]/45'
                        : 'border-white/[0.12] bg-[#0B0D13]/85 text-[#F8FAFC] hover:border-white/25'
                    }`}
                  >
                    <BlurSwapIcon iconKey={theme}>
                      {isLightStage ? <Moon size={14} /> : <Sun size={14} />}
                    </BlurSwapIcon>
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    onClick={() => setPasteOpen(true)}
                    data-testid="karaoke-stage-paste-btn"
                    title="Tempel lirik sendiri (LRC atau teks polos)"
                    aria-label="Tempel Lirik Sendiri"
                    className={`ocean-pill-btn hidden h-8 cursor-pointer items-center gap-1.5 border px-2.5 text-xs font-semibold transition-colors md:inline-flex ${
                      isLightStage
                        ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B] hover:border-[#0E6370]/45'
                        : 'border-white/[0.12] bg-[#0B0D13]/85 text-[#F8FAFC] hover:border-white/25'
                    }`}
                  >
                    <FileText size={13} strokeWidth={1.75} className={isLightStage ? 'text-[#0E6370]' : 'text-[#38BDF8]'} />
                    <span className="hidden lg:inline">Tempel Lirik Sendiri</span>
                  </motion.button>

                  {/* Stage Settings Trigger + Desktop Top-Right Popover (never collides with bottom-right PiP) */}
                  <div ref={settingsMenuRef} className="relative">
                    <motion.button
                      ref={settingsTriggerRef}
                      type="button"
                      whileTap={{ scale: PRESS_SCALE }}
                      onClick={() => setSettingsOpen((v) => !v)}
                      aria-expanded={settingsOpen}
                      aria-haspopup="dialog"
                      aria-label="Pengaturan Panggung"
                      title="Pengaturan Panggung"
                      className={`ocean-pill-btn inline-flex h-8 cursor-pointer items-center gap-1.5 border px-2.5 text-xs font-semibold transition-colors sm:px-3 ${
                        settingsOpen
                          ? 'ocean-active-pill border-transparent'
                          : isLightStage
                            ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B] hover:border-[#0E6370]/45'
                            : 'border-white/[0.12] bg-[#0B0D13]/85 text-[#F8FAFC] hover:border-white/25'
                      }`}
                    >
                      <Settings size={15} strokeWidth={1.75} className="md:hidden" />
                      <SlidersHorizontal size={13} strokeWidth={1.75} className="hidden md:block" />
                      <span className="hidden md:inline">Pengaturan</span>
                      {offsetSec !== 0 ? (
                        <span
                          className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                            isLightStage
                              ? 'bg-[#0E6370]/15 text-[#0E6370]'
                              : 'bg-[#F59E0B]/20 text-[#F59E0B]'
                          }`}
                        >
                          {formatOffset(offsetSec)}
                        </span>
                      ) : null}
                    </motion.button>

                    <div className="hidden md:block">
                      <TriggerPopover
                        open={settingsOpen}
                        triggerRef={settingsTriggerRef}
                        fallbackOrigin="top right"
                        ariaLabel="Pengaturan Karaoke"
                        className={`absolute top-full right-0 z-50 mt-2 max-h-[75dvh] w-[325px] max-w-[calc(100vw-24px)] overflow-y-auto rounded-3xl border p-4 shadow-2xl backdrop-blur-2xl ${
                          isLightStage
                            ? 'border-[#167D8D]/25 bg-[#FFFDF9]/96 text-[#071B2B]'
                            : 'border-white/15 bg-[#0B0D13]/95 text-[#F8FAFC]'
                        }`}
                      >
                        <RubberBandContainer axis="y">
                          {renderStageSettingsBody()}
                        </RubberBandContainer>
                      </TriggerPopover>
                    </div>
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    onClick={() => setViewState(ytResults.length > 0 ? 'results' : 'home')}
                    title="Cari lagu lain"
                    aria-label="Cari lagu lain"
                    className={`ocean-pill-btn hidden h-8 cursor-pointer items-center gap-1.5 border px-2.5 text-xs font-semibold sm:px-3 md:inline-flex ${
                      isLightStage
                        ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#0E6370] hover:border-[#0E6370]/45'
                        : 'border-white/[0.12] bg-[#0B0D13]/85 text-[#F8FAFC] hover:border-white/25'
                    }`}
                  >
                    <Search size={13} strokeWidth={1.75} />
                    <span className="hidden sm:inline">Cari</span>
                  </motion.button>
                </div>
              </div>

              {/* Adaptive Sync Bar: Mode Switch, Soramimi Controls, Source Badges, Tempo Scaling, Quick +/-0.5s */}
              {displayLines.length > 0 ? (
                <div className="mx-auto mt-2 flex max-w-4xl flex-wrap items-center justify-center gap-1.5 text-center">
                  <div
                    role="group"
                    aria-label="Mode teks lirik karaoke"
                    className={`inline-flex h-7 items-center rounded-full border p-0.5 backdrop-blur-md ${
                      isLightStage
                        ? 'border-[var(--border)] bg-white/80'
                        : 'border-white/12 bg-[#0B0D13]/80'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid="karaoke-mode-reading"
                      aria-pressed={!isSoramimi}
                      onClick={() => setDisplayMode('reading')}
                      className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold transition-colors ${
                        !isSoramimi
                          ? 'ocean-active-pill'
                          : isLightStage
                            ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                            : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      Cara Baca
                    </button>
                    <button
                      type="button"
                      data-testid="karaoke-mode-soramimi"
                      aria-pressed={isSoramimi}
                      onClick={() => setDisplayMode('soramimi')}
                      className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold transition-colors ${
                        isSoramimi
                          ? 'ocean-active-pill'
                          : isLightStage
                            ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                            : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      Plesetan
                    </button>
                  </div>

                  {isSoramimi ? (
                    <>
                      <label className="relative inline-flex h-7 shrink-0 items-center">
                        <span className="sr-only">Bahasa target plesetan karaoke</span>
                        <select
                          aria-label="Bahasa target plesetan karaoke"
                          data-testid="karaoke-soramimi-target-select"
                          value={soramimiTargetLang}
                          onChange={(e) => {
                            if (isValidSoramimiLang(e.target.value)) {
                              setSoramimiTargetLang(e.target.value);
                            }
                          }}
                          className={`h-7 cursor-pointer appearance-none rounded-full border py-0.5 pr-6 pl-2.5 text-[10.5px] font-semibold backdrop-blur-md focus:outline-none ${
                            isLightStage
                              ? 'border-[#0E6370]/30 bg-white/85 text-[#0E6370]'
                              : 'border-[#38BDF8]/35 bg-[#0B0D13]/85 text-[#38BDF8]'
                          }`}
                        >
                          {SORAMIMI_TARGET_CHOICES.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.flag} {opt.label}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          size={11}
                          strokeWidth={2}
                          className={`pointer-events-none absolute right-2 ${
                            isLightStage ? 'text-[#0E6370]' : 'text-[#38BDF8]'
                          }`}
                        />
                      </label>
                      {soramimi.status === 'loading' ? (
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium ${
                            isLightStage
                              ? 'border-[var(--border)] bg-white/75 text-[#071B2B]/70'
                              : 'border-white/12 bg-white/[0.06] text-[#CBD5E1]'
                          }`}
                        >
                          Menyiapkan plesetan {soramimiOpt.shortLabel}...
                        </span>
                      ) : soramimi.status === 'error' ? (
                        <span
                          data-testid="karaoke-soramimi-error"
                          className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium ${
                            isLightStage
                              ? 'border-amber-500/45 bg-amber-500/12 text-amber-800'
                              : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                          }`}
                        >
                          Plesetan gagal dimuat
                        </span>
                      ) : soramimi.maxVariants > 1 ? (
                        <motion.button
                          type="button"
                          data-testid="karaoke-soramimi-cycle-btn"
                          whileTap={{ scale: PRESS_SCALE }}
                          onClick={soramimi.cycleVariant}
                          className={`ocean-pill-btn inline-flex h-7 cursor-pointer items-center gap-1 border px-2.5 text-[10.5px] font-semibold backdrop-blur-md transition-[transform,color,background-color,border-color] duration-150 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none ${
                            isLightStage
                              ? 'border-[#0E6370]/35 bg-white/85 text-[#0E6370] hover:border-[#0E6370]/55'
                              : 'border-[#38BDF8]/40 bg-[#0B0D13]/85 text-[#38BDF8] hover:border-[#38BDF8]/60'
                          }`}
                        >
                          <RefreshCw size={10} strokeWidth={2} />
                          <span>
                            Variasi Lain ({(soramimi.variantIndex % soramimi.maxVariants) + 1}/{soramimi.maxVariants})
                          </span>
                        </motion.button>
                      ) : null}
                    </>
                  ) : null}

                  {lyricSourceBadgeText ? (
                    <span
                      data-testid="lyric-source-badge"
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        trackMeta.source === 'youtube-asr'
                          ? isLightStage
                            ? 'border-amber-500/45 bg-amber-500/12 text-amber-800'
                            : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                          : isLightStage
                            ? 'border-[#0E6370]/30 bg-[#0E6370]/10 text-[#0E6370]'
                            : 'border-[#38BDF8]/35 bg-[#38BDF8]/15 text-[#38BDF8]'
                      }`}
                    >
                      {lyricSourceBadgeText}
                    </span>
                  ) : null}

                  {!trackMeta.isSynced ? (
                    <span
                      data-testid="unsynced-lyric-badge"
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                        isLightStage
                          ? 'border-[var(--border)] bg-white/75 text-[#071B2B]/75'
                          : 'border-white/12 bg-white/[0.06] text-[#CBD5E1]'
                      }`}
                    >
                      Teks polos · gulir bebas
                    </span>
                  ) : null}

                  {showTranslation && lyricTranslationStatus === 'fallback' ? (
                    <span
                      data-testid="karaoke-translation-fallback"
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                        isLightStage
                          ? 'border-[var(--border)] bg-white/75 text-[#071B2B]/70'
                          : 'border-white/10 bg-white/[0.05] text-[#94A3B8]'
                      }`}
                    >
                      Arti sementara tidak tersedia
                    </span>
                  ) : null}

                  {adaptiveSyncInfo.hasDurationMismatch ? (
                    <motion.button
                      type="button"
                      data-testid="adaptive-tempo-badge"
                      whileTap={{ scale: PRESS_SCALE }}
                      aria-pressed={autoTempoScale}
                      onClick={() => setAutoTempoScale((v) => !v)}
                      title={`Selisih durasi audio vs lirik ${
                        adaptiveSyncInfo.durationDiffSec > 0 ? '+' : ''
                      }${adaptiveSyncInfo.durationDiffSec}s (rasio ${
                        adaptiveSyncInfo.recommendedScale
                      }x)`}
                      className={`ocean-pill-btn inline-flex h-7 cursor-pointer items-center gap-1.5 border px-2.5 text-[11px] font-semibold transition-colors ${
                        autoTempoScale
                          ? 'ocean-active-pill border-transparent'
                          : isLightStage
                            ? 'border-amber-500/40 bg-amber-500/12 text-amber-800 hover:bg-amber-500/20'
                            : 'border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                      }`}
                    >
                      <span>Sesuaikan Tempo Otomatis</span>
                      <span className="text-[10px] tabular-nums opacity-85">
                        {adaptiveSyncInfo.recommendedScale}x
                      </span>
                    </motion.button>
                  ) : null}

                  {trackMeta.isSynced && (syncSource === 'youtube' || syncSource === 'audio' || offsetSec !== 0) ? (
                    <div
                      className={`inline-flex h-7 items-center gap-0.5 rounded-full border px-1 backdrop-blur-md ${
                        isLightStage
                          ? 'border-[var(--border)] bg-white/75 text-[#071B2B]'
                          : 'border-white/10 bg-[#0B0D13]/75 text-[#F8FAFC]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => shiftOffsetSec(-0.5)}
                        aria-label="Geser lirik -0.5 detik"
                        className="cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        -0.5s
                      </button>
                      <button
                        type="button"
                        onClick={() => setOffsetSec(0)}
                        title="Reset offset sinkronisasi ke +0.0s"
                        className="cursor-pointer rounded-full px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums text-[#0E6370] dark:text-[#38BDF8]"
                      >
                        {formatOffset(offsetSec)}
                      </button>
                      <button
                        type="button"
                        onClick={() => shiftOffsetSec(0.5)}
                        aria-label="Geser lirik +0.5 detik"
                        className="cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        +0.5s
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {ytError || lyricsSelectError || lyricsRetry || ytFallbackNotice || batchProgress ? (
                <div className="mx-auto mt-2 flex max-w-2xl flex-wrap items-center justify-center gap-2 text-center">
                  {ytFallbackNotice && !ytError ? (
                    <span
                      role="status"
                      className={`rounded-full px-3 py-0.5 text-[11px] font-medium ${
                        isLightStage
                          ? 'bg-[#0E6370]/15 text-[#0E6370]'
                          : 'bg-[#38BDF8]/15 text-[#38BDF8]'
                      }`}
                    >
                      {ytFallbackNotice}
                    </span>
                  ) : null}
                  {ytError || lyricsSelectError ? (
                    <span
                      className={`rounded-full px-3 py-0.5 text-[11px] font-medium ${
                        isLightStage
                          ? 'bg-amber-500/15 text-amber-800'
                          : 'bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      {ytError || lyricsSelectError}
                    </span>
                  ) : null}
                  {lyricsRetry ? (
                    <>
                      {!ytError && !lyricsSelectError ? (
                        <span
                          role="status"
                          className={`rounded-full px-3 py-0.5 text-[11px] font-medium ${
                            isLightStage
                              ? 'bg-amber-500/15 text-amber-800'
                              : 'bg-amber-500/15 text-amber-200'
                          }`}
                        >
                          {lyricsRetry.message}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={handleRetryLyrics}
                        className="ocean-pill-btn cursor-pointer border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1 text-[11px] font-semibold text-[var(--ink)]"
                      >
                        Coba Lagi
                      </button>
                    </>
                  ) : null}
                  {ytSourceFailed && ytError ? (
                    <>
                      <button
                        type="button"
                        onClick={handleTryOtherYtSource}
                        className="ocean-pill-btn cursor-pointer border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1 text-[11px] font-semibold text-[var(--ink)]"
                      >
                        Coba Sumber Lain
                      </button>
                      <button
                        type="button"
                        onClick={handleManualSourceSearch}
                        className="ocean-pill-btn cursor-pointer border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1 text-[11px] font-semibold text-[var(--ink)]"
                      >
                        Cari Manual
                      </button>
                    </>
                  ) : null}
                  {batchProgress ? (
                    <span
                      className={`rounded-full px-3 py-0.5 text-[11px] font-medium ${
                        isLightStage
                          ? 'bg-[#0E6370]/15 text-[#0E6370]'
                          : 'bg-[#38BDF8]/15 text-[#38BDF8]'
                      }`}
                    >
                      Menyiapkan baris {batchProgress.done}/{batchProgress.total}...
                    </span>
                  ) : null}
                </div>
              ) : null}
            </header>

            {/* Rule 19: Rubber-band scrollable Lyric Stage with Top/Bottom mask fade & Touch Pinch Zoom */}
            <div
              onTouchStart={handleLyricTouchStart}
              onTouchMove={handleLyricTouchMove}
              onTouchEnd={handleLyricTouchEnd}
              className="relative z-10 flex min-h-0 flex-1"
            >
              <RubberBandContainer
                axis="y"
                scrollerRef={lyricScrollerRef}
                testId="karaoke-lyric-scroller"
                className="mx-auto min-h-0 w-full max-w-4xl flex-1 overflow-x-hidden overflow-y-auto px-5 py-[16dvh] sm:px-10 sm:py-[18dvh]"
                style={{
                  maskImage:
                    'linear-gradient(to bottom, transparent 0%, black 6%, black 94%, transparent 100%)',
                  WebkitMaskImage:
                    'linear-gradient(to bottom, transparent 0%, black 6%, black 94%, transparent 100%)',
                }}
              >
                <div className="flex w-full flex-col items-center gap-y-2 text-center sm:gap-y-2">
                  {displayLines.length === 0 ? (
                    lyricsLoading || batchProgress ? (
                      <p
                        className={`py-16 text-sm ${
                          isLightStage ? 'text-[#071B2B]/65' : 'text-[#94A3B8]'
                        }`}
                      >
                        {batchProgress
                          ? `Menyiapkan ${batchProgress.done}/${batchProgress.total} baris...`
                          : 'Sedang mencari lirik...'}
                      </p>
                    ) : (
                      <div className="py-10">
                        <LyricsFallbackCard
                          title={trackMeta.title}
                          artist={trackMeta.artist}
                          isLight={isLightStage}
                          readingStyle={readingStyle}
                          protectEntities={protectEntities}
                          convertEnglishInMixed={convertEnglishInMixed}
                          targetScript={targetScript}
                          onPaste={() => setPasteOpen(true)}
                        />
                      </div>
                    )
                  ) : (
                    displayLines.map((line, idx) => {
                      const isActive = idx === activeLineIdx;
                      const dist = activeLineIdx >= 0 ? Math.abs(idx - activeLineIdx) : 0;
                      let wordOrdinal = -1;
                      const showCountdownHere =
                        interludeCountdown !== null && interludeCountdown.beforeIndex === idx;

                      const lineOpacityClass = !trackMeta.isSynced
                        ? 'opacity-90 hover:opacity-100'
                        : isActive
                          ? 'opacity-100'
                          : activeLineIdx === -1 && !isPlaying
                            ? 'opacity-78 hover:opacity-100'
                            : dist === 1
                              ? 'opacity-72 hover:opacity-95'
                              : dist === 2
                                ? 'opacity-54 hover:opacity-90'
                                : 'opacity-40 hover:opacity-85';

                      return (
                        <div key={`kl-wrap-${line.id}-${idx}`} className="w-full">
                          {showCountdownHere ? (
                            <div
                              data-testid="interlude-countdown"
                              className={`mx-auto mb-3 inline-flex items-center justify-center gap-2.5 rounded-full border px-3.5 py-1.5 text-xs select-none backdrop-blur-md ${
                                isLightStage
                                  ? 'border-[#0E6370]/25 bg-white/75 text-[#0E6370]'
                                  : 'border-white/[0.10] bg-[#0B0D13]/85 text-[#F8FAFC]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5" aria-hidden="true">
                                {[1, 2, 3].map((dot) => (
                                  <span
                                    key={dot}
                                    className={`h-2 w-2 rounded-full transition-[transform,opacity,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none ${
                                        dot <= interludeCountdown.filledDots
                                          ? isLightStage
                                            ? 'scale-110 bg-[#0E6370]'
                                            : 'scale-110 bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]'
                                          : isLightStage
                                            ? 'bg-[#0E6370]/25'
                                            : 'bg-white/20'
                                      }`}
                                    />
                                  ))}
                                </span>
                                <span className="text-[11px] font-semibold tabular-nums">
                                {idx === 0 ? 'Intro' : 'Musik'} · {interludeCountdown.remainingSec}d
                              </span>
                            </div>
                          ) : null}

                          <div
                            ref={(el) => {
                              lineRefs.current[idx] = el;
                            }}
                            data-lyric-line-idx={idx}
                            data-lyric-active={isActive ? 'true' : 'false'}
                            onClick={() => handleClickLine(line, idx)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleClickLine(line, idx);
                              }
                            }}
                            className={`group relative origin-center cursor-pointer rounded-3xl px-5 py-2.5 transition-[transform,opacity,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none focus-visible:outline-2 focus-visible:outline-[#38BDF8] focus-visible:outline-offset-2 sm:px-7 sm:py-2.5 ${lineOpacityClass} ${
                              isActive
                                ? isLightStage
                                  ? 'scale-[1.035] bg-white/78 shadow-[0_12px_36px_-12px_rgba(7,27,43,0.16)] ring-1 ring-[#0E6370]/25 backdrop-blur-md'
                                  : 'scale-[1.035] bg-white/[0.06] shadow-[0_14px_40px_-10px_rgba(0,0,0,0.72)] ring-1 ring-[#38BDF8]/40 backdrop-blur-xl'
                                : 'scale-100 bg-transparent'
                            }`}
                          >
                            {showOriginalAbove ? (
                              <p
                                style={{
                                  fontSize: `calc(clamp(0.78rem, 1.35vw, 0.94rem) * ${lyricFontScale})`,
                                  lineHeight: 1.4,
                                }}
                                className={`mb-0.5 font-medium tracking-tight transition-[color,opacity] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none ${
                                  isActive
                                    ? isLightStage
                                      ? 'text-[#0E6370]'
                                      : 'text-[#CBD5E1]'
                                    : isLightStage
                                      ? 'text-[#071B2B]/65'
                                      : 'text-[#94A3B8]/85'
                                }`}
                              >
                                {line.originalLine}
                              </p>
                            ) : null}

                            {/* Interactive word reading or soramimi line; locked font metrics prevent line-wrap reflow */}
                            {(() => {
                              const srLine = isSoramimi ? soramimi.lineResults[idx] : undefined;
                              const srCand =
                                srLine && srLine.candidates.length > 0
                                  ? srLine.candidates[soramimi.variantIndex % srLine.candidates.length]
                                  : null;
                              return (
                                <>
                                  <div className="relative mx-auto max-w-2xl">
                                    <p
                                      data-testid={isSoramimi ? 'karaoke-soramimi-line' : undefined}
                                      style={{
                                        fontSize: `calc(clamp(1.08rem, 2.5vw, 1.56rem) * ${lyricFontScale})`,
                                        lineHeight: 1.38,
                                      }}
                                      className={`font-display break-words font-semibold tracking-tight transition-[color,opacity] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none ${
                                        isActive
                                          ? isLightStage
                                            ? 'text-[#071B2B]'
                                            : 'text-[#F8FAFC]'
                                          : isLightStage
                                            ? 'text-[#071B2B]/85'
                                            : 'text-[#E2E8F0]/90'
                                      }`}
                                    >
                                      {isSoramimi
                                        ? srCand
                                          ? srCand.text
                                          : line.originalLine || '\u00A0'
                                        : line.tokens.map((tok, tIdx) => {
                                            if (tok.kind !== 'word') {
                                              return <span key={`k-nw-${idx}-${tIdx}`}>{tok.text}</span>;
                                            }
                                            wordOrdinal += 1;
                                            const nextTok = line.tokens[tIdx + 1];
                                            const needsVisualGap = nextTok?.kind === 'word';
                                            return (
                                              <span key={`k-w-${idx}-${tok.word.wordIndex}-${tIdx}`}>
                                                <KaraokeWordSpan
                                                  word={tok.word}
                                                  state={isActive ? (activeWordStates[wordOrdinal] ?? 'future') : 'idle'}
                                                  isLight={isLightStage}
                                                  onEdit={handleEditWord}
                                                />
                                                {needsVisualGap ? ' ' : null}
                                              </span>
                                            );
                                          })}
                                    </p>
                                  </div>

                                  {/* Fixed-metric non-Latin soramimi reading slot (zero reflow across idle/active/past & variations) */}
                                  {isSoramimi && soramimiIsNonLatin ? (
                                    <p
                                      data-testid="karaoke-soramimi-reading-line"
                                      style={{
                                        fontSize: `calc(clamp(0.76rem, 1.2vw, 0.9rem) * ${lyricFontScale})`,
                                        lineHeight: 1.4,
                                        minHeight: `calc(clamp(0.76rem, 1.2vw, 0.9rem) * ${lyricFontScale} * 1.4)`,
                                      }}
                                      className={`mx-auto mt-0.5 max-w-2xl truncate font-medium tracking-tight transition-[color,opacity] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none ${
                                        isActive
                                          ? isLightStage
                                            ? 'text-[#0E6370]'
                                            : 'text-[#38BDF8]'
                                          : isLightStage
                                            ? 'text-[#0E6370]/75'
                                            : 'text-[#38BDF8]/80'
                                      }`}
                                    >
                                      {srCand?.reading || '\u00A0'}
                                    </p>
                                  ) : null}
                                </>
                              );
                            })()}

                            {/* Fixed-metric translation slot: identical height/wrap across idle, active, and past (zero reflow) */}
                            {showTranslation ? (
                              <p
                                data-testid="karaoke-translation-line"
                                style={{
                                  fontSize: `calc(clamp(0.72rem, 1.15vw, 0.85rem) * ${lyricFontScale})`,
                                  lineHeight: 1.4,
                                  minHeight: `calc(clamp(0.72rem, 1.15vw, 0.85rem) * ${lyricFontScale} * 1.4)`,
                                }}
                                className={`mx-auto mt-1 max-w-2xl truncate font-normal tracking-tight transition-[color,opacity] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none ${
                                  isActive
                                    ? isLightStage
                                      ? 'text-[#0E6370]/85'
                                      : 'text-[#CBD5E1]/85'
                                    : isLightStage
                                      ? 'text-[#071B2B]/55'
                                      : 'text-[#94A3B8]/80'
                                }`}
                              >
                                {lyricTranslations[idx] ||
                                  (lyricTranslationStatus === 'loading' ? '…' : '\u00A0')}
                              </p>
                            ) : null}

                            <div className="mt-1 flex h-5 items-center justify-center gap-2 opacity-60 transition-opacity duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] group-hover:opacity-100 motion-reduce:transition-none">
                              {trackMeta.isSynced ? (
                                <span
                                  className={`text-[10.5px] tabular-nums ${
                                    isLightStage ? 'text-[#071B2B]/65' : 'text-[#94A3B8]'
                                  }`}
                                >
                                  {formatClock(line.timeSec)}
                                </span>
                              ) : null}
                              <motion.button
                                type="button"
                                whileTap={{ scale: PRESS_SCALE }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSpeakWord(line.originalLine);
                                }}
                                title="Dengar pelafalan baris ini"
                                aria-label="Dengar pelafalan baris ini"
                                className={`inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full focus:outline-none ${
                                  isLightStage
                                    ? 'text-[#071B2B]/65 hover:bg-[#0E6370]/15 hover:text-[#0E6370]'
                                    : 'text-[#94A3B8] hover:bg-white/[0.08] hover:text-[#F8FAFC]'
                                }`}
                              >
                                <Volume2 size={13} strokeWidth={1.75} />
                              </motion.button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </RubberBandContainer>

              {/* Smart Manual Scroll Override resume pill */}
              <AnimatePresence>
                {userScrollPaused && activeLineIdx >= 0 && displayLines.length > 0 ? (
                  <motion.button
                    key="resume-auto-scroll-pill"
                    type="button"
                    data-testid="resume-auto-scroll"
                    onClick={handleResumeAutoScroll}
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1, transition: POPOVER_ENTER }}
                    exit={{ opacity: 0, y: 8, scale: 0.95, transition: POPOVER_EXIT }}
                    whileTap={{ scale: PRESS_SCALE }}
                    className={`ocean-pill-btn absolute bottom-4 left-1/2 z-20 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1.5 whitespace-nowrap border px-4 py-2 text-xs font-semibold shadow-xl backdrop-blur-xl ${
                      isLightStage
                        ? 'border-[#0E6370]/30 bg-[#FFFDF9]/94 text-[#0E6370] hover:bg-white'
                        : 'border-[#38BDF8]/40 bg-[#0B0D13]/92 text-[#38BDF8] hover:bg-[#0B0D13]'
                    }`}
                  >
                    {activeOffscreenDir === 'above' ? (
                      <ArrowUp size={13} strokeWidth={2} />
                    ) : activeOffscreenDir === 'below' ? (
                      <ArrowDown size={13} strokeWidth={2} />
                    ) : (
                      <LocateFixed size={13} strokeWidth={2} />
                    )}
                    <span>Ikuti lirik aktif</span>
                  </motion.button>
                ) : null}
              </AnimatePresence>
            </div>

            {/* Mobile slide-up bottom sheets (< 768px): Pengaturan + Versi Lirik */}
            <MobileSheet
              open={settingsOpen}
              onClose={() => setSettingsOpen(false)}
              label="Pengaturan Panggung"
              isLight={isLightStage}
              sheetRef={mobileSettingsSheetRef}
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="font-display text-base font-bold">Pengaturan Panggung</span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className={`inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border ${
                    isLightStage
                      ? 'border-[var(--border-strong)] text-[#0E6370]'
                      : 'border-white/15 text-[#94A3B8] hover:text-white'
                  }`}
                  aria-label="Tutup pengaturan"
                >
                  <X size={15} />
                </button>
              </div>
              {renderMobileQuickActions()}
              {renderStageSettingsBody()}
            </MobileSheet>
            <MobileSheet
              open={versionSheetOpen}
              onClose={() => setVersionSheetOpen(false)}
              label="Pilih versi lirik"
              isLight={isLightStage}
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="font-display text-base font-bold">
                  Versi Lirik ({versionMatches.length})
                </span>
                <button
                  type="button"
                  onClick={() => setVersionSheetOpen(false)}
                  className={`inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border ${
                    isLightStage
                      ? 'border-[var(--border-strong)] text-[#0E6370]'
                      : 'border-white/15 text-[#94A3B8] hover:text-white'
                  }`}
                  aria-label="Tutup daftar versi"
                >
                  <X size={15} />
                </button>
              </div>
              <div role="listbox" aria-label="Pilih versi lirik" className="space-y-1">
                {renderVersionOptions()}
              </div>
            </MobileSheet>
          </motion.div>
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
              Tempel format LRC bertimestamp maupun lirik teks polos, langsung diproses mesin fonetik.
            </p>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => setPasteOpen(false)}
            className="shrink-0 cursor-pointer text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            Tutup
          </motion.button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rawLyricsText.trim() ? (
            <button
              type="button"
              onClick={() => setPasteText(rawLyricsText)}
              className="cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1 text-[11px] font-semibold text-[var(--ink)] transition-colors hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50"
            >
              Muat lirik saat ini
            </button>
          ) : null}
          {pasteText ? (
            <button
              type="button"
              onClick={() => setPasteText('')}
              className="cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1 text-[11px] font-semibold text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)]"
            >
              Kosongkan
            </button>
          ) : null}
        </div>

        <textarea
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          rows={7}
          placeholder="[00:12.35] Baris lirik pertama&#10;[00:16.80] Baris lirik kedua&#10;&#10;Atau tempel teks polos baris per baris..."
          className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-low)] p-3 text-xs text-[var(--ink)] focus:border-[#0E6370] dark:focus:border-[#38BDF8] focus:outline-none"
        />

        <div className="flex items-center justify-end gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => setPasteOpen(false)}
            className="ocean-pill-btn h-9 cursor-pointer border border-[var(--border)] px-4 text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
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
            className="ocean-pill-btn ocean-active-pill h-9 cursor-pointer px-5 text-xs font-semibold disabled:opacity-40"
          >
            Terapkan Lirik
          </motion.button>
        </div>
      </ArcModalDialog>

      <AnimatePresence>
        {editingWord ? (
          <WordOverridePopover
            key={`kwov-${editingWord.word.wordIndex}-${editingWord.word.sourceText}`}
            sourceText={editingWord.word.sourceText}
            currentReading={editingWord.word.readingText}
            isCustomOverride={Boolean(editingWord.word.isCustomOverride)}
            anchorRect={editingWord.rect}
            customDictCount={Object.keys(customDict).length}
            onSave={onSaveCustomWord}
            onResetWord={onResetCustomWord}
            onClearAllDict={onClearAllCustomDict}
            onExportDict={onExportCustomDict}
            onSpeakWord={onSpeakWord}
            onClose={() => setEditingWord(null)}
          />
        ) : null}
      </AnimatePresence>
    </section>
  );
}
