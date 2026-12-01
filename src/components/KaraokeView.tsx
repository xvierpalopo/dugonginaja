'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Download,
  FileAudio,
  FileText,
  Home,
  Moon,
  Pause,
  Play,
  Radio,
  RotateCcw,
  RotateCw,
  Search,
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
  findClosestYouTubeTrack,
  useSmartAudioPlayer,
} from '@/hooks/useSmartAudioPlayer';
import { applyCustomDictToTokens, type CustomDictMap } from '@/lib/custom-dict';
import {
  buildLrcSubtitle,
  buildSrtSubtitle,
  triggerTextDownload,
  type SubtitleFormat,
  type SubtitleLanguageMode,
} from '@/lib/export/subtitles';
import type { HistoryItem } from '@/lib/history';
import { processLyricsInBatches, type BatchCancelToken } from '@/lib/lyrics/batch-phonetics';
import {
  extractYouTubeVideoId,
  findActiveLineIndex,
  formatClock,
  formatOffset,
  parseLrcLyrics,
} from '@/lib/lyrics/lrc-parser';
import { detectMusicPlatformUrl } from '@/lib/lyrics/music-url';
import { DEMO_LRC_TRACKS, type DemoLrcTrack } from '@/lib/lyrics/samples';
import { cleanYouTubeTitle } from '@/lib/lyrics/youtube-title';
import type {
  AlignedWord,
  KaraokeSyncSource,
  LrclibTrack,
  ParsedLyricLine,
  ProcessedLyricLine,
  ReadingStyle,
  ResolvedMusicTrack,
  SourceLanguageSelection,
  SpotifyCurrentlyPlaying,
  SpotifyTrackItem,
  SpotifyUserProfile,
  YouTubeSearchResult,
} from '@/lib/types';
import { SoundwaveRibbon } from './SoundwaveRibbon';
import SpotifyLibrarySection from './SpotifyLibrarySection';
import { WordOverridePopover } from './WordOverridePopover';
import YouTubeMiniPlayer, { type YouTubePlayerHandle } from './YouTubeMiniPlayer';

const KARAOKE_VOLUME_KEY = 'dugongin-karaoke-volume';
const KARAOKE_MUTED_KEY = 'dugongin-karaoke-muted';

interface PopularSongCard {
  id: string;
  /** Clean Lyric / Studio Audio video ID used for playback & accurate sync */
  videoId: string;
  /** Iconic Official MV cover video ID displayed on the card */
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
    previewLine: "It's been raining in Manila, hin di ka ba ni la la mig?",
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

const TRENDING_SEARCH_PILLS = [
  'Nobodyknows Heroes Come Back',
  'Lola Amour Raining in Manila',
  'NONT TANONT โต๊ะริม',
  'Hearts2Hearts RUDE',
  'YOASOBI Idol',
];

interface KaraokeViewProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  selectedLang: SourceLanguageSelection;
  onSelectLang: (lang: SourceLanguageSelection) => void;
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
  restoredHistory?: HistoryItem | null;
  onRecordHistory?: (entry: {
    title: string;
    sourceText: string;
    youtubeUrl?: string;
    syncOffsetSec: number;
  }) => void;
  spotifyProfile: SpotifyUserProfile | null;
  isSpotifyConfigured: boolean;
  isSpotifyConnected: boolean;
  isSpotifyPremium: boolean;
  spotifyCurrentlyPlaying: SpotifyCurrentlyPlaying | null;
  onConnectSpotify: () => Promise<void>;
  onRefreshSpotifyPlaying: () => Promise<SpotifyCurrentlyPlaying | null>;
  followSpotifyNonce: number;
  onStageFullscreenChange?: (isStage: boolean) => void;
  onSwitchToTeleprompter?: () => void;
}

interface SearchOutcome {
  tracks: LrclibTrack[];
  error: string | null;
}

/**
 * Detects whether a string pasted or typed into the unified top bar is a YouTube URL
 * or raw 11-character YouTube video ID without mistaking ordinary 11-letter words
 * (such as "imagination") for a video ID.
 */
function detectSmartYouTubeId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
    const looksLikeId =
      /[0-9_-]/.test(trimmed) || (/[a-z]/.test(trimmed) && /[A-Z]/.test(trimmed));
    return looksLikeId ? trimmed : null;
  }

  return extractYouTubeVideoId(trimmed);
}

function normalizeMatchField(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\(\[\{][^)\]}]*(official|lyric|lyrics|video|audio|ver\.?|version|mv|live)[^)\]}]*[\)\]\}]/gi, ' ')
    .replace(/[^a-z0-9\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function scoreTrackMatch(
  track: LrclibTrack,
  targetTitle: string,
  targetArtist: string,
  targetDurationSec?: number
): number {
  let score = 0;
  const hasRealSync = Boolean(
    track.syncedLyrics && /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(track.syncedLyrics)
  );
  // Real synced LRC always outranks plain unsynced lyrics so karaoke stays in sync with audio
  if (hasRealSync) score += 1000;
  else if (track.plainLyrics) score += 0;
  if (track.instrumental) score -= 2000;

  const tLower = normalizeMatchField(track.trackName);
  const aLower = normalizeMatchField(track.artistName);
  const qTitle = normalizeMatchField(targetTitle);
  const qArtist = normalizeMatchField(targetArtist);

  // Score both normal (`Artist - Title`) and swapped (`Title - Artist`) YouTube orderings
  let normalMatch = 0;
  if (qTitle && tLower) {
    if (tLower === qTitle) normalMatch += 45;
    else if (tLower.includes(qTitle) || qTitle.includes(tLower)) normalMatch += 28;
  }
  if (qArtist && aLower) {
    if (aLower === qArtist) normalMatch += 35;
    else if (aLower.includes(qArtist) || qArtist.includes(aLower)) normalMatch += 22;
  }

  let swappedMatch = 0;
  if (qTitle && aLower && qArtist && tLower) {
    const titleMatchesArtist = aLower === qTitle || aLower.includes(qTitle) || qTitle.includes(aLower);
    const artistMatchesTitle = tLower === qArtist || tLower.includes(qArtist) || qArtist.includes(tLower);
    if (titleMatchesArtist && artistMatchesTitle) {
      swappedMatch += 60;
    }
  }

  // Combined fallback when channel author is an uploader (e.g. "cezca") and query had both artist+title
  const combinedQuery = `${qArtist} ${qTitle}`.trim();
  if (normalMatch === 0 && swappedMatch === 0 && combinedQuery) {
    if (tLower && combinedQuery.includes(tLower)) normalMatch += 20;
    if (aLower && combinedQuery.includes(aLower)) normalMatch += 20;
  }

  // Slight preference for canonical clean track names without uploader-swapped `"Artist - Song"` titles
  if (track.trackName.includes(' - ')) {
    score -= 12;
  }

  score += Math.max(normalMatch, swappedMatch);

  if (targetDurationSec && targetDurationSec > 0) {
    const dur = track.duration;
    if (typeof dur === 'number' && dur > 0) {
      if (dur < 20 || dur > Math.max(900, targetDurationSec * 2.5)) {
        score -= 120;
      } else {
        const diff = Math.abs(dur - targetDurationSec);
        if (diff <= 5) score += 80;
        else if (diff <= 10) score += 55;
        else if (diff <= 20) score += 25;
        else if (diff <= 35) score += 5;
        else score -= 50;
      }
    } else {
      score -= 15;
    }
  }
  return score;
}

async function fetchLyricsResilient(
  query: string,
  opts?: {
    signal?: AbortSignal;
    artistGuess?: string;
    titleGuess?: string;
  }
): Promise<SearchOutcome> {
  const trimmed = query.trim();
  if (!trimmed) return { tracks: [], error: null };

  let serverErrorMsg: string | null = null;

  // Layer 1: Next.js IPv4 server proxy
  try {
    const res = await fetch(`/api/lyrics/search?q=${encodeURIComponent(trimmed)}`, {
      signal: opts?.signal,
    });
    const data = (await res.json()) as {
      tracks?: LrclibTrack[];
      error?: string;
      debugStatus?: number;
    };

    if (res.ok) {
      const tracks = (data.tracks ?? []).filter(
        (t) => Boolean(t.syncedLyrics || t.plainLyrics)
      );
      if (tracks.length > 0) {
        return { tracks, error: null };
      }
    } else {
      serverErrorMsg = data.error ?? `Status ${res.status}`;
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    serverErrorMsg = err instanceof Error ? err.message : 'Koneksi ke proksi server gagal';
  }

  // Layer 2: Direct browser LRCLIB retry using X-User-Agent when server proxy errored
  if (serverErrorMsg) {
    try {
      const directRes = await fetch(
        `https://lrclib.net/api/search?q=${encodeURIComponent(trimmed)}`,
        {
          headers: {
            'X-User-Agent': 'DugonginAja/1.0.0 (https://dugonginaja.vercel.app)',
            Accept: 'application/json',
          },
          signal: opts?.signal,
        }
      );
      if (directRes.ok) {
        const raw = (await directRes.json()) as LrclibTrack[];
        const tracks = (Array.isArray(raw) ? raw : []).filter(
          (t) => Boolean(t.syncedLyrics || t.plainLyrics)
        );
        if (tracks.length > 0) {
          return { tracks, error: null };
        }
        serverErrorMsg = null;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
    }
  }

  // Layer 3: Secondary free provider (lyrics.ovh) when artist + title can be inferred
  let artist = opts?.artistGuess?.trim() ?? '';
  let title = opts?.titleGuess?.trim() ?? '';
  if ((!artist || !title) && trimmed.includes(' - ')) {
    const parts = trimmed.split(/\s+-\s+/);
    artist = parts[0]?.trim() ?? '';
    title = parts.slice(1).join(' ').trim();
  }

  if (artist && title) {
    try {
      const fbRes = await fetch(
        `/api/lyrics/fallback?artist=${encodeURIComponent(artist)}&title=${encodeURIComponent(title)}`,
        { signal: opts?.signal }
      );
      if (fbRes.ok) {
        const fbData = (await fbRes.json()) as { tracks?: LrclibTrack[] };
        if ((fbData.tracks ?? []).length > 0) {
          return { tracks: fbData.tracks!, error: null };
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
    }
  }

  return {
    tracks: [],
    error: serverErrorMsg
      ? `Gagal memuat lirik (${serverErrorMsg}). Anda tetap dapat menempel lirik manual di Pengaturan.`
      : null,
  };
}

export default function KaraokeView({
  theme,
  onToggleTheme,
  selectedLang,
  onSelectLang,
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
  restoredHistory,
  onRecordHistory,
  isSpotifyConnected,
  isSpotifyPremium,
  spotifyCurrentlyPlaying,
  onRefreshSpotifyPlaying,
  followSpotifyNonce,
  onStageFullscreenChange,
  onSwitchToTeleprompter,
}: KaraokeViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [viewState, setViewState] = useState<'home' | 'results' | 'stage'>('home');
  const [homeTab, setHomeTab] = useState<'popular' | 'spotify'>('popular');
  const [popularCategory, setPopularCategory] = useState<'Semua' | 'K-Pop' | 'J-Pop' | 'T-Pop' | 'OPM' | 'Barat' | 'Latin'>('Semua');
  const [stageBackground, setStageBackground] = useState<'video_blur' | 'ambient' | 'plain'>('video_blur');
  const [ytFilter, setYtFilter] = useState<'all' | 'official'>('all');
  const [ytResults, setYtResults] = useState<YouTubeSearchResult[]>([]);
  const [previewResult, setPreviewResult] = useState<YouTubeSearchResult | null>(null);
  const [ytSearching, setYtSearching] = useState(false);
  const [ytSearchError, setYtSearchError] = useState<string | null>(null);
  const [lyricsOnlyOpen, setLyricsOnlyOpen] = useState(false);
  const [lyricsOnlyTracks, setLyricsOnlyTracks] = useState<LrclibTrack[]>([]);
  const [lyricsOnlyLoading, setLyricsOnlyLoading] = useState(false);
  const [lyricsOnlyError, setLyricsOnlyError] = useState<string | null>(null);
  const [lyricsSelectError, setLyricsSelectError] = useState<string | null>(null);
  const [resolvingLink, setResolvingLink] = useState(false);
  const searchAbortRef = useRef<AbortController | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [versionMenuOpen, setVersionMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editingWord, setEditingWord] = useState<{
    word: AlignedWord;
    rect: { top: number; left: number; width: number };
  } | null>(null);

  const initialDemo = DEMO_LRC_TRACKS[0];
  const [rawLyricsText, setRawLyricsText] = useState<string>(initialDemo.lrc);
  const [trackMeta, setTrackMeta] = useState<{
    id: number | null;
    title: string;
    artist: string;
    isSynced: boolean;
    durationSec: number;
    artworkUrl: string | null;
    spotifyUri: string | null;
  }>({
    id: null,
    title: initialDemo.title,
    artist: initialDemo.artist,
    isSynced: true,
    durationSec: initialDemo.durationSec,
    artworkUrl: null,
    spotifyUri: null,
  });

  const [versionMatches, setVersionMatches] = useState<LrclibTrack[]>([]);

  const [parsedLines, setParsedLines] = useState<ParsedLyricLine[]>(() =>
    parseLrcLyrics(initialDemo.lrc, initialDemo.durationSec).lines
  );
  const [processedLines, setProcessedLines] = useState<ProcessedLyricLine[]>([]);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(
    null
  );

  const [showOriginalAbove, setShowOriginalAbove] = useState(true);

  const [syncSource, setSyncSource] = useState<KaraokeSyncSource>('timer');
  const [playbackTime, setPlaybackTime] = useState(0);
  const [durationSec, setDurationSec] = useState(initialDemo.durationSec);
  const [isPlaying, setIsPlaying] = useState(false);
  const [offsetSec, setOffsetSec] = useState(0);

  const [volume, setVolume] = useState<number>(85);
  const [muted, setMuted] = useState<boolean>(false);

  const timerStartRef = useRef<number>(0);
  const timerBaseSecRef = useRef<number>(0);
  const timerRafRef = useRef<number | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState<string | null>(null);

  const ytPlayerRef = useRef<YouTubePlayerHandle | null>(null);
  const [ytSourceUrl, setYtSourceUrl] = useState('');
  const [ytVideoId, setYtVideoId] = useState('');
  const activeResolvedRef = useRef<{
    title: string;
    artist: string;
    durationSeconds: number;
    artworkUrl: string | null;
    spotifyUri: string | null;
  } | null>(null);
  const companionTrackIdRef = useRef<string | null>(null);
  const lastFollowNonceRef = useRef<number>(0);
  const [ytVisible, setYtVisible] = useState(true);
  const [ytError, setYtError] = useState<string | null>(null);
  const [ytStatus, setYtStatus] = useState<string | null>(null);
  const ytDurationRef = useRef<number>(0);

  const downloadMenuRef = useRef<HTMLDivElement | null>(null);
  const versionMenuRef = useRef<HTMLDivElement | null>(null);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lastScrolledIdxRef = useRef<number>(-1);
  const restoredSeqRef = useRef<string | null>(null);

  // Restore saved volume & mute preference from localStorage
  useEffect(() => {
    try {
      const savedVol = window.localStorage.getItem(KARAOKE_VOLUME_KEY);
      const savedMuted = window.localStorage.getItem(KARAOKE_MUTED_KEY);
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
          setVolume(parsed);
        }
      }
      if (savedMuted === 'true') {
        setMuted(true);
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  // Persist volume & sync to HTML5 audio element
  useEffect(() => {
    try {
      window.localStorage.setItem(KARAOKE_VOLUME_KEY, String(volume));
      window.localStorage.setItem(KARAOKE_MUTED_KEY, String(muted));
    } catch {
      // Ignore storage error
    }
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volume / 100));
      audioRef.current.muted = muted || volume === 0;
    }
  }, [volume, muted, audioUrl]);

  useEffect(() => {
    return () => {
      if (timerRafRef.current !== null) cancelAnimationFrame(timerRafRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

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

  useEffect(() => {
    const cancelToken: BatchCancelToken = { cancelled: false };

    if (parsedLines.length === 0) {
      setProcessedLines([]);
      setBatchProgress(null);
      return;
    }

    setBatchProgress({ done: 0, total: parsedLines.length });

    processLyricsInBatches(
      parsedLines,
      selectedLang,
      (done, total) => {
        if (!cancelToken.cancelled) {
          setBatchProgress({ done, total });
        }
      },
      cancelToken,
      protectEntities,
      readingStyle,
      convertEnglishInMixed
    )
      .then((res) => {
        if (cancelToken.cancelled) return;
        setProcessedLines(res);
        setBatchProgress(null);
      })
      .catch(() => {
        if (!cancelToken.cancelled) {
          setBatchProgress(null);
        }
      });

    return () => {
      cancelToken.cancelled = true;
    };
  }, [parsedLines, selectedLang, protectEntities, readingStyle, convertEnglishInMixed]);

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
        filter === 'official'
          ? `${trimmed} official audio`
          : trimmed;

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
          console.error('[KaraokeView] /api/youtube/search failed:', errMsg);
          setYtSearchError(errMsg);
          setYtResults([]);
          return;
        }

        setYtResults(Array.isArray(data.results) ? data.results : []);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        const errMsg =
          err instanceof Error ? err.message : 'Gagal menghubungi layanan pencarian YouTube.';
        console.error('[KaraokeView] /api/youtube/search failed:', errMsg);
        setYtSearchError(errMsg);
        setYtResults([]);
      } finally {
        if (!controller.signal.aborted) {
          setYtSearching(false);
        }
      }
    },
    [ytFilter]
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
    if (syncSource !== 'timer' || !isPlaying) {
      if (timerRafRef.current !== null) cancelAnimationFrame(timerRafRef.current);
      return;
    }

    timerStartRef.current = performance.now();

    const tick = (now: number) => {
      const elapsed = (now - timerStartRef.current) / 1000;
      const next = timerBaseSecRef.current + elapsed;
      if (next >= durationSec) {
        setPlaybackTime(durationSec);
        timerBaseSecRef.current = durationSec;
        setIsPlaying(false);
        return;
      }
      setPlaybackTime(next);
      timerRafRef.current = requestAnimationFrame(tick);
    };

    timerRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (timerRafRef.current !== null) cancelAnimationFrame(timerRafRef.current);
    };
  }, [syncSource, isPlaying, durationSec]);

  useEffect(() => {
    if (syncSource !== 'audio' || !isPlaying) return;
    const interval = setInterval(() => {
      if (audioRef.current) {
        setPlaybackTime(audioRef.current.currentTime);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [syncSource, isPlaying]);

  const handleSmartFallbackToYouTube = useCallback(async () => {
    const info = activeResolvedRef.current;
    if (!info) return;
    setYtStatus('Mencari video musik terdekat...');
    const match = await findClosestYouTubeTrack(
      info.artist,
      info.title,
      info.durationSeconds
    );
    if (match) {
      setSyncSource('youtube');
      setYtVideoId(match.videoId);
      setYtSourceUrl(`https://www.youtube.com/watch?v=${match.videoId}`);
      setYtVisible(true);
      ytDurationRef.current = match.durationSeconds;
      if (!info.durationSeconds && match.durationSeconds > 0) {
        setDurationSec(match.durationSeconds);
      }
      setYtStatus(null);
    } else {
      setSyncSource('timer');
      setYtStatus('Audio otomatis belum ditemukan. Anda tetap bisa bernyanyi dengan timer.');
    }
  }, []);

  const smartPlayer = useSmartAudioPlayer({
    isSpotifyConnected,
    isPremium: isSpotifyPremium,
    active: syncSource === 'spotify',
    volume,
    muted,
    onTimeUpdate: setPlaybackTime,
    onPlayingChange: setIsPlaying,
    onDurationChange: (dur) => {
      if (dur > 0) setDurationSec(dur);
    },
    onSilentFallbackToYouTube: handleSmartFallbackToYouTube,
  });

  const stopAllPlayback = useCallback(() => {
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
    }
    ytPlayerRef.current?.pause();
    smartPlayer.pause();
  }, [smartPlayer]);

  const loadRawLyrics = useCallback(
    (
      raw: string,
      title: string,
      artist: string,
      fallbackDuration?: number | null,
      trackId: number | null = null,
      preserveExternalPlayback = false,
      extraMeta?: { artworkUrl?: string | null; spotifyUri?: string | null }
    ) => {
      if (!preserveExternalPlayback) {
        stopAllPlayback();
        setPlaybackTime(0);
        timerBaseSecRef.current = 0;
      }
      const parsed = parseLrcLyrics(raw, fallbackDuration);
      setRawLyricsText(raw);
      setParsedLines(parsed.lines);
      setTrackMeta((prev) => ({
        id: trackId,
        title,
        artist,
        isSynced: parsed.isSynced,
        durationSec: parsed.estimatedDurationSec,
        artworkUrl:
          extraMeta?.artworkUrl !== undefined
            ? extraMeta.artworkUrl
            : preserveExternalPlayback
              ? prev.artworkUrl
              : null,
        spotifyUri:
          extraMeta?.spotifyUri !== undefined
            ? extraMeta.spotifyUri
            : preserveExternalPlayback
              ? prev.spotifyUri
              : null,
      }));
      if (!preserveExternalPlayback || durationSec <= 0) {
        setDurationSec(parsed.estimatedDurationSec);
      }
      lastScrolledIdxRef.current = -1;
    },
    [stopAllPlayback, durationSec]
  );

  const handleSelectLrclibTrack = useCallback(
    (track: LrclibTrack, allVersions?: LrclibTrack[], preservePlayback = false) => {
      setViewState('stage');
      setLyricsSelectError(null);
      const raw = track.syncedLyrics || track.plainLyrics || '';
      if (!raw.trim()) {
        setLyricsSelectError(
          track.instrumental
            ? 'Lagu ini ditandai sebagai instrumental dan tidak memiliki lirik.'
            : 'Lagu ini belum memiliki data lirik.'
        );
        return;
      }
      if (!preservePlayback) {
        setYtVideoId('');
        setYtSourceUrl('');
        setYtStatus(null);
        setYtError(null);
        if (audioUrl) {
          URL.revokeObjectURL(audioUrl);
          setAudioUrl(null);
        }
        setAudioFileName(null);
        setSyncSource('timer');
      }
      if (allVersions) {
        setVersionMatches(allVersions);
      }
      loadRawLyrics(
        raw,
        track.trackName,
        track.artistName,
        track.duration,
        track.id,
        preservePlayback
      );
    },
    [loadRawLyrics, audioUrl]
  );

  const handleSelectYouTubeResult = useCallback(
    async (item: YouTubeSearchResult) => {
      stopAllPlayback();
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      }
      setAudioFileName(null);
      setViewState('stage');
      setSyncSource('youtube');
      setYtError(null);
      setLyricsSelectError(null);
      setYtSourceUrl(`https://www.youtube.com/watch?v=${item.videoId}`);
      setYtVideoId(item.videoId);
      setYtVisible(true);
      setPlaybackTime(0);
      timerBaseSecRef.current = 0;
      ytDurationRef.current = item.durationSeconds;
      if (item.durationSeconds > 0) {
        setDurationSec(item.durationSeconds);
      }

      const cleaned = cleanYouTubeTitle(item.title, item.author);
      const targetTitle = cleaned.titleGuess || cleaned.cleanedTitle || item.title;
      const targetArtist = cleaned.artistGuess || item.author || 'YouTube';
      const primaryQuery = cleaned.cleanedQuery || cleaned.cleanedTitle || item.title;

      setTrackMeta({
        id: null,
        title: targetTitle,
        artist: targetArtist,
        isSynced: true,
        durationSec: item.durationSeconds > 0 ? item.durationSeconds : 180,
        artworkUrl: item.hqThumbnail || item.thumbnail || null,
        spotifyUri: null,
      });
      setYtStatus(`Mencari lirik "${primaryQuery}"...`);

      try {
        let outcome = await fetchLyricsResilient(primaryQuery, {
          artistGuess: targetArtist,
          titleGuess: targetTitle,
        });

        const rawQuery = searchQuery.trim();
        if (
          outcome.tracks.length === 0 &&
          rawQuery &&
          rawQuery.toLowerCase() !== primaryQuery.toLowerCase()
        ) {
          outcome = await fetchLyricsResilient(rawQuery, {
            artistGuess: targetArtist,
            titleGuess: targetTitle,
          });
        }

        if (outcome.tracks.length === 0) {
          setVersionMatches([]);
          setParsedLines([]);
          setRawLyricsText('');
          setYtStatus(
            outcome.error ??
              `Lirik untuk "${targetTitle}" belum ditemukan. Anda tetap bisa memutar video atau menempel lirik di Pengaturan.`
          );
          return;
        }

        const sorted = [...outcome.tracks].sort(
          (a, b) =>
            scoreTrackMatch(b, targetTitle, targetArtist, item.durationSeconds || undefined) -
            scoreTrackMatch(a, targetTitle, targetArtist, item.durationSeconds || undefined)
        );
        handleSelectLrclibTrack(sorted[0], sorted, true);
        setYtStatus(null);
      } catch {
        setYtStatus('Gagal mencari lirik untuk video ini. Coba tempel lirik di Pengaturan.');
      }
    },
    [stopAllPlayback, audioUrl, searchQuery, handleSelectLrclibTrack]
  );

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
  }, [searchQuery]);

  const fetchAndApplyLyricsForMeta = useCallback(
    async (
      artist: string,
      title: string,
      durationSeconds: number,
      artworkUrl: string | null,
      spotifyUri: string | null
    ) => {
      const queryMain = `${artist} ${title}`.trim();
      let outcome = await fetchLyricsResilient(queryMain, {
        artistGuess: artist,
        titleGuess: title,
      });

      if (outcome.tracks.length === 0 && title) {
        outcome = await fetchLyricsResilient(title, {
          artistGuess: artist,
          titleGuess: title,
        });
      }

      if (outcome.tracks.length === 0) {
        setVersionMatches([]);
        setParsedLines([]);
        setRawLyricsText('');
        return false;
      }

      const sorted = [...outcome.tracks].sort(
        (a, b) =>
          scoreTrackMatch(b, title, artist, durationSeconds || undefined) -
          scoreTrackMatch(a, title, artist, durationSeconds || undefined)
      );

      handleSelectLrclibTrack(sorted[0], sorted, true);
      setTrackMeta((prev) => ({
        ...prev,
        artworkUrl: artworkUrl ?? prev.artworkUrl,
        spotifyUri: spotifyUri ?? prev.spotifyUri,
      }));
      return true;
    },
    [handleSelectLrclibTrack]
  );

  const handlePlayTrackThroughRouter = useCallback(
    async (resolved: {
      title: string;
      artist: string;
      durationSeconds: number;
      artworkUrl: string | null;
      spotifyUri: string | null;
    }) => {
      stopAllPlayback();
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      }
      setAudioFileName(null);
      setYtVideoId('');
      setYtSourceUrl('');
      setYtError(null);
      setLyricsSelectError(null);
      setPlaybackTime(0);
      timerBaseSecRef.current = 0;
      ytDurationRef.current = resolved.durationSeconds;
      activeResolvedRef.current = resolved;
      companionTrackIdRef.current = null;

      setViewState('stage');
      if (resolved.artworkUrl) {
        setStageBackground('ambient');
      }
      setTrackMeta({
        id: null,
        title: resolved.title,
        artist: resolved.artist,
        isSynced: true,
        durationSec: resolved.durationSeconds > 0 ? resolved.durationSeconds : 180,
        artworkUrl: resolved.artworkUrl,
        spotifyUri: resolved.spotifyUri,
      });
      if (resolved.durationSeconds > 0) {
        setDurationSec(resolved.durationSeconds);
      }
      setYtStatus(`Menyiapkan "${resolved.title}"...`);

      const lyricsTask = fetchAndApplyLyricsForMeta(
        resolved.artist,
        resolved.title,
        resolved.durationSeconds,
        resolved.artworkUrl,
        resolved.spotifyUri
      );

      let playedViaSpotify = false;
      if (smartPlayer.canUseSpotifyPlayback && resolved.spotifyUri) {
        setSyncSource('spotify');
        setStageBackground('ambient');
        setYtStatus('Memutar lewat Spotify...');
        playedViaSpotify = await smartPlayer.playSpotifyUri(resolved.spotifyUri);
      }

      if (!playedViaSpotify) {
        setYtStatus('Mencari audio yang paling cocok...');
        const ytMatch = await findClosestYouTubeTrack(
          resolved.artist,
          resolved.title,
          resolved.durationSeconds
        );
        if (ytMatch) {
          setSyncSource('youtube');
          setYtVideoId(ytMatch.videoId);
          setYtSourceUrl(`https://www.youtube.com/watch?v=${ytMatch.videoId}`);
          setYtVisible(true);
          ytDurationRef.current = ytMatch.durationSeconds;
          if (!resolved.durationSeconds && ytMatch.durationSeconds > 0) {
            setDurationSec(ytMatch.durationSeconds);
          }
        } else {
          setSyncSource('timer');
        }
      }

      const foundLyrics = await lyricsTask;
      if (!foundLyrics) {
        setYtStatus(
          `Lirik untuk "${resolved.title}" belum ditemukan. Anda tetap bisa tempel lirik di Pengaturan.`
        );
      } else {
        setYtStatus(null);
      }
    },
    [stopAllPlayback, audioUrl, fetchAndApplyLyricsForMeta, smartPlayer]
  );

  const handleResolveMusicUrl = useCallback(
    async (rawUrl: string) => {
      const detected = detectMusicPlatformUrl(rawUrl);
      if (!detected) return;

      setResolvingLink(true);
      setViewState('stage');
      setYtError(null);
      setLyricsSelectError(null);
      setYtStatus(
        detected.provider === 'spotify'
          ? 'Membaca tautan Spotify...'
          : 'Membaca tautan Apple Music...'
      );

      try {
        const res = await fetch(
          `/api/music/resolve?url=${encodeURIComponent(detected.url)}`
        );
        const data = (await res.json()) as ResolvedMusicTrack & { error?: string };
        if (!res.ok || !data.title) {
          setYtStatus(
            data.error ?? 'Tautan lagu belum bisa dibaca. Coba cari judulnya di atas.'
          );
          return;
        }
        await handlePlayTrackThroughRouter({
          title: data.title,
          artist: data.artist,
          durationSeconds: data.durationSeconds,
          artworkUrl: data.artworkUrl,
          spotifyUri: data.spotifyUri,
        });
      } catch {
        setYtStatus('Gagal membaca tautan lagu. Periksa koneksi lalu coba lagi.');
      } finally {
        setResolvingLink(false);
      }
    },
    [handlePlayTrackThroughRouter]
  );

  const handleSelectSpotifyTrack = useCallback(
    (track: SpotifyTrackItem) => {
      handlePlayTrackThroughRouter({
        title: track.title,
        artist: track.artist,
        durationSeconds: track.durationSeconds,
        artworkUrl: track.artworkUrl,
        spotifyUri: track.uri,
      });
    },
    [handlePlayTrackThroughRouter]
  );

  const handleSwitchSpotifyToYouTube = useCallback(async () => {
    setSettingsOpen(false);
    await smartPlayer.pause();
    await handleSmartFallbackToYouTube();
  }, [smartPlayer, handleSmartFallbackToYouTube]);

  const handleEnterCompanionMode = useCallback(
    async (snapshot?: SpotifyCurrentlyPlaying | null) => {
      const target = snapshot ?? spotifyCurrentlyPlaying ?? (await onRefreshSpotifyPlaying());
      if (!target) {
        setViewState('stage');
        setYtStatus('Belum ada lagu yang sedang diputar di aplikasi Spotify kamu.');
        return;
      }

      stopAllPlayback();
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      }
      setAudioFileName(null);
      setYtVideoId('');
      setYtSourceUrl('');
      setYtError(null);
      setLyricsSelectError(null);

      companionTrackIdRef.current = target.track.id;
      activeResolvedRef.current = {
        title: target.track.title,
        artist: target.track.artist,
        durationSeconds: target.track.durationSeconds,
        artworkUrl: target.track.artworkUrl,
        spotifyUri: target.track.uri,
      };

      setSyncSource('spotify_companion');
      setViewState('stage');
      if (target.track.artworkUrl) {
        setStageBackground('ambient');
      }
      setIsPlaying(target.isPlaying);
      setPlaybackTime(target.progressMs / 1000);
      setDurationSec(
        target.track.durationSeconds > 0 ? target.track.durationSeconds : 180
      );
      setTrackMeta({
        id: null,
        title: target.track.title,
        artist: target.track.artist,
        isSynced: true,
        durationSec:
          target.track.durationSeconds > 0 ? target.track.durationSeconds : 180,
        artworkUrl: target.track.artworkUrl,
        spotifyUri: target.track.uri,
      });
      setYtStatus(`Menyinkronkan lirik "${target.track.title}"...`);

      const ok = await fetchAndApplyLyricsForMeta(
        target.track.artist,
        target.track.title,
        target.track.durationSeconds,
        target.track.artworkUrl,
        target.track.uri
      );
      setYtStatus(
        ok
          ? null
          : `Lirik untuk "${target.track.title}" belum ditemukan. Anda bisa menempel lirik manual di Pengaturan.`
      );
    },
    [
      spotifyCurrentlyPlaying,
      onRefreshSpotifyPlaying,
      stopAllPlayback,
      audioUrl,
      fetchAndApplyLyricsForMeta,
    ]
  );

  // React to TopBar "Ikuti yang Sedang Diputar" trigger
  useEffect(() => {
    if (followSpotifyNonce > 0 && followSpotifyNonce !== lastFollowNonceRef.current) {
      lastFollowNonceRef.current = followSpotifyNonce;
      handleEnterCompanionMode();
    }
  }, [followSpotifyNonce, handleEnterCompanionMode]);

  // Live 60fps progress interpolation + automatic song-skip detection in Companion Mode
  useEffect(() => {
    if (syncSource !== 'spotify_companion' || !spotifyCurrentlyPlaying) return;

    const current = spotifyCurrentlyPlaying;
    setIsPlaying(current.isPlaying);
    if (current.track.durationSeconds > 0) {
      setDurationSec(current.track.durationSeconds);
    }

    if (
      companionTrackIdRef.current &&
      current.track.id !== companionTrackIdRef.current
    ) {
      handleEnterCompanionMode(current);
      return;
    }

    if (!current.isPlaying) {
      setPlaybackTime(current.progressMs / 1000);
      return;
    }

    let rafId: number | null = null;
    const tick = () => {
      const elapsedMs = Date.now() - current.fetchedAtMs;
      setPlaybackTime(Math.max(0, (current.progressMs + elapsedMs) / 1000));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [syncSource, spotifyCurrentlyPlaying, handleEnterCompanionMode]);

  const autoFetchLyricsForYouTube = useCallback(
    async (videoId: string) => {
      setYtStatus('Mengambil info lagu...');
      try {
        const metaRes = await fetch(
          `/api/youtube/meta?videoId=${encodeURIComponent(videoId)}`
        );
        if (!metaRes.ok) {
          setYtStatus('Video siap. Cari judul lagu di atas jika lirik belum muncul.');
          return;
        }
        const meta = (await metaRes.json()) as {
          cleanedQuery: string;
          cleanedTitle: string;
          artistGuess: string;
          titleGuess: string;
        };

        const query = meta.cleanedQuery || meta.cleanedTitle;
        if (!query) {
          setYtStatus('Video siap. Cari judul lagu di atas.');
          return;
        }

        // Update header/dock title cleanly without touching searchQuery dropdown state
        setTrackMeta((prev) => ({
          ...prev,
          title: meta.titleGuess || meta.cleanedTitle || prev.title,
          artist: meta.artistGuess || 'YouTube',
          artworkUrl: prev.artworkUrl ?? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        }));
        setYtStatus(`Mencari lirik "${query}"...`);

        const outcome = await fetchLyricsResilient(query, {
          artistGuess: meta.artistGuess,
          titleGuess: meta.titleGuess,
        });

        if (outcome.tracks.length === 0) {
          setYtStatus(
            outcome.error ??
              `Lirik untuk "${query}" belum ditemukan. Coba tempel lirik di Pengaturan.`
          );
          return;
        }

        const sorted = [...outcome.tracks].sort(
          (a, b) =>
            scoreTrackMatch(
              b,
              meta.titleGuess || meta.cleanedTitle,
              meta.artistGuess,
              ytDurationRef.current || undefined
            ) -
            scoreTrackMatch(
              a,
              meta.titleGuess || meta.cleanedTitle,
              meta.artistGuess,
              ytDurationRef.current || undefined
            )
        );

        handleSelectLrclibTrack(sorted[0], sorted, true);
        setYtStatus(null);
      } catch {
        setYtStatus('Gagal mengambil lirik otomatis dari tautan YouTube.');
      }
    },
    [handleSelectLrclibTrack]
  );

  const handleLoadYouTube = useCallback(
    (rawInput: string) => {
      const id = detectSmartYouTubeId(rawInput);
      if (!id) return;

      stopAllPlayback();
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      }
      setAudioFileName(null);
      setSyncSource('youtube');
      setYtError(null);
      setYtSourceUrl(rawInput.trim());
      setYtVideoId(id);
      setYtVisible(true);
      setPlaybackTime(0);
      timerBaseSecRef.current = 0;
      ytDurationRef.current = 0;
      autoFetchLyricsForYouTube(id);
    },
    [stopAllPlayback, audioUrl, autoFetchLyricsForYouTube]
  );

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

  const handleLoadDemo = (demo: DemoLrcTrack) => {
    setViewState('stage');
    onSelectLang(demo.lang);
    setVersionMatches([]);
    setYtVideoId('');
    setYtSourceUrl('');
    setYtStatus(null);
    setYtError(null);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setAudioFileName(null);
    setSyncSource('timer');
    loadRawLyrics(demo.lrc, demo.title, demo.artist, demo.durationSec, null);
  };

  const handleApplyPaste = () => {
    if (!pasteText.trim()) return;
    setViewState('stage');
    setVersionMatches([]);
    setYtStatus(null);
    const keepExternal =
      (syncSource === 'youtube' && Boolean(ytVideoId)) ||
      (syncSource === 'audio' && Boolean(audioUrl));
    loadRawLyrics(
      pasteText,
      'Lirik Kustom',
      'Tempel Manual',
      null,
      null,
      keepExternal
    );
    setPasteOpen(false);
  };

  const handleLoadAudioFile = (file: File | undefined) => {
    if (!file) return;
    stopAllPlayback();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const nextUrl = URL.createObjectURL(file);
    setYtVideoId('');
    setYtSourceUrl('');
    setYtStatus(null);
    setYtError(null);
    setAudioUrl(nextUrl);
    setAudioFileName(file.name);
    setSyncSource('audio');
    setPlaybackTime(0);
    setIsPlaying(false);
    setSettingsOpen(false);
  };

  const handleClearAudioFile = () => {
    stopAllPlayback();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setAudioFileName(null);
    setSyncSource('timer');
    setPlaybackTime(0);
    timerBaseSecRef.current = 0;
  };

  const displayLines = useMemo(
    () =>
      processedLines.map((line) => ({
        ...line,
        tokens: applyCustomDictToTokens(line.tokens, customDict),
      })),
    [processedLines, customDict]
  );

  const activeLineIdx = useMemo(
    () => findActiveLineIndex(displayLines, playbackTime, offsetSec),
    [displayLines, playbackTime, offsetSec]
  );

  // Notify Workspace when Stage 3 full-screen mode changes so global chrome hides cleanly
  useEffect(() => {
    onStageFullscreenChange?.(viewState === 'stage');
    return () => {
      onStageFullscreenChange?.(false);
    };
  }, [viewState, onStageFullscreenChange]);

  // Keep desktop preview card in sync with top YouTube result
  useEffect(() => {
    setPreviewResult(ytResults.length > 0 ? ytResults[0] : null);
  }, [ytResults]);

  // Interlude / intro countdown 3-dot progress (only real instrumental gaps > 6s)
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

  // Restore saved history item when selected from Riwayat drawer
  useEffect(() => {
    if (!restoredHistory || restoredHistory.mode !== 'karaoke') return;
    const tokenKey = `${restoredHistory.id}:${restoredHistory.updatedAt}`;
    if (restoredSeqRef.current === tokenKey) return;
    restoredSeqRef.current = tokenKey;

    setViewState('stage');
    loadRawLyrics(
      restoredHistory.sourceText,
      restoredHistory.title,
      'Riwayat Tersimpan',
      null,
      null
    );
    if (typeof restoredHistory.syncOffsetSec === 'number') {
      setOffsetSec(restoredHistory.syncOffsetSec);
    }
    if (restoredHistory.youtubeUrl) {
      const vid = extractYouTubeVideoId(restoredHistory.youtubeUrl);
      if (vid) {
        setSyncSource('youtube');
        setYtSourceUrl(restoredHistory.youtubeUrl);
        setYtVideoId(vid);
        setYtVisible(true);
      }
    }
  }, [restoredHistory, loadRawLyrics]);

  // Auto-save Karaoke track + YouTube URL + Sync Offset to Riwayat
  useEffect(() => {
    if (!onRecordHistory || !rawLyricsText.trim()) return;
    if (rawLyricsText === initialDemo.lrc && !ytVideoId && offsetSec === 0) return;

    const timer = setTimeout(() => {
      onRecordHistory({
        title: `${trackMeta.title}${trackMeta.artist ? ` - ${trackMeta.artist}` : ''}`,
        sourceText: rawLyricsText,
        youtubeUrl: ytVideoId ? ytSourceUrl || `https://youtu.be/${ytVideoId}` : undefined,
        syncOffsetSec: offsetSec,
      });
    }, 1200);
    return () => clearTimeout(timer);
  }, [
    onRecordHistory,
    rawLyricsText,
    trackMeta.title,
    trackMeta.artist,
    ytVideoId,
    ytSourceUrl,
    offsetSec,
    initialDemo.lrc,
  ]);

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

  useEffect(() => {
    if (activeLineIdx < 0 || activeLineIdx === lastScrolledIdxRef.current) return;
    lastScrolledIdxRef.current = activeLineIdx;
    const el = lineRefs.current[activeLineIdx];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLineIdx]);

  const handleTogglePlay = () => {
    if (syncSource === 'timer') {
      if (isPlaying) {
        timerBaseSecRef.current = playbackTime;
        setIsPlaying(false);
      } else {
        if (playbackTime >= durationSec - 0.1) {
          timerBaseSecRef.current = 0;
          setPlaybackTime(0);
        } else {
          timerBaseSecRef.current = playbackTime;
        }
        setIsPlaying(true);
      }
      return;
    }

    if (syncSource === 'audio') {
      const audio = audioRef.current;
      if (!audio || !audioUrl) return;
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        audio.play().catch(() => {});
        setIsPlaying(true);
      }
      return;
    }

    if (syncSource === 'youtube') {
      if (!ytVideoId) return;
      if (isPlaying) {
        ytPlayerRef.current?.pause();
      } else {
        ytPlayerRef.current?.play();
      }
      return;
    }

    if (syncSource === 'spotify') {
      smartPlayer.togglePlay();
    }
  };

  const handleSeekToTime = useCallback(
    (targetPlaybackSec: number) => {
      if (syncSource === 'spotify_companion') return;
      const clamped = Math.max(0, Math.min(durationSec, targetPlaybackSec));
      setPlaybackTime(clamped);

      if (syncSource === 'timer') {
        timerBaseSecRef.current = clamped;
        timerStartRef.current = performance.now();
      } else if (syncSource === 'audio' && audioRef.current) {
        audioRef.current.currentTime = clamped;
      } else if (syncSource === 'youtube') {
        ytPlayerRef.current?.seekTo(clamped);
      } else if (syncSource === 'spotify') {
        smartPlayer.seekTo(clamped);
      }
    },
    [durationSec, syncSource, smartPlayer]
  );

  const handleClickLine = (line: ProcessedLyricLine) => {
    const targetTime = Math.max(0, line.timeSec - offsetSec);
    handleSeekToTime(targetTime);
    if (!isPlaying && syncSource === 'timer') {
      lastScrolledIdxRef.current = line.id;
    }
  };

  const handleToggleMute = () => {
    if (muted || volume === 0) {
      setMuted(false);
      if (volume === 0) setVolume(50);
    } else {
      setMuted(true);
    }
  };

  const handleVolumeSlider = (val: number) => {
    setVolume(val);
    if (val > 0 && muted) {
      setMuted(false);
    }
  };

  const handleSelectPopularCard = useCallback(
    (card: PopularSongCard) => {
      onSelectLang(card.lang);
      handleSelectYouTubeResult({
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
      });
    },
    [onSelectLang, handleSelectYouTubeResult]
  );

  const filteredPopularCards = useMemo(
    () =>
      popularCategory === 'Semua'
        ? POPULAR_SONG_CARDS
        : POPULAR_SONG_CARDS.filter((c) => c.category === popularCategory),
    [popularCategory]
  );

  const audioSourceLabel =
    syncSource === 'spotify'
      ? 'Spotify'
      : syncSource === 'spotify_companion'
        ? 'Spotify Live'
        : syncSource === 'youtube'
          ? 'YouTube'
          : syncSource === 'audio'
            ? 'File Lokal'
            : 'Panduan Waktu';

  const hasLoadedSong = displayLines.length > 0 || versionMatches.length > 0;
  const isLightStage = theme === 'light';

  return (
    <section
      aria-label="Mode Karaoke dan Lirik Tersinkronisasi"
      className={
        viewState === 'stage'
          ? `relative flex h-dvh w-full flex-col overflow-hidden transition-colors duration-300 ${
              isLightStage
                ? 'bg-[#FFFDF9] text-[#071B2B]'
                : 'bg-[#071B2B] text-[#FFFDF9]'
            }`
          : 'relative flex min-h-[calc(100dvh-72px)] flex-col bg-transparent'
      }
    >
      {/* Top Ocean Glass Search Bar (only shown on Home & Results; Stage 3 uses dedicated minimal bar) */}
      {viewState !== 'stage' ? (
        <div className="relative z-10 mx-auto w-full max-w-5xl px-4 pt-5 pb-2 sm:px-6">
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
              <div className="flex items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface-low)] px-4 py-2 transition-colors focus-within:border-[#167D8D]/60 focus-within:bg-[var(--surface)]">
                <Search
                  size={16}
                  strokeWidth={1.75}
                  className="shrink-0 text-[#167D8D] dark:text-[#B9E4E8]"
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
                  <button
                    type="button"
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
                  </button>
                ) : null}
              </div>
            </form>

            <div className="flex shrink-0 items-center gap-2">
              {searchQuery.trim().length > 0 ? (
                <button
                  type="button"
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
                </button>
              ) : hasLoadedSong ? (
                <button
                  type="button"
                  onClick={() => setViewState('stage')}
                  className="ocean-pill-btn ocean-active-pill inline-flex h-9 items-center gap-1.5 px-3.5 text-xs font-semibold cursor-pointer"
                >
                  <span className="max-w-[140px] truncate">Buka: {trackMeta.title}</span>
                  <ArrowRight size={13} strokeWidth={1.75} />
                </button>
              ) : null}

              <select
                aria-label="Pilih contoh lagu demo"
                value={DEMO_LRC_TRACKS.find((d) => d.title === trackMeta.title)?.id ?? ''}
                onChange={(e) => {
                  const demo = DEMO_LRC_TRACKS.find((d) => d.id === e.target.value);
                  if (demo) handleLoadDemo(demo);
                }}
                className="h-9 shrink-0 cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface-low)] px-3.5 text-xs font-semibold text-[var(--ink)] hover:border-[#167D8D]/45 focus:outline-none"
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
            </div>
          </div>
        </div>
      ) : null}

      {/* Stage 1: Beranda Karaoke */}
      {viewState === 'home' ? (
        <div
          data-testid="karaoke-home"
          className="relative z-10 mx-auto w-full max-w-5xl flex-1 space-y-7 px-4 pt-5 pb-32 sm:px-6 md:pb-16"
        >
          {/* Hero Editorial Header + Trending Pills */}
          <div className="text-center sm:text-left">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--ink)] sm:text-3xl">
              Nyanyi Lagu Favorit,{' '}
              <span className="text-[#167D8D] dark:text-[#B9E4E8]">
                Lafalkan dengan Santai
              </span>
            </h1>
            <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
              Cari lagu populer atau tempel tautan musik untuk panduan baca yang otomatis mengikuti irama.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#167D8D] dark:text-[#B9E4E8]">
                <Sparkles className="h-3.5 w-3.5" />
                Lagi Ramai:
              </span>
              {TRENDING_SEARCH_PILLS.map((pill) => (
                <button
                  key={pill}
                  type="button"
                  onClick={() => {
                    setSearchQuery(pill);
                    runYouTubeSearch(pill, ytFilter);
                  }}
                  className="ocean-pill-btn cursor-pointer border border-[var(--border)] bg-[var(--surface-low)] px-3 py-1 text-xs font-medium text-[var(--ink)] hover:border-[#167D8D]/50 hover:bg-[#167D8D]/10"
                >
                  {pill}
                </button>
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
                  <p className="text-[11px] font-bold tracking-wide text-[#1DB954] uppercase">
                    Sedang diputar di Spotify
                  </p>
                  <p className="truncate text-sm font-bold text-[var(--ink)]">
                    {spotifyCurrentlyPlaying.track.title} — {spotifyCurrentlyPlaying.track.artist}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleEnterCompanionMode(spotifyCurrentlyPlaying)}
                className="ocean-pill-btn ocean-active-pill inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 px-4 text-xs font-semibold"
              >
                <span>Ikuti Lirik</span>
                <ArrowRight size={13} strokeWidth={1.75} />
              </button>
            </div>
          ) : null}

          {/* Primary Switcher: Lagu Populer vs Dari Spotify Kamu */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-low)] p-1">
              <button
                type="button"
                aria-pressed={homeTab === 'popular'}
                onClick={() => setHomeTab('popular')}
                className={`ocean-pill-btn h-8 cursor-pointer px-4 text-xs font-semibold ${
                  homeTab === 'popular'
                    ? 'ocean-active-pill'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                Lagu Populer
              </button>

              {isSpotifyConnected ? (
                <button
                  type="button"
                  aria-pressed={homeTab === 'spotify'}
                  onClick={() => setHomeTab('spotify')}
                  className={`ocean-pill-btn h-8 cursor-pointer px-4 text-xs font-semibold ${
                    homeTab === 'spotify'
                      ? 'ocean-active-pill'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  Dari Spotify Kamu
                </button>
              ) : null}
            </div>

            {homeTab === 'popular' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {(['Semua', 'K-Pop', 'J-Pop', 'T-Pop', 'OPM', 'Barat', 'Latin'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPopularCategory(cat)}
                    className={`ocean-pill-btn cursor-pointer px-3 py-1 text-xs font-semibold ${
                      popularCategory === cat
                        ? 'bg-[#167D8D]/16 text-[#167D8D] ring-1 ring-[#167D8D]/40 dark:bg-[#B9E4E8]/15 dark:text-[#B9E4E8] dark:ring-[#B9E4E8]/35'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {homeTab === 'spotify' && isSpotifyConnected ? (
            <SpotifyLibrarySection onSelectTrack={handleSelectSpotifyTrack} />
          ) : (
            <div className="space-y-7">
              {/* 3x2 Ocean Glass Popular Song Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredPopularCards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleSelectPopularCard(card)}
                    className="reveal-on-scroll ocean-glass group flex cursor-pointer flex-col overflow-hidden rounded-3xl text-left transition-all hover:-translate-y-1.5 hover:-rotate-1 hover:border-[#167D8D]/50"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-[#071B2B]">
                      <img
                        src={`https://i.ytimg.com/vi/${card.thumbnailVideoId}/hqdefault.jpg`}
                        alt={`${card.title} oleh ${card.artist}`}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#071B2B]/85 via-[#071B2B]/20 to-transparent" />
                      <span className="absolute top-3 left-3 rounded-full bg-[#071B2B]/70 px-2.5 py-0.5 text-[11px] font-semibold text-[#B9E4E8] backdrop-blur-md">
                        {card.category}
                      </span>
                      <span className="absolute right-3 bottom-3 rounded-full bg-[#071B2B]/75 px-2.5 py-0.5 font-mono text-[11px] text-[#FFFDF9] backdrop-blur-md">
                        {card.durationText}
                      </span>
                      <span className="absolute bottom-3 left-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#167D8D] text-[#FFFDF9] shadow-lg transition-transform group-hover:scale-110">
                        <Play size={15} className="ml-0.5 fill-current" />
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <p className="truncate text-base font-bold text-[var(--ink)]">
                          {card.title}
                        </p>
                        <p className="truncate text-xs font-medium text-[var(--ink-muted)]">
                          {card.artist}
                        </p>
                      </div>
                      <p className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-low)] px-3 py-2 text-xs font-medium italic text-[#167D8D] dark:text-[#B9E4E8]">
                        &ldquo;{card.previewLine}&rdquo;
                      </p>
                    </div>
                  </button>
                ))}
              </div>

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
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#071B2B] text-[#B9E4E8] shadow-md">
                    <FileText className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="font-display text-base font-bold text-[var(--ink)]">
                      Perlu membaca naskah pidato atau MC?
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                      Gunakan Mode Teleprompter gelap berfokus tinggi dengan kecepatan gulir otomatis.
                    </p>
                  </div>
                </div>
                {onSwitchToTeleprompter ? (
                  <button
                    type="button"
                    onClick={onSwitchToTeleprompter}
                    className="ocean-pill-btn inline-flex shrink-0 cursor-pointer items-center gap-2 border border-[var(--border-strong)] bg-[var(--surface-low)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[#167D8D]/50"
                  >
                    <span>Buka Teleprompter</span>
                    <ArrowRight size={13} />
                  </button>
                ) : null}
              </div>
            </div>
          )}
        </div>
      ) : viewState === 'results' ? (
        <div
          data-testid="karaoke-youtube-results"
          className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pt-3 pb-32 sm:px-6 md:pb-16"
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
            <button
              type="button"
              onClick={() => setViewState('stage')}
              className="ocean-pill-btn cursor-pointer border border-[var(--border-strong)] bg-[var(--surface-low)] px-4 py-1.5 text-xs font-semibold text-[var(--ink)] hover:border-[#167D8D]/50"
            >
              Kembali ke Panggung
            </button>
          </div>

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
                  className={`ocean-pill-btn h-8 cursor-pointer px-3.5 text-xs font-semibold transition-all ${
                    active
                      ? 'ocean-active-pill'
                      : 'border border-[var(--border)] bg-[var(--surface-low)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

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
              <p className="text-sm font-semibold text-[#167D8D] dark:text-[#B9E4E8]">
                {ytSearchError}
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => runYouTubeSearch(searchQuery, ytFilter)}
                  className="ocean-pill-btn ocean-active-pill h-9 cursor-pointer px-4 text-xs font-semibold"
                >
                  Coba Lagi
                </button>
                <button
                  type="button"
                  onClick={handleManualLyricsOnlySearch}
                  className="ocean-pill-btn h-9 cursor-pointer border border-[var(--border-strong)] bg-[var(--surface-low)] px-4 text-xs font-semibold text-[var(--ink)]"
                >
                  Cari hanya lirik
                </button>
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
              {/* Left Column: Ranked 01-10 Results */}
              <ol data-testid="youtube-results-list" className="space-y-2.5">
                {ytResults.map((item, idx) => {
                  const isPreviewed = previewResult?.videoId === item.videoId;
                  return (
                    <li key={item.videoId}>
                      <button
                        type="button"
                        onMouseEnter={() => setPreviewResult(item)}
                        onFocus={() => setPreviewResult(item)}
                        onClick={() => handleSelectYouTubeResult(item)}
                        className={`ocean-glass flex w-full cursor-pointer items-center gap-3 rounded-3xl p-2.5 text-left transition-all hover:-translate-y-0.5 sm:gap-4 sm:p-3 ${
                          isPreviewed
                            ? 'border-[#167D8D]/55 ring-1 ring-[#167D8D]/30'
                            : 'hover:border-[#167D8D]/40'
                        }`}
                      >
                        <span className="w-6 shrink-0 text-center font-mono text-xs font-semibold text-[#167D8D] tabular-nums dark:text-[#B9E4E8]">
                          {String(idx + 1).padStart(2, '0')}
                        </span>

                        <div className="relative aspect-video w-[124px] shrink-0 overflow-hidden rounded-2xl bg-[#071B2B] sm:w-[158px]">
                          <img
                            src={item.thumbnail}
                            alt={item.title}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute right-1.5 bottom-1.5 rounded-full bg-[#071B2B]/80 px-2 py-0.5 font-mono text-[10px] font-medium text-[#FFFDF9] tabular-nums">
                            {item.durationText}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="line-clamp-2 text-sm font-bold leading-snug text-[var(--ink)]">
                            {item.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)]">
                            <span className="max-w-[210px] truncate">{item.author}</span>
                            <span>·</span>
                            <span className="tabular-nums">{item.viewsText}</span>
                            {item.isOfficial ? (
                              <span className="rounded-full bg-[#167D8D]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#167D8D] dark:bg-[#B9E4E8]/15 dark:text-[#B9E4E8]">
                                Official
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>

              {/* Right Column: Sticky Dark Ocean Glass Preview Card (Desktop) */}
              {previewResult ? (
                <aside className="ocean-glass-dark sticky top-24 hidden rounded-3xl p-4 text-[#FFFDF9] lg:block">
                  <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-[#071B2B]">
                    <img
                      src={previewResult.hqThumbnail || previewResult.thumbnail}
                      alt={previewResult.title}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute right-2.5 bottom-2.5 rounded-full bg-[#071B2B]/80 px-2.5 py-0.5 font-mono text-[11px] text-[#B9E4E8]">
                      {previewResult.durationText}
                    </span>
                  </div>

                  <div className="mt-4 space-y-1.5">
                    <span className="inline-block rounded-full bg-[#167D8D]/25 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#B9E4E8]">
                      Pratinjau Pilihan
                    </span>
                    <h3 className="line-clamp-2 font-display text-base font-bold leading-snug text-[#FFFDF9]">
                      {previewResult.title}
                    </h3>
                    <p className="text-xs text-[#B9E4E8]/75">
                      {previewResult.author} · {previewResult.viewsText}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectYouTubeResult(previewResult)}
                    className="ocean-pill-btn ocean-active-pill mt-5 flex w-full cursor-pointer items-center justify-center gap-2 py-3 text-xs font-bold"
                  >
                    <Play size={14} className="fill-current" />
                    <span>Nyanyikan Lagu Ini</span>
                  </button>
                </aside>
              ) : null}
            </div>
          )}

          {/* Explicit bottom fallback: Lyrics-only search without video */}
          <div className="mt-6 space-y-3 border-t border-[var(--border)] pt-4">
            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={handleManualLyricsOnlySearch}
                className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--ink-muted)] underline underline-offset-4 transition-colors hover:text-[#167D8D] dark:hover:text-[#B9E4E8]"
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
                  <p className="px-4 py-3 text-xs font-medium text-[#167D8D] dark:text-[#B9E4E8]">
                    {lyricsOnlyError}
                  </p>
                ) : lyricsOnlyTracks.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-[var(--ink-muted)]">
                    Belum ada lirik yang cocok untuk &ldquo;{searchQuery.trim()}&rdquo;.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border)]">
                    {lyricsOnlyTracks.map((track) => {
                      const hasSync = Boolean(track.syncedLyrics);
                      return (
                        <li key={track.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectLrclibTrack(track, lyricsOnlyTracks, false)}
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
                                  ? 'bg-[#167D8D]/15 text-[#167D8D] dark:bg-[#B9E4E8]/15 dark:text-[#B9E4E8]'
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
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        /* Stage 3: Full-Viewport 100dvh Theme-Aware Ocean Liquid Glass Panggung Karaoke */
        <div
          className={`relative flex h-dvh w-full flex-col overflow-hidden transition-colors duration-300 ${
            isLightStage
              ? 'bg-[#FFFDF9] text-[#071B2B]'
              : 'bg-[#071B2B] text-[#FFFDF9]'
          }`}
        >
          {/* Dynamic Stage Backdrop (Vivid Video Blur / Ambient / Polos) */}
          {stageBackground !== 'plain' &&
          (trackMeta.artworkUrl || ytVideoId) ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              <img
                src={
                  trackMeta.artworkUrl ||
                  `https://i.ytimg.com/vi/${ytVideoId}/hqdefault.jpg`
                }
                alt=""
                className={`h-full w-full object-cover transition-all duration-700 ${
                  isLightStage
                    ? stageBackground === 'video_blur'
                      ? 'scale-125 opacity-25 blur-[72px] saturate-150'
                      : 'scale-110 opacity-15 blur-2xl'
                    : stageBackground === 'video_blur'
                      ? 'scale-125 blur-[64px] saturate-[1.8] brightness-[0.45]'
                      : 'scale-110 opacity-35 blur-2xl'
                }`}
              />
              <div
                className={
                  isLightStage
                    ? 'absolute inset-0 bg-gradient-to-b from-[#FFFDF9]/82 via-[#FFFDF9]/66 to-[#FFFDF9]/90'
                    : 'absolute inset-0 bg-gradient-to-b from-[#071B2B]/40 via-[#071B2B]/28 to-[#071B2B]/78'
                }
              />
            </div>
          ) : (
            <div
              aria-hidden="true"
              className={
                isLightStage
                  ? 'pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(22,125,141,0.12),transparent_65%)]'
                  : 'pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(22,125,141,0.22),transparent_65%)]'
              }
            />
          )}

          {/* Full-Viewport Blurred Background Soundwave Layer Behind Lyrics */}
          <SoundwaveRibbon isPlaying={isPlaying} theme={theme} />

          {/* Single Compact Floating Theme-Aware Ocean Header */}
          <header className="relative z-30 shrink-0 px-3 pt-3 sm:px-6 sm:pt-4">
            <div
              className={`mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 rounded-full px-3 py-2 sm:px-4 ${
                isLightStage ? 'ocean-glass text-[#071B2B]' : 'ocean-glass-dark text-[#FFFDF9]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setViewState('home')}
                  title="Kembali ke Beranda Karaoke"
                  className={`ocean-pill-btn inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 border px-3 text-xs font-semibold ${
                    isLightStage
                      ? 'border-[#0E6370]/25 bg-[#0E6370]/10 text-[#0E6370] hover:bg-[#0E6370]/20'
                      : 'border-[#B9E4E8]/20 bg-[#167D8D]/25 text-[#B9E4E8] hover:bg-[#167D8D]/40'
                  }`}
                >
                  <Home size={13} strokeWidth={1.75} />
                  <span>Beranda</span>
                </button>

                <img
                  src="/logo.jpeg"
                  alt="DugonginAja"
                  className="brand-logo hidden h-8 w-8 shrink-0 rounded-xl sm:block"
                />

                {trackMeta.artworkUrl ? (
                  <img
                    src={trackMeta.artworkUrl}
                    alt={trackMeta.title}
                    className={`hidden h-8 w-8 shrink-0 rounded-full border object-cover sm:block ${
                      isLightStage ? 'border-[#071B2B]/15' : 'border-[#B9E4E8]/25'
                    }`}
                  />
                ) : null}

                <div className="min-w-0">
                  <p
                    className={`truncate font-display text-sm font-bold ${
                      isLightStage ? 'text-[#071B2B]' : 'text-[#FFFDF9]'
                    }`}
                  >
                    {trackMeta.title}
                  </p>
                  <p
                    className={`truncate text-[11px] ${
                      isLightStage ? 'text-[#071B2B]/65' : 'text-[#B9E4E8]/75'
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
                        : 'bg-[#167D8D]/25 text-[#B9E4E8]'
                    }`}
                  >
                    {ytStatus || 'Menyiapkan lagu...'}
                  </span>
                ) : null}

                {/* Custom Ocean Glass Versi Popover */}
                {versionMatches.length > 1 ? (
                  <div ref={versionMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setVersionMenuOpen((v) => !v)}
                      aria-expanded={versionMenuOpen}
                      aria-haspopup="listbox"
                      className={`ocean-pill-btn inline-flex h-8 max-w-[170px] cursor-pointer items-center gap-1.5 border px-3 text-xs font-semibold ${
                        isLightStage
                          ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B] hover:border-[#0E6370]/45'
                          : 'border-[#B9E4E8]/25 bg-[#071B2B]/75 text-[#FFFDF9] hover:border-[#B9E4E8]/50'
                      }`}
                    >
                      <span className="truncate">
                        Versi ({versionMatches.length})
                      </span>
                      <ChevronDown size={12} strokeWidth={1.75} className="shrink-0" />
                    </button>

                    {versionMenuOpen ? (
                      <div
                        role="listbox"
                        aria-label="Pilih versi lirik"
                        className={`animate-dugong-in absolute top-full right-0 z-50 mt-2 max-h-72 w-72 max-w-[calc(100vw-24px)] overflow-y-auto rounded-2xl border p-1.5 shadow-2xl backdrop-blur-2xl ${
                          isLightStage
                            ? 'border-[#167D8D]/25 bg-[#FFFDF9]/96 text-[#071B2B]'
                            : 'border-[#B9E4E8]/20 bg-[#0A2236]/96 text-[#FFFDF9]'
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
                                    : 'bg-[#167D8D]/35 font-bold text-[#FFFDF9]'
                                  : isLightStage
                                    ? 'hover:bg-[#071B2B]/6'
                                    : 'hover:bg-[#167D8D]/20'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate">{m.trackName}</p>
                                <p
                                  className={`truncate text-[10.5px] ${
                                    isLightStage ? 'text-[#071B2B]/60' : 'text-[#B9E4E8]/70'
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
                                        : 'bg-[#67E8F9]/15 text-[#67E8F9]'
                                      : isLightStage
                                        ? 'bg-[#071B2B]/10 text-[#071B2B]/60'
                                        : 'bg-[#FFFDF9]/10 text-[#B9E4E8]/60'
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
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div ref={downloadMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setDownloadMenuOpen((v) => !v)}
                    disabled={displayLines.length === 0}
                    aria-expanded={downloadMenuOpen}
                    className={`ocean-pill-btn inline-flex h-8 cursor-pointer items-center gap-1.5 border px-3 text-xs font-semibold disabled:opacity-40 ${
                      isLightStage
                        ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B] hover:border-[#0E6370]/45'
                        : 'border-[#B9E4E8]/20 bg-[#071B2B]/65 text-[#FFFDF9] hover:border-[#B9E4E8]/40'
                    }`}
                  >
                    <Download
                      size={13}
                      strokeWidth={1.75}
                      className={isLightStage ? 'text-[#0E6370]' : 'text-[#B9E4E8]'}
                    />
                    <span className="hidden sm:inline">Unduh</span>
                    <ChevronDown size={12} strokeWidth={1.75} />
                  </button>

                  {downloadMenuOpen ? (
                    <div
                      className={`animate-dugong-in absolute top-full right-0 z-50 mt-2 w-52 rounded-2xl border py-1.5 shadow-2xl backdrop-blur-2xl ${
                        isLightStage
                          ? 'border-[#167D8D]/25 bg-[#FFFDF9]/96 text-[#071B2B]'
                          : 'border-[#B9E4E8]/20 bg-[#0A2236]/96 text-[#FFFDF9]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleDownloadSubtitle('srt', 'dugong')}
                        className={`w-full cursor-pointer px-3.5 py-2 text-left text-xs ${
                          isLightStage ? 'hover:bg-[#0E6370]/10' : 'hover:bg-[#167D8D]/25'
                        }`}
                      >
                        Subtitel .SRT (Dugong)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadSubtitle('srt', 'bilingual')}
                        className={`w-full cursor-pointer px-3.5 py-2 text-left text-xs ${
                          isLightStage ? 'hover:bg-[#0E6370]/10' : 'hover:bg-[#167D8D]/25'
                        }`}
                      >
                        Subtitel .SRT (Bilingual)
                      </button>
                      <div
                        className={`my-1 border-t ${
                          isLightStage ? 'border-[#071B2B]/10' : 'border-[#B9E4E8]/15'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => handleDownloadSubtitle('lrc', 'dugong')}
                        className={`w-full cursor-pointer px-3.5 py-2 text-left text-xs ${
                          isLightStage ? 'hover:bg-[#0E6370]/10' : 'hover:bg-[#167D8D]/25'
                        }`}
                      >
                        Lirik .LRC (Dugong)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadSubtitle('lrc', 'bilingual')}
                        className={`w-full cursor-pointer px-3.5 py-2 text-left text-xs ${
                          isLightStage ? 'hover:bg-[#0E6370]/10' : 'hover:bg-[#167D8D]/25'
                        }`}
                      >
                        Lirik .LRC (Bilingual)
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Light / Dark Mode Switcher Directly Inside Stage 3 */}
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={isLightStage ? 'Ubah ke mode gelap' : 'Ubah ke mode terang'}
                  title={isLightStage ? 'Mode Gelap' : 'Mode Terang'}
                  className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                    isLightStage
                      ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B] hover:border-[#0E6370]/45'
                      : 'border-[#B9E4E8]/20 bg-[#071B2B]/65 text-[#B9E4E8] hover:border-[#B9E4E8]/45'
                  }`}
                >
                  {isLightStage ? <Moon size={14} /> : <Sun size={14} />}
                </button>

                <button
                  type="button"
                  onClick={() => setViewState(ytResults.length > 0 ? 'results' : 'home')}
                  title="Cari lagu lain"
                  className={`ocean-pill-btn inline-flex h-8 cursor-pointer items-center gap-1.5 border px-3 text-xs font-semibold ${
                    isLightStage
                      ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#0E6370] hover:border-[#0E6370]/45'
                      : 'border-[#B9E4E8]/20 bg-[#071B2B]/65 text-[#B9E4E8] hover:border-[#B9E4E8]/40'
                  }`}
                >
                  <Search size={13} strokeWidth={1.75} />
                  <span className="hidden sm:inline">Cari</span>
                </button>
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
                        : 'bg-[#167D8D]/25 text-[#B9E4E8]'
                    }`}
                  >
                    Menyiapkan baris {batchProgress.done}/{batchProgress.total}...
                  </span>
                ) : null}
              </div>
            ) : null}
          </header>

          {/* Centered Luminous Lyric Stage */}
          <div
            data-testid="karaoke-lyric-scroller"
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
                    isLightStage ? 'text-[#071B2B]/65' : 'text-[#B9E4E8]/75'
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
                              : 'border-[#B9E4E8]/20 bg-[#071B2B]/70 text-[#B9E4E8]'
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
                                      : 'scale-110 bg-[#B9E4E8] shadow-[0_0_8px_#B9E4E8]'
                                    : isLightStage
                                      ? 'bg-[#0E6370]/25'
                                      : 'bg-[#B9E4E8]/25'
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
                        className={`group relative cursor-pointer rounded-3xl px-4 transition-all duration-300 focus:outline-none ${
                          isActive
                            ? isLightStage
                              ? 'my-2 bg-white/78 py-5 opacity-100 shadow-[0_12px_36px_-12px_rgba(7,27,43,0.16)] ring-1 ring-[#0E6370]/25 backdrop-blur-md'
                              : 'my-2 bg-[#167D8D]/20 py-5 opacity-100 shadow-[0_12px_36px_-10px_rgba(2,10,18,0.65)] ring-1 ring-[#67E8F9]/30 backdrop-blur-md'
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
                                  : 'text-sm font-medium text-[#B9E4E8] sm:text-base'
                                : isLightStage
                                  ? 'text-xs text-[#071B2B]/65 sm:text-sm'
                                  : 'text-xs text-[#B9E4E8]/70 sm:text-sm'
                            }`}
                          >
                            {line.originalLine}
                          </p>
                        ) : null}

                        <p
                          className={`mx-auto max-w-3xl break-words tracking-tight transition-all ${
                            isActive
                              ? isLightStage
                                ? 'font-display text-2xl leading-[1.28] font-bold text-[#071B2B] sm:text-4xl'
                                : 'font-display text-2xl leading-[1.28] font-bold text-[#FFFDF9] drop-shadow-[0_0_24px_rgba(185,228,232,0.38)] sm:text-4xl'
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
                                    isLightStage ? 'hover:bg-[#0E6370]/15' : 'hover:bg-[#167D8D]/30'
                                  } ${
                                    tok.word.isCustomOverride
                                      ? isLightStage
                                        ? 'underline decoration-[#0E6370] decoration-dotted underline-offset-4'
                                        : 'underline decoration-[#B9E4E8] decoration-dotted underline-offset-4'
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

                        <div className="mt-2 flex items-center justify-center gap-2 opacity-60 transition-opacity group-hover:opacity-100">
                          <span
                            className={`font-mono text-[10.5px] tabular-nums ${
                              isLightStage ? 'text-[#071B2B]/65' : 'text-[#B9E4E8]/80'
                            }`}
                          >
                            {formatClock(line.timeSec)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSpeakWord(line.originalLine);
                            }}
                            title="Dengar pelafalan baris ini"
                            aria-label="Dengar pelafalan baris ini"
                            className={`inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full focus:outline-none ${
                              isLightStage
                                ? 'text-[#071B2B]/65 hover:bg-[#0E6370]/15 hover:text-[#0E6370]'
                                : 'text-[#B9E4E8]/80 hover:bg-[#167D8D]/30 hover:text-[#FFFDF9]'
                            }`}
                          >
                            <Volume2 size={13} strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Compact Floating Theme-Aware Dock */}
          <div className="relative z-20 shrink-0 px-3 pb-3 sm:px-6 sm:pb-4">
            <aside aria-label="Kontrol Pemutaran Karaoke" className="mx-auto max-w-5xl">
              <div
                className={`rounded-3xl px-4 py-2.5 ${
                  isLightStage ? 'ocean-glass text-[#071B2B]' : 'ocean-glass-dark text-[#FFFDF9]'
                }`}
              >
                <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-[minmax(0,1fr)_minmax(260px,420px)_minmax(0,1fr)]">
                  {/* Left: Song Title + Video / Local Audio Toggle */}
                  <div className="flex min-w-0 items-center justify-between gap-2.5 md:justify-start">
                    <div className="flex min-w-0 flex-col">
                      <span
                        className={`truncate text-xs font-bold sm:text-sm ${
                          isLightStage ? 'text-[#071B2B]' : 'text-[#FFFDF9]'
                        }`}
                      >
                        {trackMeta.title}
                      </span>
                      <span
                        className={`truncate text-[11px] ${
                          isLightStage ? 'text-[#071B2B]/65' : 'text-[#B9E4E8]/75'
                        }`}
                      >
                        {syncSource === 'audio' && audioFileName
                          ? audioFileName
                          : trackMeta.artist}
                      </span>
                    </div>

                    {syncSource === 'youtube' && ytVideoId ? (
                      <button
                        type="button"
                        onClick={() => setYtVisible((v) => !v)}
                        title={ytVisible ? 'Sembunyikan Video' : 'Tampilkan Video'}
                        aria-label={ytVisible ? 'Sembunyikan Video' : 'Tampilkan Video'}
                        className={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                          ytVisible
                            ? isLightStage
                              ? 'border-[#0E6370]/40 bg-[#0E6370]/15 text-[#0E6370]'
                              : 'border-[#B9E4E8]/40 bg-[#167D8D]/40 text-[#FFFDF9]'
                            : isLightStage
                              ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B]/65 hover:text-[#071B2B]'
                              : 'border-[#B9E4E8]/20 bg-[#071B2B]/60 text-[#B9E4E8]/80 hover:text-[#FFFDF9]'
                        }`}
                      >
                        {ytVisible ? (
                          <Video size={14} strokeWidth={1.75} />
                        ) : (
                          <VideoOff size={14} strokeWidth={1.75} />
                        )}
                      </button>
                    ) : null}

                    {syncSource === 'audio' && audioFileName ? (
                      <button
                        type="button"
                        onClick={handleClearAudioFile}
                        title="Hapus file audio lokal"
                        aria-label="Hapus file audio lokal"
                        className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[11px] ${
                          isLightStage
                            ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B]'
                            : 'border-[#B9E4E8]/25 bg-[#071B2B]/70 text-[#B9E4E8] hover:text-[#FFFDF9]'
                        }`}
                      >
                        <FileAudio size={12} strokeWidth={1.75} />
                        <X size={12} strokeWidth={1.75} />
                      </button>
                    ) : null}
                  </div>

                  {/* Center: Seek / Play / Scrubber */}
                  <div className="flex w-full flex-col items-center gap-1">
                    <div className="flex items-center gap-3.5">
                      <button
                        type="button"
                        onClick={() => handleSeekToTime(playbackTime - 5)}
                        title="Mundur 5 detik"
                        aria-label="Mundur 5 detik"
                        className={`cursor-pointer p-1 transition-colors ${
                          isLightStage
                            ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                            : 'text-[#B9E4E8]/80 hover:text-[#FFFDF9]'
                        }`}
                      >
                        <RotateCcw size={16} strokeWidth={1.75} />
                      </button>

                      <button
                        type="button"
                        onClick={handleTogglePlay}
                        disabled={
                          syncSource === 'spotify_companion' ||
                          (syncSource === 'audio' && !audioUrl) ||
                          (syncSource === 'youtube' && !ytVideoId)
                        }
                        aria-label={
                          syncSource === 'spotify_companion'
                            ? 'Mengikuti pemutaran Spotify'
                            : isPlaying
                              ? 'Jeda sinkronisasi'
                              : 'Mulai sinkronisasi'
                        }
                        className="ocean-active-pill flex h-9 w-9 cursor-pointer items-center justify-center rounded-full shadow-lg transition hover:brightness-110 disabled:opacity-40"
                      >
                        {isPlaying ? (
                          <Pause size={15} strokeWidth={1.75} className="fill-current" />
                        ) : (
                          <Play size={15} strokeWidth={1.75} className="ml-0.5 fill-current" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSeekToTime(playbackTime + 5)}
                        title="Maju 5 detik"
                        aria-label="Maju 5 detik"
                        className={`cursor-pointer p-1 transition-colors ${
                          isLightStage
                            ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                            : 'text-[#B9E4E8]/80 hover:text-[#FFFDF9]'
                        }`}
                      >
                        <RotateCw size={16} strokeWidth={1.75} />
                      </button>
                    </div>

                    <div className="flex w-full items-center gap-2">
                      <span
                        className={`shrink-0 font-mono text-[11px] tabular-nums ${
                          isLightStage ? 'text-[#071B2B]/70' : 'text-[#B9E4E8]/80'
                        }`}
                      >
                        {formatClock(playbackTime)}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(1, durationSec)}
                        step={0.1}
                        value={Math.min(playbackTime, durationSec)}
                        onChange={(e) => handleSeekToTime(Number(e.target.value))}
                        aria-label="Posisi waktu lirik"
                        className={`h-1.5 w-full cursor-pointer ${
                          isLightStage ? 'accent-[#0E6370]' : 'accent-[#B9E4E8]'
                        }`}
                      />
                      <span
                        className={`shrink-0 font-mono text-[11px] tabular-nums ${
                          isLightStage ? 'text-[#071B2B]/70' : 'text-[#B9E4E8]/80'
                        }`}
                      >
                        {formatClock(durationSec)}
                      </span>
                    </div>
                  </div>

                  {/* Right: Volume + Pengaturan Sheet/Popover */}
                  <div className="flex shrink-0 items-center justify-between gap-3 md:justify-end">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleToggleMute}
                        aria-label={muted || volume === 0 ? 'Bunyikan audio' : 'Bisukan audio'}
                        title={muted || volume === 0 ? 'Bunyikan' : 'Bisukan'}
                        className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full ${
                          isLightStage
                            ? 'text-[#071B2B]/70 hover:bg-[#0E6370]/12 hover:text-[#0E6370]'
                            : 'text-[#B9E4E8]/80 hover:bg-[#167D8D]/25 hover:text-[#FFFDF9]'
                        }`}
                      >
                        {muted || volume === 0 ? (
                          <VolumeX size={16} strokeWidth={1.75} />
                        ) : (
                          <Volume2 size={16} strokeWidth={1.75} />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={muted ? 0 : volume}
                        onChange={(e) => handleVolumeSlider(Number(e.target.value))}
                        aria-label="Volume audio"
                        className={`h-1.5 w-20 cursor-pointer sm:w-24 ${
                          isLightStage ? 'accent-[#0E6370]' : 'accent-[#B9E4E8]'
                        }`}
                      />
                    </div>

                    <div ref={settingsMenuRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setSettingsOpen((v) => !v)}
                        aria-expanded={settingsOpen}
                        aria-haspopup="dialog"
                        className={`ocean-pill-btn inline-flex h-8 cursor-pointer items-center gap-1.5 border px-3.5 text-xs font-semibold transition-colors ${
                          settingsOpen
                            ? 'border-[#167D8D] bg-[#167D8D] text-[#FFFDF9]'
                            : isLightStage
                              ? 'border-[var(--border-strong)] bg-[var(--surface-low)] text-[#071B2B] hover:border-[#0E6370]/45'
                              : 'border-[#B9E4E8]/25 bg-[#071B2B]/65 text-[#FFFDF9] hover:border-[#B9E4E8]/45'
                        }`}
                      >
                        <SlidersHorizontal size={13} strokeWidth={1.75} />
                        <span>Pengaturan</span>
                        {offsetSec !== 0 ? (
                          <span
                            className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                              isLightStage
                                ? 'bg-[#0E6370]/15 text-[#0E6370]'
                                : 'bg-[#B9E4E8]/20 text-[#B9E4E8]'
                            }`}
                          >
                            {formatOffset(offsetSec)}
                          </span>
                        ) : null}
                      </button>

                      {settingsOpen ? (
                        <>
                          {/* Mobile dim backdrop */}
                          <div
                            onClick={() => setSettingsOpen(false)}
                            className="fixed inset-0 z-30 bg-[#071B2B]/55 backdrop-blur-xs md:hidden"
                            aria-hidden="true"
                          />
                          <div
                            role="dialog"
                            aria-label="Pengaturan Karaoke"
                            className={`animate-dugong-in fixed inset-x-0 bottom-0 z-50 max-h-[78dvh] space-y-4 overflow-y-auto rounded-t-3xl border p-5 shadow-2xl backdrop-blur-2xl md:absolute md:inset-x-auto md:right-0 md:bottom-full md:mb-3 md:w-[325px] md:rounded-3xl md:p-4 ${
                              isLightStage
                                ? 'border-[#167D8D]/25 bg-[#FFFDF9]/96 text-[#071B2B]'
                                : 'border-[#B9E4E8]/20 bg-[#0A2236]/96 text-[#FFFDF9]'
                            }`}
                          >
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
                                    : 'border-[#B9E4E8]/25 text-[#B9E4E8]'
                                }`}
                              >
                                Tutup
                              </button>
                            </div>

                            {/* Section 1: Sync Offset */}
                            <div>
                              <p
                                className={`mb-2 text-[11px] font-bold tracking-wide uppercase ${
                                  isLightStage ? 'text-[#0E6370]' : 'text-[#B9E4E8]/80'
                                }`}
                              >
                                Sinkronisasi Lirik (Offset)
                              </p>
                              <div
                                className={`flex items-center justify-between gap-2 rounded-2xl p-1 ${
                                  isLightStage ? 'bg-[#EEF7F8]' : 'bg-[#071B2B]/70'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOffsetSec((o) => Math.round((o - 0.5) * 10) / 10)
                                  }
                                  aria-label="Kurangi offset 0.5 detik"
                                  className={`cursor-pointer rounded-xl px-3 py-1.5 font-mono text-xs ${
                                    isLightStage ? 'hover:bg-[#0E6370]/12' : 'hover:bg-[#167D8D]/30'
                                  }`}
                                >
                                  -0.5s
                                </button>
                                <button
                                  type="button"
                                  data-testid="sync-offset-readout"
                                  onClick={() => setOffsetSec(0)}
                                  title="Klik untuk reset ke +0.0s"
                                  className={`cursor-pointer rounded-xl px-3 py-1 font-mono text-xs font-bold tabular-nums ${
                                    isLightStage
                                      ? 'bg-white text-[#0E6370] shadow-xs'
                                      : 'bg-[#167D8D]/25 text-[#B9E4E8]'
                                  }`}
                                >
                                  {formatOffset(offsetSec)}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOffsetSec((o) => Math.round((o + 0.5) * 10) / 10)
                                  }
                                  aria-label="Tambah offset 0.5 detik"
                                  className={`cursor-pointer rounded-xl px-3 py-1.5 font-mono text-xs ${
                                    isLightStage ? 'hover:bg-[#0E6370]/12' : 'hover:bg-[#167D8D]/30'
                                  }`}
                                >
                                  +0.5s
                                </button>
                              </div>
                            </div>

                            {/* Section 2: Tampilan & Gaya Baca */}
                            <div
                              className={`space-y-2.5 border-t pt-3 ${
                                isLightStage ? 'border-[#071B2B]/10' : 'border-[#B9E4E8]/15'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p
                                  className={`text-[11px] font-bold tracking-wide uppercase ${
                                    isLightStage ? 'text-[#0E6370]' : 'text-[#B9E4E8]/80'
                                  }`}
                                >
                                  Tampilan &amp; Gaya Baca
                                </p>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ${
                                    isLightStage
                                      ? 'bg-[#0E6370]/12 text-[#0E6370]'
                                      : 'bg-[#167D8D]/25 text-[#B9E4E8]'
                                  }`}
                                >
                                  {audioSourceLabel}
                                </span>
                              </div>

                              <div
                                className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2 ${
                                  isLightStage ? 'bg-[#EEF7F8]' : 'bg-[#071B2B]/65'
                                }`}
                              >
                                <span className="text-xs">Latar</span>
                                <div
                                  className={`inline-flex rounded-full border p-0.5 ${
                                    isLightStage
                                      ? 'border-[#071B2B]/12 bg-white'
                                      : 'border-[#B9E4E8]/20 bg-[#071B2B]'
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
                                          ? 'bg-[#167D8D] text-[#FFFDF9]'
                                          : isLightStage
                                            ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                                            : 'text-[#B9E4E8]/70 hover:text-[#FFFDF9]'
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
                                  onClick={handleSwitchSpotifyToYouTube}
                                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs font-medium ${
                                    isLightStage
                                      ? 'bg-[#EEF7F8] hover:bg-[#E2F1F3]'
                                      : 'bg-[#071B2B]/65 hover:bg-[#167D8D]/25'
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-2">
                                    <Video
                                      size={14}
                                      className={isLightStage ? 'text-[#0E6370]' : 'text-[#B9E4E8]'}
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
                                    : 'bg-[#071B2B]/65 hover:bg-[#167D8D]/25'
                                }`}
                              >
                                <span>Tampilkan Lirik Asli</span>
                                <span
                                  className={`h-2.5 w-2.5 rounded-full ${
                                    showOriginalAbove
                                      ? isLightStage
                                        ? 'bg-[#0E6370]'
                                        : 'bg-[#B9E4E8]'
                                      : isLightStage
                                        ? 'bg-[#071B2B]/20'
                                        : 'bg-[#B9E4E8]/25'
                                  }`}
                                />
                              </button>

                              <div
                                className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2 ${
                                  isLightStage ? 'bg-[#EEF7F8]' : 'bg-[#071B2B]/65'
                                }`}
                              >
                                <span className="text-xs">Gaya Baca</span>
                                <div
                                  className={`inline-flex rounded-full border p-0.5 ${
                                    isLightStage
                                      ? 'border-[#071B2B]/12 bg-white'
                                      : 'border-[#B9E4E8]/20 bg-[#071B2B]'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (readingStyle !== 'santai') onToggleReadingStyle();
                                    }}
                                    className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                      readingStyle === 'santai'
                                        ? 'bg-[#167D8D] text-[#FFFDF9]'
                                        : isLightStage
                                          ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                                          : 'text-[#B9E4E8]/70 hover:text-[#FFFDF9]'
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
                                        ? 'bg-[#167D8D] text-[#FFFDF9]'
                                        : isLightStage
                                          ? 'text-[#071B2B]/65 hover:text-[#071B2B]'
                                          : 'text-[#B9E4E8]/70 hover:text-[#FFFDF9]'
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
                                    : 'bg-[#071B2B]/65 hover:bg-[#167D8D]/25'
                                }`}
                              >
                                <span>Pertahankan Nama &amp; Merek</span>
                                <span
                                  className={`h-2.5 w-2.5 rounded-full ${
                                    protectEntities
                                      ? isLightStage
                                        ? 'bg-[#0E6370]'
                                        : 'bg-[#B9E4E8]'
                                      : isLightStage
                                        ? 'bg-[#071B2B]/20'
                                        : 'bg-[#B9E4E8]/25'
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
                                    : 'bg-[#071B2B]/65 hover:bg-[#167D8D]/25'
                                }`}
                              >
                                <span>Ubah Teks Inggris di Lagu Campuran</span>
                                <span
                                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                                    convertEnglishInMixed
                                      ? isLightStage
                                        ? 'bg-[#0E6370]'
                                        : 'bg-[#B9E4E8]'
                                      : isLightStage
                                        ? 'bg-[#071B2B]/20'
                                        : 'bg-[#B9E4E8]/25'
                                  }`}
                                />
                              </button>
                            </div>

                            {/* Section 3: Alternatif Lirik & Audio */}
                            <div
                              className={`space-y-2 border-t pt-3 ${
                                isLightStage ? 'border-[#071B2B]/10' : 'border-[#B9E4E8]/15'
                              }`}
                            >
                              <p
                                className={`text-[11px] font-bold tracking-wide uppercase ${
                                  isLightStage ? 'text-[#0E6370]' : 'text-[#B9E4E8]/80'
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
                                    : 'bg-[#071B2B]/65 hover:bg-[#167D8D]/25'
                                }`}
                              >
                                <FileText
                                  size={14}
                                  className={isLightStage ? 'text-[#0E6370]' : 'text-[#B9E4E8]'}
                                />
                                <span>Tempel Lirik Manual</span>
                              </button>

                              <label
                                className={`flex w-full cursor-pointer items-center gap-2 rounded-2xl px-3 py-2 text-xs font-medium ${
                                  isLightStage
                                    ? 'bg-[#EEF7F8] hover:bg-[#E2F1F3]'
                                    : 'bg-[#071B2B]/65 hover:bg-[#167D8D]/25'
                                }`}
                              >
                                <Upload
                                  size={14}
                                  className={`shrink-0 ${
                                    isLightStage ? 'text-[#0E6370]' : 'text-[#B9E4E8]'
                                  }`}
                                />
                                <span className="truncate">Unggah File MP3 / Audio Lokal</span>
                                <input
                                  type="file"
                                  accept="audio/*"
                                  onChange={(e) => handleLoadAudioFile(e.target.files?.[0])}
                                  className="sr-only"
                                />
                              </label>
                            </div>
                          </div>
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Hidden HTML5 Audio Element */}
      {audioUrl ? (
        <audio
          ref={audioRef}
          src={audioUrl}
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) setDurationSec(dur);
          }}
          onTimeUpdate={(e) => setPlaybackTime(e.currentTarget.currentTime)}
          onEnded={() => setIsPlaying(false)}
          onPause={() => setIsPlaying(false)}
          onPlay={() => setIsPlaying(true)}
        />
      ) : null}

      {/* Persistent YouTube Mini-Player */}
      <YouTubeMiniPlayer
        ref={ytPlayerRef}
        videoId={ytVideoId}
        title={trackMeta.title}
        volume={volume}
        muted={muted}
        theme={theme}
        visible={
          viewState === 'stage' &&
          syncSource === 'youtube' &&
          Boolean(ytVideoId) &&
          ytVisible
        }
        onToggleVisible={() => setYtVisible((v) => !v)}
        onTimeUpdate={(sec) => setPlaybackTime(sec)}
        onPlayingChange={(playing) => setIsPlaying(playing)}
        onDurationChange={(dur) => {
          ytDurationRef.current = dur;
          setDurationSec(dur);
        }}
        onErrorMessage={(msg) => setYtError(msg)}
      />

      {/* Manual Lyrics Modal */}
      {pasteOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071B2B]/65 p-4 backdrop-blur-md"
          onClick={() => setPasteOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Tempel Lirik Manual"
        >
          <div
            className="ocean-glass animate-dugong-in w-full max-w-lg space-y-3 rounded-3xl p-5"
            onClick={(e) => e.stopPropagation()}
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
              <button
                type="button"
                onClick={() => setPasteOpen(false)}
                className="cursor-pointer text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                Tutup
              </button>
            </div>

            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={7}
              placeholder="[00:12.35] Baris lirik pertama&#10;[00:16.80] Baris lirik kedua"
              className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-low)] p-3 font-mono text-xs text-[var(--ink)] focus:border-[#167D8D] focus:outline-none"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasteOpen(false)}
                className="ocean-pill-btn h-9 cursor-pointer border border-[var(--border)] px-4 text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleApplyPaste}
                disabled={!pasteText.trim()}
                className="ocean-pill-btn ocean-active-pill h-9 cursor-pointer px-5 text-xs font-semibold disabled:opacity-40"
              >
                Terapkan Lirik
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {editingWord ? (
        <WordOverridePopover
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
    </section>
  );
}
