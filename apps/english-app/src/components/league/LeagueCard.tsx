'use client';

import Link from 'next/link';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { FlowImage } from '@/components/FlowImage';
import { useLearning } from '@/components/providers/LearningProvider';
import { useNow } from '@/hooks/useNow';
import { LEAGUES, leagueName, PROMOTED, placeOf, standings, type LeagueState } from '@/lib/league';
import { t } from '@/lib/i18n';

/** What the rank means and what to do next, in one sentence. */
export function rankMessage(league: LeagueState, now: Date): string {
  const place = placeOf(league, now);
  if (!place) return t('league.join');
  if (place.zone === 'promotion') return t('league.inUp', { name: leagueName(league.tier + 1) });
  if (place.zone === 'demotion') return t('league.inDown');
  if (league.tier === LEAGUES.length - 1) return t('league.atTop');
  const ahead = standings(league, '', now)[PROMOTED - 1].xp - league.xp + 1;
  return t('league.missing', { xp: ahead });
}

export function LeagueCard() {
  const { hydrated, progress } = useLearning();
  const now = useNow();
  const { league } = progress;
  // The ranking depends on the clock and on this device, so the server leaves it out.
  const place = hydrated ? placeOf(league, now) : null;
  const tier = LEAGUES[league.tier];
  const Arrow = place?.zone === 'promotion' ? ArrowUp : place?.zone === 'demotion' ? ArrowDown : null;

  return (
    <section aria-labelledby="rail-league" data-testid="rail-league" className="shrink-0 rounded-2xl border-2 border-[var(--line)] p-4.5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="rail-league" className="text-[19px] font-bold">{t('league.of', { name: leagueName(league.tier) })}</h2>
        <Link href="/leaderboard" className="-my-3 inline-flex min-h-11 items-center text-[14px] font-bold whitespace-nowrap text-[var(--accent)] uppercase">
          {t('league.see')}
        </Link>
      </div>
      <div className="mt-2.5 flex items-center gap-4">
        <span className="relative">
          <FlowImage key={league.tier} name={`liga-${tier.id}`} height={62} className="stat-pop" />
          {Arrow ? (
            <span
              className={`absolute -right-2 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[var(--bg)] ${
                place?.zone === 'promotion' ? 'bg-[var(--success)] text-[var(--success-ink)]' : 'bg-[var(--danger)] text-[var(--danger-ink)]'
              }`}
            >
              <Arrow className="h-3.5 w-3.5" strokeWidth={3.5} aria-hidden="true" />
            </span>
          ) : null}
        </span>
        <div className="min-w-0">
          {place ? (
            <p className="text-[17px] font-bold">
              {t('league.rank')}{' '}
              <span key={place.rank} className={`stat-pop inline-block ${place.zone === 'demotion' ? 'text-[var(--danger)]' : 'text-[var(--success)]'}`}>
                #{place.rank}
              </span>
            </p>
          ) : null}
          <p className="text-[16px] leading-snug text-[var(--ink-muted)]">
            {league.result && league.result.to > league.result.from && !place ? t('league.up', { name: leagueName(league.tier) }) : hydrated ? rankMessage(league, now) : ' '}
          </p>
        </div>
      </div>
    </section>
  );
}
