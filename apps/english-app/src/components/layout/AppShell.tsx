'use client';

import { MascotLoadingScreen } from '@/components/MascotLoadingScreen';
import { usePendingPath } from '@/hooks/usePendingPath';
import { useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGroup } from 'framer-motion';
import type { MascotId } from '@dugongin/mascot';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Onboarding } from '@/components/Onboarding';
import {
  DugongLogo,
  FlameIcon,
  GemIcon,
  LearnIcon,
  LeagueIcon,
  PracticeIcon,
  ProfileIcon,
  QuestIcon,
  SettingsIcon,
  ShopIcon,
} from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { suggestMascotBubble } from '@/components/MascotSpeechBubble';
import { nextMascotLine } from '@/lib/mascot-lines';
import { openStreak } from '@/lib/streak-screen';
import { RightRail } from './RightRail';
import { StatusNotices } from './StatusNotices';
import { DEFAULT_UI_LOCALE, formatNumber, t, uiLocale, type MessageKey } from '@/lib/i18n';
import { voiceClips } from '@/lib/voice-clips';

const NAV_ITEMS = [
  { href: '/learn', label: 'nav.learn', icon: LearnIcon },
  { href: '/practice', label: 'nav.practice', icon: PracticeIcon },
  { href: '/leaderboard', label: 'nav.league', icon: LeagueIcon },
  { href: '/quests', label: 'nav.quests', icon: QuestIcon },
  { href: '/shop', label: 'nav.shop', icon: ShopIcon },
  { href: '/profile', label: 'nav.profile', icon: ProfileIcon },
] as const;

const SETTINGS_ITEM = { href: '/settings', label: 'nav.settings', icon: SettingsIcon } as const;

const REMARK_CHECK_MS = 15_000;

function isNavActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The icon pops once whenever its number changes. */
function StatIcon({ icon: Icon, value, className }: { icon: typeof FlameIcon; value: number; className: string }) {
  const first = useRef(value);
  return (
    <span key={value} className={`inline-flex ${value === first.current ? '' : 'stat-pop'}`}>
      <Icon className={className} />
    </span>
  );
}

/** Covers the old page while the next one is on its way (after 150 ms, see `.load-in`). */
function PendingPage() {
  const path = usePendingPath();
  if (!path) return null;
  const shape = path === '/learn' ? 'path' : /^\/(learn|lagu)\/|^\/ulangan$/.test(path) ? 'lesson' : 'practice';
  return (
    <div className="absolute inset-0 z-20 flex">
      <MascotLoadingScreen shape={shape} />
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLandingRoute = pathname === '/';
  const isLessonRoute = /^\/(learn|lagu)\/|^\/ulangan$/.test(pathname);
  const { course, progress, prefs, hydrated } = useLearning();
  const locale = uiLocale();

  // The server writes Indonesian titles.
  useEffect(() => {
    if (hydrated && locale !== DEFAULT_UI_LOCALE) document.title = `DugonginBahasa: ${t('app.tagline')}`;
  }, [hydrated, locale, pathname]);
  // The list of recordings; the front page downloads nothing of the kind.
  useEffect(() => {
    if (hydrated && !isLandingRoute) void voiceClips.prepare();
  }, [hydrated, isLandingRoute]);

  // Now and then the companion says something on its own. `suggestMascotBubble` enforces the long
  // cooldown; practice and lessons are off limits because the learner is typing or answering there.
  const remarksAllowed = !isLandingRoute && !isLessonRoute && pathname !== '/practice';
  useEffect(() => {
    if (!remarksAllowed) return;
    const timer = window.setInterval(() => {
      for (const el of document.querySelectorAll<HTMLElement>('main [data-mascot-slot]')) {
        const id = el.dataset.mascotSlot as MascotId;
        if (suggestMascotBubble(el, id, () => nextMascotLine(id, 'quirk', course.id))) return;
      }
    }, REMARK_CHECK_MS);
    return () => window.clearInterval(timer);
  }, [remarksAllowed, course.id]);

  if (isLandingRoute) {
    return (
      <LayoutGroup id="english-app-landing-shell">
        <div className="relative flex min-h-dvh flex-col bg-[var(--bg)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] text-[var(--ink)]">
          <StatusNotices />
          {children}
        </div>
      </LayoutGroup>
    );
  }

  // A song, or a word sent over from DugonginAja, opens right away; the questions come with the next page.
  if (hydrated && !prefs.onboarded && !pathname.startsWith('/lagu') && !(pathname === '/practice' && window.location.search)) return <Onboarding />;

  if (isLessonRoute) {
    return (
      <LayoutGroup id="english-app-lesson-shell">
        <div className="relative flex min-h-dvh flex-col bg-[var(--bg)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] text-[var(--ink)]">
          <StatusNotices offsetForLesson />
          <main className="relative flex w-full flex-1 flex-col">
            {children}
            <PendingPage />
          </main>
        </div>
      </LayoutGroup>
    );
  }

  const navLink = (item: { href: string; label: MessageKey; icon: typeof LearnIcon }) => {
    const active = isNavActive(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        title={t(item.label)}
        aria-label={t(item.label)}
        aria-current={active ? 'page' : undefined}
        className={`flex h-13 items-center justify-center gap-5 rounded-xl border-2 text-[15px] font-bold tracking-[0.05em] uppercase xl:justify-start xl:px-2.5 ${
          active
            ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent)]'
            : 'border-transparent text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]'
        }`}
      >
        <item.icon className="nav-icon h-8 w-8 shrink-0" />
        <span className="hidden xl:inline">{t(item.label)}</span>
      </Link>
    );
  };

  /** Language, streak, gems: a plain row, on top of the rail and on phones. */
  const stats = (
    <>
      <LanguageSwitcher />
      <button
        type="button"
        title={t('nav.streak')}
        aria-haspopup="dialog"
        data-testid="streak-button"
        onClick={() => openStreak()}
        className="stat relative min-h-11 rounded-xl px-2 text-[var(--streak)] hover:bg-[var(--surface-subtle)]"
      >
        <StatIcon icon={FlameIcon} value={progress.streakDays} className="h-7 w-7" />
        <span className="sr-only">{t('nav.streakShort')} </span>
        {formatNumber(progress.streakDays)}
        {progress.commitment.current?.status === 'won' ? <span className="absolute top-1 right-0 h-3 w-3 rounded-full border-2 border-[var(--bg)] bg-[var(--quest)]"><span className="sr-only">{t('nav.prizeReady')}</span></span> : null}
      </button>
      <Link href="/shop" title={t('shop.gems', { n: formatNumber(progress.gems) })} aria-label={t('shop.gems', { n: formatNumber(progress.gems) })} className="stat min-h-11 rounded-xl px-2 text-[var(--gem)] hover:bg-[var(--surface-subtle)]">
        <StatIcon icon={GemIcon} value={progress.gems} className="h-7 w-7" />
        {formatNumber(progress.gems)}
      </Link>
    </>
  );

  return (
    <LayoutGroup id="english-app-workspace-shell">
      <div className="relative min-h-dvh bg-[var(--bg)] pr-[env(safe-area-inset-right,0px)] pl-[env(safe-area-inset-left,0px)] text-[var(--ink)] lg:pl-[88px] xl:pl-[256px]">
        <aside
          aria-label={t('nav.side')}
          className="fixed inset-y-0 left-0 z-30 hidden w-[88px] flex-col overflow-y-auto border-r-2 border-[var(--line)] bg-[var(--bg)] px-4 pb-4 lg:flex xl:w-[256px]"
        >
          <Link href="/" aria-label={t('nav.home')} className="mt-5 mb-5 flex h-11 items-center justify-center gap-2.5 xl:justify-start xl:px-2">
            <DugongLogo className="h-10 w-10 shrink-0" />
            <span className="hidden text-[19px] font-bold tracking-tight text-[var(--accent)] xl:inline">DugonginBahasa</span>
          </Link>
          <nav aria-label={t('nav.main')} className="flex flex-col gap-2">
            {[...NAV_ITEMS, SETTINGS_ITEM].map(navLink)}
          </nav>
        </aside>

        <header
          data-bubble-avoid="8"
          className="sticky top-0 z-40 border-b-2 border-[var(--line)] bg-[var(--bg)] pt-[env(safe-area-inset-top,0px)] lg:hidden"
        >
          <div className="mx-auto flex h-14 max-w-[632px] items-center justify-between px-3">
            {stats}
            <Link
              href={SETTINGS_ITEM.href}
              aria-label={t(SETTINGS_ITEM.label)}
              aria-current={pathname === SETTINGS_ITEM.href ? 'page' : undefined}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl"
            >
              <SettingsIcon className="h-7 w-7" />
            </Link>
          </div>
        </header>

        <StatusNotices offsetForSidebar />

        <div className="mx-auto flex w-full max-w-[1056px] justify-center gap-12 lg:px-6">
          <main
            className={`relative flex min-h-[calc(100dvh-58px)] w-full max-w-[624px] min-w-0 flex-1 flex-col px-4 pb-[calc(env(safe-area-inset-bottom,0px)+98px)] lg:min-h-dvh lg:max-w-[592px] lg:px-0 lg:pb-12 ${
              pathname === '/learn' ? '' : 'pt-5 lg:pt-6'
            }`}
          >
            {children}
            <PendingPage />
          </main>

          <RightRail pathname={pathname} stats={stats} />
        </div>

        <nav
          aria-label={t('nav.bottom')}
          data-bubble-avoid="12"
          className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-[var(--line)] bg-[var(--bg)] pb-[env(safe-area-inset-bottom,0px)] lg:hidden"
        >
          <div className="mx-auto flex h-20 max-w-[632px] items-center justify-around px-1.5 sm:px-2">
            {NAV_ITEMS.map((item) => {
              const active = isNavActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border-2 ${
                    active
                      ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent)]'
                      : 'border-transparent text-[var(--ink-muted)]'
                  }`}
                >
                  <item.icon className="nav-icon h-8 w-8 shrink-0" />
                  <span className="max-w-full truncate text-[12px] leading-4 font-bold tracking-tight [&:lang(ja)]:text-[10px] [&:lang(ja)]:tracking-tighter">{t(item.label)}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </LayoutGroup>
  );
}
