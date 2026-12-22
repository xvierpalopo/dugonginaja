'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { CompanionMascot } from '@/components/CompanionMascot';
import { FlowImage } from '@/components/FlowImage';
import { ClockIcon } from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { useNow } from '@/hooks/useNow';
import { celebrate } from '@/lib/celebration';
import { rich } from '@/components/ui/Rich';
import { DEMOTED, LEAGUES, leagueName, PROMOTED, daysLeft, placeOf, standings, type LeagueResult, type LeagueZone, type Standing } from '@/lib/league';
import { t } from '@/lib/i18n';
import { shownName } from '@/lib/progress';

const CLIMB_AFTER_MS = 800;
const ROW_SPRING = { type: 'spring', stiffness: 260, damping: 30 } as const;
const AVATARS = ['#2F7F8F', '#B4532A', '#4C6FB1', '#8A5A9E', '#3F8A5B', '#B23A5B'] as const;
const ZONE_TEXT: Record<LeagueZone, string> = {
  promotion: 'text-[var(--success)]',
  safe: 'text-[var(--ink-muted)]',
  demotion: 'text-[var(--danger)]',
};

/** You where you were last time; the others keep their order. */
function withYouAt(rows: Standing[], rank: number): Standing[] {
  const you = rows.find((row) => row.you)!;
  const rest = rows.filter((row) => !row.you);
  return [...rest.slice(0, rank - 1), you, ...rest.slice(rank - 1)].map((row, i) => ({ ...row, rank: i + 1, zone: rows[i].zone }));
}

function ZoneLine({ zone }: { zone: 'promotion' | 'demotion' }) {
  const Arrow = zone === 'promotion' ? ArrowUp : ArrowDown;
  return (
    <motion.li layout="position" transition={ROW_SPRING} className={`flex h-11 items-center justify-center gap-4 text-[15px] font-bold tracking-[0.04em] uppercase ${ZONE_TEXT[zone]}`}>
      <Arrow className="h-5 w-5" strokeWidth={3.5} aria-hidden="true" />
      {t(zone === 'promotion' ? 'league.zoneUp' : 'league.zoneDown')}
      <Arrow className="h-5 w-5" strokeWidth={3.5} aria-hidden="true" />
    </motion.li>
  );
}

function Row({ row, title }: { row: Standing; /** Earned by the learner, shown under the name. */ title?: string }) {
  const color = AVATARS[row.name.length % AVATARS.length];
  return (
    <motion.li
      layout="position"
      transition={ROW_SPRING}
      data-rank={row.rank}
      data-you={row.you ? '' : undefined}
      aria-current={row.you ? 'true' : undefined}
      className={`flex h-16 items-center gap-4 rounded-2xl px-3 sm:gap-5 sm:px-5 ${row.you ? 'relative z-10 bg-[var(--surface-solid)]' : ''}`}
    >
      <span className={`w-6 text-center text-[17px] font-bold tabular-nums ${ZONE_TEXT[row.zone]}`}>{row.rank}</span>
      <span
        aria-hidden="true"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[19px] font-bold text-white"
        style={{ backgroundColor: row.you ? 'var(--ink-muted)' : color }}
      >
        {row.name.charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1 leading-tight font-bold">
        <span className="block truncate text-[17px]">
          {row.you ? shownName(row.name) : row.name}
          {row.you ? <span className="font-normal text-[var(--ink-muted)]"> {t('league.you')}</span> : null}
        </span>
        {title ? <span data-testid="loyal-title" className="block truncate text-[14px] text-[var(--accent)]">{title}</span> : null}
      </span>
      <span className="text-[17px] whitespace-nowrap text-[var(--ink-muted)] tabular-nums">{row.xp} XP</span>
    </motion.li>
  );
}

function LastWeek({ result }: { result: LeagueResult }) {
  const up = result.to > result.from;
  const down = result.to < result.from;
  return (
    <section
      role="status"
      data-testid="league-result"
      className={`mt-5 rounded-2xl px-5 py-4 text-center ${up ? 'bg-[var(--success-soft)]' : 'bg-[var(--surface-solid)]'}`}
    >
      <p className="text-[19px] font-bold">
        {t(up ? 'league.up' : down ? 'league.down' : 'league.stay', { name: leagueName(result.to) })}
      </p>
      <p className="mt-0.5 text-[15px] text-[var(--ink-muted)]">{t('league.lastWeek', { rank: result.rank })}</p>
    </section>
  );
}

export function LeaderboardView() {
  const { hydrated, mascotId, progress, seeLeague } = useLearning();
  const now = useNow();
  const { league, profileName } = progress;
  const [opened, setOpened] = useState<{ rank: number | null; result: LeagueResult | null } | null>(null);
  const [climbed, setClimbed] = useState(false);
  const cheered = useRef(false);

  const place = hydrated ? placeOf(league, now) : null;
  const rank = place?.rank ?? null;

  // Remember how things stood when the page opened, then count this rank as seen.
  useEffect(() => {
    if (!hydrated) return;
    if (!opened) {
      setOpened({ rank: league.seenRank, result: league.result });
      return;
    }
    // The week ended while this page was open.
    if (league.result && !opened.result) {
      setOpened({ rank: league.seenRank, result: league.result });
      return;
    }
    const timer = window.setTimeout(() => setClimbed(true), CLIMB_AFTER_MS);
    if (!cheered.current && opened.result && opened.result.to > opened.result.from) {
      cheered.current = true;
      celebrate(mascotId, { art: `liga-${LEAGUES[opened.result.to].id}`, title: t('league.cheerUp', { name: leagueName(opened.result.to) }), note: t('league.lastWeek', { rank: opened.result.rank }) }, 'league');
    }
    seeLeague(rank);
    return () => window.clearTimeout(timer);
  }, [hydrated, opened, league.seenRank, league.result, rank, seeLeague, mascotId]);

  const rows = useMemo(() => {
    if (!hydrated) return [];
    const real = standings(league, profileName, now);
    if (league.xp <= 0) return real.filter((row) => !row.you).map((row, i) => ({ ...row, rank: i + 1 }));
    const before = opened?.rank;
    return !climbed && before && before !== rank ? withYouAt(real, before) : real;
  }, [hydrated, league, profileName, now, opened, climbed, rank]);

  const { tier } = league;
  const next = LEAGUES[tier + 1];
  const climbing = Boolean(climbed && opened?.rank && rank && rank < opened.rank);

  return (
    <div className="w-full pb-6">
      <header className="text-center">
        <ol aria-label={t('league.tiers')} className="flex h-[92px] items-center justify-center gap-1.5 sm:gap-4">
          {LEAGUES.map(({ id }, i) => (
            <li key={id} aria-current={i === tier ? 'step' : undefined}>
              <FlowImage
                name={`liga-${id}`}
                height={i === tier ? 88 : 46}
                alt={t(i > tier ? 'league.locked' : 'league.of', { name: leagueName(i) })}
                className={i > tier ? 'league-locked' : i === tier ? 'stat-pop' : ''}
              />
            </li>
          ))}
        </ol>
        <h1 className="mt-3 text-[25px] leading-tight font-bold">{t('league.of', { name: leagueName(tier) })}</h1>
        <p className="mt-1.5 text-[17px] text-[var(--ink-muted)]">
          {next ? t('league.topUp', { n: PROMOTED, name: leagueName(tier + 1) }) : t('league.highest')}
        </p>
        <p className="mt-1.5 inline-flex items-center gap-1.5 text-[16px] font-bold text-[var(--xp)] tabular-nums">
          <ClockIcon className="h-5 w-5" />
          {hydrated ? t('league.daysLeft', { n: daysLeft(now) }) : ' '}
        </p>
      </header>

      {opened?.result ? <LastWeek result={opened.result} /> : null}

      {hydrated && rank === null ? (
        <section className="mt-5 flex items-center gap-4 rounded-2xl border-2 border-[var(--line)] p-4 sm:p-5">
          <CompanionMascot character={mascotId} size={104} state="encourage" />
          <div className="min-w-0 flex-1">
            <p className="text-[18px] leading-snug font-bold">{t('league.join')}</p>
            <Link href="/learn" className="tactile-primary mt-3 inline-flex h-12 items-center rounded-2xl px-6 text-[15px] font-bold tracking-[0.05em] uppercase">
              {t('landing.start')}
            </Link>
          </div>
        </section>
      ) : null}

      <ol data-testid="leaderboard" aria-label={t('league.ranking', { name: leagueName(tier) })} className="mt-5 border-t-2 border-[var(--line)] pt-3">
        {rows.flatMap((row) => [
          tier > 0 && row.rank === rows.length - DEMOTED + 1 ? <ZoneLine key="demotion" zone="demotion" /> : null,
          <Row key={row.id} row={row} title={row.you && progress.commitment.loyal ? t('promise.loyal') : undefined} />,
          next && row.rank === PROMOTED ? <ZoneLine key="promotion" zone="promotion" /> : null,
        ])}
      </ol>
      <p role="status" className="sr-only">{climbing ? t('league.climbed', { from: opened?.rank ?? '', to: rank ?? '' }) : ''}</p>

      <div className="mt-6 rounded-2xl bg-[var(--surface-solid)] px-5 py-4 text-[15px] leading-relaxed text-[var(--ink-muted)]">
        <p>
          {rich(t('league.honest'), { b: (text) => <strong className="text-[var(--ink)]">{text}</strong> })}
        </p>
        <p className="mt-2">
          {t('league.moving')}{' '}
          <Link href="/settings#progres" className="inline-flex min-h-11 items-center font-bold text-[var(--accent)]">{t('league.takeAlong')}</Link>
        </p>
      </div>
    </div>
  );
}
