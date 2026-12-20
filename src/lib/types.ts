export type SourceLanguageCode =
  | 'id'
  | 'es'
  | 'en-us'
  | 'en-gb'
  | 'fr-fr'
  | 'de'
  | 'it'
  | 'ko'
  | 'ja'
  | 'zh'
  | 'th'
  | 'tl';

export type SourceLanguageSelection = 'auto' | SourceLanguageCode;

export type DetectedLanguageId = SourceLanguageCode;

export type StressStyle = 'kapital' | 'bold' | 'clean';

export type ReadingStyle = 'santai' | 'rapi';

export type TargetScript = 'id' | 'ko' | 'ja' | 'en' | 'romaji';

export type OutputDisplayMode = 'reading' | 'soramimi';

export type SoramimiTargetLang =
  | 'id'
  | 'en'
  | 'es'
  | 'fr'
  | 'de'
  | 'it'
  | 'ko'
  | 'ja'
  | 'zh'
  | 'th'
  | 'tl';

export interface SoramimiWordMatch {
  surface: string;
  reading?: string;
  phonemes: string;
}

export interface SoramimiCandidate {
  text: string;
  reading?: string;
  words: SoramimiWordMatch[];
  score: number;
}

export interface SoramimiLineResult {
  targetLang: SoramimiTargetLang;
  inputPhonemes: string;
  candidates: SoramimiCandidate[];
}

export interface SoramimiBatchResult {
  targetLang: SoramimiTargetLang;
  lines: SoramimiLineResult[];
  detectedLanguages: DetectedLanguageId[];
  detectedLabel: string;
  primarySpeechLocale: string;
  durationMs: number;
}

export type TranslateTargetLang = 'id' | 'en';

export type LyricSourceId =
  | 'lrclib'
  | 'youtube-manual'
  | 'netease'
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

export interface TargetReaderEngineProfile {
  id: string;
  modelUrl: string;
  metaUrl: string;
  status: 'active' | 'planned';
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
  g2pEngineLabel: string;
  sampleText: string;
}

export interface SourceToken {
  kind: 'word' | 'punct' | 'space';
  text: string;
  startOffset: number;
  endOffset: number;
  wordIndex: number | null;
  detectedLang?: DetectedLanguageId;
}

export interface G2PWord {
  wordIndex: number;
  surface: string;
  ipa: string;
  lang: DetectedLanguageId;
  nativeReading?: string;
}

export interface ForeignHint {
  ipa: string;
  grapheme: string;
  distance: number;
  tip: string;
}

export interface PhonemePrediction {
  ipa: string;
  grapheme: string;
  isVowel: boolean;
  primaryStress: boolean;
  secondaryStress: boolean;
  foreignScore: number;
  hint: ForeignHint | null;
}

export interface GraphemeSpan {
  text: string;
  ipa: string;
  foreignScore: number;
  hint: ForeignHint | null;
}

export interface SyllableUnit {
  text: string;
  stressed: boolean;
  spans: GraphemeSpan[];
}

export interface AlignedWord {
  wordIndex: number;
  sourceText: string;
  readingText: string;
  detectedLang: DetectedLanguageId;
  isProtectedEntity?: boolean;
  isCustomOverride?: boolean;
  ipa: string;
  syllables: SyllableUnit[];
  hasForeignSound: boolean;
}

export type OutputToken =
  | {
      kind: 'word';
      word: AlignedWord;
    }
  | {
      kind: 'punct' | 'space';
      text: string;
    };

export interface ParagraphResult {
  paragraphIndex: number;
  tokens: OutputToken[];
}

export interface EngineStatus {
  g2pReady: boolean;
  onnxReady: boolean;
  kuromojiState: 'idle' | 'loading' | 'ready' | 'fallback';
  lastInferenceMs: number | null;
  error: string | null;
}

export interface PipelineResult {
  paragraphs: ParagraphResult[];
  sourceParagraphs: SourceToken[][];
  wordCount: number;
  durationMs: number;
  g2pEngineUsed: string;
  detectedLanguages: DetectedLanguageId[];
  detectedLabel: string;
  primarySpeechLocale: string;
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
}
