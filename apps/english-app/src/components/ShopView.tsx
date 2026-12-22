'use client';

import { courseName } from '@/data/courses/registry';
import { useEffect, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { CompanionMascot } from '@/components/CompanionMascot';
import {
  CheckIcon,
  CheerIcon,
  FreezeIcon,
  GemIcon,
  HeartIcon,
} from '@/components/icons';
import { FlowImage } from '@/components/FlowImage';
import { useLearning } from '@/components/providers/LearningProvider';
import { prizeOf } from '@/lib/commitment';
import { openPromise, openStreak } from '@/lib/streak-screen';
import { karaokeHrefFor } from '@/lib/bridge-config';
import {
  CHEER_BADGE_COST_GEMS,
  CHEER_BADGE_ID,
  HEART_REFILL_COST_GEMS,
  MAX_HEARTS,
  MAX_STREAK_FREEZES,
  STREAK_FREEZE_COST_GEMS,
} from '@/lib/progress';
import { formatNumber, t } from '@/lib/i18n';


export function ShopView() {
  const {
    accent,
    course,
    mascotId,
    progress,
    purchaseHeartRefill,
    purchaseStreakFreeze,
    purchaseCheerBadge,
  } = useLearning();
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  const [bannerHappy, setBannerHappy] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) return;
    const timer = window.setTimeout(() => setBannerHappy(false), 3200);
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) window.clearTimeout(timer);
    };
    mq.addEventListener('change', onChange);
    return () => {
      window.clearTimeout(timer);
      mq.removeEventListener('change', onChange);
    };
  }, [mascotId]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2600);
  };

  const karaokeHref = karaokeHrefFor(course, accent);
  const heartsFull = progress.hearts >= MAX_HEARTS;
  const freezeFull = progress.streakFreezes >= MAX_STREAK_FREEZES;
  const running = progress.commitment.current;
  const promise = running?.status === 'broken' ? null : running;
  const hasCheerBadge = progress.unlockedPackIds.includes(CHEER_BADGE_ID);

  return (
    <div className="flex w-full flex-col gap-6 pb-6">
      <div data-bubble-avoid="4" className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-[24px] font-bold text-[var(--ink)] sm:text-[28px]">{t('nav.shop')}</h1>
          <p className="text-[13px] text-[var(--ink-muted)]">
            {t('shop.intro')}
          </p>
        </div>

        <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--gem-border)] bg-[var(--gem-soft)] px-4 text-[14px] font-bold text-[var(--gem)] tabular-nums">
          <GemIcon className="h-5 w-5" />
          {t('shop.gems', { n: formatNumber(progress.gems) })}
        </span>
      </div>

      {/* DugonginAja, when it has songs in this language */}
      {karaokeHref ? (
      <section
        aria-label={t('shop.karaokeAria')}
        className="relative overflow-hidden rounded-3xl p-5 text-white sm:p-6"
        style={{
          backgroundColor: 'var(--panel-bg)',
          boxShadow: '0 6px 0 var(--hero-lip)',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div data-bubble-avoid="4" className="max-w-[42ch] min-w-0 space-y-2">
            <h2 className="text-[21px] leading-snug font-bold sm:text-[24px]">
              {t('shop.free')}
            </h2>
            <p className="text-[13px] leading-relaxed text-white/85">
              {t('shop.freeText', { language: courseName(course.id) })}
            </p>
            <div className="pt-1">
              <a
                href={karaokeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="tactile-white inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl px-5 text-[13px] font-bold uppercase"
              >
                {t('landing.karaokeOpen')}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          <CompanionMascot
            character={mascotId}
            size={116}
            sizeLg={132}
            state={bannerHappy ? 'happy' : 'idle'}
            greetKey="shop"
            lookX={24}
            lookY={62}
          />
        </div>
      </section>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="rounded-2xl border border-[var(--success-border)] bg-[var(--success-soft)] px-4 py-3 text-[13px] font-bold text-[var(--success)]"
        >
          {notice}
        </div>
      ) : null}

      {/* Hearts section */}
      <section className="space-y-3" aria-labelledby="shop-hearts-heading">
        <h2 id="shop-hearts-heading" className="text-[19px] font-bold text-[var(--ink)]">
          {t('shop.hearts')}
        </h2>

        <div className="editor-card flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <HeartIcon className="h-14 w-14" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[16px] font-bold text-[var(--ink)]">{t('shop.refill')}</p>
                <span className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--ink-muted)] tabular-nums">
                  {progress.hearts} / {MAX_HEARTS}
                </span>
              </div>
              <p className="max-w-[44ch] text-[13px] leading-relaxed text-[var(--ink-muted)]">
                {t('shop.refillNote')}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={heartsFull || progress.gems < HEART_REFILL_COST_GEMS}
            onClick={() => {
              purchaseHeartRefill();
              showNotice(t('shop.refilled'));
            }}
            className="tactile-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 text-[13px] font-bold"
          >
            {heartsFull ? (
              t('shop.full')
            ) : (
              <>
                <GemIcon className="h-6 w-6 rounded-full bg-white p-[3px]" />
                {HEART_REFILL_COST_GEMS}
              </>
            )}
          </button>
        </div>
      </section>

      {/* Power-Ups section */}
      <section className="space-y-3" aria-labelledby="shop-powerups-heading">
        <h2 id="shop-powerups-heading" className="text-[19px] font-bold text-[var(--ink)]">
          {t('shop.gear')}
        </h2>

        <div className="editor-card divide-y divide-[var(--border)] overflow-hidden rounded-3xl">
          {/* Beku Streak */}
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <FreezeIcon className="h-14 w-14" />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[16px] font-bold text-[var(--ink)]">{t('freeze.name')}</p>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--ink-muted)] tabular-nums">
                    {t('shop.equipped', { n: progress.streakFreezes })}
                  </span>
                </div>
                <p className="max-w-[44ch] text-[13px] leading-relaxed text-[var(--ink-muted)]">
                  {t('shop.freezeNote')}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={freezeFull || progress.gems < STREAK_FREEZE_COST_GEMS}
              onClick={() => {
                purchaseStreakFreeze();
                showNotice(t('shop.freezeBought'));
              }}
              className="tactile-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 text-[13px] font-bold"
            >
              {freezeFull ? (
                t('shop.max')
              ) : (
                <>
                  <GemIcon className="h-6 w-6 rounded-full bg-white p-[3px]" />
                  {STREAK_FREEZE_COST_GEMS}
                </>
              )}
            </button>
          </div>

          {/* Local cosmetic badge */}
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <CheerIcon className="h-14 w-14" />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[16px] font-bold text-[var(--ink)]">{t('shop.badge')}</p>
                  {hasCheerBadge ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--success-border)] bg-[var(--success-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--success)]">
                      <CheckIcon className="h-3 w-3" />
                      {t('shop.owned')}
                    </span>
                  ) : null}
                </div>
                <p className="max-w-[44ch] text-[13px] leading-relaxed text-[var(--ink-muted)]">
                  {t('shop.badgeNote')}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={hasCheerBadge || progress.gems < CHEER_BADGE_COST_GEMS}
              onClick={() => {
                purchaseCheerBadge();
                showNotice(t('shop.badgeBought'));
              }}
              className="tactile-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 text-[13px] font-bold"
            >
              {hasCheerBadge ? (
                t('shop.on')
              ) : (
                <>
                  <GemIcon className="h-6 w-6 rounded-full bg-white p-[3px]" />
                  {CHEER_BADGE_COST_GEMS}
                </>
              )}
            </button>
          </div>

          {/* A bet on your own streak: paid with XP, not with gems. */}
          <div data-testid="shop-bet" className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center">
                <FlowImage name="piala" height={52} />
              </span>
              <div className="space-y-1">
                <p className="text-[16px] font-bold text-[var(--ink)]">{t('shop.bet')}</p>
                <p className="max-w-[44ch] text-[13px] leading-relaxed text-[var(--ink-muted)]">{t('shop.betNote')}</p>
              </div>
            </div>
            <button
              type="button"
              disabled={!promise && progress.xp < prizeOf('taruhan', 7).stake}
              onClick={() => (promise ? openStreak() : openPromise({ bet: true }))}
              className="tactile-primary inline-flex min-h-11 shrink-0 items-center justify-center rounded-2xl px-4 text-[13px] font-bold tabular-nums"
            >
              {promise ? t('common.dayOf', { kept: promise.kept, days: promise.days }) : t(progress.xp < prizeOf('taruhan', 7).stake ? 'shop.from50' : 'shop.pickDays')}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
