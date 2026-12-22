import type { MascotId } from '@dugongin/mascot';
import type { FlowName } from '@/components/FlowImage';
import type { SoundEvent } from './sound-engine';
import { victoryMusic } from './victory-music';

export interface Celebration {
  art: FlowName;
  title: string;
  note: string;
}

let current: Celebration | null = null;
const listeners = new Set<() => void>();
const set = (next: Celebration | null) => {
  current = next;
  listeners.forEach((fn) => fn());
};

/** Opens the big moment. Call it from the tap that earned it, so the song may play. */
export function celebrate(mascot: MascotId, what: Celebration, chime?: SoundEvent): void {
  victoryMusic.play(mascot, chime);
  set(what);
}
export function endCelebration(): void {
  victoryMusic.stop();
  set(null);
}
export const celebrationStore = {
  subscribe: (fn: () => void) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  get: () => current,
};
