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
  showFlags?: boolean;
}

export function AccentFlag({ accent, className = 'h-3.5 w-5' }: { accent: LearningAccent; className?: string }) {
  if (accent === 'en-gb') {
    return (
      <svg
        viewBox="0 0 24 16"
        aria-hidden="true"
        className={`shrink-0 overflow-hidden rounded-[3px] border border-black/15 ${className}`}
      >
        <rect width="24" height="16" fill="#1E3A8A" />
        <path d="M0 0 L24 16 M24 0 L0 16" stroke="#FFFFFF" strokeWidth="3.2" />
        <path d="M0 0 L24 16 M24 0 L0 16" stroke="#DC2626" strokeWidth="1.4" />
        <rect x="9.5" width="5" height="16" fill="#FFFFFF" />
        <rect y="5.5" width="24" height="5" fill="#FFFFFF" />
        <rect x="10.6" width="2.8" height="16" fill="#DC2626" />
        <rect y="6.6" width="24" height="2.8" fill="#DC2626" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 16"
      aria-hidden="true"
      className={`shrink-0 overflow-hidden rounded-[3px] border border-black/15 ${className}`}
    >
      <rect width="24" height="16" fill="#FFFFFF" />
      <rect y="0" width="24" height="2.28" fill="#DC2626" />
      <rect y="4.57" width="24" height="2.28" fill="#DC2626" />
      <rect y="9.14" width="24" height="2.28" fill="#DC2626" />
      <rect y="13.71" width="24" height="2.29" fill="#DC2626" />
      <rect width="10.5" height="8.5" fill="#1E3A8A" />
      <circle cx="3" cy="2.6" r="0.8" fill="#FFFFFF" />
      <circle cx="7" cy="2.6" r="0.8" fill="#FFFFFF" />
      <circle cx="5" cy="4.4" r="0.8" fill="#FFFFFF" />
      <circle cx="3" cy="6.2" r="0.8" fill="#FFFFFF" />
      <circle cx="7" cy="6.2" r="0.8" fill="#FFFFFF" />
    </svg>
  );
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
  showFlags = true,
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
              compact ? 'hit-44 min-h-9 px-2.5 text-[12px]' : 'min-h-11 px-3.5 text-[13px]'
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
              {showFlags ? (
                <AccentFlag accent={opt.id} className={compact ? 'h-2.5 w-3.5' : 'h-3 w-4.5'} />
              ) : null}
              <span>{opt.short}</span>
              {compact ? null : <span className="font-medium">{opt.label}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
