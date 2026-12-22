'use client';

import { useEffect, useRef, useState } from 'react';
import { FlowImage } from '@/components/FlowImage';
import { t } from '@/lib/i18n';

const BROKEN_MS = 1100;

/** Hearts left. The heart breaks for a moment when one is lost, and stays broken at zero. */
export function HeartMeter({ hearts }: { hearts: number }) {
  const before = useRef(hearts);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    const lost = hearts < before.current;
    before.current = hearts;
    if (!lost) return;
    setBroken(true);
    const timer = window.setTimeout(() => setBroken(false), BROKEN_MS);
    return () => window.clearTimeout(timer);
  }, [hearts]);
  const cracked = broken || hearts === 0;
  return (
    <span aria-label={t('lesson.hearts', { n: hearts })} data-testid="hearts" data-broken={cracked ? '' : undefined} className="ml-1.5 inline-flex shrink-0 items-center gap-1.5 text-[17px] font-bold text-[var(--heart)] tabular-nums sm:ml-3">
      <span className="relative inline-flex h-7.5 w-8.5 items-center justify-center">
        {/* Both stay mounted, so the broken one is there the moment it is needed. */}
        <FlowImage name="hati" height={29} className={cracked ? 'invisible absolute' : 'stat-pop absolute'} />
        <FlowImage name="hati-patah" height={29} className={cracked ? 'heart-crack absolute' : 'invisible absolute'} />
      </span>
      {hearts}
    </span>
  );
}
