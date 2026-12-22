'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { FlowImage } from '@/components/FlowImage';
import { LeagueCard } from '@/components/league/LeagueCard';
import { useLearning } from '@/components/providers/LearningProvider';
import { QuestList } from '@/components/quests/QuestList';
import { dugonginAjaHomeUrl, karaokeHrefFor } from '@/lib/bridge-config';

/** One offer in colour: songs in this language, or speaking practice where there are none yet. */
export function HighlightCard({ className = '' }: { className?: string }) {
  const { course, accent } = useLearning();
  const songs = karaokeHrefFor(course, accent);
  const button = 'highlight-cta mt-4 flex h-12 items-center justify-center rounded-2xl text-[15px] font-bold tracking-[0.05em] uppercase';
  return (
    <section aria-labelledby="rail-highlight" data-testid="rail-highlight" className={`highlight-card shrink-0 overflow-hidden rounded-2xl p-4.5 ${className}`}>
      <div className="flex min-h-[104px] items-start justify-between gap-1">
        <div className="min-w-0">
          <h2 id="rail-highlight" className="text-[19px] leading-tight font-bold">
            {songs ? 'Latihan lewat lagu' : 'Latihan lewat suara'}
          </h2>
          <p className="mt-2 text-[16px] leading-snug text-white/85">
            {songs ? `Nyanyi lagu ${course.name} bareng Dugong di DugonginAja.` : `Tirukan kalimat ${course.name}, lalu lihat kata mana yang belum jelas.`}
          </p>
        </div>
        <FlowImage name="dugong-karaoke" height={124} className="highlight-dugong -mt-1.5 -mr-1.5 -mb-3" />
      </div>
      {songs ? (
        <a href={songs} target="_blank" rel="noopener noreferrer" className={button}>
          Nyanyi sekarang
        </a>
      ) : (
        <Link href="/practice" className={button}>
          Latihan sekarang
        </Link>
      )}
    </section>
  );
}

export function MiniFooter({ className = '' }: { className?: string }) {
  const link = 'inline-flex min-h-11 items-center px-2 text-[13px] font-bold text-[var(--faint)] uppercase lg:min-h-6 hover:text-[var(--ink)]';
  return (
    <nav aria-label="Tautan lain" data-testid="mini-footer" className={`flex shrink-0 flex-wrap justify-center gap-y-1.5 ${className}`}>
      <Link href="/tentang" className={link}>Tentang</Link>
      <a href={dugonginAjaHomeUrl()} target="_blank" rel="noopener noreferrer" className={link}>DugonginAja</a>
      <Link href="/panduan" className={link}>Panduan</Link>
      <Link href="/settings" className={link}>Pengaturan</Link>
      <Link href="/privasi" className={link}>Privasi</Link>
      <Link href="/bantuan" className={link}>Bantuan</Link>
    </nav>
  );
}

/** Offer, league, missions, small links. A page leaves out the block it already is. */
export function RightRail({ pathname, stats }: { pathname: string; stats: ReactNode }) {
  return (
    <aside
      aria-label="Liga, misi harian, dan tautan"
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
            <h2 id="rail-quests" className="text-[19px] font-bold">Misi harian</h2>
            <Link href="/quests" className="-my-3 inline-flex min-h-11 items-center text-[14px] font-bold whitespace-nowrap text-[var(--accent)] uppercase">
              Lihat semua
            </Link>
          </div>
          <QuestList />
        </section>
      )}
      <MiniFooter />
    </aside>
  );
}
