'use client';

import { MascotLoadingScreen } from '@/components/MascotLoadingScreen';
import { usePendingPath } from '@/hooks/usePendingPath';
import { useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGroup } from 'framer-motion';
import type { MascotId } from '@dugongin/mascot';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import {
  BoltIcon,
  BookIcon,
  DugongLogo,
  FlameIcon,
  HeartIcon,
  KaraokeIcon,
  LearnIcon,
  PracticeIcon,
  ProfileIcon,
  QuestIcon,
  SettingsIcon,
  ShopIcon,
} from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { suggestMascotBubble } from '@/components/MascotSpeechBubble';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { karaokeHrefFor } from '@/lib/bridge-config';
import { nextMascotLine } from '@/lib/mascot-lines';
import { StatusNotices } from './StatusNotices';

const NAV_ITEMS = [
  { href: '/learn', label: 'Belajar', icon: LearnIcon },
  { href: '/practice', label: 'Latihan', icon: PracticeIcon },
  { href: '/quests', label: 'Misi', icon: QuestIcon },
  { href: '/shop', label: 'Toko', icon: ShopIcon },
  { href: '/profile', label: 'Profil', icon: ProfileIcon },
] as const;

const SETTINGS_ITEM = { href: '/settings', label: 'Pengaturan', icon: SettingsIcon } as const;

const fmtNum = new Intl.NumberFormat('id-ID');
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
  const shape = path === '/learn' ? 'path' : path.startsWith('/learn/') ? 'lesson' : 'practice';
  return (
    <div className="absolute inset-0 z-20 flex">
      <MascotLoadingScreen shape={shape} />
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLandingRoute = pathname === '/';
  const isLessonRoute = pathname.startsWith('/learn/');
  const { course, accent, progress, dailyQuests } = useLearning();

  const karaokeHref = karaokeHrefFor(course, accent);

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

  const navLink = (item: { href: string; label: string; icon: typeof LearnIcon }) => {
    const active = isNavActive(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        title={item.label}
        aria-label={item.label}
        aria-current={active ? 'page' : undefined}
        className={`flex h-13 items-center justify-center gap-5 rounded-xl border-2 text-[15px] font-bold tracking-[0.05em] uppercase xl:justify-start xl:px-2.5 ${
          active
            ? 'border-[var(--accent-border)] bg-[var(--accent-tint)] text-[var(--accent)]'
            : 'border-transparent text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]'
        }`}
      >
        <item.icon className="nav-icon h-8 w-8 shrink-0" />
        <span className="hidden xl:inline">{item.label}</span>
      </Link>
    );
  };

  /** Language, streak, hearts: a plain row, on top of the rail and on phones. */
  const stats = (
    <>
      <LanguageSwitcher />
      <span title="Streak harian" className="stat text-[var(--streak)]">
        <StatIcon icon={FlameIcon} value={progress.streakDays} className="h-7 w-7" />
        <span className="sr-only">Streak </span>
        {fmtNum.format(progress.streakDays)}
      </span>
      <span title="Hati" className="stat text-[var(--heart)]">
        <StatIcon icon={HeartIcon} value={progress.hearts} className="h-7 w-7" />
        <span className="sr-only">Hati </span>
        {progress.hearts}
      </span>
    </>
  );

  return (
    <LayoutGroup id="english-app-workspace-shell">
      <div className="relative min-h-dvh bg-[var(--bg)] pr-[env(safe-area-inset-right,0px)] pl-[env(safe-area-inset-left,0px)] text-[var(--ink)] lg:pl-[88px] xl:pl-[256px]">
        <aside
          aria-label="Navigasi samping"
          className="fixed inset-y-0 left-0 z-30 hidden w-[88px] flex-col overflow-y-auto border-r-2 border-[var(--line)] bg-[var(--bg)] px-4 pb-4 lg:flex xl:w-[256px]"
        >
          <Link href="/" aria-label="Beranda DugonginBahasa" className="mt-5 mb-5 flex h-11 items-center justify-center gap-2.5 xl:justify-start xl:px-2">
            <DugongLogo className="h-10 w-10 shrink-0" />
            <span className="hidden text-[19px] font-bold tracking-tight text-[var(--accent)] xl:inline">DugonginBahasa</span>
          </Link>
          <nav aria-label="Navigasi utama" className="flex flex-col gap-2">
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
              aria-label={SETTINGS_ITEM.label}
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

          <aside
            aria-label="Status belajar dan misi harian"
            data-bubble-avoid="8"
            className="sticky top-0 hidden h-dvh w-[368px] shrink-0 flex-col gap-4 overflow-y-auto pt-6 pb-6 lg:flex"
          >
            <div data-bubble-avoid="6" className="flex h-11 shrink-0 items-center justify-between pr-1">
              {stats}
            </div>

            {pathname === '/quests' ? null : (
            <section aria-labelledby="rail-quests" className="shrink-0 rounded-2xl border-2 border-[var(--line)] p-4.5">
              <div className="flex items-center justify-between gap-2">
                <h2 id="rail-quests" className="text-[19px] font-bold">Misi harian</h2>
                <Link href="/quests" className="-my-3 inline-flex min-h-11 items-center text-[14px] font-bold whitespace-nowrap text-[var(--accent)] uppercase">
                  Lihat semua
                </Link>
              </div>
              <ul className="mt-4 flex flex-col gap-5">
                {dailyQuests.map((quest) => {
                  const Icon = quest.id === 'xp-40' ? BoltIcon : quest.id === 'lesson-1' ? BookIcon : PracticeIcon;
                  return (
                    <li key={quest.id} className="flex items-center gap-3.5">
                      <Icon className="h-11 w-11 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[16px] leading-snug font-bold">{quest.title}</p>
                        <div className="relative mt-2">
                          <ProgressBar
                            value={quest.current}
                            max={quest.target}
                            label={quest.title}
                            heightClass="h-4.5"
                            trackClass="bg-[var(--line)]"
                            fillClass={quest.completed ? 'bg-[var(--success)]' : 'bg-[var(--quest)]'}
                            minVisibleRatio={0.08}
                          />
                          <span
                            aria-hidden="true"
                            className={`absolute inset-0 flex items-center justify-center text-[13px] font-bold tabular-nums ${
                              quest.completed ? 'text-[var(--success-ink)]' : 'text-[var(--ink)]'
                            }`}
                          >
                            {quest.current} / {quest.target}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
            )}

            {/* DugonginAja, when it has songs in this language */}
            {karaokeHref ? (
              <section aria-labelledby="rail-karaoke" className="shrink-0 rounded-2xl border-2 border-[var(--line)] p-4.5">
                <div className="flex items-center gap-3.5">
                  <KaraokeIcon className="h-14 w-14 shrink-0" />
                  <div className="min-w-0">
                    <h2 id="rail-karaoke" className="text-[19px] leading-tight font-bold">Sambil nyanyi, yuk</h2>
                    <p className="mt-1 text-[15px] leading-snug text-[var(--ink-muted)]">Lagu bahasa {course.name} ada di DugonginAja.</p>
                  </div>
                </div>
                <a
                  href={karaokeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tactile-primary mt-4 flex h-12 items-center justify-center rounded-2xl text-[15px] font-bold tracking-[0.05em] uppercase"
                >
                  Buka karaoke
                </a>
              </section>
            ) : null}
          </aside>
        </div>

        <nav
          aria-label="Navigasi bawah"
          data-bubble-avoid="12"
          className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-[var(--line)] bg-[var(--bg)] pb-[env(safe-area-inset-bottom,0px)] lg:hidden"
        >
          <div className="mx-auto flex h-20 max-w-[632px] items-center justify-around px-2">
            {NAV_ITEMS.map((item) => {
              const active = isNavActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex h-13 w-13 items-center justify-center rounded-lg border-2 ${
                    active ? 'border-[var(--accent-border)] bg-[var(--accent-tint)]' : 'border-transparent'
                  }`}
                >
                  <item.icon className="nav-icon h-9 w-9" />
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </LayoutGroup>
  );
}
