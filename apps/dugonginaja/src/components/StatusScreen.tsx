import type { ReactNode } from 'react';

interface StatusScreenProps {
  eyebrow?: string;
  title: string;
  description: string;
  children?: ReactNode;
  /** `main` fills the app shell; `page` is for the standalone global-error document. */
  fullPage?: boolean;
}

/** Shared card for error / not-found / loading screens. Plain markup so it works in server components too. */
export function StatusScreen({ eyebrow, title, description, children, fullPage }: StatusScreenProps) {
  return (
    <main
      className={`relative z-10 flex w-full flex-1 items-center justify-center px-4 py-16 ${
        fullPage ? 'min-h-dvh' : 'min-h-[60dvh]'
      }`}
    >
      <div className="ocean-glass w-full max-w-[420px] space-y-4 rounded-3xl p-7 text-center">
        <div className="mx-auto h-2.5 w-2.5 rounded-[2px] bg-[var(--accent)]" aria-hidden="true" />
        {eyebrow ? (
          <p className="text-[11px] font-bold tracking-wide text-[var(--accent)] uppercase">{eyebrow}</p>
        ) : null}
        <h1 className="font-display text-lg font-bold text-[var(--ink)]">{title}</h1>
        <p className="text-[13px] leading-relaxed text-[var(--ink-muted)]">{description}</p>
        {children ? <div className="flex flex-wrap items-center justify-center gap-2 pt-1">{children}</div> : null}
      </div>
    </main>
  );
}

export const PRIMARY_BUTTON =
  'ocean-pill-btn ocean-active-pill inline-flex h-10 cursor-pointer items-center justify-center px-5 text-xs font-semibold';
export const SECONDARY_BUTTON =
  'ocean-pill-btn inline-flex h-10 cursor-pointer items-center justify-center border border-[var(--border-strong)] bg-[var(--surface-low)] px-5 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)]';
