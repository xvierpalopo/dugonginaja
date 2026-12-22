'use client';

import { useEffect, useState } from 'react';
import { FlowImage } from '@/components/FlowImage';
import { useLearning } from '@/components/providers/LearningProvider';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { soundEngine } from '@/lib/sound-engine';
import { celebrate } from '@/lib/celebration';
import { victoryMusic } from '@/lib/victory-music';
import type { DailyQuestDef, DailyQuestId } from '@/lib/types';
import { t } from '@/lib/i18n';

const ICON: Record<DailyQuestId, 'petir' | 'target' | 'api'> = { 'xp-40': 'petir', 'score-90': 'target', 'row-5': 'api' };

/** Closed until the mission is done, then it shakes and opens with a tap. */
function QuestChest({ quest }: { quest: DailyQuestDef }) {
  const { claimQuest, mascotId } = useLearning();
  const [opened, setOpened] = useState(false);
  const name = `peti-${quest.chest}` as const;
  // The gold chest is the big one: it gets the dance.
  const gold = quest.chest === 'emas';
  const ready = quest.completed && !quest.claimed;
  useEffect(() => {
    if (gold && ready) victoryMusic.prepare(mascotId);
  }, [gold, ready, mascotId]);

  if (quest.claimed) {
    return (
      <span className="relative flex h-11 w-11 shrink-0 items-end justify-center">
        <FlowImage key="open" name={`${name}-buka`} height={42} alt={t('quests.chestTaken')} className={opened ? 'chest-pop' : ''} />
        {opened ? (
          <span aria-hidden="true" className="chest-gain absolute -top-3 right-0 text-[14px] font-bold whitespace-nowrap text-[var(--xp)]">
            +{quest.rewardXp} XP
          </span>
        ) : null}
      </span>
    );
  }
  if (!quest.completed) {
    return (
      <span className="flex h-11 w-11 shrink-0 items-center justify-center">
        <FlowImage name={name} height={34} />
      </span>
    );
  }
  return (
    <button
      type="button"
      data-quest-claim={quest.id}
      onClick={() => {
        // The mission may belong to yesterday by now.
        if (!claimQuest(quest.id)) return;
        setOpened(true);
        if (!gold) soundEngine.play('chest');
        else celebrate(mascotId, { art: 'peti-emas-buka', title: t('quests.goldTitle'), note: t('quests.goldNote', { xp: quest.rewardXp, gems: quest.rewardGems }) }, 'chest');
      }}
      aria-label={t('quests.openChest', { title: quest.title })}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
    >
      <FlowImage name={name} height={36} className="chest-ready" />
    </button>
  );
}

/** The three missions of today, in the rail and on the missions page. */
export function QuestList({ roomy = false }: { roomy?: boolean }) {
  const { dailyQuests } = useLearning();
  return (
    <ul className={`flex flex-col ${roomy ? 'divide-y-2 divide-[var(--line)]' : 'gap-3.5'}`}>
      {dailyQuests.map((quest) => (
        <li key={quest.id} data-quest={quest.id} className={`flex items-center gap-3 ${roomy ? 'py-5 first:pt-1 last:pb-1 sm:gap-5' : ''}`}>
          <span className="flex w-11 shrink-0 justify-center">
            <FlowImage name={ICON[quest.id]} height={roomy ? 48 : 40} />
          </span>
          <div className="min-w-0 flex-1">
            <p className={`leading-snug font-bold ${roomy ? 'text-[17px]' : 'text-[16px]'}`}>{quest.title}</p>
            <div className="mt-1 flex items-center">
              <div className="relative min-w-0 flex-1">
                <ProgressBar
                  value={quest.current}
                  max={quest.target}
                  label={quest.title}
                  heightClass="h-4.5"
                  trackClass="bg-[var(--line)]"
                  fillClass="bg-[var(--quest)]"
                  minVisibleRatio={0.08}
                />
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 flex items-center justify-center text-[13px] font-bold tabular-nums ${
                    quest.current * 2 > quest.target ? 'text-[#5B3A06]' : 'text-[var(--ink)]'
                  }`}
                >
                  {quest.current} / {quest.target}
                </span>
              </div>
              <span className="-my-2 -ml-1.5 inline-flex">
                <QuestChest quest={quest} />
              </span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
