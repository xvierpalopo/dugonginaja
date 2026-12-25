'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { MASCOT_RIGS, type LipSync, type MascotId } from '@dugongin/mascot';
import { X } from 'lucide-react';
import { useLearning } from '@/components/providers/LearningProvider';
import { NoteIcon } from '@/components/icons';
import { karaokeHrefFor } from '@/lib/bridge-config';
import type { MascotLine } from '@/lib/mascot-lines';
import { EASE_IN } from '@/lib/motion';
import { t } from '@/lib/i18n';

type Side = 'top' | 'bottom' | 'left' | 'right';

interface Bubble {
  key: number;
  anchor: HTMLElement;
  character: MascotId;
  line: MascotLine;
  /** Only answers to a tap are announced to screen readers. */
  announce: boolean;
}

/* ---------- One bubble at a time, app-wide ---------- */

const AUTO_GAP_MS = 75_000;
/** The bubble pops in first, then the mouth starts. */
const BUBBLE_VOICE_DELAY_MS = 160;
let current: Bubble | null = null;
let sequence = 0;
let lastAutoAt = -Infinity;
const listeners = new Set<() => void>();

function set(next: Bubble | null) {
  current = next;
  listeners.forEach((fn) => fn());
}

export function hideMascotBubble() {
  if (current) set(null);
}

/** Answer to something the learner did. Always shown. */
export function showMascotBubble(
  anchor: HTMLElement,
  character: MascotId,
  line: MascotLine,
  announce = true
) {
  set({ key: ++sequence, anchor, character, line, announce });
}

/**
 * Unprompted remark. Stays quiet while the learner types, while a dialog is open, when the mascot
 * is off-screen, while another bubble is up, and within `minGap` of the previous remark.
 */
export function suggestMascotBubble(
  anchor: HTMLElement,
  character: MascotId,
  line: () => MascotLine,
  minGap = AUTO_GAP_MS
): boolean {
  const now = performance.now();
  if (current || document.hidden || now - lastAutoAt < minGap) return false;
  if (document.activeElement?.matches('input, textarea, select')) return false;
  if (document.querySelector('[aria-modal="true"], [data-testid="node-popover"]')) return false;
  const r = anchor.getBoundingClientRect();
  if (r.width === 0 || r.top < 0 || r.bottom > window.innerHeight) return false;
  lastAutoAt = now;
  showMascotBubble(anchor, character, line(), false);
  return true;
}

function useBubble(): Bubble | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
    () => null
  );
}

/** The mascot moves its mouth while its own bubble is up, however the bubble came about. */
export function useBubbleVoice(anchor: RefObject<HTMLElement | null>, lips: LipSync) {
  useEffect(() => {
    let mine: { key: number; ticket: number } | null = null;
    const follow = () => {
      if (mine && current?.key !== mine.key) {
        lips.stop(mine.ticket);
        mine = null;
      }
      // A sentence that is being read aloud has the mouth first.
      if (!mine && current && current.anchor === anchor.current && !lips.talking) {
        mine = { key: current.key, ticket: lips.play(current.line.text, { delay: BUBBLE_VOICE_DELAY_MS }) };
      }
    };
    listeners.add(follow);
    return () => {
      listeners.delete(follow);
      if (mine) lips.stop(mine.ticket);
    };
  }, [anchor, lips]);
}

/* ---------- Placement ---------- */

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const EDGE = 8;
const GAP = 7;
const SIDES: readonly Side[] = ['top', 'right', 'left', 'bottom'];
/** Keep the current side unless another one is clearly better, so scrolling never flickers. */
const SIDE_HYSTERESIS = 3000;
/** Widest first; a narrow bubble often fits where a wide one would cover something. */
const WIDTHS = [236, 196, 156, 128] as const;
/** Something to press is never covered while there is any other place. */
const CONTROL_WEIGHT = 60;
const CONTROLS = 'main a, main button, main input';

interface Spot {
  side: Side;
  x: number;
  y: number;
  tail: number;
  maxWidth: number;
  cost: number;
  /** Covers something to press after all, in square px. */
  onControls: number;
}
type Measure = (maxWidth: number) => { w: number; h: number };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), v));
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

/**
 * Tries every side in every width, slid along the mascot, and takes the place that covers the least: controls
 * count most, then `[data-bubble-avoid="<weight>"]` content. Stays 8 px inside the viewport and returns where
 * the tail has to sit to still hit the speaker.
 */
function place(anchor: HTMLElement, measure: Measure, previous?: Side): Spot {
  const whole = boxOf(anchor);
  // The figure fills only the middle of its square, so the bubble moves in to meet it.
  const a = { x: whole.x + whole.w * 0.2, y: whole.y + whole.h * 0.07, w: whole.w * 0.6, h: whole.h * 0.9 };
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const cx = a.x + a.w / 2;
  const headY = a.y + a.h * 0.32;
  const avoid = [...document.querySelectorAll<HTMLElement>('[data-bubble-avoid]')].map((el) => ({
    box: boxOf(el),
    weight: Number(el.dataset.bubbleAvoid) || 1,
  }));
  const controls = [...document.querySelectorAll(CONTROLS)].filter((el) => !anchor.contains(el)).map(boxOf).filter((c) => c.w > 0 && c.y < vh && c.y + c.h > 0);

  const spots: Spot[] = [];
  SIDES.forEach((side, order) => {
    const across = side === 'top' || side === 'bottom';
    WIDTHS.forEach((maxWidth, narrow) => {
      const { w, h } = measure(maxWidth);
      const slides = across ? [cx - w / 2, cx - w + 30, cx - 30] : [headY - h / 2, headY - h + 24, headY - 24];
      slides.forEach((at, slid) => {
        const raw = across ? { x: at, y: side === 'top' ? a.y - h - GAP : a.y + a.h + GAP } : { x: side === 'left' ? a.x - w - GAP : a.x + a.w + GAP, y: at };
        const box = { x: clamp(raw.x, EDGE, vw - w - EDGE), y: clamp(raw.y, EDGE, vh - h - EDGE), w, h };
        const onControls = controls.reduce((sum, c) => sum + overlap(box, c), 0);
        let cost = order * 400 + narrow * 500 + (slid > 0 ? 200 : 0) + overlap(box, a) * 12 + onControls * CONTROL_WEIGHT;
        for (const item of avoid) cost += overlap(box, item.box) * item.weight;
        const tail = across ? clamp(cx - box.x, 22, w - 22) : clamp(headY - box.y, 20, h - 20);
        spots.push({ side, x: Math.round(box.x), y: Math.round(box.y), tail, maxWidth, cost, onControls });
      });
    });
  });

  const cheapest = (all: Spot[]) => all.reduce((m, o) => (o.cost < m.cost ? o : m));
  const best = cheapest(spots);
  if (!previous) return best;
  const kept = cheapest(spots.filter((o) => o.side === previous));
  return kept.cost <= best.cost + SIDE_HYSTERESIS ? kept : best;
}

const TAIL: Record<Side, { className: string; axis: 'left' | 'top' }> = {
  top: { className: '-bottom-[8px] -translate-x-1/2 border-r-2 border-b-2', axis: 'left' },
  bottom: { className: '-top-[8px] -translate-x-1/2 border-t-2 border-l-2', axis: 'left' },
  left: { className: '-right-[8px] -translate-y-1/2 border-t-2 border-r-2', axis: 'top' },
  right: { className: '-left-[8px] -translate-y-1/2 border-b-2 border-l-2', axis: 'top' },
};

/* ---------- View ---------- */

function BubbleCard({ bubble }: { bubble: Bubble }) {
  const { accent, course } = useLearning();
  const karaokeHref = karaokeHrefFor(course, accent);
  const cardRef = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const sizes = useRef(new Map<number, { w: number; h: number }>());
  const [held, setHeld] = useState(false);
  const { anchor, character, line, announce } = bubble;
  const sideRef = useRef<Side | undefined>(undefined);

  const update = useCallback(() => {
    const card = cardRef.current;
    const r = anchor.getBoundingClientRect();
    if (!card || !anchor.isConnected || r.width === 0 || r.bottom < 24 || r.top > window.innerHeight - 24) {
      hideMascotBubble();
      return;
    }
    const measure: Measure = (maxWidth) => {
      let size = sizes.current.get(maxWidth);
      if (!size) {
        const { style } = card;
        const before = style.maxWidth;
        style.maxWidth = `${maxWidth}px`;
        size = { w: card.offsetWidth, h: card.offsetHeight };
        style.maxWidth = before;
        sizes.current.set(maxWidth, size);
      }
      return size;
    };
    const next = place(anchor, measure, sideRef.current);
    // Nobody asked for this remark: no room for it means no remark.
    if (!announce && next.onControls > 0) {
      hideMascotBubble();
      return;
    }
    sideRef.current = next.side;
    setSpot(next);
  }, [anchor, announce]);

  useLayoutEffect(update, [update]);

  useEffect(() => {
    let frame = 0;
    const onMove = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hideMascotBubble();
    };
    window.addEventListener('scroll', onMove, { passive: true, capture: true });
    window.addEventListener('resize', onMove);
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onMove, { capture: true });
      window.removeEventListener('resize', onMove);
      window.removeEventListener('keydown', onKey);
    };
  }, [update]);

  // Reading time grows with the sentence; hovering or focusing holds the bubble open.
  useEffect(() => {
    if (held) return;
    const timer = window.setTimeout(hideMascotBubble, 3000 + line.text.length * 38 + (line.karaoke ? 1200 : 0));
    return () => window.clearTimeout(timer);
  }, [held, line]);

  const side = spot?.side ?? 'top';
  const tail = TAIL[side];
  const origin =
    side === 'top' || side === 'bottom'
      ? `${spot?.tail ?? 0}px ${side === 'top' ? '100%' : '0%'}`
      : `${side === 'left' ? '100%' : '0%'} ${spot?.tail ?? 0}px`;

  return (
    <div
      className="pointer-events-none fixed top-0 left-0 z-[45]"
      style={{
        transform: `translate3d(${spot?.x ?? 0}px, ${spot?.y ?? 0}px, 0)`,
        visibility: spot ? 'visible' : 'hidden',
      }}
    >
      <motion.div
        ref={cardRef}
        data-testid="mascot-bubble"
        data-side={side}
        data-character={character}
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
        initial={{ opacity: 0, scale: 0.82 }}
        animate={{
          opacity: 1,
          scale: 1,
          transition: { type: 'spring', stiffness: 520, damping: 26, mass: 0.7, opacity: { duration: 0.12 } },
        }}
        exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.13, ease: EASE_IN } }}
        className="pointer-events-auto relative w-max rounded-2xl border-2 border-[var(--bubble-border)] bg-[var(--surface-elevated)] py-2.5 pr-9 pl-3.5 text-left text-[var(--ink)] shadow-[0_4px_0_var(--bubble-border)]"
        style={{ transformOrigin: origin, maxWidth: spot?.maxWidth ?? WIDTHS[0] }}
      >
        <span
          aria-hidden="true"
          className={`absolute h-3.5 w-3.5 rotate-45 border-[var(--bubble-border)] bg-[var(--surface-elevated)] ${tail.className}`}
          style={{ [tail.axis]: spot?.tail ?? 0 }}
        />
        <p className="relative text-[11px] leading-tight font-bold text-[var(--accent)]">
          {MASCOT_RIGS[character].displayName}
        </p>
        <p className="relative mt-0.5 text-[13px] leading-snug font-semibold text-balance">{line.text}</p>
        {line.karaoke && karaokeHref ? (
          <a
            href={karaokeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="hit-44 mt-1.5 inline-flex min-h-8 items-center gap-1.5 text-[12px] font-bold text-[var(--accent)] underline-offset-4 hover:underline"
          >
            <NoteIcon className="h-4 w-4" />
            {t('mascot.karaoke')}
          </a>
        ) : null}
        <button
          type="button"
          onClick={hideMascotBubble}
          aria-label={t('mascot.closeBubble')}
          className="absolute top-1 right-1 inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-muted)] after:absolute after:-inset-2 after:content-[''] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </motion.div>
    </div>
  );
}

/** Mounted once in the root layout. Positioned with `fixed` + transform, so it never moves the page. */
export function MascotBubbleLayer() {
  const bubble = useBubble();
  const pathname = usePathname();

  useEffect(() => hideMascotBubble, [pathname]);

  return (
    <>
      <p role="status" className="sr-only">
        {bubble?.announce ? `${MASCOT_RIGS[bubble.character].displayName}: ${bubble.line.text}` : ''}
      </p>
      <AnimatePresence>
        {bubble ? <BubbleCard key={bubble.key} bubble={bubble} /> : null}
      </AnimatePresence>
    </>
  );
}
