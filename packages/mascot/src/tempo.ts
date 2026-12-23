import type { MascotId } from './types';

/** Tempo of each character's victory song in beats per minute, measured from the recording (docs/AUDIO_SFX_SPEC.md §4). */
export const DANCE_BPM: Readonly<Record<MascotId, number>> = { nath: 130, jejes: 128, vanvan: 134.75, zazam: 117.45, dugong: 120 };
