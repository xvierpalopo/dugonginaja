'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Disc3,
  Download,
  FileAudio,
  FileText,
  Heart,
  Home,
  Moon,
  Pause,
  Play,
  Radio,
  RotateCcw,
  RotateCw,
  Search,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Upload,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  detectSmartYouTubeId,
  fetchLyricsResilient,
  type PersistentKaraokePlayer,
} from '@/hooks/usePersistentKaraokePlayer';
import type { CustomDictMap } from '@/lib/custom-dict';
import {
  buildLrcSubtitle,
  buildSrtSubtitle,
  triggerTextDownload,
  type SubtitleFormat,
  type SubtitleLanguageMode,
} from '@/lib/export/subtitles';
import { buildFavoriteTrackKey } from '@/lib/favorites';
import { formatClock, formatOffset } from '@/lib/lyrics/lrc-parser';
import { detectMusicPlatformUrl } from '@/lib/lyrics/music-url';
import { DEMO_LRC_TRACKS } from '@/lib/lyrics/samples';
import {
  DETAILS_SETTLE_DELAY_SEC,
  EASE_IN,
  EASE_OUT,
  LIST_STAGGER_SEC,
  PRESS_SCALE,
  SUCCESS_PULSE_ANIMATE,
  VIEW_ENTER,
  VIEW_EXIT,
} from '@/lib/motion';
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
  YouTubeSearchResult,
} from '@/lib/types';
import { SpotifyLogoIcon } from './BrandIcons';
import { InteractiveParticleField } from './InteractiveParticleField';
import {
  ArcModalDialog,
  BlurSwapIcon,
  ElasticScrubber,
  LAYOUT_MORPH_TRANSITION,
  RubberBandContainer,
  TriggerPopover,
} from './MotionPrimitives';
import { SoundwaveRibbon } from './SoundwaveRibbon';
import SpotifyLibrarySection from './SpotifyLibrarySection';
import { WordOverridePopover } from './WordOverridePopover';

interface PopularSongCard {
  id: string;
  videoId: string;
  thumbnailVideoId: string;
  title: string;
  artist: string;
  category: 'K-Pop' | 'J-Pop' | 'T-Pop' | 'OPM' | 'Barat' | 'Latin';
  durationText: string;
  durationSec: number;
  previewLine: string;
  lang: SourceLanguageSelection;
}

const POPULAR_SONG_CARDS: PopularSongCard[] = [
  {
    id: 'h2h-rude',
    videoId: 'EwaBTY3bWf4',
    thumbnailVideoId: 'F7sGJVUrkjQ',
    title: 'RUDE!',
    artist: 'Hearts2Hearts',
    category: 'K-Pop',
    durationText: '03:20',
    durationSec: 200,
    previewLine: 'hul gyo bo ji ma i gon',
    lang: 'ko',
  },
  {
    id: 'rose-apt',
    videoId: '8Ebqe2Dbzls',
    thumbnailVideoId: 'ekr2nIex040',
    title: 'APT.',
    artist: 'Rosé & Bruno Mars',
    category: 'K-Pop',
    durationText: '02:50',
    durationSec: 170,
    previewLine: 'Apateu apateu, ye a ha',
    lang: 'ko',
  },
  {
    id: 'yoasobi-yoru',
    videoId: 'xtfXl7TZTac',
    thumbnailVideoId: 'x8VYWazR5mE',
    title: 'Yoru ni Kakeru',
    artist: 'YOASOBI',
    category: 'J-Pop',
    durationText: '04:22',
    durationSec: 262,
    previewLine: 'shi zu mu yo ni to ke te yu ku yo ni',
    lang: 'ja',
  },
  {
    id: 'nont-tohrim',
    videoId: 'woBarc4RdWY',
    thumbnailVideoId: 'XqQMisU5En8',
    title: 'โต๊ะริม (melt)',
    artist: 'NONT TANONT',
    category: 'T-Pop',
    durationText: '04:06',
    durationSec: 246,
    previewLine: 'ke pan ma piang sop ta, meuan wa jai loi lut pai',
    lang: 'th',
  },
  {
    id: 'lola-raining-manila',
    videoId: 'dglBgJSMr-E',
    thumbnailVideoId: 'dglBgJSMr-E',
    title: 'Raining in Manila',
    artist: 'Lola Amour',
    category: 'OPM',
    durationText: '04:53',
    durationSec: 293,
    previewLine: 'Its bin reining in Manila, hin di ka ba ni la la mig?',
    lang: 'tl',
  },
  {
    id: 'tj-palagi',
    videoId: '908773h7OAM',
    thumbnailVideoId: 'v82VtUUGFqk',
    title: 'PALAGI',
    artist: 'TJ Monterde',
    category: 'OPM',
    durationText: '03:41',
    durationSec: 221,
    previewLine: 'Hin di man a rao-a rao na na ka ngi ti',
    lang: 'tl',
  },
  {
    id: 'tmd-fontokmai',
    videoId: 'm9h12tuUqGo',
    thumbnailVideoId: 'ENnGPkhVu2g',
    title: 'ฝนตกไหม',
    artist: 'Three Man Down',
    category: 'T-Pop',
    durationText: '04:28',
    durationSec: 268,
    previewLine: 'fon tok ik leo, keun ni kong nao kwa keun nai nai',
    lang: 'th',
  },
  {
    id: 'fonsi-despacito',
    videoId: '72UO0v5ESUo',
    thumbnailVideoId: 'kJQP7kiw5Fk',
    title: 'Despacito',
    artist: 'Luis Fonsi',
    category: 'Latin',
    durationText: '03:49',
    durationSec: 229,
    previewLine: 'des pa si to, kye ro res pi rar',
    lang: 'es',
  },
  {
    id: '1975-about-you',
    videoId: '8vvAGfT6Vc4',
    thumbnailVideoId: 'tGv7CUutzqU',
    title: 'About You',
    artist: 'The 1975',
    category: 'Barat',
    durationText: '05:26',
    durationSec: 326,
    previewLine: 'du yu tingk ai hev fergoten ebaut yu',
    lang: 'en-us',
  },
];

const CATEGORY_CHIPS = [
  'Semua',
  'K-Pop',
  'J-Pop',
  'T-Pop',
  'OPM',
  'Barat',
  'Latin',
] as const;

type CategoryFilter = (typeof CATEGORY_CHIPS)[number];

const TRENDING_SEARCH_PILLS = [
  'Nobodyknows Heroes Come Back',
  'Lola Amour Raining in Manila',
  'NONT TANONT โต๊ะริม',
  'Hearts2Hearts RUDE',
  'YOASOBI Idol',
];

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
  player: PersistentKaraokePlayer;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  readingStyle: ReadingStyle;
  onToggleReadingStyle: () => void;
  protectEntities: boolean;
  onToggleProtectEntities: () => void;
  convertEnglishInMixed: boolean;
  onToggleConvertEnglishInMixed: () => void;
  customDict: CustomDictMap;
  onSaveCustomWord: (sourceText: string, customReading: string) => void;
  onResetCustomWord: (sourceText: string) => void;
  onClearAllCustomDict: () => void;
  onExportCustomDict: () => void;
  onSpeakWord: (text: string) => void;
  isSpotifyConnected: boolean;
  spotifyCurrentlyPlaying: SpotifyCurrentlyPlaying | null;
  onSwitchToTeleprompter?: () => void;
}

export default function KaraokeView({
  player,
  theme,
  onToggleTheme,
  readingStyle,
  onToggleReadingStyle,
  protectEntities,
  onToggleProtectEntities,
  convertEnglishInMixed,
  onToggleConvertEnglishInMixed,
  customDict,
  onSaveCustomWord,
  onResetCustomWord,
  onClearAllCustomDict,
  onExportCustomDict,
  onSpeakWord,
  isSpotifyConnected,
  spotifyCurrentlyPlaying,
  onSwitchToTeleprompter,
}: KaraokeViewProps) {
  const {
    viewState,
    setViewState,
    stageBackground,
    setStageBackground,
    setStageOverlayOpen,
    showOriginalAbove,
    setShowOriginalAbove,
    trackMeta,
    currentTrackKey,
    versionMatches,
    processedLines,
    displayLines,
    activeLineIdx,
    batchProgress,
    syncSource,
    playbackTime,
    durationSec,
    isPlaying,
    offsetSec,
    setOffsetSec,
    volume,
    muted,
    audioUrl,
    audioFileName,
    ytVideoId,
    ytVisible,
    setYtVisible,
    ytError,
    ytStatus,
    resolvingLink,
    lyricsSelectError,
    setLyricsSelectError,
    canPrevTrack,
    canNextTrack,
    handlePrevTrack,
    handleNextTrack,
    isCurrentFavorited,
    handleToggleFavorite,
    dockSourceBadge,
    canPlayPause,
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
    handleTogglePlay,
    handleSeekToTime,
    handleToggleMute,
    handleVolumeSlider,
  } = player;

  const [searchQuery, setSearchQuery] = useState('');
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [heartPulseNonce, setHeartPulseNonce] = useState(0);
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

  const lineRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lastScrolledIdxRef = useRef<number>(-1);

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
    setStageOverlayOpen(settingsOpen || pasteOpen);
    return () => setStageOverlayOpen(false);
  }, [settingsOpen, pasteOpen, setStageOverlayOpen]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(e.target as Node)) {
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
        setViewState('stage');
        setYtResults([]);
        setYtSearchError(null);
        setYtSearching(false);
        return;
      }
      if (!trimmed) {
        setYtResults([]);
        setYtSearchError(null);
        setYtSearching(false);
        setViewState('home');
        return;
      }

      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setViewState('results');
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
        const errMsg =
          err instanceof Error ? err.message : 'Gagal menghubungi layanan pencarian YouTube.';
        setYtSearchError(errMsg);
        setYtResults([]);
      } finally {
        if (!controller.signal.aborted) {
          setYtSearching(false);
        }
      }
    },
    [ytFilter, setViewState, setLyricsSelectError]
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

  useEffect(() => {
    if (activeLineIdx < 0 || activeLineIdx === lastScrolledIdxRef.current) return;
    lastScrolledIdxRef.current = activeLineIdx;
    const el = lineRefs.current[activeLineIdx];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLineIdx]);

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
    } catch {
      setLyricsOnlyError('Gagal mengambil lirik lagu ini.');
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
      setViewState('stage');
      setYtResults([]);
      setYtSearchError(null);
      setYtSearching(false);
      setSearchQuery('');
      handleLoadYouTube(nextVal);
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

  const handleClickLine = (line: ProcessedLyricLine) => {
    const targetTime = Math.max(0, line.timeSec - offsetSec);
    handleSeekToTime(targetTime);
    if (!isPlaying && syncSource === 'timer') {
      lastScrolledIdxRef.current = line.id;
    }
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
    if (displayLines.length === 0) return null;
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
  }, [displayLines, activeLineIdx, playbackTime, offsetSec]);

  // Rule 17: Continuous progress % inside currently active lyric line for linear mask color sweep
  const activeLineProgressPct = useMemo(() => {
    if (activeLineIdx < 0 || activeLineIdx >= displayLines.length) return 0;
    const currentLine = displayLines[activeLineIdx];
    const nextLine = displayLines[activeLineIdx + 1];
    const startSec = currentLine.timeSec;
    const endSec = nextLine ? nextLine.timeSec : Math.max(startSec + 4, durationSec);
    const span = Math.max(0.6, endSec - startSec);
    const lyricClock = playbackTime + offsetSec;
    return Math.max(0, Math.min(100, ((lyricClock - startSec) / span) * 100));
  }, [activeLineIdx, displayLines, durationSec, offsetSec, playbackTime]);

  const hasLoadedSong = displayLines.length > 0 || versionMatches.length > 0;
  const isLightStage = theme === 'light';
  const stageBackdropArt =
    trackMeta.artworkUrl ||
    (ytVideoId ? `https://i.ytimg.com/vi/${ytVideoId}/hqdefault.jpg` : null);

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
              <div className="flex items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface-low)] px-4 py-2 transition-colors focus-within:border-[#14B8A6]/60 focus-within:bg-[var(--surface)]">
                <Search
                  size={16}
                  strokeWidth={1.75}
                  className="shrink-0 text-[#0E6370] dark:text-[#14B8A6]"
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

            <div className="flex shrink-0 items-center gap-2">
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

              <label className="relative inline-flex shrink-0 items-center">
                <span className="sr-only">Pilih contoh lagu demo</span>
                <select
                  aria-label="Pilih contoh lagu demo"
                  value={DEMO_LRC_TRACKS.find((d) => d.title === trackMeta.title)?.id ?? ''}
                  onChange={(e) => {
                    const demo = DEMO_LRC_TRACKS.find((d) => d.id === e.target.value);
                    if (demo) handleLoadDemo(demo);
                  }}
                  className="h-9 cursor-pointer appearance-none rounded-full border border-[var(--border)] bg-[var(--surface-low)] pr-8 pl-3.5 text-xs font-semibold leading-normal text-[var(--ink)] hover:border-[#14B8A6]/45 focus:outline-none"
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
            className="relative z-10 mx-auto w-full max-w-7xl flex-1 space-y-7 px-4 pt-5 pb-48 sm:px-6 md:pb-28"
          >
            {/* Hero Editorial Header + Trending Pills */}
            <div className="text-center sm:text-left">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--ink)] sm:text-3xl">
                Nyanyi Lagu Favorit,{' '}
                <span className="text-[#0E6370] dark:text-[#14B8A6]">
                  Lafalkan dengan Santai
                </span>
              </h1>
              <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
                Cari lagu populer atau tempel tautan musik untuk panduan baca yang otomatis mengikuti irama.
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#D97706] dark:text-[#F59E0B]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Lagi Ramai:
                </span>
                {TRENDING_SEARCH_PILLS.map((pill) => (
                  <motion.button
                    key={pill}
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    onClick={() => {
                      setSearchQuery(pill);
                      runYouTubeSearch(pill, ytFilter);
                    }}
                    className="ocean-pill-btn cursor-pointer border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1 text-xs font-medium text-[var(--ink)] hover:border-[#14B8A6]/50 hover:bg-[#14B8A6]/10"
                  >
                    {pill}
                  </motion.button>
                ))}
              </div>
            </div>

            {/* Live "Sedang Diputar" Floating Pill when Spotify is active */}
            {spotifyCurrentlyPlaying ? (
              <div
                data-testid="spotify-live-banner"
                className="ocean-glass flex flex-wrap items-center justify-between gap-3 rounded-3xl border-[#1DB954]/35 px-4 py-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {spotifyCurrentlyPlaying.track.artworkUrl ? (
                    <img
                      src={spotifyCurrentlyPlaying.track.artworkUrl}
                      alt={spotifyCurrentlyPlaying.track.title}
                      className="h-11 w-11 shrink-0 rounded-2xl object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1DB954]/15 text-[#1DB954]">
                      <Radio size={18} strokeWidth={1.75} />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#1DB954] uppercase">
                      <SpotifyLogoIcon className="h-3.5 w-3.5" />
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
              <LayoutGroup id="karaoke-home-tabs">
                <div className="inline-flex gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-low)] p-1">
                  <button
                    type="button"
                    aria-pressed={homeTab === 'popular'}
                    onClick={() => setHomeTab('popular')}
                    className={`ocean-pill-btn relative h-8 cursor-pointer px-4 text-xs font-semibold ${
                      homeTab === 'popular'
                        ? 'text-[#F8FAFC]'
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
                          ? 'text-[#F8FAFC]'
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
                                ? 'text-[#0E6370] dark:text-[#14B8A6]'
                                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                            }`}
                          >
                            {active ? (
                              <motion.span
                                layoutId="activeCategoryPill"
                                transition={LAYOUT_MORPH_TRANSITION}
                                className="absolute inset-0 rounded-full bg-[#0E6370]/15 ring-1 ring-[#0E6370]/40 dark:bg-[#14B8A6]/15 dark:ring-[#14B8A6]/35"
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
                          className="ocean-glass group flex cursor-pointer flex-col overflow-hidden rounded-3xl text-left transition-colors hover:border-[#14B8A6]/45"
                        >
                          <motion.div
                            layoutId={`track-artwork-${item.trackKey}`}
                            transition={LAYOUT_MORPH_TRANSITION}
                            className="relative aspect-video w-full overflow-hidden bg-[#090A0F]"
                          >
                            {cardArt ? (
                              <img
                                src={cardArt}
                                alt={`${cardTitle} oleh ${cardArtist}`}
                                loading="lazy"
                                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-[#0B0D13] text-[#14B8A6]">
                                <Disc3 size={36} />
                              </div>
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-[#090A0F]/90 via-[#090A0F]/25 to-transparent" />
                            {item.kind === 'popular' ? (
                              <span className="absolute top-3 left-3 rounded-full border border-white/10 bg-[#090A0F]/75 px-2.5 py-0.5 text-[11px] font-semibold text-[#F59E0B] backdrop-blur-md">
                                {item.card.category}
                              </span>
                            ) : (
                              <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full border border-[#1DB954]/30 bg-[#090A0F]/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#1DB954] backdrop-blur-md">
                                <SpotifyLogoIcon className="h-3 w-3" />
                                <span>Top Spotify Kamu</span>
                              </span>
                            )}
                            <span className="absolute right-3 bottom-3 rounded-full bg-[#090A0F]/80 px-2.5 py-0.5 font-mono text-[11px] text-[#F8FAFC] backdrop-blur-md">
                              {cardDur}
                            </span>
                            <span className="absolute bottom-3 left-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#0D9488] text-[#F8FAFC] shadow-lg transition-transform group-hover:scale-110">
                              <Play size={15} className="ml-0.5 fill-current" />
                            </span>
                          </motion.div>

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
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#090A0F] text-[#14B8A6] shadow-md">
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
                      className="ocean-pill-btn inline-flex shrink-0 cursor-pointer items-center gap-2 border border-[var(--border-strong)] bg-[var(--surface-low)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[#14B8A6]/50"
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
            className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 pt-3 pb-48 sm:px-6 md:pb-28"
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
                className="ocean-pill-btn cursor-pointer border border-[var(--border-strong)] bg-[var(--surface-low)] px-4 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[#14B8A6]/50"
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
                    className="ocean-glass flex animate-pulse items-center gap-4 rounded-3xl p-3"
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
                            })
                          }
                          className={`ocean-glass flex w-full cursor-pointer items-center gap-3 rounded-3xl p-2.5 text-left transition-colors sm:gap-4 sm:p-3 ${
                            isPreviewed
                              ? 'border-[#14B8A6]/55 ring-1 ring-[#14B8A6]/30'
                              : 'hover:border-[#14B8A6]/40'
                          }`}
                        >
                          <span className="w-6 shrink-0 text-center font-mono text-xs font-semibold text-[#D97706] tabular-nums dark:text-[#F59E0B]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>

                          <motion.div
                            layoutId={`track-artwork-yt:${item.videoId}`}
                            transition={LAYOUT_MORPH_TRANSITION}
                            className="relative aspect-video w-[124px] shrink-0 overflow-hidden rounded-2xl bg-[#090A0F] sm:w-[158px]"
                          >
                            <img
                              src={item.thumbnail}
                              alt={item.title}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute right-1.5 bottom-1.5 rounded-full bg-[#090A0F]/85 px-2 py-0.5 font-mono text-[10px] font-medium text-[#F8FAFC] tabular-nums">
                              {item.durationText}
                            </span>
                          </motion.div>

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
                      <img
                        src={previewResult.hqThumbnail || previewResult.thumbnail}
                        alt={previewResult.title}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute right-2.5 bottom-2.5 rounded-full bg-[#090A0F]/85 px-2.5 py-0.5 font-mono text-[11px] text-[#F8FAFC]">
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
                  className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--ink-muted)] underline underline-offset-4 transition-colors hover:text-[#14B8A6]"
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
                    <p className="px-4 py-3 text-xs font-medium text-[#0E6370] dark:text-[#94A3B8]">
                      {lyricsOnlyError}
                    </p>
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
                                className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-medium ${
                                  hasSync
                                    ? 'bg-[#14B8A6]/15 text-[#0E6370] dark:text-[#14B8A6]'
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
          /* Stage 3: Full-Viewport 100dvh Ambient Backdrop + Soundwave + Point Cloud + Masked Lyrics */
          <motion.div
            key="karaoke-stage-fullscreen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: VIEW_ENTER }}
            exit={{ opacity: 0, transition: VIEW_EXIT }}
            className={`relative flex h-dvh w-full flex-col overflow-hidden transition-colors duration-300 ${
              isLightStage ? 'bg-[#FFFDF9]/82 text-[#071B2B]' : 'bg-[#090A0F]/82 text-[#F8FAFC]'
            }`}
          >
            {/* Dynamic Stage Backdrop (Part 4.4: Always vivid blurred video/album-art or nebula gradient; NEVER flat gray/black wall) */}
            {stageBackground !== 'plain' && stageBackdropArt ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
              >
                <img
                  src={stageBackdropArt}
                  alt=""
                  className={`h-full w-full object-cover transition-all duration-700 ${
                    isLightStage
                      ? stageBackground === 'video_blur'
                        ? 'scale-125 opacity-25 blur-[64px] saturate-[1.6]'
                        : 'scale-110 opacity-18 blur-2xl'
                      : stageBackground === 'video_blur'
                        ? 'scale-125 blur-[64px] saturate-[1.8] brightness-[0.45]'
                        : 'scale-110 opacity-40 blur-2xl saturate-150 brightness-[0.42]'
                  }`}
                />
                <div
                  className={
                    isLightStage
                      ? 'absolute inset-0 bg-gradient-to-b from-[#FFFDF9]/78 via-[#FFFDF9]/60 to-[#FFFDF9]/86'
                      : 'absolute inset-0 bg-gradient-to-b from-[#090A0F]/55 via-[#090A0F]/38 to-[#090A0F]/82'
                  }
                />
              </div>
            ) : stageBackground !== 'plain' ? (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 z-0 ${
                  isLightStage
                    ? 'bg-[radial-gradient(circle_at_30%_25%,rgba(20,184,166,0.16),transparent_55%),radial-gradient(circle_at_75%_65%,rgba(245,158,11,0.10),transparent_50%)]'
                    : 'bg-[radial-gradient(circle_at_30%_22%,rgba(20,184,166,0.22),transparent_55%),radial-gradient(circle_at_72%_68%,rgba(56,189,248,0.15),transparent_52%),radial-gradient(circle_at_50%_50%,rgba(99,102,241,0.12),transparent_65%)]'
                }`}
              />
            ) : null}

            {/* Animated Soundwave Layer + Paused Micro-Dot Halo Behind Lyrics */}
            <SoundwaveRibbon isPlaying={isPlaying} theme={theme} />
            <InteractiveParticleField
              theme={theme}
              paused
              className="!absolute inset-0 z-[2]"
            />

            {/* Floating Stage Header (aligned to max-w-7xl) */}
            <header className="relative z-30 shrink-0 px-4 pt-3 sm:px-6 sm:pt-4">
              <div
                className={`mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 rounded-full px-3.5 py-2 sm:px-5 ${
                  isLightStage ? 'ocean-glass text-[#071B2B]' : 'ocean-glass-dark text-[#F8FAFC]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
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
                    <Home size={13} strokeWidth={1.75} />
                    <span>Beranda</span>
                  </motion.button>

                  <img
                    src="/logo.jpeg"
                    alt="DugonginAja"
                    className="brand-logo hidden h-8 w-8 shrink-0 rounded-xl sm:block"
                  />

                  <div className="min-w-0">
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
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                  {ytStatus || resolvingLink ? (
                    <span
                      className={`hidden max-w-[170px] truncate rounded-full px-2.5 py-1 text-[11px] font-medium sm:inline-block ${
                        isLightStage
                          ? 'bg-[#0E6370]/12 text-[#0E6370]'
                          : 'bg-[#14B8A6]/15 text-[#14B8A6]'
                      }`}
                    >
                      {ytStatus || 'Menyiapkan lagu...'}
                    </span>
                  ) : null}

                  {/* Versi Dropdown with TriggerPopover (Rules 2, 10, 11, 12, 15) */}
                  {versionMatches.length > 1 ? (
                    <div ref={versionMenuRef} className="relative">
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
                              }}
                              className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                                isCurrent
                                  ? isLightStage
                                    ? 'bg-[#0E6370]/15 font-bold text-[#0E6370]'
                                    : 'bg-[#0D9488]/25 font-bold text-[#F8FAFC] ring-1 ring-[#14B8A6]/35'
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
                                        : 'bg-[#14B8A6]/15 text-[#14B8A6]'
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
                      </TriggerPopover>
                    </div>
                  ) : null}

                  <div ref={downloadMenuRef} className="relative">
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
                      className={`absolute top-full right-0 z-50 mt-2 w-52 rounded-2xl border py-1.5 shadow-2xl backdrop-blur-2xl ${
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

                  {/* Light / Dark Toggle with 160ms blur crossfade */}
                  <motion.button
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    onClick={onToggleTheme}
                    aria-label={isLightStage ? 'Ubah ke mode gelap' : 'Ubah ke mode terang'}
                    title={isLightStage ? 'Mode Gelap' : 'Mode Terang'}
                    className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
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
                    onClick={() => setViewState(ytResults.length > 0 ? 'results' : 'home')}
                    title="Cari lagu lain"
                    className={`ocean-pill-btn inline-flex h-8 cursor-pointer items-center gap-1.5 border px-3 text-xs font-semibold ${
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

              {ytError || lyricsSelectError || batchProgress ? (
                <div className="mx-auto mt-2 flex max-w-2xl flex-wrap items-center justify-center gap-2 text-center">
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
                  {batchProgress ? (
                    <span
                      className={`rounded-full px-3 py-0.5 text-[11px] font-medium ${
                        isLightStage
                          ? 'bg-[#0E6370]/15 text-[#0E6370]'
                          : 'bg-[#14B8A6]/15 text-[#14B8A6]'
                      }`}
                    >
                      Menyiapkan baris {batchProgress.done}/{batchProgress.total}...
                    </span>
                  ) : null}
                </div>
              ) : null}
            </header>

            {/* Rule 19: Rubber-band scrollable Lyric Stage with Top/Bottom mask fade */}
            <RubberBandContainer
              axis="y"
              testId="karaoke-lyric-scroller"
              className="relative z-10 mx-auto min-h-0 w-full max-w-4xl flex-1 overflow-y-auto px-4 py-10 sm:px-8"
              style={{
                maskImage:
                  'linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)',
                WebkitMaskImage:
                  'linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)',
              }}
            >
              <div className="flex w-full flex-col items-center gap-y-6 text-center">
                {displayLines.length === 0 ? (
                  <p
                    className={`py-16 text-sm ${
                      isLightStage ? 'text-[#071B2B]/65' : 'text-[#94A3B8]'
                    }`}
                  >
                    {batchProgress
                      ? `Menyiapkan ${batchProgress.done}/${batchProgress.total} baris...`
                      : 'Sedang memuat lirik atau buka Pengaturan untuk menempel lirik manual.'}
                  </p>
                ) : (
                  displayLines.map((line, idx) => {
                    const isActive = idx === activeLineIdx;
                    const showCountdownHere =
                      interludeCountdown !== null && interludeCountdown.beforeIndex === idx;

                    return (
                      <div key={`kl-wrap-${line.id}-${idx}`} className="w-full">
                        {showCountdownHere ? (
                          <div
                            data-testid="interlude-countdown"
                            className={`mx-auto mb-4 inline-flex items-center justify-center gap-2.5 rounded-full border px-3.5 py-1.5 text-xs select-none backdrop-blur-md ${
                              isLightStage
                                ? 'border-[#0E6370]/25 bg-white/75 text-[#0E6370]'
                                : 'border-white/[0.10] bg-[#0B0D13]/85 text-[#F8FAFC]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5" aria-hidden="true">
                              {[1, 2, 3].map((dot) => (
                                <span
                                  key={dot}
                                  className={`h-2 w-2 rounded-full transition-all duration-300 ${
                                    dot <= interludeCountdown.filledDots
                                      ? isLightStage
                                        ? 'scale-110 bg-[#0E6370]'
                                        : 'scale-110 bg-[#14B8A6] shadow-[0_0_8px_#14B8A6]'
                                      : isLightStage
                                        ? 'bg-[#0E6370]/25'
                                        : 'bg-white/20'
                                  }`}
                                />
                              ))}
                            </span>
                            <span className="font-mono text-[11px] font-semibold tabular-nums">
                              {idx === 0 ? 'Intro' : 'Musik'} · {interludeCountdown.remainingSec}d
                            </span>
                          </div>
                        ) : null}

                        <div
                          ref={(el) => {
                            lineRefs.current[idx] = el;
                          }}
                          onClick={() => handleClickLine(line)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleClickLine(line);
                            }
                          }}
                          className={`group relative cursor-pointer rounded-3xl px-4 transition-all duration-300 focus-visible:outline-2 focus-visible:outline-[#14B8A6] focus-visible:outline-offset-2 ${
                            isActive
                              ? isLightStage
                                ? 'my-2 bg-white/78 py-5 opacity-100 shadow-[0_12px_36px_-12px_rgba(7,27,43,0.16)] ring-1 ring-[#0E6370]/25 backdrop-blur-md'
                                : 'my-2 bg-white/[0.05] py-5 opacity-100 shadow-[0_14px_40px_-10px_rgba(0,0,0,0.72)] ring-1 ring-[#14B8A6]/40 backdrop-blur-xl'
                              : activeLineIdx === -1 && !isPlaying
                                ? 'py-2.5 opacity-80 hover:opacity-100'
                                : 'py-2.5 opacity-42 hover:opacity-80'
                          }`}
                        >
                          {showOriginalAbove ? (
                            <p
                              className={`mb-1.5 tracking-tight transition-all ${
                                isActive
                                  ? isLightStage
                                    ? 'text-sm font-semibold text-[#0E6370] sm:text-base'
                                    : 'text-sm font-medium text-[#94A3B8] sm:text-base'
                                  : isLightStage
                                    ? 'text-xs text-[#071B2B]/65 sm:text-sm'
                                    : 'text-xs text-[#94A3B8]/80 sm:text-sm'
                              }`}
                            >
                              {line.originalLine}
                            </p>
                          ) : null}

                          {/* Interactive word reading line + Rule 17 linear CSS mask color wipe on active line */}
                          <div className="relative mx-auto max-w-3xl">
                            <p
                              className={`break-words tracking-tight transition-all ${
                                isActive
                                  ? isLightStage
                                    ? 'font-display text-2xl leading-[1.28] font-bold text-[#071B2B]/45 sm:text-4xl'
                                    : 'font-display text-2xl leading-[1.28] font-bold text-[#F8FAFC]/45 sm:text-4xl'
                                  : isLightStage
                                    ? 'text-lg leading-[1.45] font-medium text-[#071B2B]/88 sm:text-xl'
                                    : 'text-lg leading-[1.45] font-medium text-[#FFFDF9]/90 sm:text-xl'
                              }`}
                            >
                              {line.tokens.map((tok, tIdx) => {
                                if (tok.kind !== 'word') {
                                  return <span key={`k-nw-${idx}-${tIdx}`}>{tok.text}</span>;
                                }
                                const nextTok = line.tokens[tIdx + 1];
                                const needsVisualGap = nextTok?.kind === 'word';
                                return (
                                  <span key={`k-w-${idx}-${tok.word.wordIndex}-${tIdx}`}>
                                    <span
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const r = e.currentTarget.getBoundingClientRect();
                                        setEditingWord({
                                          word: tok.word,
                                          rect: { top: r.bottom, left: r.left, width: r.width },
                                        });
                                      }}
                                      title={`Klik kata untuk ubah ejaan "${tok.word.sourceText}"`}
                                      className={`inline rounded-md px-0.5 ${
                                        isLightStage ? 'hover:bg-[#0E6370]/15' : 'hover:bg-white/[0.08]'
                                      } ${
                                        tok.word.isCustomOverride
                                          ? isLightStage
                                            ? 'underline decoration-[#0E6370] decoration-dotted underline-offset-4'
                                            : 'underline decoration-[#14B8A6] decoration-dotted underline-offset-4'
                                          : ''
                                      }`}
                                    >
                                      {tok.word.readingText}
                                    </span>
                                    {needsVisualGap ? ' ' : null}
                                  </span>
                                );
                              })}
                            </p>

                            {/* Masked color sweep overlay on active line (pointer-events-none so word clicks stay intact) */}
                            {isActive ? (
                              <p
                                aria-hidden="true"
                                style={{
                                  maskImage: `linear-gradient(90deg, black 0%, black ${activeLineProgressPct}%, transparent ${Math.min(100, activeLineProgressPct + 12)}%)`,
                                  WebkitMaskImage: `linear-gradient(90deg, black 0%, black ${activeLineProgressPct}%, transparent ${Math.min(100, activeLineProgressPct + 12)}%)`,
                                }}
                                className={`pointer-events-none absolute inset-0 break-words tracking-tight font-display text-2xl leading-[1.28] font-bold sm:text-4xl ${
                                  isLightStage
                                    ? 'text-[#071B2B]'
                                    : 'text-[#F8FAFC] drop-shadow-[0_0_24px_rgba(20,184,166,0.42)]'
                                }`}
                              >
                                {line.tokens.map((tok, tIdx) => {
                                  if (tok.kind !== 'word') {
                                    return <span key={`km-nw-${idx}-${tIdx}`}>{tok.text}</span>;
                                  }
                                  const nextTok = line.tokens[tIdx + 1];
                                  const needsVisualGap = nextTok?.kind === 'word';
                                  return (
                                    <span key={`km-w-${idx}-${tok.word.wordIndex}-${tIdx}`}>
                                      <span className="inline px-0.5">{tok.word.readingText}</span>
                                      {needsVisualGap ? ' ' : null}
                                    </span>
                                  );
                                })}
                              </p>
                            ) : null}
                          </div>

                          <div className="mt-2 flex items-center justify-center gap-2 opacity-60 transition-opacity group-hover:opacity-100">
                            <span
                              className={`font-mono text-[10.5px] tabular-nums ${
                                isLightStage ? 'text-[#071B2B]/65' : 'text-[#94A3B8]'
                              }`}
                            >
                              {formatClock(line.timeSec)}
                            </span>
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

            {/* Full Stage Bottom Player Dock with Shared Artwork layoutId + ElasticScrubber */}
            <div className="relative z-40 shrink-0 px-3 pb-3 sm:px-6 sm:pb-4">
              <aside aria-label="Kontrol Pemutaran Karaoke" className="mx-auto max-w-7xl">
                <div
                  className={`rounded-3xl px-4 py-2.5 ${
                    isLightStage ? 'ocean-glass text-[#071B2B]' : 'ocean-glass-dark text-[#F8FAFC]'
                  }`}
                >
                  <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-[minmax(0,1fr)_minmax(260px,410px)_minmax(0,1fr)] md:gap-4">
                    {/* Left: Morphed Artwork + Song Title + Bookmark Heart + Video/File */}
                    <div className="flex min-w-0 items-center justify-between gap-2.5 md:justify-start">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <motion.div
                          layoutId={`track-artwork-${currentTrackKey}`}
                          transition={LAYOUT_MORPH_TRANSITION}
                          className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#0B0D13]"
                        >
                          {stageBackdropArt ? (
                            <img
                              src={stageBackdropArt}
                              alt={trackMeta.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#14B8A6]">
                              <Disc3 size={18} />
                            </div>
                          )}
                        </motion.div>

                        <div className="flex min-w-0 flex-col">
                          <span
                            className={`truncate text-xs font-bold sm:text-sm ${
                              isLightStage ? 'text-[#071B2B]' : 'text-[#F8FAFC]'
                            }`}
                          >
                            {trackMeta.title}
                          </span>
                          <span
                            className={`truncate text-[11px] ${
                              isLightStage ? 'text-[#071B2B]/65' : 'text-[#94A3B8]'
                            }`}
                          >
                            {syncSource === 'audio' && audioFileName
                              ? audioFileName
                              : trackMeta.artist}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <motion.button
                          key={`stage-heart-${heartPulseNonce}`}
                          type="button"
                          whileTap={{ scale: PRESS_SCALE }}
                          animate={
                            heartPulseNonce > 0 && isCurrentFavorited
                              ? SUCCESS_PULSE_ANIMATE
                              : { scale: 1, opacity: 1 }
                          }
                          onClick={() => {
                            setHeartPulseNonce((n) => n + 1);
                            handleToggleFavorite();
                          }}
                          aria-pressed={isCurrentFavorited}
                          aria-label={
                            isCurrentFavorited ? 'Hapus dari favorit' : 'Simpan ke favorit'
                          }
                          className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full ${
                            isCurrentFavorited
                              ? 'text-[#EF4444]'
                              : isLightStage
                                ? 'text-[#071B2B]/60 hover:text-[#071B2B]'
                                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                          }`}
                        >
                          <BlurSwapIcon iconKey={isCurrentFavorited ? 's-like' : 's-unlike'}>
                            <Heart
                              size={15}
                              strokeWidth={1.8}
                              className={isCurrentFavorited ? 'fill-current' : ''}
                            />
                          </BlurSwapIcon>
                        </motion.button>

                        {syncSource === 'youtube' && ytVideoId ? (
                          <motion.button
                            type="button"
                            whileTap={{ scale: PRESS_SCALE }}
                            onClick={() => setYtVisible((v) => !v)}
                            title={ytVisible ? 'Sembunyikan Video' : 'Tampilkan Video'}
                            aria-label={ytVisible ? 'Sembunyikan Video' : 'Tampilkan Video'}
                            className={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                              ytVisible
                                ? isLightStage
                                  ? 'border-[#0E6370]/40 bg-[#0E6370]/15 text-[#0E6370]'
                                  : 'border-[#14B8A6]/45 bg-[#0D9488]/30 text-[#F8FAFC]'
                                : isLightStage
                                  ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B]/65 hover:text-[#071B2B]'
                                  : 'border-white/[0.08] bg-[#0B0D13]/75 text-[#94A3B8] hover:text-[#F8FAFC]'
                            }`}
                          >
                            <BlurSwapIcon iconKey={ytVisible ? 'vid-on' : 'vid-off'}>
                              {ytVisible ? (
                                <Video size={14} strokeWidth={1.75} />
                              ) : (
                                <VideoOff size={14} strokeWidth={1.75} />
                              )}
                            </BlurSwapIcon>
                          </motion.button>
                        ) : null}

                        {syncSource === 'audio' && audioFileName ? (
                          <motion.button
                            type="button"
                            whileTap={{ scale: PRESS_SCALE }}
                            onClick={handleClearAudioFile}
                            title="Hapus file audio lokal"
                            aria-label="Hapus file audio lokal"
                            className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[11px] ${
                              isLightStage
                                ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B]'
                                : 'border-white/[0.12] bg-[#0B0D13]/80 text-[#F8FAFC] hover:border-white/25'
                            }`}
                          >
                            <FileAudio size={12} strokeWidth={1.75} />
                            <X size={12} strokeWidth={1.75} />
                          </motion.button>
                        ) : null}
                      </div>
                    </div>

                    {/* Center: Prev / -5s / Play-Pause / +5s / Next + ElasticScrubber */}
                    <div className="flex w-full flex-col items-center gap-0.5">
                      <div className="flex items-center gap-3">
                        <motion.button
                          type="button"
                          disabled={!canPrevTrack}
                          whileTap={canPrevTrack ? { scale: PRESS_SCALE } : undefined}
                          onClick={() => handlePrevTrack(false)}
                          title="Lagu sebelumnya"
                          aria-label="Lagu sebelumnya"
                          className={`cursor-pointer p-1 transition-colors disabled:pointer-events-none disabled:opacity-35 ${
                            isLightStage
                              ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                              : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                          }`}
                        >
                          <SkipBack size={15} strokeWidth={1.8} />
                        </motion.button>

                        <motion.button
                          type="button"
                          whileTap={{ scale: PRESS_SCALE }}
                          onClick={() => handleSeekToTime(playbackTime - 5)}
                          title="Mundur 5 detik"
                          aria-label="Mundur 5 detik"
                          className={`cursor-pointer p-1 transition-colors ${
                            isLightStage
                              ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                              : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                          }`}
                        >
                          <RotateCcw size={15} strokeWidth={1.75} />
                        </motion.button>

                        <motion.button
                          type="button"
                          whileTap={{ scale: PRESS_SCALE }}
                          onClick={handleTogglePlay}
                          disabled={!canPlayPause}
                          aria-label={
                            syncSource === 'spotify_companion'
                              ? 'Mengikuti pemutaran Spotify'
                              : isPlaying
                                ? 'Jeda sinkronisasi'
                                : 'Mulai sinkronisasi'
                          }
                          className="ocean-active-pill flex h-9 w-9 cursor-pointer items-center justify-center rounded-full shadow-lg transition hover:brightness-110 disabled:opacity-40"
                        >
                          <BlurSwapIcon iconKey={isPlaying ? 'stage-pause' : 'stage-play'}>
                            {isPlaying ? (
                              <Pause size={15} strokeWidth={1.75} className="fill-current" />
                            ) : (
                              <Play size={15} strokeWidth={1.75} className="ml-0.5 fill-current" />
                            )}
                          </BlurSwapIcon>
                        </motion.button>

                        <motion.button
                          type="button"
                          whileTap={{ scale: PRESS_SCALE }}
                          onClick={() => handleSeekToTime(playbackTime + 5)}
                          title="Maju 5 detik"
                          aria-label="Maju 5 detik"
                          className={`cursor-pointer p-1 transition-colors ${
                            isLightStage
                              ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                              : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                          }`}
                        >
                          <RotateCw size={15} strokeWidth={1.75} />
                        </motion.button>

                        <motion.button
                          type="button"
                          disabled={!canNextTrack}
                          whileTap={canNextTrack ? { scale: PRESS_SCALE } : undefined}
                          onClick={() => handleNextTrack(false)}
                          title="Lagu berikutnya"
                          aria-label="Lagu berikutnya"
                          className={`cursor-pointer p-1 transition-colors disabled:pointer-events-none disabled:opacity-35 ${
                            isLightStage
                              ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                              : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                          }`}
                        >
                          <SkipForward size={15} strokeWidth={1.8} />
                        </motion.button>
                      </div>

                      <div className="flex w-full items-center gap-2">
                        <span
                          className={`w-9 shrink-0 text-right font-mono text-[11px] tabular-nums ${
                            isLightStage ? 'text-[#071B2B]/70' : 'text-[#94A3B8]'
                          }`}
                        >
                          {formatClock(playbackTime)}
                        </span>
                        <ElasticScrubber
                          value={Math.min(playbackTime, Math.max(1, durationSec))}
                          min={0}
                          max={Math.max(1, durationSec)}
                          step={0.1}
                          disabled={syncSource === 'spotify_companion'}
                          onChange={handleSeekToTime}
                          ariaLabel="Posisi waktu lirik"
                          isLight={isLightStage}
                          className="flex-1"
                        />
                        <span
                          className={`w-9 shrink-0 font-mono text-[11px] tabular-nums ${
                            isLightStage ? 'text-[#071B2B]/70' : 'text-[#94A3B8]'
                          }`}
                        >
                          {formatClock(durationSec)}
                        </span>
                      </div>
                    </div>

                    {/* Right: Volume + Pengaturan TriggerPopover */}
                    <div className="flex shrink-0 items-center justify-between gap-3 md:justify-end">
                      <div className="flex items-center gap-1.5">
                        <motion.button
                          type="button"
                          whileTap={{ scale: PRESS_SCALE }}
                          onClick={handleToggleMute}
                          aria-label={muted || volume === 0 ? 'Bunyikan audio' : 'Bisukan audio'}
                          title={muted || volume === 0 ? 'Bunyikan' : 'Bisukan'}
                          className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full ${
                            isLightStage
                              ? 'text-[#071B2B]/70 hover:bg-[#0E6370]/12 hover:text-[#0E6370]'
                              : 'text-[#94A3B8] hover:bg-white/[0.08] hover:text-[#F8FAFC]'
                          }`}
                        >
                          <BlurSwapIcon iconKey={muted || volume === 0 ? 'sv-off' : 'sv-on'}>
                            {muted || volume === 0 ? (
                              <VolumeX size={16} strokeWidth={1.75} />
                            ) : (
                              <Volume2 size={16} strokeWidth={1.75} />
                            )}
                          </BlurSwapIcon>
                        </motion.button>
                        <ElasticScrubber
                          value={muted ? 0 : volume}
                          min={0}
                          max={100}
                          step={1}
                          onChange={handleVolumeSlider}
                          ariaLabel="Volume audio"
                          isLight={isLightStage}
                          className="w-20 sm:w-24"
                        />
                      </div>

                      <div ref={settingsMenuRef} className="relative">
                        <motion.button
                          ref={settingsTriggerRef}
                          type="button"
                          whileTap={{ scale: PRESS_SCALE }}
                          onClick={() => setSettingsOpen((v) => !v)}
                          aria-expanded={settingsOpen}
                          aria-haspopup="dialog"
                          className={`ocean-pill-btn inline-flex h-8 cursor-pointer items-center gap-1.5 border px-3.5 text-xs font-semibold transition-colors ${
                            settingsOpen
                              ? 'border-[#0D9488] bg-[#0D9488] text-[#F8FAFC]'
                              : isLightStage
                                ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B] hover:border-[#0E6370]/45'
                                : 'border-white/[0.12] bg-[#0B0D13]/75 text-[#F8FAFC] hover:border-white/25'
                          }`}
                        >
                          <SlidersHorizontal size={13} strokeWidth={1.75} />
                          <span>Pengaturan</span>
                          {offsetSec !== 0 ? (
                            <span
                              className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                                isLightStage
                                  ? 'bg-[#0E6370]/15 text-[#0E6370]'
                                  : 'bg-[#F59E0B]/20 text-[#F59E0B]'
                              }`}
                            >
                              {formatOffset(offsetSec)}
                            </span>
                          ) : null}
                        </motion.button>

                        <AnimatePresence>
                          {settingsOpen ? (
                            <motion.div
                              key="stage-settings-mobile-backdrop"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1, transition: { duration: 0.18, ease: EASE_OUT } }}
                              exit={{ opacity: 0, transition: { duration: 0.144, ease: EASE_IN } }}
                              onClick={() => setSettingsOpen(false)}
                              className="fixed inset-0 z-30 bg-[#090A0F]/65 backdrop-blur-xs md:hidden"
                              aria-hidden="true"
                            />
                          ) : null}
                        </AnimatePresence>

                        <TriggerPopover
                          open={settingsOpen}
                          triggerRef={settingsTriggerRef}
                          fallbackOrigin="bottom right"
                          ariaLabel="Pengaturan Karaoke"
                          className={`fixed inset-x-0 bottom-0 z-50 max-h-[78dvh] overflow-y-auto rounded-t-3xl border p-5 shadow-2xl backdrop-blur-2xl md:absolute md:inset-x-auto md:right-0 md:bottom-full md:mb-3 md:w-[325px] md:rounded-3xl md:p-4 ${
                            isLightStage
                              ? 'border-[#167D8D]/25 bg-[#FFFDF9]/96 text-[#071B2B]'
                              : 'border-white/[0.08] bg-[#0B0D13]/95 text-[#F8FAFC]'
                          }`}
                        >
                          <RubberBandContainer axis="y" className="space-y-4">
                            <div className="flex items-center justify-between md:hidden">
                              <span className="font-display text-sm font-bold">
                                Pengaturan Panggung
                              </span>
                              <button
                                type="button"
                                onClick={() => setSettingsOpen(false)}
                                className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
                                  isLightStage
                                    ? 'border-[var(--border-strong)] text-[#0E6370]'
                                    : 'border-white/[0.12] text-[#94A3B8]'
                                }`}
                              >
                                Tutup
                              </button>
                            </div>

                            {/* Section 1: Sync Offset */}
                            <div>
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
                                  onClick={() =>
                                    setOffsetSec((o) => Math.round((o - 0.5) * 10) / 10)
                                  }
                                  aria-label="Kurangi offset 0.5 detik"
                                  className={`cursor-pointer rounded-xl px-3 py-1.5 font-mono text-xs ${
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
                                  className={`cursor-pointer rounded-xl px-3 py-1 font-mono text-xs font-bold tabular-nums ${
                                    isLightStage
                                      ? 'bg-white text-[#0E6370] shadow-xs'
                                      : 'bg-[#14B8A6]/15 text-[#14B8A6]'
                                  }`}
                                >
                                  {formatOffset(offsetSec)}
                                </motion.button>
                                <motion.button
                                  type="button"
                                  whileTap={{ scale: PRESS_SCALE }}
                                  onClick={() =>
                                    setOffsetSec((o) => Math.round((o + 0.5) * 10) / 10)
                                  }
                                  aria-label="Tambah offset 0.5 detik"
                                  className={`cursor-pointer rounded-xl px-3 py-1.5 font-mono text-xs ${
                                    isLightStage ? 'hover:bg-[#0E6370]/12' : 'hover:bg-white/[0.08]'
                                  }`}
                                >
                                  +0.5s
                                </motion.button>
                              </div>
                            </div>

                            {/* Section 2: Tampilan & Gaya Baca */}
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
                                      : 'bg-[#14B8A6]/15 text-[#14B8A6]'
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
                                          ? 'bg-[#0D9488] text-[#F8FAFC]'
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
                                        : 'bg-[#14B8A6]'
                                      : isLightStage
                                        ? 'bg-[#071B2B]/20'
                                        : 'bg-white/20'
                                  }`}
                                />
                              </button>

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
                                        ? 'bg-[#0D9488] text-[#F8FAFC]'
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
                                        ? 'bg-[#0D9488] text-[#F8FAFC]'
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
                                        : 'bg-[#14B8A6]'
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
                                        : 'bg-[#14B8A6]'
                                      : isLightStage
                                        ? 'bg-[#071B2B]/20'
                                        : 'bg-white/20'
                                  }`}
                                />
                              </button>
                            </div>

                            {/* Section 3: Alternatif Lirik & Audio */}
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
                                <span>Tempel Lirik Manual</span>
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
                            </div>
                          </RubberBandContainer>
                        </TriggerPopover>
                      </div>
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Manual Lyrics Modal via ArcModalDialog (Rules 1, 7, 10, 13, 15) */}
      <ArcModalDialog
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        ariaLabel="Tempel Lirik Manual"
        panelClassName="ocean-glass w-full max-w-lg space-y-3 rounded-3xl p-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--ink)]">
              Tempel Lirik Manual
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Mendukung format bertimestamp maupun lirik teks polos.
            </p>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => setPasteOpen(false)}
            className="cursor-pointer text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            Tutup
          </motion.button>
        </div>

        <textarea
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          rows={7}
          placeholder="[00:12.35] Baris lirik pertama&#10;[00:16.80] Baris lirik kedua"
          className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-low)] p-3 font-mono text-xs text-[var(--ink)] focus:border-[#14B8A6] focus:outline-none"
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
