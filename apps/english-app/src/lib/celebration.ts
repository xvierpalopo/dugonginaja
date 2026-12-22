import type { MascotId } from '@dugongin/mascot';
import type { FlowName } from '@/components/FlowImage';
import type { SoundEvent } from './sound-engine';
import { createStore } from './store';
import { victoryMusic } from './victory-music';

export interface Celebration {
  art: FlowName;
  title: string;
  note: string;
  /** Runs when the learner moves on, not when the page simply changes. */
  onDone?: () => void;
}

export const celebrationStore = createStore<Celebration | null>(null);

/** Opens the big moment. Call it from the tap that earned it, so the song may play. */
export function celebrate(mascot: MascotId, what: Celebration, chime?: SoundEvent): void {
  victoryMusic.play(mascot, chime);
  celebrationStore.set(what);
}
export function endCelebration({ left = false } = {}): void {
  const onDone = celebrationStore.get()?.onDone;
  victoryMusic.stop();
  celebrationStore.set(null);
  if (!left) onDone?.();
}
