'use client';

import { useEffect, useState } from 'react';
import { Mascot } from '@dugongin/mascot';
import {
  Check,
  ExternalLink,
  Gem,
  Heart,
  Music,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useLearning } from '@/components/providers/LearningProvider';
import { buildDugongKaraokeHref } from '@/lib/bridge-config';
import {
  CHEER_BADGE_COST_GEMS,
  CHEER_BADGE_ID,
  HEART_REFILL_COST_GEMS,
  MAX_HEARTS,
  MAX_STREAK_FREEZES,
  STREAK_FREEZE_COST_GEMS,
} from '@/lib/progress';

const fmtNum = new Intl.NumberFormat('id-ID');

export function ShopView() {
  const {
    accent,
    mascotId,
    progress,
    purchaseHeartRefill,
    purchaseStreakFreeze,
    purchaseCheerBadge,
  } = useLearning();
  const [notice, setNotice] = useState<string | null>(null);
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
    window.setTimeout(() => setNotice(null), 2600);
  };

  const karaokeHref = buildDugongKaraokeHref({ query: 'english', sourceLang: accent });
  const heartsFull = progress.hearts >= MAX_HEARTS;
  const freezeFull = progress.streakFreezes >= MAX_STREAK_FREEZES;
  const hasCheerBadge = progress.unlockedPackIds.includes(CHEER_BADGE_ID);

  return (
    <div className="flex w-full flex-col gap-6 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-[24px] font-bold text-[var(--ink)] sm:text-[28px]">Toko lokal</h1>
          <p className="text-[13px] text-[var(--ink-muted)]">
            Semua item gratis ditukar memakai permata hasil belajar.
          </p>
        </div>

        <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--gem-border)] bg-[var(--gem-soft)] px-4 text-[14px] font-bold text-[var(--gem)] tabular-nums">
          <Gem className="h-4 w-4" aria-hidden="true" />
          {fmtNum.format(progress.gems)} Permata
        </span>
      </div>

      {/* Free Karaoke Bridge banner (replaces Duolingo Super trial banner) */}
      <section
        aria-label="Integrasi gratis DugonginAja Karaoke"
        className="relative overflow-hidden rounded-3xl p-5 text-white sm:p-6"
        style={{
          background: 'var(--hero-gradient)',
          boxShadow: '0 6px 0 var(--hero-lip)',
        }}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-[42ch] space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-[0.04em] uppercase">
              <Music className="h-3.5 w-3.5" aria-hidden="true" />
              Gratis di DugonginAja
            </span>
            <h2 className="text-[21px] leading-snug font-bold sm:text-[24px]">
              Belajar pelafalan lewat lirik lagu
            </h2>
            <p className="text-[13px] leading-relaxed text-white/85">
              Buka DugonginAja Karaoke lalu kirim kata sulit langsung ke kotak latihan di aplikasi
              ini.
            </p>
            <div className="pt-1">
              <a
                href={karaokeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="tactile-white inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl px-5 text-[13px] font-bold uppercase"
              >
                Buka karaoke
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div
            data-mascot-slot={mascotId}
            className="flex shrink-0 items-center justify-center self-center sm:self-end"
          >
            <Mascot character={mascotId} state={bannerHappy ? 'happy' : 'idle'} size={96} />
          </div>
        </div>
      </section>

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
          Nyawa belajar
        </h2>

        <div className="editor-card flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[var(--heart-border)] bg-[var(--heart-soft)] text-[var(--heart)]">
              <Heart className="h-7 w-7 fill-current" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[16px] font-bold text-[var(--ink)]">Isi ulang nyawa</p>
                <span className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--ink-muted)] tabular-nums">
                  {progress.hearts} / {MAX_HEARTS}
                </span>
              </div>
              <p className="max-w-[44ch] text-[13px] leading-relaxed text-[var(--ink-muted)]">
                Kembalikan nyawa ke penuh untuk lanjut kuis tanpa khawatir.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={heartsFull || progress.gems < HEART_REFILL_COST_GEMS}
            onClick={() => {
              purchaseHeartRefill();
              showNotice('Nyawa terisi penuh 5/5.');
            }}
            className="tactile-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 text-[13px] font-bold"
          >
            {heartsFull ? (
              'Penuh'
            ) : (
              <>
                <Gem className="h-4 w-4" aria-hidden="true" />
                {HEART_REFILL_COST_GEMS}
              </>
            )}
          </button>
        </div>
      </section>

      {/* Power-Ups section */}
      <section className="space-y-3" aria-labelledby="shop-powerups-heading">
        <h2 id="shop-powerups-heading" className="text-[19px] font-bold text-[var(--ink)]">
          Perlengkapan belajar
        </h2>

        <div className="editor-card divide-y divide-[var(--border)] overflow-hidden rounded-3xl">
          {/* Streak Freeze */}
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[var(--gem-border)] bg-[var(--gem-soft)] text-[var(--gem)]">
                <ShieldCheck className="h-7 w-7" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[16px] font-bold text-[var(--ink)]">Streak Freeze</p>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--ink-muted)] tabular-nums">
                    {progress.streakFreezes} / {MAX_STREAK_FREEZES} terpasang
                  </span>
                </div>
                <p className="max-w-[44ch] text-[13px] leading-relaxed text-[var(--ink-muted)]">
                  Menjaga streak tetap utuh otomatis bila kamu melewatkan satu hari belajar.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={freezeFull || progress.gems < STREAK_FREEZE_COST_GEMS}
              onClick={() => {
                purchaseStreakFreeze();
                showNotice('Streak Freeze berhasil disimpan.');
              }}
              className="tactile-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 text-[13px] font-bold"
            >
              {freezeFull ? (
                'Maksimal'
              ) : (
                <>
                  <Gem className="h-4 w-4" aria-hidden="true" />
                  {STREAK_FREEZE_COST_GEMS}
                </>
              )}
            </button>
          </div>

          {/* Local cosmetic badge */}
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[var(--xp-border)] bg-[var(--xp-soft)] text-[var(--xp)]">
                <Sparkles className="h-7 w-7" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[16px] font-bold text-[var(--ink)]">Lencana Semangat</p>
                  {hasCheerBadge ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--success-border)] bg-[var(--success-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--success)]">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Dimiliki
                    </span>
                  ) : null}
                </div>
                <p className="max-w-[44ch] text-[13px] leading-relaxed text-[var(--ink-muted)]">
                  Tanda koleksi lokal yang tampil di kartu profil belajarmu.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={hasCheerBadge || progress.gems < CHEER_BADGE_COST_GEMS}
              onClick={() => {
                purchaseCheerBadge();
                showNotice('Lencana Semangat tampil di halaman Profil.');
              }}
              className="tactile-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 text-[13px] font-bold"
            >
              {hasCheerBadge ? (
                'Terpasang'
              ) : (
                <>
                  <Gem className="h-4 w-4" aria-hidden="true" />
                  {CHEER_BADGE_COST_GEMS}
                </>
              )}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
