'use client';

import { courseName } from '@/data/courses/registry';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FlowImage } from '@/components/FlowImage';
import { LeagueCard } from '@/components/league/LeagueCard';
import { useLearning } from '@/components/providers/LearningProvider';
import { QuestList } from '@/components/quests/QuestList';
import { songsFor } from '@/data/song-lessons';
import { dugonginAjaHomeUrl, karaokeHrefFor } from '@/lib/bridge-config';
import { t } from '@/lib/i18n';

/** One offer in colour: the song lesson of this language, else its karaoke, else speaking practice. */
export function HighlightCard({ className = '' }: { className?: string }) {
  const { course, accent } = useLearning();
  const songs = karaokeHrefFor(course, accent);
  const [song] = songsFor(course.id);
  const button = 'highlight-cta mt-4 flex h-12 items-center justify-center rounded-2xl text-[15px] font-bold tracking-[0.05em] uppercase';
  return (
    <section aria-labelledby="rail-highlight" data-testid="rail-highlight" className={`highlight-card shrink-0 overflow-hidden rounded-2xl p-4.5 ${className}`}>
      <div className="flex min-h-[104px] items-start justify-between gap-1">
        <div className="min-w-0">
          <h2 id="rail-highlight" className="text-[19px] leading-tight font-bold">
            {t(song ? 'songs.title' : songs ? 'rail.songTitle' : 'rail.voiceTitle')}
          </h2>
          <p className="mt-2 text-[16px] leading-snug text-white/85">
            {song ? `${song.title}, ${song.artist}` : t(songs ? 'rail.songText' : 'rail.voiceText', { language: courseName(course.id) })}
          </p>
        </div>
        <FlowImage name="dugong-karaoke" height={124} className="highlight-dugong -mt-1.5 -mr-1.5 -mb-3" />
      </div>
      {song ? (
        <Link href={`/lagu/${song.id}`} data-testid="rail-song" className={button}>
          {t('path.start')}
        </Link>
      ) : songs ? (
        <a href={songs} target="_blank" rel="noopener noreferrer" className={button}>
          {t('rail.sing')}
        </a>
      ) : (
        <Link href="/practice" className={button}>
          {t('rail.practise')}
        </Link>
      )}
    </section>
  );
}

export function MiniFooter({ className = '' }: { className?: string }) {
  const link = 'inline-flex min-h-11 items-center px-2 text-[13px] font-bold text-[var(--faint)] uppercase hover:text-[var(--ink)]';
  return (
    <nav aria-label={t('nav.moreLinks')} data-testid="mini-footer" className={`flex shrink-0 flex-wrap justify-center ${className}`}>
      <Link href="/tentang" className={link}>{t('footer.about')}</Link>
      <a href={dugonginAjaHomeUrl()} target="_blank" rel="noopener noreferrer" className={link}>DugonginAja</a>
      <Link href="/panduan" className={link}>{t('footer.guide')}</Link>
      <Link href="/settings" className={link}>{t('nav.settings')}</Link>
      <Link href="/privasi" className={link}>{t('footer.privacy')}</Link>
      <Link href="/bantuan" className={link}>{t('footer.help')}</Link>
    </nav>
  );
}

/** Offer, league, missions, small links. A page leaves out the block it already is. */
export function RightRail({ pathname, stats }: { pathname: string; stats: ReactNode }) {
  return (
    <aside
      aria-label={t('nav.rail')}
      data-bubble-avoid="8"
      className="sticky top-0 hidden h-dvh w-[368px] shrink-0 flex-col gap-4 overflow-y-auto pt-6 pb-6 lg:flex"
    >
      <div data-bubble-avoid="6" className="flex h-11 shrink-0 items-center justify-between pr-1">
        {stats}
      </div>
      <HighlightCard />
      {pathname === '/leaderboard' ? null : <LeagueCard />}
      {pathname === '/quests' ? null : (
        <section aria-labelledby="rail-quests" className="shrink-0 rounded-2xl border-2 border-[var(--line)] p-4.5">
          <div className="mb-3.5 flex items-center justify-between gap-2">
            <h2 id="rail-quests" className="text-[19px] font-bold">{t('quests.title')}</h2>
            <Link href="/quests" className="-my-3 inline-flex min-h-11 items-center text-[14px] font-bold whitespace-nowrap text-[var(--accent)] uppercase">
              {t('common.seeAll')}
            </Link>
          </div>
          <QuestList />
        </section>
      )}
      <MiniFooter />
    </aside>
  );
}
