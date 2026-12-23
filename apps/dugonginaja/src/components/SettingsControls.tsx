'use client';

import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

/** The controls every settings panel is built from. Each one is at least 44 px tall. */

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-bold text-[var(--ink)]">{title}</h3>
      {hint ? <p className="text-[13px] leading-snug text-pretty text-[var(--ink-muted)]">{hint}</p> : null}
      {children}
    </section>
  );
}

export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (next: T) => void;
  disabled?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      className="grid gap-1 rounded-full bg-[var(--surface-subtle)] p-1"
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          aria-pressed={value === opt.id}
          disabled={disabled}
          onClick={() => onChange(opt.id)}
          className={`min-h-11 cursor-pointer whitespace-nowrap rounded-full px-1 text-sm font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-45 ${
            value === opt.id ? 'ocean-active-pill' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  label,
  on,
  onToggle,
  testId,
}: {
  label: string;
  on: boolean;
  onToggle: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      data-testid={testId}
      className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl bg-[var(--surface-subtle)] px-4 text-left text-sm font-medium text-[var(--ink)]"
    >
      <span>{label}</span>
      <span
        aria-hidden="true"
        className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 ${
          on ? 'bg-[#0D9488] dark:bg-[#38BDF8]' : 'bg-[var(--border-strong)]'
        }`}
      >
        <span
          className={`h-5 w-5 rounded-full bg-white transition-transform duration-150 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none ${
            on ? 'translate-x-5' : ''
          }`}
        />
      </span>
    </button>
  );
}

export function SelectField({
  label,
  value,
  options,
  onChange,
  testId,
}: {
  label: string;
  value: string;
  options: readonly { id: string; label: string }[];
  onChange: (next: string) => void;
  testId?: string;
}) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        data-testid={testId}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-12 w-full cursor-pointer appearance-none rounded-2xl bg-[var(--surface-subtle)] pr-10 pl-4 text-base font-medium text-[var(--ink)] md:text-sm"
      >
        {options.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
      />
    </label>
  );
}

/** Opens or starts something. */
export function ActionRow({
  icon,
  label,
  onClick,
  disabled = false,
  testId,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  testId?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl bg-[var(--surface-subtle)] px-4 text-left text-sm font-medium text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span className="shrink-0 text-[var(--accent)]">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  );
}
