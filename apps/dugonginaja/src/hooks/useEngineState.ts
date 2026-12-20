'use client';

import { useSyncExternalStore } from 'react';
import {
  getEngineState,
  getServerEngineState,
  subscribeEngineState,
  type EngineState,
} from '@dugongin/phonetic-engine/engine-state';

/** Live state of the phonetic engine: phase, download progress, recoverable error and reset epoch. */
export function useEngineState(): EngineState {
  return useSyncExternalStore(subscribeEngineState, getEngineState, getServerEngineState);
}

const getEpoch = () => getEngineState().epoch;

/** Only the reset counter: lets providers re-run dropped work without re-rendering on every download tick. */
export function useEngineEpoch(): number {
  return useSyncExternalStore(subscribeEngineState, getEpoch, () => 0);
}
