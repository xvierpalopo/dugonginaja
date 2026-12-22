'use client';

import { Mascot, type MascotId } from '@dugongin/mascot';
import { DugongLogo } from '@/components/icons';
import { ProgressBar } from '@/components/ui/ProgressBar';

interface MascotLoadingScreenProps {
  character?: MascotId;
  label?: string;
  progress?: number | null;
  fullScreen?: boolean;
}

/**
 * Loading state with the host mascot and the brand logo.
 * Progress bar uses GPU scaleX with ease-out transform transitions.
 */
export function MascotLoadingScreen({
  character = 'dugong',
  label = 'Menyiapkan mesin baca…',
  progress = null,
  fullScreen = true,
}: MascotLoadingScreenProps) {
  const clamped =
    typeof progress === 'number' && Number.isFinite(progress)
      ? Math.max(0.06, Math.min(1, progress))
      : null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="mascot-loading-screen"
      className={`flex flex-col items-center justify-center gap-5 bg-[var(--bg)] px-6 text-center text-[var(--ink)] ${
        fullScreen ? 'min-h-[70dvh] w-full' : 'min-h-[260px] w-full rounded-3xl border border-[var(--border)]'
      }`}
    >
      <div className="relative flex flex-col items-center">
        {/* Sound wave bars beside mascot */}
        <div className="flex items-end gap-3">
          <div aria-hidden="true" className="mb-4 flex h-8 items-end gap-1">
            {[0.5, 0.9, 0.65].map((scale, i) => (
              <span
                key={`l-${i}`}
                className="mascot-wave-bar h-6 w-1 rounded-full bg-[var(--accent)]/65"
                style={{ animationDelay: `${i * 0.16}s`, transform: `scaleY(${scale})` }}
              />
            ))}
          </div>

          <div
            data-mascot-slot={character}
            className="flex h-28 w-28 items-center justify-center"
          >
            <Mascot character={character} state="speaking" size={108} />
          </div>

          <div aria-hidden="true" className="mb-4 flex h-8 items-end gap-1">
            {[0.65, 0.9, 0.5].map((scale, i) => (
              <span
                key={`r-${i}`}
                className="mascot-wave-bar h-6 w-1 rounded-full bg-[var(--accent)]/65"
                style={{ animationDelay: `${(i + 1) * 0.16}s`, transform: `scaleY(${scale})` }}
              />
            ))}
          </div>
        </div>

        {/* Slim capsule floor shadow matching reference */}
        <span
          aria-hidden="true"
          className="mt-1 h-2 w-24 rounded-full bg-[var(--border-strong)]"
        />
      </div>

      <div className="flex w-full max-w-[240px] flex-col items-center gap-2.5">
        <ProgressBar
          value={(clamped ?? 0.35) * 100}
          max={100}
          label={label}
          heightClass="h-2.5"
          indeterminate={clamped === null}
          minVisibleRatio={0.06}
        />
        <p className="text-[14px] font-semibold text-[var(--ink-muted)]">{label}</p>
      </div>

      <span className="inline-flex items-center gap-1.5 text-[13px] font-bold">
        <DugongLogo className="h-6 w-6" />
        Dugongin Inggris
      </span>
    </div>
  );
}
