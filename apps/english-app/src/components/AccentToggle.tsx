'use client';

import { motion } from 'framer-motion';
import { SPRING_CRITICALLY_DAMPED } from '@/lib/motion';
import type { LearningAccent } from '@/lib/types';

interface AccentToggleProps {
  value: LearningAccent;
  onChange: (next: LearningAccent) => void;
  layoutId?: string;
  compact?: boolean;
  fullWidth?: boolean;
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
  fullWidth = false,
}: AccentToggleProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Pilih aksen bahasa Inggris"
      className={`inline-flex rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] p-1 ${
        fullWidth ? 'w-full' : ''
      }`}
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
            className={`ocean-pill-btn relative inline-flex items-center justify-center font-semibold whitespace-nowrap ${
              fullWidth ? 'flex-1' : ''
            } ${
              compact ? 'min-h-8 px-2.5 text-[12px]' : 'min-h-9 px-3.5 text-[13px]'
            } ${
              active
                ? 'text-[var(--accent-ink)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            {active ? (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_CRITICALLY_DAMPED}
                className="absolute inset-0 rounded-full bg-[var(--accent)]"
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <span>{opt.short}</span>
              {compact ? null : <span className="font-medium">{opt.label}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
