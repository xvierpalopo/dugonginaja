'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useReducedMotion } from 'framer-motion';

/** How long the lyrics leave the user alone after the last touch, wheel or key. */
const RESUME_AFTER_MS = 4000;
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Tab']);

interface Options {
  scrollerRef: RefObject<HTMLDivElement | null>;
  activeLineIdx: number;
  isPlaying: boolean;
  /** Another song: forget that the user was scrolling. */
  songKey: string;
  /** Where the active line should sit, 0 = top edge, 1 = bottom edge. */
  anchor: number;
  /** Anything that changes the height of the lines; the active line is put back in place. */
  layoutKey: string;
}

/**
 * Keeps the active line in place and steps aside as soon as the user scrolls. While the song plays it
 * takes over again after four quiet seconds; while it stands still, only when asked.
 */
export function useLyricAutoScroll({ scrollerRef, activeLineIdx, isPlaying, songKey, anchor, layoutKey }: Options) {
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(activeLineIdx);
  activeRef.current = activeLineIdx;
  const playingRef = useRef(isPlaying);
  playingRef.current = isPlaying;
  const anchorRef = useRef(anchor);
  anchorRef.current = anchor;
  const reduceMotion = useReducedMotion();

  const scrollToLine = useCallback(
    (index: number, smooth = true) => {
      const scroller = scrollerRef.current;
      const line = scroller?.querySelector<HTMLElement>(`[data-lyric-line-idx="${index}"]`);
      if (!scroller || !line) return;
      // Scroll the lyric box itself: scrollIntoView also moves every clipped ancestor and shifts the whole stage.
      const box = scroller.getBoundingClientRect();
      const rect = line.getBoundingClientRect();
      scroller.scrollTo({
        top: scroller.scrollTop + rect.top - box.top - (scroller.clientHeight - rect.height) * anchorRef.current,
        behavior: smooth && !reduceMotion ? 'smooth' : 'auto',
      });
    },
    [reduceMotion, scrollerRef]
  );

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  const resume = useCallback(
    (index = activeRef.current) => {
      clearTimer();
      pausedRef.current = false;
      setPaused(false);
      if (index >= 0) scrollToLine(index);
    },
    [scrollToLine]
  );

  const armResume = useCallback(() => {
    clearTimer();
    if (playingRef.current) timerRef.current = setTimeout(() => resume(), RESUME_AFTER_MS);
  }, [resume]);

  const pause = useCallback(() => {
    if (!pausedRef.current) {
      pausedRef.current = true;
      setPaused(true);
    }
    armResume();
  }, [armResume]);

  // Only real input counts as scrolling: our own smooth scroll fires scroll events too.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    let touchY: number | null = null;
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches.length === 1 ? e.touches[0].clientY : null;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (touchY !== null && e.touches.length === 1 && Math.abs(e.touches[0].clientY - touchY) > 6) pause();
    };
    // The scrollbar belongs to the scroller, everything else inside it is a line.
    const onPointerDown = (e: PointerEvent) => {
      if (e.target === scroller && e.offsetX > scroller.clientWidth) pause();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (SCROLL_KEYS.has(e.key)) pause();
    };
    // A flick keeps rolling after the finger is gone.
    const onScroll = () => {
      if (pausedRef.current) armResume();
    };
    const passive = { passive: true } as const;
    scroller.addEventListener('wheel', pause, passive);
    scroller.addEventListener('touchstart', onTouchStart, passive);
    scroller.addEventListener('touchmove', onTouchMove, passive);
    scroller.addEventListener('pointerdown', onPointerDown, passive);
    scroller.addEventListener('keydown', onKeyDown);
    scroller.addEventListener('scroll', onScroll, passive);
    return () => {
      clearTimer();
      scroller.removeEventListener('wheel', pause);
      scroller.removeEventListener('touchstart', onTouchStart);
      scroller.removeEventListener('touchmove', onTouchMove);
      scroller.removeEventListener('pointerdown', onPointerDown);
      scroller.removeEventListener('keydown', onKeyDown);
      scroller.removeEventListener('scroll', onScroll);
    };
  }, [armResume, pause, scrollerRef]);

  // Pressing play after scrolling around: the four seconds start now.
  useEffect(() => {
    if (pausedRef.current) armResume();
  }, [isPlaying, armResume]);

  useEffect(() => {
    clearTimer();
    pausedRef.current = false;
    setPaused(false);
    scrollerRef.current?.scrollTo({ top: 0 });
  }, [songKey, scrollerRef]);

  useEffect(() => {
    if (activeLineIdx >= 0 && !pausedRef.current) scrollToLine(activeLineIdx);
  }, [activeLineIdx, scrollToLine]);

  // Text size, layers or the settings panel changed the layout: no animation, the line simply stays put.
  useEffect(() => {
    if (activeRef.current >= 0 && !pausedRef.current) scrollToLine(activeRef.current, false);
  }, [layoutKey, anchor, scrollToLine]);

  return { paused, resume };
}
