'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  Award,
  Compass,
  Flame,
  MessageSquareText,
  Moon,
  Sun,
} from 'lucide-react';
import { AccentToggle } from '@/components/AccentToggle';
import { useLearning } from '@/components/providers/LearningProvider';
import { EASE_IN, EASE_OUT, SPRING_CRITICALLY_DAMPED } from '@/lib/motion';
import { StatusNotices } from './StatusNotices';

const NAV_ITEMS = [
  { href: '/', label: 'Jalur', icon: Compass },
  { href: '/practice', label: 'Latihan', icon: MessageSquareText },
] as const;

const fmtNum = new Intl.NumberFormat('id-ID');

function isNavActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/' || pathname.startsWith('/learn/');
  return pathname === href || pathname.startsWith(`${href}/`);
}

function ThemeIcon({ theme }: { theme: 'light' | 'dark' }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={theme}
        initial={{ opacity: 0, scale: 0.85, filter: 'blur(2px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        exit={{ opacity: 0, scale: 0.85, filter: 'blur(2px)' }}
        transition={{ duration: 0.16, ease: theme === 'dark' ? EASE_OUT : EASE_IN }}
        className="inline-flex"
      >
        {theme === 'dark' ? (
          <Sun className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4" aria-hidden="true" />
        )}
      </motion.span>
    </AnimatePresence>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLessonRoute = pathname.startsWith('/learn/');
  const { theme, toggleTheme, accent, setAccent, progress } = useLearning();

  if (isLessonRoute) {
    return (
      <LayoutGroup id="english-app-lesson-shell">
        <div className="relative flex min-h-dvh flex-col bg-[var(--bg)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] text-[var(--ink)]">
          <StatusNotices offsetForLesson />
          <main className="flex w-full flex-1 flex-col pb-[calc(env(safe-area-inset-bottom,0px)+2.5rem)]">
            {children}
          </main>
        </div>
      </LayoutGroup>
    );
  }

  return (
    <LayoutGroup id="english-app-workspace-shell">
      <div className="relative flex min-h-dvh bg-[var(--bg)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] text-[var(--ink)]">
        {/* Desktop slim sidebar */}
        <aside
          aria-label="Navigasi samping"
          className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[236px] lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-[var(--border)] lg:bg-[var(--bg)] lg:px-4 lg:py-5"
        >
          <div className="flex flex-col gap-6">
            <Link
              href="/"
              className="flex min-h-11 items-center gap-3 rounded-2xl px-2 py-1 text-[var(--ink)] hover:opacity-90"
            >
              <img
                src="/icon-192.png"
                alt=""
                width={36}
                height={36}
                className="brand-logo h-9 w-9 shrink-0 rounded-xl"
              />
              <div className="min-w-0">
                <span className="block truncate text-[15px] font-bold tracking-tight">
                  Dugongin
                </span>
                <span className="block text-[12px] font-medium text-[var(--accent)]">
                  Inggris A1–A2
                </span>
              </div>
            </Link>

            <nav aria-label="Navigasi utama" className="flex flex-col gap-1.5">
              {NAV_ITEMS.map((item) => {
                const active = isNavActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex min-h-12 items-center gap-3 rounded-2xl px-3.5 text-[14px] font-semibold transition-colors ${
                      active
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="sidebar-nav-pill"
                        transition={SPRING_CRITICALLY_DAMPED}
                        className="absolute inset-0 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-tint)]"
                      />
                    ) : null}
                    <Icon className="relative z-10 h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col gap-3">
            {/* Compact Streak & XP block */}
            <div className="ocean-glass flex flex-col gap-2 rounded-2xl p-3">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--streak-border)] bg-[var(--streak-soft)] px-3 py-2 text-[var(--streak)]">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold">
                  <Flame className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Streak
                </span>
                <span className="text-[13px] font-bold tabular-nums">
                  {fmtNum.format(progress.streakDays)}&nbsp;hr
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--xp-border)] bg-[var(--xp-soft)] px-3 py-2 text-[var(--xp)]">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold">
                  <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
                  XP
                </span>
                <span className="text-[13px] font-bold tabular-nums">
                  {fmtNum.format(progress.xp)}
                </span>
              </div>
            </div>

            {/* Accent switcher */}
            <div className="flex flex-col gap-1.5">
              <span className="px-1 text-[12px] font-semibold text-[var(--ink-muted)]">
                Aksen suara
              </span>
              <AccentToggle
                value={accent}
                onChange={setAccent}
                layoutId="sidebar-accent-pill"
                compact
                fullWidth
              />
            </div>

            {/* Light/Dark toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="tactile-secondary flex min-h-11 w-full items-center justify-between gap-2 rounded-full px-3.5 text-[13px] font-semibold"
            >
              <span>{theme === 'dark' ? 'Mode terang' : 'Mode gelap'}</span>
              <ThemeIcon theme={theme} />
            </button>
          </div>
        </aside>

        {/* Right content frame */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile / Tablet compact top bar (< lg) */}
          <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/90 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xl lg:hidden">
            <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-2 px-3 sm:px-6">
              <Link
                href="/"
                className="flex min-h-11 min-w-0 items-center gap-2 rounded-full pr-1 text-[var(--ink)]"
              >
                <img
                  src="/icon-192.png"
                  alt=""
                  width={30}
                  height={30}
                  className="brand-logo h-7.5 w-7.5 shrink-0 rounded-lg"
                />
                <span className="truncate text-[14px] font-bold tracking-tight">
                  Dugongin<span className="hidden sm:inline"> Inggris</span>
                </span>
              </Link>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <span
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--streak-border)] bg-[var(--streak-soft)] px-2.5 text-[12px] font-bold text-[var(--streak)] tabular-nums"
                  title="Streak belajar harian"
                >
                  <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{fmtNum.format(progress.streakDays)}</span>
                  <span className="hidden sm:inline">&nbsp;hr</span>
                </span>

                <span
                  className="hidden min-h-8 items-center gap-1 rounded-full border border-[var(--xp-border)] bg-[var(--xp-soft)] px-2.5 text-[12px] font-bold text-[var(--xp)] tabular-nums sm:inline-flex"
                  title="Total poin XP"
                >
                  <Award className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{fmtNum.format(progress.xp)}</span>
                </span>

                <AccentToggle
                  value={accent}
                  onChange={setAccent}
                  layoutId="mobile-accent-pill"
                  compact
                />

                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                >
                  <ThemeIcon theme={theme} />
                </button>
              </div>
            </div>
          </header>

          <StatusNotices offsetForSidebar />

          <main className="mx-auto flex w-full max-w-[1140px] flex-1 flex-col px-4 pt-5 pb-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] sm:px-6 sm:pt-7 lg:px-8 lg:pt-8 lg:pb-12">
            {children}
          </main>

          {/* Mobile / Tablet bottom tab bar (< lg) */}
          <nav
            aria-label="Navigasi bawah"
            className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--bg)]/94 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur-2xl lg:hidden"
          >
            <div className="mx-auto grid h-16 max-w-md grid-cols-2 gap-2 px-4 py-1.5">
              {NAV_ITEMS.map((item) => {
                const active = isNavActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`ocean-pill-btn relative flex min-h-11 flex-col items-center justify-center gap-0.5 text-[12px] font-semibold ${
                      active
                        ? 'text-[var(--accent-ink)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="mobile-nav-pill"
                        transition={SPRING_CRITICALLY_DAMPED}
                        className="absolute inset-x-2 inset-y-0.5 rounded-full bg-[var(--accent)]"
                      />
                    ) : null}
                    <Icon className="relative z-10 h-4 w-4" aria-hidden="true" />
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>
      </div>
    </LayoutGroup>
  );
}
