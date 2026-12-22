import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { FlowImage } from '@/components/FlowImage';
import { FlameIcon, FreezeIcon } from '@/components/icons';
import { FullScreen } from '@/components/streak/FullScreen';
import { useLearning } from '@/components/providers/LearningProvider';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useNow } from '@/hooks/useNow';
import { prizeOf, weekOfMarks, type WeekDay } from '@/lib/commitment';
import { todayIsoDate } from '@/lib/progress';
import { formatNumber, t } from '@/lib/i18n';


function Day({ day }: { day: WeekDay }) {
  return (
    <li data-day={day.label} data-mark={day.mark ?? undefined} aria-current={day.today ? 'date' : undefined} className="flex flex-col items-center gap-2">
      <span className={`text-[14px] font-bold ${day.today ? 'text-[var(--streak)]' : 'text-[var(--ink-muted)]'}`}>{day.label}</span>
      <span className={`week-day ${day.today ? 'week-today' : ''}`}>
        {day.mark === 'done' ? <Check className="h-5.5 w-5.5" strokeWidth={4} aria-hidden="true" /> : day.mark === 'beku' ? <FreezeIcon className="h-7 w-7" /> : null}
        <span className="sr-only">{t(day.mark === 'done' ? 'streak.dayDone' : day.mark === 'beku' ? 'streak.dayFrozen' : 'streak.dayOpen')}</span>
      </span>
    </li>
  );
}

/** The streak as a picture: flame, number, week, and the promise as one thin bar. */
export function StreakStatus({ onClose, onChoose, onClaim }: { onClose: () => void; onChoose: () => void; onClaim: () => void }) {
  const { progress } = useLearning();
  const today = todayIsoDate(useNow());
  const { streakDays, streakFreezes, dayMarks, commitment } = progress;
  const promise = commitment.current?.status === 'broken' ? null : commitment.current;
  const prize = promise && prizeOf(promise.mode, promise.days);

  return (
    <FullScreen titleId="streak-title" testId="streak-screen" onClose={onClose}>
      <div className="flex flex-col items-center">
        {/* Drawn, not a picture: it is this large on sharp screens. */}
        <FlameIcon className={`h-42 w-42 ${streakDays > 0 ? 'stat-pop' : 'opacity-45 grayscale'}`} />
        <h2 id="streak-title" className="mt-3 text-center">
          <span className="block text-[92px] leading-[0.95] font-extrabold tracking-tight text-[#F0640A] tabular-nums">{formatNumber(streakDays)}</span>
          <span className="mt-1 block text-[21px] font-bold">{t('streak.inARow')}</span>
        </h2>
      </div>

      <ol aria-label={t('streak.week')} className="mt-8 grid grid-cols-7 rounded-2xl border-2 border-[var(--line)] px-2 py-4">
        {weekOfMarks(dayMarks, today).map((day) => (
          <Day key={day.iso} day={day} />
        ))}
      </ol>

      {promise?.status === 'won' ? (
        <button type="button" data-sound="none" data-testid="promise-claim" onClick={onClaim} className="tactile-primary mt-3.5 flex h-15 items-center justify-center gap-3 rounded-2xl text-[17px] font-bold tracking-[0.04em] uppercase">
          <FlowImage name="piala" height={36} />
          {t('streak.claim')}
        </button>
      ) : promise && prize ? (
        <div data-testid="promise-card" className="mt-3.5 flex items-center gap-4 rounded-2xl border-2 border-[var(--line)] px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="mb-2 text-[17px] leading-none font-bold tabular-nums">
              {t('common.dayOf', { kept: promise.kept, days: promise.days })}
            </p>
            <ProgressBar value={promise.kept} max={promise.days} label={t('settings.promise')} heightClass="h-3.5" trackClass="bg-[var(--line)]" fillClass="bg-[var(--quest)]" minVisibleRatio={0.05} />
          </div>
          <span className="flex shrink-0 flex-col items-center gap-0.5 text-[13px] font-bold text-[var(--xp)] tabular-nums">
            <FlowImage name="piala" height={36} />+{formatNumber(prize.xp)} XP
          </span>
        </div>
      ) : (
        <button type="button" data-testid="set-target" onClick={onChoose} className="tactile-primary mt-3.5 h-13 rounded-2xl text-[16px] font-bold tracking-[0.04em] uppercase">
          {t('streak.setTarget')}
        </button>
      )}

      <div data-testid="freeze-chip" className="mt-3.5 flex items-center gap-3 rounded-2xl border-2 border-[var(--line)] py-1.5 pr-2 pl-4">
        <FreezeIcon className="h-8 w-8 shrink-0" />
        <span className="flex-1 text-[16px] font-bold tabular-nums">{t('streak.freezes', { n: streakFreezes })}</span>
        <Link href="/shop" onClick={onClose} className="inline-flex h-11 items-center gap-1 rounded-xl px-3 text-[15px] font-bold text-[var(--accent)]">
          {t('nav.shop')}
          <ArrowRight className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
        </Link>
      </div>
    </FullScreen>
  );
}
