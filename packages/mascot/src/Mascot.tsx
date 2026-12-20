'use client';

import { useSyncExternalStore } from 'react';
import {
  MASCOT_RIGS,
  type MascotExpression,
  type MascotProps,
} from './types';

const EXPRESSION_LABELS: Record<MascotExpression, string> = {
  idle: 'diam',
  listening: 'mendengarkan',
  speaking: 'berbicara',
  happy: 'senang',
  encourage: 'menyemangati',
  retry: 'mengajak mencoba lagi',
};

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getServerReducedMotionSnapshot(): boolean {
  return false;
}

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getServerReducedMotionSnapshot
  );
}

function stateTransform(state: MascotExpression, reduced: boolean): string {
  if (reduced) return 'none';
  switch (state) {
    case 'listening':
      return 'rotate(-4deg) translateY(-1px)';
    case 'speaking':
      return 'scale(1.03)';
    case 'happy':
      return 'translateY(-3px) scale(1.04)';
    case 'encourage':
      return 'rotate(3deg) translateY(-1px)';
    case 'retry':
      return 'rotate(-2deg)';
    case 'idle':
    default:
      return 'none';
  }
}

function renderMouth(state: MascotExpression, ink: string) {
  switch (state) {
    case 'listening':
      return <circle cx="48" cy="60" r="3.5" fill={ink} opacity="0.85" />;
    case 'speaking':
      return <ellipse cx="48" cy="60" rx="6" ry="5" fill={ink} opacity="0.9" />;
    case 'happy':
      return (
        <path
          d="M39 57 Q48 67 57 57"
          stroke={ink}
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
      );
    case 'encourage':
      return (
        <path
          d="M40 58 Q48 64 56 56"
          stroke={ink}
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
      );
    case 'retry':
      return (
        <path
          d="M41 61 Q48 56 55 61"
          stroke={ink}
          strokeWidth="2.8"
          strokeLinecap="round"
          fill="none"
        />
      );
    case 'idle':
    default:
      return (
        <path
          d="M42 59 Q48 62 54 59"
          stroke={ink}
          strokeWidth="2.8"
          strokeLinecap="round"
          fill="none"
        />
      );
  }
}

function renderEyes(state: MascotExpression, ink: string) {
  if (state === 'happy') {
    return (
      <>
        <path
          d="M31 44 Q35 39 39 44"
          stroke={ink}
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M57 44 Q61 39 65 44"
          stroke={ink}
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
      </>
    );
  }

  const eyeRadiusY = state === 'listening' ? 5 : 4.2;
  const eyeShiftY = state === 'retry' ? 1 : 0;

  return (
    <>
      <ellipse cx="35" cy={43 + eyeShiftY} rx="4" ry={eyeRadiusY} fill={ink} />
      <ellipse cx="61" cy={43 + eyeShiftY} rx="4" ry={eyeRadiusY} fill={ink} />
      <circle cx="36.3" cy={41.4 + eyeShiftY} r="1.4" fill="#FFFFFF" />
      <circle cx="62.3" cy={41.4 + eyeShiftY} r="1.4" fill="#FFFFFF" />
    </>
  );
}

/**
 * Lightweight placeholder mascot component ready to swap to final modular SVG (FigCraft)
 * or Rive (`.riv`) rigs via `rigConfig.svgSrc` / `rigConfig.rivSrc`.
 */
export function Mascot({
  character,
  state = 'idle',
  size = 96,
  className = '',
  ariaLabel,
  reducedMotion,
  rigConfig,
}: MascotProps) {
  const systemReduced = usePrefersReducedMotion();
  const isReduced = reducedMotion ?? systemReduced;

  const baseRig = MASCOT_RIGS[character];
  const mergedRig = {
    ...baseRig,
    ...rigConfig,
    palette: {
      ...baseRig.palette,
      ...rigConfig?.palette,
    },
  };

  const label =
    ariaLabel ?? `${mergedRig.displayName} sedang ${EXPRESSION_LABELS[state]}`;
  const motionStyle = {
    width: size,
    height: size,
    transform: stateTransform(state, isReduced),
    transitionProperty: isReduced ? 'none' : 'transform, opacity',
    transitionDuration: isReduced ? '0ms' : '220ms',
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
  } as const;

  if (mergedRig.svgSrc) {
    return (
      <img
        src={mergedRig.svgSrc}
        width={size}
        height={size}
        alt={label}
        data-mascot-id={character}
        data-mascot-state={state}
        className={className}
        style={motionStyle}
      />
    );
  }

  const { primary, secondary, accent, ink } = mergedRig.palette;

  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      data-mascot-id={character}
      data-mascot-state={state}
      data-mascot-riv={mergedRig.rivSrc ?? undefined}
      className={className}
      style={motionStyle}
    >
      <circle cx="48" cy="50" r="34" fill={primary} />
      <path d="M18 52 C18 70 31 84 48 84 C65 84 78 70 78 52 C70 62 60 67 48 67 C36 67 26 62 18 52 Z" fill={secondary} opacity="0.24" />
      <ellipse cx="48" cy="24" rx="14" ry="8" fill={accent} opacity="0.9" />
      <circle cx="24" cy="54" r="6" fill={accent} opacity="0.7" />
      <circle cx="72" cy="54" r="6" fill={accent} opacity="0.7" />
      {renderEyes(state, ink)}
      {renderMouth(state, ink)}
    </svg>
  );
}
