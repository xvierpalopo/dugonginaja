'use client';

import { Mascot, type MascotId } from '@dugongin/mascot';
import { Music } from 'lucide-react';

interface MascotLoadingScreenProps {
  character?: MascotId;
  label?: string;
  progress?: number | null;
  fullScreen?: boolean;
}

/**
 * Reusable mascot loading state ready for final SVG/Rive mascot plug-in.
 * Progress bar uses GPU scaleX with ease-out transform transitions.
 */
export function MascotLoadingScreen({
  character = 'vanvan',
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
        {/* Subtle floating music note accents */}
        <span
          aria-hidden="true"
          className="mascot-note-float pointer-events-none absolute -top-2 -right-3 text-[var(--accent)]"
        >
          <Music className="h-5 w-5" />
        </span>
        <span
          aria-hidden="true"
          className="mascot-note-float pointer-events-none absolute top-3 -left-5 text-[var(--xp)]"
          style={{ animationDelay: '0.6s' }}
        >
          <Music className="h-4 w-4" />
        </span>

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
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-high)]"
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={clamped !== null ? Math.round(clamped * 100) : undefined}
        >
          <div
            className={`h-full w-full origin-left rounded-full bg-[var(--accent)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              clamped === null ? 'motion-safe:animate-pulse' : ''
            }`}
            style={{ transform: `scaleX(${clamped ?? 0.35})` }}
          />
        </div>
        <p className="text-[13px] font-bold tracking-[0.06em] text-[var(--ink-muted)] uppercase">
          {label}
        </p>
      </div>
    </div>
  );
}
