import { useCallback, useSyncExternalStore } from 'react';
import { normalizeRigSvg, type NormalizedRigSvg } from './normalizeSvg';

/** null = not loaded yet (and always on the server); 'error' = keep the <img> fallback. */
export type RigSvgSnapshot = NormalizedRigSvg | null | 'error';

const store = new Map<string, Exclude<RigSvgSnapshot, null>>();
const listeners = new Map<string, Set<() => void>>();
const inflight = new Set<string>();

function emit(src: string): void {
  listeners.get(src)?.forEach((listener) => listener());
}

function isSameOrigin(src: string): boolean {
  try {
    return new URL(src, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
}

function ensureLoaded(src: string, character?: string): void {
  if (store.has(src) || inflight.has(src)) return;
  // Inline injection is only allowed for our own static assets.
  if (!isSameOrigin(src) || typeof fetch !== 'function') {
    store.set(src, 'error');
    queueMicrotask(() => emit(src));
    return;
  }
  inflight.add(src);
  fetch(src, { credentials: 'same-origin' })
    .then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.text();
    })
    .then((text) => store.set(src, normalizeRigSvg(text, character) ?? 'error'))
    .catch(() => store.set(src, 'error'))
    .finally(() => {
      inflight.delete(src);
      emit(src);
    });
}

const noop = () => {};
const getServerSnapshot = (): RigSvgSnapshot => null;

/**
 * Fetches + normalizes an SVG once per URL (shared by every instance on the page).
 * Server render and hydration see `null`, so the caller renders its <img> fallback first and
 * swaps to inline markup after hydration without a mismatch.
 */
export function useRigSvg(src: string | undefined, character?: string): RigSvgSnapshot {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!src) return noop;
      let set = listeners.get(src);
      if (!set) {
        set = new Set();
        listeners.set(src, set);
      }
      set.add(onChange);
      ensureLoaded(src, character);
      return () => {
        set.delete(onChange);
      };
    },
    [src, character]
  );
  const getSnapshot = useCallback(
    (): RigSvgSnapshot => (src ? (store.get(src) ?? null) : null),
    [src]
  );
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
