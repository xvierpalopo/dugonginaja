'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { FlowImage } from '@/components/FlowImage';
import { LEAGUES, leagueName, type LeagueZone } from '@/lib/league';
import { EASE_OUT } from '@/lib/motion';
import { t } from '@/lib/i18n';

export interface Move {
  tier: number;
  from: number | null;
  to: number;
  zone: LeagueZone;
  zoneUp: boolean;
}

/** After a lesson: the old rank makes room for the new one. */
/** `note`: one line about what is next. */
export function LeagueMove({ move, note }: { move: Move; note?: ReactNode }) {
  const { id } = LEAGUES[move.tier];
  const name = leagueName(move.tier);
  const climbed = move.from === null || move.to < move.from;
  const text = move.from === null
    ? t('league.moveIn', { name })
    : move.zoneUp && move.zone === 'promotion'
      ? t('league.moveZoneUp')
      : move.zoneUp
        ? t('league.moveZoneOut')
        : climbed
          ? t('league.moveUp', { n: move.from - move.to, name })
          : t('league.moveStay', { name });
  return (
    <motion.div
      role="status"
      data-testid="league-move"
      data-zone-up={move.zoneUp ? '' : undefined}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0, transition: { delay: 0.55, duration: 0.32, ease: EASE_OUT } }}
      className={`flex w-full items-center gap-3.5 rounded-2xl border-2 px-3.5 py-2.5 text-left ${
        move.zoneUp ? 'border-[var(--success-border)] bg-[var(--success-soft)]' : 'border-[var(--line)]'
      }`}
    >
      <FlowImage name={`liga-${id}`} height={52} />
      <div className="min-w-0 flex-1">
        <p className="text-[17px] leading-tight font-bold">{text}</p>
        {note ? <p className="mt-0.5 text-[14px] leading-tight text-[var(--ink-muted)] tabular-nums">{note}</p> : null}
      </div>
      <span className="relative flex h-11 min-w-14 items-center justify-end overflow-hidden text-[24px] font-bold tabular-nums">
        {move.from !== null && climbed ? (
          <motion.span
            aria-hidden="true"
            className="absolute right-0 text-[var(--ink-muted)]"
            initial={{ y: 0, opacity: 1 }}
            animate={{ y: 34, opacity: 0, transition: { delay: 1.15, duration: 0.3, ease: EASE_OUT } }}
          >
            #{move.from}
          </motion.span>
        ) : null}
        <motion.span
          className={move.zone === 'demotion' ? 'text-[var(--danger)]' : 'text-[var(--success)]'}
          initial={move.from !== null && climbed ? { y: -34, opacity: 0 } : false}
          animate={{ y: 0, opacity: 1, transition: { delay: 1.2, duration: 0.36, ease: EASE_OUT } }}
        >
          #{move.to}
        </motion.span>
      </span>
    </motion.div>
  );
}
