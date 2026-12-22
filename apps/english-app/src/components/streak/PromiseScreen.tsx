import { useState } from 'react';
import { Mascot } from '@dugongin/mascot';
import { FullScreen } from '@/components/streak/FullScreen';
import { useLearning } from '@/components/providers/LearningProvider';
import { COMMITMENT_DAYS, betLine, prizeLine, prizeOf, type CommitmentDays } from '@/lib/commitment';
import { t } from '@/lib/i18n';

/** How many days? Four rows, one button. XP at stake is a single switch, and only for who has the XP. */
export function PromiseScreen({ first, next, bet, onClose, onStarted }: { first: CommitmentDays; next: boolean; bet: boolean; onClose: () => void; onStarted: () => void }) {
  const { progress, mascotId, startPromise, dismissPromise } = useLearning();
  const ended = progress.commitment.current?.status === 'broken' ? progress.commitment.current : null;
  const [days, setDays] = useState<CommitmentDays>(ended?.days ?? first);
  const [wish, setBet] = useState(bet);
  const { stake } = prizeOf('taruhan', days);
  const affordable = progress.xp >= stake;
  const betting = wish && affordable;
  const later = () => {
    dismissPromise();
    onClose();
  };

  return (
    <FullScreen
      titleId="promise-title"
      testId="promise-screen"
      onClose={later}
      footer={
        <div className="shrink-0">
          <button
            type="button"
            data-testid="promise-start"
            onClick={() => {
              startPromise(days, betting ? 'taruhan' : 'apresiasi');
              onStarted();
            }}
            className="tactile-primary h-13 w-full rounded-2xl text-[17px] font-bold tracking-[0.05em] uppercase tabular-nums"
          >
            {t('promise.start', { n: days })}
          </button>
          <button type="button" onClick={later} className="mt-2 h-12 w-full rounded-2xl text-[16px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)]">
            {t('common.later')}
          </button>
        </div>
      }
    >
      <div className="flex justify-center">
        <Mascot character={mascotId} state={ended ? 'encourage' : 'happy'} size={176} sizeLg={196} quirks={false} />
      </div>
      <h2 id="promise-title" className="mt-3 text-center text-[25px] leading-tight font-bold text-balance tabular-nums">
        {next ? t('promise.next', { n: days }) : t(ended ? 'promise.broken' : 'promise.how')}
      </h2>
      {ended?.mode === 'taruhan' ? (
        <p className="mt-1.5 text-center text-[15px] text-[var(--ink-muted)] tabular-nums">{t('promise.lost', { n: prizeOf('taruhan', ended.days).stake })}</p>
      ) : null}

      <div role="radiogroup" aria-label={t('promise.length')} className="mt-6 flex flex-col gap-2.5">
        {COMMITMENT_DAYS.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={n === days}
            data-days={n}
            data-state={n === days ? 'selected' : 'default'}
            onClick={() => setDays(n)}
            className="tactile-option flex h-15 items-center gap-2.5 rounded-2xl px-4 whitespace-nowrap tabular-nums"
          >
            <span className="text-[19px] font-extrabold">{t('common.days', { n })}</span>
            {n === 7 ? <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[12px] font-bold text-[var(--accent-ink)]">{t('promise.popular')}</span> : null}
            <span className="ml-auto text-[15px] font-bold text-[var(--xp)]">{prizeLine(betting ? 'taruhan' : 'apresiasi', n)}</span>
          </button>
        ))}
      </div>

      {/* The place is kept, so nothing moves when the switch comes and goes. */}
      <div className="mt-3 h-12">
        {affordable ? (
          <button
            type="button"
            role="switch"
            aria-checked={betting}
            data-testid="bet-toggle"
            onClick={() => setBet(!betting)}
            className="flex h-12 w-full items-center justify-between gap-3 px-4 text-left text-[15px] font-bold tabular-nums"
          >
            {betting ? t('promise.risk', { n: stake }) : betLine(days)}
            <span aria-hidden="true" data-on={betting ? '' : undefined} className="toggle shrink-0">
              <span className="block" />
            </span>
          </button>
        ) : null}
      </div>
    </FullScreen>
  );
}
