'use client';

import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { POPOVER_ENTER, POPOVER_EXIT, PRESS_SCALE, resolveTransformOrigin } from '@/lib/motion';
import type { ForeignHint } from '@/lib/types';

export interface ActiveHintAnchor {
  hint: ForeignHint;
  rect: { left: number; top: number; bottom: number; width: number };
}

interface ForeignHintPopoverProps {
  active: ActiveHintAnchor | null;
  onClose: () => void;
}

export default function ForeignHintPopover({
  active,
  onClose,
}: ForeignHintPopoverProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!active) return;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest('[data-foreign-hint-trigger="true"]')) {
          return;
        }
        onClose();
      }
    };

    window.addEventListener('keydown', handleKey);
    window.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [active, onClose]);

  if (!active) return null;

  const margin = 12;
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 768;
  const width = Math.min(296, Math.max(220, viewportW - margin * 2));

  const rawLeft = active.rect.left + active.rect.width / 2 - width / 2;
  const left = Math.max(margin, Math.min(rawLeft, viewportW - width - margin));
  const showAbove = active.rect.bottom + 150 > viewportH && active.rect.top > 160;
  const top = showAbove ? active.rect.top - 8 : active.rect.bottom + 8;
  const pct = Math.round(active.hint.distance * 100);
  const origin = resolveTransformOrigin(
    null,
    active.rect,
    showAbove ? 'bottom center' : 'top center'
  );

  return (
    <motion.div
      ref={cardRef}
      role="dialog"
      aria-label={`Petunjuk artikulasi bunyi ${active.hint.ipa}`}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1, transition: POPOVER_ENTER }}
      exit={{ opacity: 0, scale: 0.95, transition: POPOVER_EXIT }}
      style={{
        position: 'fixed',
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        maxWidth: 'calc(100vw - 24px)',
        transform: showAbove ? 'translateY(-100%)' : 'none',
        transformOrigin: origin,
        zIndex: 60,
      }}
      className="ocean-glass rounded-2xl p-3.5 text-[var(--ink)] shadow-xl"
    >
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
        <div className="flex items-center gap-2">
          <span className="rounded bg-[var(--accent-tint)] border border-[var(--accent-border)] px-1.5 py-0.5 text-[13px] font-medium text-[var(--accent)]">
            /{active.hint.ipa}/
          </span>
          <span className="text-[12px] text-[var(--ink-muted)]">
            ditulis <span className="font-semibold text-[var(--ink)]">{active.hint.grapheme}</span>
          </span>
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: PRESS_SCALE }}
          onClick={onClose}
          aria-label="Tutup petunjuk"
          className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
        >
          <X size={13} strokeWidth={1.5} />
        </motion.button>
      </div>

      {/* Articulatory Distance Bar with masked reveal (Rule 17) */}
      <div className="mb-2.5">
        <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--ink-muted)] tabular-nums">
          <span>Jarak Artikulasi</span>
          <span className="font-medium text-[var(--ink)]">
            {active.hint.distance.toFixed(2)}
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div
            className="h-full w-full bg-[var(--accent)]"
            style={{
              clipPath: `inset(0 ${Math.max(0, 100 - pct)}% 0 0 round 9999px)`,
            }}
          />
        </div>
      </div>

      <p className="text-[12.5px] leading-[1.55] text-[var(--ink)]">
        {active.hint.tip}
      </p>
    </motion.div>
  );
}
