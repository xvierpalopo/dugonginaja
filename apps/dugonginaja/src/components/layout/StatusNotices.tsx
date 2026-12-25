'use client';

import { useEffect, useRef, useState } from 'react';
import { useEngineState } from '@/hooks/useEngineState';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { formatBytes } from '@dugongin/phonetic-engine/engine-state';
import { resetEngine } from '@/lib/phonetic-worker';

/** Only mention the quiet "initializing" phase when it drags on; short cache-hit loads should not flash a banner. */
const INIT_NOTICE_DELAY_MS = 1500;

function useAfterDelay(active: boolean, delayMs: number): boolean {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    if (!active) {
      setElapsed(false);
      return;
    }
    const timer = setTimeout(() => setElapsed(true), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs]);
  return active && elapsed;
}

function OfflineNotice() {
  return (
    <div
      role="status"
      data-testid="offline-banner"
      className="ocean-glass pointer-events-auto w-full max-w-lg rounded-2xl px-4 py-2.5 text-[12px] leading-snug text-[var(--ink)]"
    >
      <span className="font-semibold">Kamu sedang offline.</span>{' '}
      <span className="text-[var(--ink-muted)]">
        Teks dan Teleprompter tetap jalan. Cari lagu butuh internet.
      </span>
    </div>
  );
}

/** `quiet`: the page shows the progress itself, only problems are news. */
function EngineNotice({ quiet }: { quiet: boolean }) {
  const engine = useEngineState();
  const showInitializing = useAfterDelay(engine.phase === 'initializing', INIT_NOTICE_DELAY_MS);
  // Sizes of parallel downloads become known one by one; never let the bar move backwards.
  const peakPercentRef = useRef(0);
  if (engine.phase !== 'downloading') peakPercentRef.current = 0;

  if (engine.phase === 'error' && engine.error) {
    return (
      <div
        role="alert"
        data-testid="engine-error"
        className="ocean-glass pointer-events-auto w-full max-w-lg space-y-2.5 rounded-2xl px-4 py-3 text-[12px] leading-snug text-[var(--ink)]"
      >
        <p className="text-[13px] font-semibold">Cara baca belum siap</p>
        <p className="text-[var(--ink-muted)]">{engine.error.message}</p>
        <button
          type="button"
          onClick={resetEngine}
          className="ocean-pill-btn ocean-active-pill min-h-10 cursor-pointer px-4 text-xs font-semibold"
        >
          Coba lagi
        </button>
      </div>
    );
  }

  if (quiet) return null;

  if (engine.phase === 'downloading') {
    const known = engine.totalBytes > 0;
    const rawPercent = known
      ? Math.min(99, Math.round((engine.loadedBytes / engine.totalBytes) * 100))
      : null;
    if (rawPercent !== null) peakPercentRef.current = Math.max(peakPercentRef.current, rawPercent);
    const percent = rawPercent === null ? null : peakPercentRef.current;
    const detail = [
      known
        ? `${formatBytes(engine.loadedBytes)} / ${formatBytes(engine.totalBytes)}`
        : engine.loadedBytes > 0
          ? formatBytes(engine.loadedBytes)
          : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="engine-progress"
        className="ocean-glass pointer-events-auto w-full max-w-sm space-y-1.5 rounded-2xl px-4 py-2.5 text-[12px] leading-snug text-[var(--ink)]"
      >
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-semibold">Menyiapkan cara baca</span>
          {percent !== null ? (
            <span className="tabular-nums text-[var(--ink-muted)]">{percent}%</span>
          ) : null}
        </div>
        <div
          className="h-1 overflow-hidden rounded-full bg-[var(--surface-high)]"
          role="progressbar"
          aria-label="Menyiapkan cara baca"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent ?? undefined}
        >
          <div
            className={`h-full w-full origin-left rounded-full bg-[var(--accent)] transition-transform duration-200 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none ${
              percent === null ? 'motion-safe:animate-pulse' : ''
            }`}
            style={{
              transform: `scaleX(${percent === null ? 0.33 : Math.max(0, Math.min(1, percent / 100))})`,
            }}
          />
        </div>
        <p className="truncate text-[11px] text-[var(--ink-muted)]">
          {detail ? `${detail} · ` : ''}cukup sekali saja
        </p>
      </div>
    );
  }

  if (showInitializing) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="engine-initializing"
        className="ocean-glass pointer-events-auto rounded-full px-4 py-1.5 text-[12px] font-medium text-[var(--ink-muted)]"
      >
        Menyiapkan cara baca…
      </div>
    );
  }

  return null;
}

/**
 * Floating status stack under the top bar: offline notice and phonetic-engine progress / recoverable error.
 * Fixed (not in flow) because the Karaoke stage is exactly one viewport tall and must not grow. On the stage it
 * starts at the strip above the lyrics, clear of the video.
 */
export function StatusNotices({ engineEnabled, onStage }: { engineEnabled: boolean; onStage: boolean }) {
  const online = useOnlineStatus();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[var(--stage-strip-y,calc(env(safe-area-inset-top,0px)+4.75rem))] z-[60] flex flex-col items-center gap-2 px-3">
      {online ? null : <OfflineNotice />}
      {engineEnabled ? <EngineNotice quiet={onStage} /> : null}
    </div>
  );
}
