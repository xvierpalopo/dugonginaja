'use client';

import { useEffect, useState } from 'react';
import { CompanionMascot } from '@/components/CompanionMascot';
import { ClockIcon, MedalIcon } from '@/components/icons';
import { HighlightCard } from '@/components/layout/RightRail';
import { useLearning } from '@/components/providers/LearningProvider';
import { QuestList } from '@/components/quests/QuestList';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { MONTHLY_BADGE_TARGET, currentMonthKey, hoursUntilMidnight } from '@/lib/progress';

const fmtNum = new Intl.NumberFormat('id-ID');
const QUEST_HAPPY_SETTLE_MS = 3200;

export function QuestsView() {
  const { mascotId, dailyQuests, monthlyQuestsCount, progress } = useLearning();
  const [hoursLeft, setHoursLeft] = useState<number>(12);
  const [bannerHappy, setBannerHappy] = useState(true);

  useEffect(() => {
    setHoursLeft(hoursUntilMidnight());
  }, []);

  const doneCount = dailyQuests.filter((q) => q.completed).length;

  useEffect(() => {
    if (doneCount === 0) return;
    setBannerHappy(true);
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) return;
    let timer: number | undefined = window.setTimeout(() => {
      timer = undefined;
      setBannerHappy(false);
    }, QUEST_HAPPY_SETTLE_MS);
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches && timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
    };
    mq.addEventListener('change', onChange);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      mq.removeEventListener('change', onChange);
    };
  }, [doneCount, mascotId]);
  const monthLabel = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const pastBadges = Object.entries(progress.monthlyBadges)
    .filter(([key, count]) => key !== currentMonthKey() && count >= MONTHLY_BADGE_TARGET)
    .sort((a, b) => b[0].localeCompare(a[0]));

  return (
    <div className="flex w-full flex-col gap-6 pb-6">
      <h1 className="sr-only">Misi harian dan lencana bulanan</h1>

      {/* Character top banner */}
      <section
        aria-label="Ringkasan misi harian"
        className="relative overflow-hidden rounded-3xl p-5 text-white sm:p-6"
        style={{
          backgroundColor: 'var(--panel-bg)',
          boxShadow: '0 6px 0 var(--hero-lip)',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div data-bubble-avoid="4" className="min-w-0 space-y-1.5">
            <h2 className="text-[22px] leading-snug font-bold sm:text-[26px]">
              {doneCount === dailyQuests.length ? 'Misi hari ini beres!' : 'Tiga misi kecil hari ini'}
            </h2>
            <p className="text-[14px] text-white/88 tabular-nums">
              {doneCount} dari {dailyQuests.length} selesai. Hadiahnya XP dan permata.
            </p>
          </div>
          <CompanionMascot
            character={mascotId}
            size={116}
            sizeLg={132}
            state={doneCount > 0 ? (bannerHappy ? 'happy' : 'idle') : 'encourage'}
            greetKey="quests"
            lookX={24}
            lookY={62}
          />
        </div>
      </section>

      {/* Daily quests list */}
      <section className="space-y-3" aria-labelledby="daily-quests-heading">
        <div className="flex items-center justify-between gap-2">
          <h2 id="daily-quests-heading" className="text-[20px] font-bold text-[var(--ink)]">
            Misi harian
          </h2>
          <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--xp)] tabular-nums">
            <ClockIcon className="h-5 w-5" />
            Sisa {hoursLeft} jam
          </span>
        </div>

        <div className="rounded-2xl border-2 border-[var(--line)] px-4 py-3 sm:px-5">
          <QuestList roomy />
        </div>
      </section>

      {/* Monthly Badges card */}
      <section className="editor-card flex flex-col gap-4 rounded-3xl p-5 sm:p-6" aria-labelledby="monthly-badge-heading">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 id="monthly-badge-heading" className="text-[18px] font-bold text-[var(--ink)]">
              Lencana bulanan
            </h2>
            <p className="text-[13px] text-[var(--ink-muted)] tabular-nums">
              Klaim {MONTHLY_BADGE_TARGET} misi selama {monthLabel} dan lencananya jadi milikmu.
            </p>
          </div>
          <MedalIcon className="h-13 w-13" />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-[12px] font-bold text-[var(--ink-muted)] tabular-nums">
            <span>Progres bulan ini</span>
            <span>
              {fmtNum.format(monthlyQuestsCount)} / {MONTHLY_BADGE_TARGET}
            </span>
          </div>
          <ProgressBar
            value={Math.min(MONTHLY_BADGE_TARGET, monthlyQuestsCount)}
            max={MONTHLY_BADGE_TARGET}
            label="Progres lencana bulanan"
            heightClass="h-3.5"
            fillClass={
              monthlyQuestsCount >= MONTHLY_BADGE_TARGET ? 'bg-[var(--success)]' : 'bg-[var(--xp)]'
            }
            minVisibleRatio={0.04}
          />
        </div>

        {pastBadges.length > 0 ? (
          <div className="border-t border-[var(--border)] pt-3">
            <p className="text-[12px] font-semibold text-[var(--ink-muted)]">Lencana sebelumnya</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {pastBadges.map(([key]) => (
                <span
                  key={key}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--success-border)] bg-[var(--success-soft)] px-3 py-1 text-[12px] font-bold text-[var(--success)]"
                >
                  <MedalIcon className="h-4 w-4" />
                  {key}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <HighlightCard className="lg:hidden" />
    </div>
  );
}
