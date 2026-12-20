'use client';

import { motion } from 'framer-motion';
import { SPRING_CRITICALLY_DAMPED } from '@/lib/motion';
import type { LearningAccent } from '@/lib/types';

interface AccentToggleProps {
  value: LearningAccent;
  onChange: (next: LearningAccent) => void;
  layoutId?: string;
  compact?: boolean;
}

const ACCENT_OPTIONS: { id: LearningAccent; short: string; label: string }[] = [
  { id: 'en-us', short: 'US', label: 'Amerika' },
  { id: 'en-gb', short: 'UK', label: 'British' },
];

export function AccentToggle({
  value,
  onChange,
  layoutId = 'accent-pill',
  compact = false,
}: AccentToggleProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Pilih aksen bahasa Inggris"
      className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1"
    >
      {ACCENT_OPTIONS.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.id)}
            className={`relative min-h-9 rounded-lg px-3 text-[13px] font-medium whitespace-nowrap ${
              active ? 'text-[var(--accent-ink)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            } ${compact ? 'px-2.5 text-xs' : 'min-h-10 px-3.5'}`}
          >
            {active ? (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_CRITICALLY_DAMPED}
                className="absolute inset-0 rounded-lg bg-[var(--accent)]"
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <span className="font-semibold">{opt.short}</span>
              {compact ? null : <span>{opt.label}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
