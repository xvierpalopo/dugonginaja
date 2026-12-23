export * from '@dugongin/phonetic-engine/types';

import type { YoutubeCandidateCategory } from './karaoke-contracts';
import type {
  OutputToken,
  SourceLanguageCode,
  SourceLanguageSelection,
  TargetReaderEngineProfile,
} from '@dugongin/phonetic-engine/types';

export type OutputDisplayMode = 'reading' | 'soramimi';

export type TranslateTargetLang = 'id' | 'en';

export type LyricSourceId =
  | 'lrclib'
  | 'youtube-manual'
  | 'youtube-music'
  | 'netease'
  | 'qq'
  | 'kugou'
  | 'genius'
  | 'youtube-description'
  | 'youtube-asr'
  | 'lyrics-ovh'
  | 'manual'
  | 'demo';

export type AppMode = 'dokumen' | 'teleprompter' | 'karaoke';

export type KaraokeSyncSource = 'timer' | 'audio' | 'youtube' | 'spotify' | 'spotify_companion';

export type MusicProvider = 'spotify' | 'apple_music';

export interface ResolvedMusicTrack {
  provider: MusicProvider;
  trackId: string | null;
  spotifyUri: string | null;
  title: string;
  artist: string;
  album: string | null;
  durationSeconds: number;
  artworkUrl: string | null;
}

export interface SpotifyUserProfile {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  product: string;
  isPremium: boolean;
}

export interface SpotifyArtistItem {
  id: string;
  name: string;
  genres?: string[];
  artworkUrl?: string | null;
}

export interface SpotifyTrackItem {
  id: string;
  uri: string;
  title: string;
  artist: string;
  album: string | null;
  durationSeconds: number;
  artworkUrl: string | null;
}

export interface SpotifyPlaylistItem {
  id: string;
  name: string;
  ownerName: string;
  trackCount: number;
  artworkUrl: string | null;
}

export interface PaginatedSpotifyTracks {
  items: SpotifyTrackItem[];
  nextUrl: string | null;
  total: number;
}

export interface PaginatedSpotifyPlaylists {
  items: SpotifyPlaylistItem[];
  nextUrl: string | null;
  total: number;
}

export interface QueueTrackItem {
  key: string;
  title: string;
  artist: string;
  durationSeconds: number;
  artworkUrl: string | null;
  spotifyUri?: string | null;
  youtubeVideoId?: string | null;
  lang?: SourceLanguageSelection;
}

export interface SpotifyCurrentlyPlaying {
  track: SpotifyTrackItem;
  isPlaying: boolean;
  progressMs: number;
  fetchedAtMs: number;
}

export interface LrclibTrack {
  id: number;
  trackName: string;
  artistName: string;
  albumName: string | null;
  duration: number | null;
  instrumental: boolean;
  syncedLyrics: string | null;
  plainLyrics: string | null;
  source?: LyricSourceId;
  sourceLabel?: string;
  sourceTier?: 1 | 2 | 3 | 4 | 5;
  /** Measured speed of the video against the studio recording; the lyrics already follow it. */
  tempoRatio?: number;
  titleSimilarity?: number;
}

export interface WordTiming {
  startSec: number;
  endSec: number;
}

export interface ParsedLyricLine {
  id: number;
  timeSec: number;
  originalLine: string;
  isEmpty: boolean;
  /** One entry per whitespace-separated word of `originalLine`, from enhanced-LRC `<mm:ss.xx>` tags */
  wordTimings?: WordTiming[];
}

export interface ProcessedLyricLine extends ParsedLyricLine {
  tokens: OutputToken[];
  ipaText: string;
  hasForeignSound: boolean;
}

export interface TargetReaderProfile extends TargetReaderEngineProfile {
  label: string;
  shortBadge: string;
}

export interface LanguageOption {
  code: SourceLanguageCode;
  shortCode: string;
  label: string;
  nativeName: string;
  espeakVoice: string;
  speechLocale: string;
  sampleText: string;
}

export interface YouTubeSearchResult {
  videoId: string;
  title: string;
  author: string;
  thumbnail: string;
  hqThumbnail: string;
  durationSeconds: number;
  durationText: string;
  views: number;
  viewsText: string;
  isOfficial: boolean;
  category?: YoutubeCandidateCategory;
}
