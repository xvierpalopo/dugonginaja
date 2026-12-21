'use client';

import { useEffect, useId, useMemo, useRef, type CSSProperties } from 'react';
import type { MascotExpression, MascotId } from '../types';
import styles from './MascotRig.module.css';
import { scopeRigMarkup, toScopePrefix, type NormalizedRigSvg } from './normalizeSvg';
import { pivotVars } from './pivots';

interface RigSvgProps {
  character: MascotId;
  svg: NormalizedRigSvg;
  state: MascotExpression;
  label: string;
  reduced: boolean;
  /** Hidden behind a loaded Rive canvas: pause loops and drop from the a11y tree. */
  suspended: boolean;
  lookX?: number;
  lookY?: number;
}

/** -1..1 from the 0–100 Rive input range (50 = centre). */
function normalizedLook(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0;
  return (Math.max(0, Math.min(100, value)) - 50) / 50;
}

/** FNV-1a, so every instance gets its own deterministic blink/loop phase. */
function hash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Inline, per-instance scoped SVG with articulated CSS rig (see MascotRig.module.css).
 * Rendered client-side only (after useRigSvg resolves), so useId-based scoping never hydrates.
 */
export function RigSvg({
  character,
  svg,
  state,
  label,
  reduced,
  suspended,
  lookX,
  lookY,
}: RigSvgProps) {
  const reactId = useId();
  const ref = useRef<SVGSVGElement>(null);
  const html = useMemo(
    () => ({ __html: scopeRigMarkup(svg.inner, toScopePrefix(reactId)) }),
    [svg.inner, reactId]
  );

  const timing = useMemo(() => {
    const h = hash(`${character}${reactId}`);
    return {
      '--mr-phase': `${-((h % 997) / 997) * 1.6}s`,
      '--mr-blink-delay': `${-(((h >>> 10) % 991) / 991) * 4}s`,
      '--mr-blink-dur': `${3.5 + ((h >>> 20) % 1000) / 1000}s`,
    } as CSSProperties;
  }, [character, reactId]);

  const style = {
    ...pivotVars(character),
    ...timing,
    '--mr-nx': normalizedLook(lookX),
    '--mr-ny': normalizedLook(lookY),
  } as CSSProperties;

  // Pause loops while off-screen (long learning paths render many mascots).
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) el.removeAttribute('data-offscreen');
      else el.setAttribute('data-offscreen', '');
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <svg
      ref={ref}
      viewBox={svg.viewBox}
      role={suspended ? undefined : 'img'}
      aria-label={suspended ? undefined : label}
      aria-hidden={suspended ? true : undefined}
      focusable="false"
      className={styles.rig}
      style={style}
      data-character={character}
      data-state={state}
      data-reduced={reduced ? '' : undefined}
      data-suspended={suspended ? '' : undefined}
      dangerouslySetInnerHTML={html}
    />
  );
}
