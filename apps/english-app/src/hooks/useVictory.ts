import { useSyncExternalStore } from 'react';
import { QUIET_SHOW, victoryMusic, type VictoryState } from '@/lib/victory-music';

export function useVictory(): VictoryState {
  return useSyncExternalStore(victoryMusic.subscribe, victoryMusic.getState, () => QUIET_SHOW);
}
