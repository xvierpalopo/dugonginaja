'use client';

import { useEffect, type RefObject } from 'react';

/** Publishes the height of an element as a CSS variable on the page, for layouts that must stay clear of it. */
export function useHeightVar(ref: RefObject<HTMLElement | null>, name: `--${string}`, enabled = true): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const root = document.documentElement;
    const apply = () => root.style.setProperty(name, `${el.offsetHeight}px`);
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el, { box: 'border-box' });
    return () => {
      observer.disconnect();
      root.style.removeProperty(name);
    };
  }, [ref, name, enabled]);
}
