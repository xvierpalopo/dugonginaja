'use client';

import { useLayoutEffect, type RefObject } from 'react';

/**
 * Publishes where a box is as `--name-x`, `--name-y`, `--name-w` and `--name-h`, for something `fixed` that has to
 * lie exactly there. For pages that do not scroll: it measures again when the box or one of `movers` changes size.
 */
export function useRectVars(ref: RefObject<HTMLElement | null>, name: `--${string}`, movers: readonly RefObject<HTMLElement | null>[], enabled = true): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const { style } = document.documentElement;
    const apply = () => {
      const { x, y, width, height } = el.getBoundingClientRect();
      for (const [key, value] of [['x', x], ['y', y], ['w', width], ['h', height]] as const) style.setProperty(`${name}-${key}`, `${Math.round(value)}px`);
    };
    apply();
    const observer = new ResizeObserver(apply);
    for (const box of [ref, ...movers]) if (box.current) observer.observe(box.current);
    return () => {
      observer.disconnect();
      for (const key of ['x', 'y', 'w', 'h']) style.removeProperty(`${name}-${key}`);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, name, enabled]);
}
