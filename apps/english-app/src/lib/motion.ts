import type { Transition } from 'framer-motion';

/** Ease-out curve for entrances and progress bars. */
export const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Ease-in curve for exits (paired with 20% shorter exit duration). */
export const EASE_IN: [number, number, number, number] = [0.4, 0, 1, 1];

/** Symmetric ease-in-out curve for elements moving on screen. */
export const EASE_IN_OUT: [number, number, number, number] = [0.4, 0, 0.2, 1];

/** Critically damped spring for tabs, indicators, and toggles (zero bounce). */
export const SPRING_CRITICALLY_DAMPED: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 36,
  mass: 0.8,
  bounce: 0,
};

export const POPOVER_ENTER: Transition = {
  duration: 0.18,
  ease: EASE_OUT,
};

export const POPOVER_EXIT: Transition = {
  duration: 0.144,
  ease: EASE_IN,
};

export const VIEW_ENTER: Transition = {
  duration: 0.2,
  ease: EASE_OUT,
};

export const VIEW_EXIT: Transition = {
  duration: 0.16,
  ease: EASE_IN,
};

export const LIST_STAGGER_SEC = 0.03;
export const PRESS_SCALE = 0.97;

export const SUCCESS_PULSE_ANIMATE = {
  scale: [1, 1.04, 1],
  opacity: [1, 0.9, 1],
  transition: { duration: 0.32, ease: EASE_IN_OUT },
};
