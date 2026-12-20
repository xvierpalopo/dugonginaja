import type { Transition } from 'framer-motion';

/** Rule 1: Ease-out for all entrances */
export const EASE_OUT: [number, number, number, number] = [0, 0, 0.2, 1];

/** Rule 15: Ease-in for exits */
export const EASE_IN: [number, number, number, number] = [0.4, 0, 1, 1];

/** Rule 9: Symmetric ease-in-out for layout moves & slider jumps */
export const EASE_IN_OUT: [number, number, number, number] = [0.4, 0, 0.2, 1];

/** Rule 13: Critically damped spring — zero bounce on everyday UI */
export const SPRING_CRITICALLY_DAMPED: Transition = {
  type: 'spring',
  stiffness: 300,
  damping: 28,
  mass: 0.9,
  bounce: 0,
};

/** Rule 2 & 15: Dropdowns / popovers at 180ms enter, 20% shorter (144ms) exit */
export const POPOVER_ENTER: Transition = {
  duration: 0.18,
  ease: EASE_OUT,
};

export const POPOVER_EXIT: Transition = {
  duration: 0.144,
  ease: EASE_IN,
};

/** Modals & sheets: 250ms enter, 20% shorter (200ms) exit */
export const MODAL_ENTER: Transition = {
  duration: 0.25,
  ease: EASE_OUT,
};

export const MODAL_EXIT: Transition = {
  duration: 0.2,
  ease: EASE_IN,
};

/** View crossfades: 200ms enter, 20% shorter (160ms) exit */
export const VIEW_ENTER: Transition = {
  duration: 0.2,
  ease: EASE_OUT,
};

export const VIEW_EXIT: Transition = {
  duration: 0.16,
  ease: EASE_IN,
};

/** Rule 3: 30ms stagger between list rows */
export const LIST_STAGGER_SEC = 0.03;

/** Rule 6: +40ms secondary micro-element settle delay */
export const DETAILS_SETTLE_DELAY_SEC = 0.04;

/** Rule 4: Standard tactile press compression */
export const PRESS_SCALE = 0.97;

/** Rule 18: 160ms icon crossfade with 2px micro-blur */
export const ICON_SWAP_ENTER: Transition = {
  duration: 0.16,
  ease: EASE_OUT,
};

export const ICON_SWAP_EXIT: Transition = {
  duration: 0.128,
  ease: EASE_IN,
};

/** Rule 8: Single-cycle confirmation pulse */
export const SUCCESS_PULSE_ANIMATE = {
  scale: [1, 1.05, 1],
  opacity: [1, 0.85, 1],
  transition: { duration: 0.3, ease: EASE_IN_OUT },
};

/**
 * Rules 11 & 12: Compute CSS transform-origin aligned toward the trigger rect.
 */
export function resolveTransformOrigin(
  triggerEl: HTMLElement | null,
  anchorRect?: { top: number; left: number; width: number; height?: number } | null,
  fallbackOrigin = 'top right'
): string {
  if (typeof window === 'undefined') return fallbackOrigin;
  const rect = triggerEl?.getBoundingClientRect() ?? anchorRect;
  if (!rect) return fallbackOrigin;

  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + (rect.height ?? 32) * 0.5;

  const horiz = cx > vw * 0.55 ? 'right' : cx < vw * 0.45 ? 'left' : 'center';
  const vert = cy > vh * 0.6 ? 'bottom' : 'top';
  return `${vert} ${horiz}`;
}
