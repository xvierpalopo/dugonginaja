'use client';

import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type WheelEvent,
} from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Transition,
} from 'framer-motion';
import { useOverlay } from '@/hooks/useOverlay';
import {
  EASE_IN,
  EASE_IN_OUT,
  EASE_OUT,
  ICON_SWAP_ENTER,
  ICON_SWAP_EXIT,
  MODAL_ENTER,
  MODAL_EXIT,
  POPOVER_ENTER,
  POPOVER_EXIT,
  resolveTransformOrigin,
} from '@/lib/motion';

/**
 * Rule 18: Icon state crossfade with 2px micro-blur over 160ms (128ms exit).
 */
export function BlurSwapIcon({
  iconKey,
  children,
  className = 'inline-flex items-center justify-center',
}: {
  iconKey: string;
  children: ReactNode;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <span className={`relative inline-flex items-center justify-center ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={iconKey}
          initial={
            reduceMotion
              ? { opacity: 0 }
              : { opacity: 0, filter: 'blur(2px)', scale: 0.92 }
          }
          animate={
            reduceMotion
              ? { opacity: 1 }
              : { opacity: 1, filter: 'blur(0px)', scale: 1 }
          }
          exit={
            reduceMotion
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  filter: 'blur(2px)',
                  scale: 0.92,
                  transition: ICON_SWAP_EXIT,
                }
          }
          transition={ICON_SWAP_ENTER}
          className="inline-flex items-center justify-center"
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * Rules 5, 9, 14 & 17: Interactive slider with zero-latency 1:1 pointer tracking while held,
 * 12% directional knob stretch (scaleX(1.12)) while dragging, CSS mask-image progress bar,
 * and symmetric easeInOut jump when clicking the track directly.
 */
interface ElasticScrubberProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (nextVal: number) => void;
  disabled?: boolean;
  ariaLabel: string;
  isLight?: boolean;
  accentHex?: string;
  trackClassName?: string;
  className?: string;
}

export function ElasticScrubber({
  value,
  min,
  max,
  step = 1,
  onChange,
  disabled = false,
  ariaLabel,
  isLight = false,
  accentHex,
  trackClassName = 'h-1.5',
  className = '',
}: ElasticScrubberProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hovered, setHovered] = useState(false);

  const safeSpan = Math.max(0.0001, max - min);
  const clamped = Math.max(min, Math.min(max, value));
  const pct = ((clamped - min) / safeSpan) * 100;

  const snapValue = useCallback(
    (rawVal: number) => {
      const stepped = Math.round((rawVal - min) / step) * step + min;
      const fixed = Number(stepped.toFixed(4));
      return Math.max(min, Math.min(max, fixed));
    },
    [max, min, step]
  );

  const valueFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return clamped;
      const rect = el.getBoundingClientRect();
      const ratio = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
      const unit = Math.max(0, Math.min(1, ratio));
      return snapValue(min + unit * safeSpan);
    },
    [clamped, min, safeSpan, snapValue]
  );

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    onChange(valueFromClientX(e.clientX));
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || !dragging) return;
    onChange(valueFromClientX(e.clientX));
  };

  const handlePointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const coarseStep = Math.max(step, safeSpan * 0.05);
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(snapValue(clamped + coarseStep));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(snapValue(clamped - coarseStep));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
    }
  };

  const activeColor = accentHex ?? (isLight ? '#0E6370' : '#38BDF8');
  const railColor = isLight ? 'rgba(7, 27, 43, 0.14)' : 'rgba(255, 255, 255, 0.14)';

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Number(clamped.toFixed(2))}
      aria-disabled={disabled}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onKeyDown={handleKeyDown}
      className={`group relative flex touch-none select-none items-center py-2 before:absolute before:inset-x-0 before:-inset-y-[11px] before:content-[''] ${
        disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'
      } ${className}`}
    >
      {/* Track background */}
      <div
        className={`relative w-full overflow-hidden rounded-full ${trackClassName}`}
        style={{ backgroundColor: railColor }}
      >
        {/* Rule 17: Masked linear fill reveal instead of flat opacity step */}
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: `linear-gradient(90deg, ${activeColor} 0%, ${
              isLight ? '#167D8D' : '#0EA5E9'
            } 100%)`,
            clipPath: `inset(0 ${Math.max(0, 100 - pct)}% 0 0 round 9999px)`,
            WebkitClipPath: `inset(0 ${Math.max(0, 100 - pct)}% 0 0 round 9999px)`,
            transition: dragging
              ? 'none'
              : 'clip-path 180ms cubic-bezier(0.4, 0, 0.2, 1)',
          }}
        />
      </div>

      {/* Rules 5 & 14: 12% directional elongation on drag + zero-latency 1:1 position while held */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 -translate-y-1/2"
        style={{
          left: `calc(${pct}% - 7px)`,
          transition: dragging
            ? 'none'
            : 'left 180ms cubic-bezier(0.4, 0, 0.2, 1), transform 140ms cubic-bezier(0.4, 0, 0.2, 1), opacity 140ms cubic-bezier(0.4, 0, 0.2, 1)',
          transform: dragging
            ? 'scaleX(1.12) scaleY(1.04)'
            : hovered
              ? 'scale(1.06)'
              : 'scale(1)',
        }}
      >
        <span
          className="block h-3.5 w-3.5 rounded-full shadow-md ring-2 ring-white dark:ring-[#090A0F]"
          style={{ backgroundColor: isLight ? activeColor : '#F8FAFC' }}
        />
      </div>
    </div>
  );
}

/**
 * Rules 1, 2, 10, 11, 12, 13 & 15:
 * Trigger-origin popover with 180ms ease-out entrance from scale 0.95,
 * 20% shorter (144ms) ease-in exit collapsing back to trigger coordinates, zero bounce.
 */
interface TriggerPopoverProps {
  open: boolean;
  triggerRef?: { current: HTMLElement | null };
  anchorRect?: { top: number; left: number; width: number; height?: number } | null;
  fallbackOrigin?: string;
  role?: 'dialog' | 'listbox' | 'menu';
  ariaLabel?: string;
  className?: string;
  style?: React.CSSProperties;
  children: ReactNode;
}

export function TriggerPopover({
  open,
  triggerRef,
  anchorRect,
  fallbackOrigin = 'top right',
  role = 'dialog',
  ariaLabel,
  className = '',
  style,
  children,
}: TriggerPopoverProps) {
  const reduceMotion = useReducedMotion();
  const origin = resolveTransformOrigin(
    triggerRef?.current ?? null,
    anchorRect,
    fallbackOrigin
  );

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          role={role}
          aria-label={ariaLabel}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
          animate={
            reduceMotion
              ? { opacity: 1 }
              : { opacity: 1, scale: 1, transition: POPOVER_ENTER }
          }
          exit={
            reduceMotion
              ? { opacity: 0, pointerEvents: 'none', transition: POPOVER_EXIT }
              : { opacity: 0, scale: 0.95, pointerEvents: 'none', transition: POPOVER_EXIT }
          }
          style={{ transformOrigin: origin, ...style }}
          className={className}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/**
 * Rules 1, 7, 10, 13 & 15:
 * Modal container travelling along a subtle parabolic arc, scaling 0.95 -> 1.0,
 * with 20% shorter ease-in exit.
 */
export function ArcModalDialog({
  open,
  onClose,
  ariaLabel,
  backdropClassName = 'fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4',
  panelClassName = 'bg-[#FFFDF9]/95 dark:bg-[#0B0D13]/95 border border-[var(--border)] dark:border-white/15 shadow-2xl rounded-2xl p-6 max-w-md w-full max-h-[calc(100dvh-2rem)] overflow-y-auto',
  children,
}: {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  backdropClassName?: string;
  panelClassName?: string;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const panelRef = useRef<HTMLDivElement | null>(null);
  useOverlay(open, onClose, panelRef);

  const arcEnter: Transition = { duration: 0.25, ease: EASE_OUT };
  const arcExit: Transition = { duration: 0.2, ease: EASE_IN };

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="arc-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: MODAL_ENTER }}
          exit={{ opacity: 0, pointerEvents: 'none', transition: MODAL_EXIT }}
          className={backdropClassName}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          onClick={onClose}
        >
          <motion.div
            key="arc-modal-panel"
            ref={panelRef}
            tabIndex={-1}
            initial={
              reduceMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.95, x: -6, y: 18 }
            }
            animate={
              reduceMotion
                ? { opacity: 1 }
                : {
                    opacity: 1,
                    scale: 1,
                    x: [-6, 2, 0],
                    y: [18, -3, 0],
                    transition: arcEnter,
                  }
            }
            exit={
              reduceMotion
                ? { opacity: 0, transition: MODAL_EXIT }
                : {
                    opacity: 0,
                    scale: 0.95,
                    x: 4,
                    y: 12,
                    transition: arcExit,
                  }
            }
            onClick={(e) => e.stopPropagation()}
            className={`outline-none ${panelClassName}`}
          >
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/**
 * Rule 19: Lightweight rubber-band overscroll wrapper for vertical or horizontal scroll areas.
 * Applies damped elastic resistance past scroll boundaries and snaps back without overshoot.
 */
export function RubberBandContainer({
  axis = 'y',
  className = '',
  style,
  children,
  onScroll,
  scrollerRef,
  testId,
}: {
  axis?: 'x' | 'y';
  className?: string;
  style?: React.CSSProperties;
  children: ReactNode;
  onScroll?: () => void;
  scrollerRef?: React.RefObject<HTMLDivElement | null>;
  testId?: string;
}) {
  const internalRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = scrollerRef ?? internalRef;
  const [pull, setPull] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleSnapBack = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setPull(0), 110);
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el) return;

    if (axis === 'y') {
      const atTop = el.scrollTop <= 0 && e.deltaY < 0;
      const atBottom =
        el.scrollTop + el.clientHeight >= el.scrollHeight - 1 && e.deltaY > 0;
      if (atTop || atBottom) {
        const next = Math.max(-24, Math.min(24, -e.deltaY * 0.22));
        setPull(next);
        scheduleSnapBack();
      }
    } else {
      const atStart = el.scrollLeft <= 0 && e.deltaX < 0;
      const atEnd =
        el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && e.deltaX > 0;
      if (atStart || atEnd) {
        const next = Math.max(-24, Math.min(24, -e.deltaX * 0.22));
        setPull(next);
        scheduleSnapBack();
      }
    }
  };

  return (
    <div
      ref={scrollRef}
      data-testid={testId}
      onWheel={handleWheel}
      onScroll={onScroll}
      className={className}
      style={{
        overscrollBehavior: 'contain',
        ...style,
      }}
    >
      <div
        style={{
          transform:
            axis === 'y'
              ? `translate3d(0, ${pull}px, 0)`
              : `translate3d(${pull}px, 0, 0)`,
          transition:
            pull === 0
              ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
              : 'transform 60ms cubic-bezier(0, 0, 0.2, 1)',
        }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Shared layout transition preset using Rule 9 symmetric easeInOut.
 */
export const LAYOUT_MORPH_TRANSITION: Transition = {
  duration: 0.22,
  ease: EASE_IN_OUT,
};
