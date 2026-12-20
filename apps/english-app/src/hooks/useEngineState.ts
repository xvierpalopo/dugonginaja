'use client';

import { useSyncExternalStore } from 'react';
import {
  getEngineState,
  getServerEngineState,
  subscribeEngineState,
  type EngineState,
} from '@dugongin/phonetic-engine/engine-state';

export function useEngineState(): EngineState {
  return useSyncExternalStore(subscribeEngineState, getEngineState, getServerEngineState);
}

const getEpoch = () => getEngineState().epoch;

export function useEngineEpoch(): number {
  return useSyncExternalStore(subscribeEngineState, getEpoch, () => 0);
}
