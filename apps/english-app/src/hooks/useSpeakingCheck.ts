'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { EMPTY_CHECK, SpeakingCheck, type SpeakingState } from '@/lib/speaking-check';

/** One speaking check per screen. The microphone is let go when the screen closes. */
export function useSpeakingCheck(onHeard: (percent: number) => void): { check: SpeakingCheck; state: SpeakingState } {
  const latest = useRef(onHeard);
  latest.current = onHeard;
  const [check] = useState(() => new SpeakingCheck({ onHeard: (percent) => latest.current(percent) }));
  const state = useSyncExternalStore(check.subscribe, check.getState, () => EMPTY_CHECK);
  useEffect(() => {
    check.detect();
    return () => check.reset();
  }, [check]);
  return { check, state };
}
