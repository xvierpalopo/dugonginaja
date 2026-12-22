import { useEffect, useSyncExternalStore } from 'react';
import { createStore } from './store';

/** “Tidak bisa berbicara sekarang”: no microphone for a while, and nothing is lost by it. */
export const CANNOT_SPEAK_MS = 15 * 60_000;

/** Until when. Only in memory: a new visit asks again. */
export const cannotSpeak = createStore(0);
export const pauseSpeaking = (now = Date.now()): void => cannotSpeak.set(now + CANNOT_SPEAK_MS);

export function useCannotSpeak(): boolean {
  const until = useSyncExternalStore(cannotSpeak.subscribe, cannotSpeak.get, () => 0);
  useEffect(() => {
    if (!until) return;
    const timer = setTimeout(() => cannotSpeak.set(0), Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [until]);
  return until > 0;
}
