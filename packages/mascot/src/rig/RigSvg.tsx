'use client';

import { useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react';
import type { LipSync } from '../lipSync';
import type { MascotExpression, MascotId } from '../types';
import { createRigDriver } from './engine/driver';
import type { RigDriver } from './engine/types';
import styles from './MascotRig.module.css';
import { scopeRigMarkup, toScopePrefix, type NormalizedRigSvg } from './normalizeSvg';
import { RIG_PROFILES } from './pivots';

interface RigSvgProps {
  character: MascotId;
  svg: NormalizedRigSvg;
  state: MascotExpression;
  label: string;
  reduced: boolean;
  /** Hidden behind a loaded Rive canvas: stop the driver and drop from the a11y tree. */
  suspended: boolean;
  /** Initial size in px for the level of detail (< 96 px ticks at 30 Hz); the rendered width wins. */
  size?: number;
  lookX?: number;
  lookY?: number;
  quirks: boolean;
  activity: boolean;
  /** Counts taps: every change plays the character's reaction. */
  poke: number;
  /** When a beat of the song falls (`performance.now()`). */
  beatAt: number | null;
  lipSync?: LipSync;
}

/** FNV-1a, so every instance gets its own deterministic blink/saccade/fidget sequence. */
function hash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Inline, per-instance scoped SVG animated by the v1.2 rig engine (src/rig/engine): one shared
 * rAF writes `transform="matrix(…)"` attributes directly, so React never re-renders per frame.
 * Rendered client-side only (after useRigSvg resolves), so useId-based scoping never hydrates.
 */
export function RigSvg({
  character,
  svg,
  state,
  label,
  reduced,
  suspended,
  size,
  lookX,
  lookY,
  quirks,
  activity,
  poke,
  beatAt,
  lipSync,
}: RigSvgProps) {
  const reactId = useId();
  const ref = useRef<SVGSVGElement>(null);
  const driver = useRef<RigDriver | null>(null);
  // The memoized object keeps React from resetting innerHTML (and the driver's writes) on re-render.
  const html = useMemo(
    () => ({ __html: scopeRigMarkup(svg.inner, toScopePrefix(reactId)) }),
    [svg.inner, reactId]
  );
  const initial = useRef({ state, reduced, size, lookX, lookY, quirks, activity });
  initial.current = { state, reduced, size, lookX, lookY, quirks, activity };
  const poked = useRef(poke);

  // Bind before paint so the first frame already shows the state's pose.
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const props = initial.current;
    const d = createRigDriver(el, RIG_PROFILES[character], {
      ...props,
      // Every state change goes through the reaction delay below, the first one included.
      state: props.reduced ? props.state : 'idle',
      seed: hash(`${character}${reactId}`),
    });
    driver.current = d;
    return () => {
      d.dispose();
      driver.current = null;
    };
  }, [html, character, reactId, quirks, activity]);

  // Each character needs its own beat to react, so a group never changes state on the same frame.
  useEffect(() => {
    const wait = reduced ? 0 : (RIG_PROFILES[character].motion?.reactMs ?? 0);
    if (wait === 0) {
      driver.current?.setState(state);
      return;
    }
    const timer = window.setTimeout(() => driver.current?.setState(state), wait);
    return () => window.clearTimeout(timer);
  }, [state, reduced, html, character, reactId, quirks, activity]);
  // No reaction delay here: the answer to a finger has to start on the next frame.
  useIsoLayoutEffect(() => {
    if (poked.current === poke) return;
    poked.current = poke;
    driver.current?.poke();
  }, [poke]);
  useIsoLayoutEffect(() => driver.current?.alignBeat(beatAt), [beatAt, html, character, reactId, quirks, activity]);
  useIsoLayoutEffect(() => driver.current?.setReduced(reduced), [reduced]);
  // The mouth follows the voice without the reaction delay, and without re-rendering.
  useIsoLayoutEffect(() => {
    const d = driver.current;
    return d && lipSync ? lipSync.subscribe(d) : undefined;
  }, [lipSync, html, character, reactId, quirks, activity]);
  useEffect(() => driver.current?.setLook(lookX, lookY), [lookX, lookY]);
  useEffect(() => driver.current?.setSize(size), [size]);

  // LOD follows the rendered width: app CSS may scale the box away from the size prop.
  useEffect(() => {
    const el = ref.current;
    const d = driver.current;
    if (!el || !d || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 0;
      if (width > 0) d.setSize(width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [html, character, reactId, quirks, activity]);

  // Stop ticking off-screen (long learning paths render many mascots) or behind a Rive canvas.
  useEffect(() => {
    const el = ref.current;
    const d = driver.current;
    if (!el || !d) return;
    if (suspended) {
      d.setVisible(false);
      return;
    }
    d.setVisible(true);
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => d.setVisible(Boolean(entry?.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, [suspended, html, character, reactId, quirks, activity]);

  return (
    <svg
      ref={ref}
      viewBox={svg.viewBox}
      role={suspended ? undefined : 'img'}
      aria-label={suspended ? undefined : label}
      aria-hidden={suspended ? true : undefined}
      focusable="false"
      className={styles.rig}
      data-character={character}
      data-state={state}
      data-reduced={reduced ? '' : undefined}
      data-suspended={suspended ? '' : undefined}
      data-tiny={size !== undefined && size < 48 ? '' : undefined}
      dangerouslySetInnerHTML={html}
    />
  );
}
