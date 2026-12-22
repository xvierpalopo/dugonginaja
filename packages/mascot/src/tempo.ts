import type { MascotId } from './types';

/** Tempo of each character's victory song in beats per minute, measured from the recording (docs/AUDIO_SFX_SPEC.md §4). */
export const DANCE_BPM: Readonly<Record<MascotId, number>> = { nath: 134.75, jejes: 125, vanvan: 134.75, zazam: 119, dugong: 120 };
