'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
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

  const width = 296;
  const margin = 12;
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 768;

  const rawLeft = active.rect.left + active.rect.width / 2 - width / 2;
  const left = Math.max(margin, Math.min(rawLeft, viewportW - width - margin));
  const showAbove = active.rect.bottom + 150 > viewportH && active.rect.top > 160;
  const top = showAbove ? active.rect.top - 8 : active.rect.bottom + 8;
  const pct = Math.round(active.hint.distance * 100);

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-label={`Petunjuk artikulasi bunyi ${active.hint.ipa}`}
      style={{
        position: 'fixed',
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        transform: showAbove ? 'translateY(-100%)' : 'none',
        zIndex: 60,
      }}
      className="rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface)] p-3.5 shadow-[0_6px_20px_rgba(0,0,0,0.08)] text-[var(--ink)]"
    >
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--border)]">
        <div className="flex items-center gap-2">
          <span className="px-1.5 py-0.5 rounded-[3px] bg-[var(--accent-tint)] border border-[var(--accent-border)] font-mono text-[13px] font-medium text-[var(--accent)]">
            /{active.hint.ipa}/
          </span>
          <span className="text-[12px] text-[var(--ink-muted)]">
            ditulis <span className="font-semibold text-[var(--ink)]">{active.hint.grapheme}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup petunjuk"
          className="h-5 w-5 inline-flex items-center justify-center rounded-[3px] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
        >
          <X size={13} strokeWidth={1.5} />
        </button>
      </div>

      {/* Articulatory Distance Bar */}
      <div className="mb-2.5">
        <div className="flex items-center justify-between text-[11px] font-mono text-[var(--ink-muted)] mb-1">
          <span>Jarak Artikulasi</span>
          <span className="text-[var(--ink)] font-medium">
            {active.hint.distance.toFixed(2)}
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
          <div
            className="h-full bg-[var(--accent)]"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <p className="text-[12.5px] leading-[1.55] text-[var(--ink)]">
        {active.hint.tip}
      </p>
    </div>
  );
}
