'use client';

import { useEffect, useState } from 'react';
import { Mascot } from '@dugongin/mascot';
import {
  Award,
  BookOpen,
  Check,
  Clock,
  Gift,
  MessageSquareText,
  Zap,
} from 'lucide-react';
import { useLearning } from '@/components/providers/LearningProvider';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { MONTHLY_BADGE_TARGET, currentMonthKey, hoursUntilMidnight } from '@/lib/progress';

const fmtNum = new Intl.NumberFormat('id-ID');
const QUEST_HAPPY_SETTLE_MS = 3200;

export function QuestsView() {
  const { mascotId, dailyQuests, monthlyQuestsCount, progress, claimQuest } = useLearning();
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
          background: 'var(--quest-banner-gradient)',
          boxShadow: '0 6px 0 var(--hero-lip)',
        }}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <h2 className="text-[22px] leading-snug font-bold sm:text-[26px]">
              Raih hadiah dari misi harian
            </h2>
            <p className="text-[14px] text-white/88 tabular-nums">
              Kamu menyelesaikan {doneCount} dari {dailyQuests.length} misi hari ini.
            </p>
          </div>
          <div
            data-mascot-slot={mascotId}
            className="flex shrink-0 items-center justify-center self-center sm:self-end"
          >
            <Mascot
              character={mascotId}
              state={doneCount > 0 ? (bannerHappy ? 'happy' : 'idle') : 'encourage'}
              size={96}
            />
          </div>
        </div>
      </section>

      {/* Daily quests list */}
      <section className="space-y-3" aria-labelledby="daily-quests-heading">
        <div className="flex items-center justify-between gap-2">
          <h2 id="daily-quests-heading" className="text-[20px] font-bold text-[var(--ink)]">
            Misi harian
          </h2>
          <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--xp)] tabular-nums">
            <Clock className="h-4 w-4" aria-hidden="true" />
            Sisa {hoursLeft} jam
          </span>
        </div>

        <ul className="editor-card divide-y divide-[var(--border)] overflow-hidden rounded-3xl">
          {dailyQuests.map((quest) => {
            const ratio = quest.target > 0 ? Math.min(1, quest.current / quest.target) : 0;
            const Icon =
              quest.id === 'xp-40'
                ? Zap
                : quest.id === 'lesson-1'
                  ? BookOpen
                  : MessageSquareText;

            return (
              <li
                key={quest.id}
                className="flex items-center gap-3 p-4 sm:gap-4 sm:p-5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border ${
                      quest.completed
                        ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
                        : 'border-[var(--xp-border)] bg-[var(--xp-soft)] text-[var(--xp)]'
                    }`}
                  >
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-[15px] font-bold text-[var(--ink)]">{quest.title}</p>
                      <span className="text-[12px] font-semibold text-[var(--ink-muted)] tabular-nums">
                        +{quest.rewardXp} XP · +{quest.rewardGems} Permata
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex-1">
                        <ProgressBar
                          value={ratio * 100}
                          max={100}
                          label={quest.title}
                          heightClass="h-3.5"
                          fillClass={quest.completed ? 'bg-[var(--success)]' : 'bg-[var(--accent)]'}
                          minVisibleRatio={0.05}
                        />
                      </div>
                      <span className="w-12 shrink-0 text-right text-[12px] font-bold text-[var(--ink-muted)] tabular-nums">
                        {quest.current} / {quest.target}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="shrink-0">
                  {quest.claimed ? (
                    <span className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl border border-[var(--success-border)] bg-[var(--success-soft)] px-4 text-[12px] font-bold text-[var(--success)]">
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Diklaim
                    </span>
                  ) : quest.completed ? (
                    <button
                      type="button"
                      onClick={() => claimQuest(quest.id)}
                      className="tactile-chest-ready inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-4 text-[12px] font-bold tracking-[0.02em] uppercase"
                    >
                      <Gift className="h-4 w-4" aria-hidden="true" />
                      Klaim
                    </button>
                  ) : (
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-muted)]">
                      <Gift className="h-5 w-5" aria-hidden="true" />
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Monthly Badges card */}
      <section className="editor-card flex flex-col gap-4 rounded-3xl p-5 sm:p-6" aria-labelledby="monthly-badge-heading">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 id="monthly-badge-heading" className="text-[18px] font-bold text-[var(--ink)]">
              Lencana bulanan
            </h2>
            <p className="text-[13px] text-[var(--ink-muted)] tabular-nums">
              Selesaikan {MONTHLY_BADGE_TARGET} klaim misi pada {monthLabel} untuk meraih lencana.
            </p>
          </div>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent)]">
            <Award className="h-6 w-6" aria-hidden="true" />
          </span>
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
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                  {key}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
