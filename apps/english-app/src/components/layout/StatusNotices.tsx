'use client';

import { useEffect, useRef, useState } from 'react';
import { formatBytes } from '@dugongin/phonetic-engine/engine-state';
import { RefreshCw } from 'lucide-react';
import { OfflineIcon } from '@/components/icons';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useEngineState } from '@/hooks/useEngineState';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { resetEnglishEngine } from '@/lib/phonetic-worker';
import { t, uiLocale } from '@/lib/i18n';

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
      <OfflineIcon className="mt-0.5 h-5 w-5" />
      <p>
        <span className="font-semibold">{t('notice.offline')}</span>{' '}
        <span className="text-[var(--ink-muted)]">
          {t('notice.offlineNote')}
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
        <p className="font-semibold">{t('notice.readingFailed')}</p>
        <p className="text-[var(--ink-muted)]">{uiLocale() === 'id' ? engine.error.message : t('notice.readingFailedNote')}</p>
        <button
          type="button"
          onClick={resetEnglishEngine}
          className="tactile-primary inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[13px] font-semibold"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {t('common.retry')}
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
      t('notice.once'),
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
          <span className="font-semibold">{t('notice.preparing')}</span>
          {percent !== null ? (
            <span className="tabular-nums text-[var(--ink-muted)]">{percent}%</span>
          ) : null}
        </div>
        <ProgressBar
          value={percent ?? 30}
          max={100}
          label={t('notice.progress')}
          heightClass="h-2"
          indeterminate={percent === null}
          minVisibleRatio={0}
        />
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
        {t('practice.preparing')}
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
      ? 'inset-x-0 top-[calc(env(safe-area-inset-top,0px)+4rem)] lg:right-[416px] lg:left-[88px] lg:top-4 xl:left-[256px]'
      : 'inset-x-0 top-[calc(env(safe-area-inset-top,0px)+4rem)]';

  return (
    <div className={`pointer-events-none fixed z-50 flex flex-col items-center gap-2 px-4 ${posClass}`}>
      {online ? null : <OfflineNotice />}
      <EngineNotice />
    </div>
  );
}
