import { createStore } from './store';

/** The box on the finish screen where the song video belongs, or null when no such screen is open. */
export const songSlot = createStore<HTMLElement | null>(null);

export interface FrameBox {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Cut off at each side, in px, so the video never lies over a header or footer. */
  clip: readonly [top: number, right: number, bottom: number, left: number];
}
interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Where the video goes, and which part of it is inside the scrolling area. */
export function frameBox(slot: Rect, view: Rect): FrameBox {
  const cut = (v: number, most: number) => Math.min(most, Math.max(0, v));
  return {
    x: slot.left,
    y: slot.top,
    width: slot.width,
    height: slot.height,
    clip: [
      cut(view.top - slot.top, slot.height),
      cut(slot.left + slot.width - (view.left + view.width), slot.width),
      cut(slot.top + slot.height - (view.top + view.height), slot.height),
      cut(view.left - slot.left, slot.width),
    ],
  };
}

function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let e = el.parentElement; e; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowY)) return e;
  return null;
}

/** Keeps `frame` on top of `slot` until the returned function is called. Writes only when something moved. */
export function followSlot(frame: HTMLElement, slot: HTMLElement): () => void {
  const scroller = scrollerOf(slot);
  let last = '';
  let id = 0;
  const step = () => {
    const view = scroller?.getBoundingClientRect() ?? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    const { x, y, width, height, clip } = frameBox(slot.getBoundingClientRect(), view);
    const key = [x, y, width, height, ...clip].map((v) => v.toFixed(1)).join();
    if (key !== last) {
      last = key;
      frame.style.transform = `translate(${x}px, ${y}px)`;
      frame.style.width = `${width}px`;
      frame.style.height = `${height}px`;
      frame.style.clipPath = clip.some((v) => v > 0) ? `inset(${clip.map((v) => `${v}px`).join(' ')})` : 'none';
    }
    id = requestAnimationFrame(step);
  };
  step();
  return () => cancelAnimationFrame(id);
}
