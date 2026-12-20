'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { Compass, Flame, MessageSquareText, Moon, Sun } from 'lucide-react';
import { useLearning } from '@/components/providers/LearningProvider';
import {
  EASE_IN,
  EASE_OUT,
  SPRING_CRITICALLY_DAMPED,
} from '@/lib/motion';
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

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme, accent, progress } = useLearning();

  return (
    <LayoutGroup id="english-app-shell">
      <div className="relative flex min-h-dvh flex-col bg-[var(--bg)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] text-[var(--ink)]">
        <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/88 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md">
          <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
            <Link
              href="/"
              className="flex min-h-11 items-center gap-2.5 rounded-xl pr-2 text-[var(--ink)]"
            >
              <img
                src="/icon-192.png"
                alt=""
                width={32}
                height={32}
                className="h-8 w-8 rounded-lg"
              />
              <span className="text-[15px] font-semibold tracking-tight whitespace-nowrap">
                Dugongin Inggris
              </span>
            </Link>

            <nav aria-label="Navigasi utama" className="hidden items-center gap-1 sm:flex">
              {NAV_ITEMS.map((item) => {
                const active = isNavActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`relative inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[14px] font-medium ${
                      active
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="desktop-nav-pill"
                        transition={SPRING_CRITICALLY_DAMPED}
                        className="absolute inset-0 rounded-xl bg-[var(--accent-soft)]"
                      />
                    ) : null}
                    <Icon className="relative z-10 h-4 w-4" aria-hidden="true" />
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-2">
              <div
                className="hidden items-center gap-1.5 rounded-lg border border-[var(--amber-border)] bg-[var(--amber-soft)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--amber)] md:inline-flex"
                title="Streak belajar harian"
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="tabular-nums">{fmtNum.format(progress.streakDays)} hari</span>
              </div>

              <span className="hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--ink-muted)] sm:inline-flex">
                {accent === 'en-gb' ? 'UK' : 'US'}
              </span>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:bg-[var(--surface-muted)]"
              >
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
              </button>
            </div>
          </div>
        </header>

        <StatusNotices />

        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pt-6 pb-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] sm:px-6 sm:pt-10 sm:pb-14">
          {children}
        </main>

        <nav
          aria-label="Navigasi bawah"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--bg)]/94 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur-md sm:hidden"
        >
          <div className="mx-auto grid h-16 max-w-md grid-cols-2 px-4">
            {NAV_ITEMS.map((item) => {
              const active = isNavActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl text-[12px] font-medium ${
                    active ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="mobile-nav-pill"
                      transition={SPRING_CRITICALLY_DAMPED}
                      className="absolute inset-x-6 top-1.5 h-0.5 rounded-full bg-[var(--accent)]"
                    />
                  ) : null}
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </LayoutGroup>
  );
}
