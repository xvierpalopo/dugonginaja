import type { LyricSourceId } from './types';

/** What the stage can show per line. The translation has its own shared switch in the preferences. */
export interface LyricLayers {
  original: boolean;
  reading: boolean;
  soramimi: boolean;
  /** Lights up the word being sung; needs lyrics with timestamps. */
  words: boolean;
}

export const LYRIC_TEXT_SIZES = [
  { id: 'small', label: 'Kecil', scale: 0.85 },
  { id: 'normal', label: 'Normal', scale: 1 },
  { id: 'large', label: 'Besar', scale: 1.25 },
] as const;
export const MIN_TEXT_SCALE = 0.75;
export const MAX_TEXT_SCALE = 1.45;

export interface StagePrefs {
  layers: LyricLayers;
  textScale: number;
  background: 'video_blur' | 'ambient' | 'plain';
}

export const DEFAULT_STAGE_PREFS: StagePrefs = {
  layers: { original: true, reading: true, soramimi: false, words: true },
  textScale: 1,
  background: 'video_blur',
};

export const clampTextScale = (scale: number): number =>
  Number.isFinite(scale)
    ? Math.round(Math.max(MIN_TEXT_SCALE, Math.min(MAX_TEXT_SCALE, scale)) * 100) / 100
    : 1;

/** Flips one layer. The last layer with lyrics in it stays on: an empty stage helps nobody. */
export function toggleLayer(layers: LyricLayers, key: keyof LyricLayers): LyricLayers {
  const next = { ...layers, [key]: !layers[key] };
  return next.original || next.reading || next.soramimi ? next : layers;
}

/** The two tabs above the lyrics are shortcuts for the main layer. */
export const showReading = (layers: LyricLayers): LyricLayers => ({ ...layers, reading: true, soramimi: false });
export const showSoramimi = (layers: LyricLayers): LyricLayers => ({ ...layers, reading: false, soramimi: true });

/** Reads saved preferences; anything missing or damaged falls back to the default. */
export function parseStagePrefs(raw: string | null): StagePrefs | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Partial<StagePrefs> | null;
    if (!saved || typeof saved !== 'object') return null;
    const base = DEFAULT_STAGE_PREFS;
    const flag = (key: keyof LyricLayers) =>
      typeof saved.layers?.[key] === 'boolean' ? saved.layers[key] : base.layers[key];
    const layers = {
      original: flag('original'),
      reading: flag('reading'),
      soramimi: flag('soramimi'),
      words: flag('words'),
    };
    return {
      layers: layers.original || layers.reading || layers.soramimi ? layers : base.layers,
      textScale: clampTextScale(typeof saved.textScale === 'number' ? saved.textScale : 1),
      background:
        saved.background === 'ambient' || saved.background === 'plain' ? saved.background : base.background,
    };
  } catch {
    return null;
  }
}

/**
 * What the stage says about the lyrics: nothing while all is well. Only the two cases in which the singer
 * has to do or know something get a short note; where the lyrics come from is in the settings.
 */
export function stageNote(source: LyricSourceId | null | undefined, synced: boolean, locked = false): string | null {
  if (source === 'youtube-asr') return 'Subtitle otomatis';
  return synced || locked ? null : 'Lirik teks — ketuk baris untuk sinkron';
}

const SOURCE_NAMES: Record<LyricSourceId, string> = {
  lrclib: 'Pustaka lirik terbuka',
  'youtube-music': 'Lirik resmi YouTube Music',
  'youtube-manual': 'Subtitle dari pengunggah video',
  'youtube-asr': 'Subtitle otomatis YouTube',
  'youtube-description': 'Deskripsi video YouTube',
  netease: 'NetEase Cloud Music',
  qq: 'QQ Music',
  kugou: 'Kugou Music',
  genius: 'Genius',
  'lyrics-ovh': 'Lyrics.ovh',
  manual: 'Lirik milikmu',
  demo: 'Contoh bawaan',
};

export const lyricSourceName = (source: LyricSourceId | null | undefined): string =>
  source ? SOURCE_NAMES[source] : 'Belum ada';

/** How the lyrics are timed, for the settings. */
export function lyricTimingName(source: LyricSourceId | null | undefined, synced: boolean, locked: boolean): string {
  if (locked) return 'mengikuti ketukanmu';
  if (!synced) return 'belum sinkron';
  return source === 'youtube-asr' ? 'bisa kurang tepat' : 'sinkron per baris';
}

/** "3% lebih cepat". `null` when nobody would hear the difference. */
export function tempoText(speed: number): string | null {
  const percent = Math.round((speed - 1) * 1000) / 10;
  if (Math.abs(percent) < 0.3) return null;
  return `${Math.abs(percent).toFixed(1).replace('.0', '').replace('.', ',')}% lebih ${percent > 0 ? 'cepat' : 'lambat'}`;
}
