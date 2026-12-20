'use client';

import { useEffect, useRef, useState } from 'react';
import { formatBytes } from '@dugongin/phonetic-engine/engine-state';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useEngineState } from '@/hooks/useEngineState';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { resetEnglishEngine } from '@/lib/phonetic-worker';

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
      className="ocean-glass pointer-events-auto flex w-full max-w-lg items-start gap-2.5 rounded-2xl px-4 py-2.5 text-[13px] leading-snug text-[var(--ink)]"
    >
      <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[var(--streak)]" aria-hidden="true" />
      <p>
        <span className="font-semibold">Koneksi terputus.</span>{' '}
        <span className="text-[var(--ink-muted)]">
          Pelajaran dan frasa tersimpan tetap terbuka bila mesin baca sudah terunduh.
        </span>
      </p>
    </div>
  );
}

function EngineNotice() {
  const engine = useEngineState();
  const showInitializing = useAfterDelay(engine.phase === 'initializing', INIT_NOTICE_DELAY_MS);
  const peakPercentRef = useRef(0);
  if (engine.phase !== 'downloading') peakPercentRef.current = 0;

  if (engine.phase === 'error' && engine.error) {
    return (
      <div
        role="alert"
        data-testid="engine-error"
        className="ocean-glass pointer-events-auto w-full max-w-lg space-y-2.5 rounded-2xl px-4 py-3 text-[13px] leading-snug text-[var(--ink)]"
      >
        <p className="font-semibold">Mesin baca belum siap</p>
        <p className="text-[var(--ink-muted)]">{engine.error.message}</p>
        <button
          type="button"
          onClick={resetEnglishEngine}
          className="tactile-primary inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[13px] font-semibold"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Muat ulang
        </button>
      </div>
    );
  }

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
      'sekali unduh untuk offline',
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
          <span className="font-semibold">Mengunduh mesin baca</span>
          {percent !== null ? (
            <span className="tabular-nums text-[var(--ink-muted)]">{percent}%</span>
          ) : null}
        </div>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-high)]"
          role="progressbar"
          aria-label="Progres unduhan mesin baca"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent ?? undefined}
        >
          <div
            className={`h-full w-full origin-left rounded-full bg-[var(--accent)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              percent === null ? 'motion-safe:animate-pulse' : ''
            }`}
            style={{
              transform: `scaleX(${percent === null ? 0.3 : Math.max(0, Math.min(1, percent / 100))})`,
            }}
          />
        </div>
        <p className="truncate text-[11px] text-[var(--ink-muted)]">{detail}</p>
      </div>
    );
  }

  if (showInitializing) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="engine-initializing"
        className="ocean-glass pointer-events-auto rounded-full px-4 py-2 text-[12px] font-semibold text-[var(--ink-muted)]"
      >
        Menyiapkan panduan baca…
      </div>
    );
  }

  return null;
}

export function StatusNotices({
  offsetForSidebar = false,
  offsetForLesson = false,
}: {
  offsetForSidebar?: boolean;
  offsetForLesson?: boolean;
}) {
  const online = useOnlineStatus();
  const posClass = offsetForLesson
    ? 'inset-x-0 top-[calc(env(safe-area-inset-top,0px)+4.75rem)]'
    : offsetForSidebar
      ? 'inset-x-0 top-[calc(env(safe-area-inset-top,0px)+4rem)] lg:left-[220px] lg:right-[296px] lg:top-4 xl:left-[236px] xl:right-[324px]'
      : 'inset-x-0 top-[calc(env(safe-area-inset-top,0px)+4rem)]';

  return (
    <div className={`pointer-events-none fixed z-50 flex flex-col items-center gap-2 px-4 ${posClass}`}>
      {online ? null : <OfflineNotice />}
      <EngineNotice />
    </div>
  );
}
