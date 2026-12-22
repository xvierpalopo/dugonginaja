'use client';

import { useEffect, useState, type RefObject } from 'react';

const HOLD_MS = 1600;
/** Distance in px at which the eyes are turned all the way. */
const REACH = 320;

export interface Gaze {
  lookX: number;
  lookY: number;
}

const toLook = (px: number) => Math.round(50 + 50 * Math.max(-1, Math.min(1, px / REACH)));

/** Looks at the control that was just focused or pressed, then lets go: null means no target. */
export function useFocusGaze(ref: RefObject<HTMLElement | null>): Gaze | null {
  const [gaze, setGaze] = useState<Gaze | null>(null);

  useEffect(() => {
    let timer = 0;
    const lookAt = (event: Event) => {
      const self = ref.current;
      const target = event.target instanceof Element ? event.target.closest('button, a, input, textarea, [role="tab"]') : null;
      if (!self || !target || self.contains(target)) return;
      const from = self.getBoundingClientRect();
      if (from.width === 0) return;
      const to = target.getBoundingClientRect();
      setGaze({
        lookX: toLook(to.left + to.width / 2 - (from.left + from.width / 2)),
        lookY: toLook(to.top + to.height / 2 - (from.top + from.height * 0.3)),
      });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setGaze(null), HOLD_MS);
    };
    document.addEventListener('focusin', lookAt);
    document.addEventListener('pointerdown', lookAt);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('focusin', lookAt);
      document.removeEventListener('pointerdown', lookAt);
    };
  }, [ref]);

  return gaze;
}
