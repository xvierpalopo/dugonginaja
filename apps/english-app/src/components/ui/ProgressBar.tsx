'use client';

interface ProgressBarProps {
  value: number;
  max?: number;
  label: string;
  heightClass?: string;
  fillClass?: string;
  trackClass?: string;
  trackStyle?: React.CSSProperties;
  fillStyle?: React.CSSProperties;
  indeterminate?: boolean;
  gloss?: boolean;
  minVisibleRatio?: number;
}

/**
 * GPU-composited progress bar: a full-width fill slides in, so its end cap stays round.
 * Uses transform-only animation with ease-out timing.
 */
export function ProgressBar({
  value,
  max = 100,
  label,
  heightClass = 'h-3',
  fillClass = 'bg-[var(--accent)]',
  trackClass = 'bg-[var(--surface-high)]',
  trackStyle,
  fillStyle,
  indeterminate = false,
  gloss = true,
  minVisibleRatio = 0.04,
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 100;
  const rawRatio = Number.isFinite(value) ? Math.max(0, Math.min(1, value / safeMax)) : 0;
  const displayRatio = indeterminate
    ? 0.35
    : rawRatio <= 0
      ? 0
      : Math.max(minVisibleRatio, rawRatio);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-full ${heightClass} ${trackClass}`}
      style={trackStyle}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={indeterminate ? undefined : Math.round(Math.max(0, Math.min(safeMax, value)))}
    >
      <div
        className={`relative h-full w-full overflow-hidden rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          indeterminate ? 'motion-safe:animate-pulse' : ''
        } ${fillClass}`}
        style={{
          ...fillStyle,
          transform: `translateX(${(displayRatio - 1) * 100}%)`,
        }}
      >
        {gloss ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1.5 top-[2px] h-[28%] rounded-full bg-white/32"
          />
        ) : null}
      </div>
    </div>
  );
}
