'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { MASCOT_IDS, MASCOT_RIGS, Mascot } from '@dugongin/mascot';
import {
  BookOpen,
  Compass,
  ExternalLink,
  Flame,
  Gem,
  Heart,
  MessageSquareText,
  Moon,
  Music,
  ShoppingBag,
  Sun,
  Target,
  User,
  Zap,
} from 'lucide-react';
import { AccentFlag, AccentToggle } from '@/components/AccentToggle';
import { useLearning } from '@/components/providers/LearningProvider';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { buildDugongKaraokeHref } from '@/lib/bridge-config';
import { EASE_IN, EASE_OUT, SPRING_CRITICALLY_DAMPED } from '@/lib/motion';
import { MAX_HEARTS } from '@/lib/progress';
import { StatusNotices } from './StatusNotices';

const NAV_ITEMS = [
  { href: '/learn', label: 'Belajar', icon: Compass },
  { href: '/practice', label: 'Latihan', icon: MessageSquareText },
  { href: '/quests', label: 'Misi', icon: Target },
  { href: '/shop', label: 'Toko', icon: ShoppingBag },
  { href: '/profile', label: 'Profil', icon: User },
] as const;

const fmtNum = new Intl.NumberFormat('id-ID');
const RAIL_HAPPY_SETTLE_MS = 3200;

function isNavActive(pathname: string, href: string): boolean {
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
  const isLandingRoute = pathname === '/';
  const isLessonRoute = pathname.startsWith('/learn/');
  const {
    theme,
    toggleTheme,
    accent,
    setAccent,
    mascotId,
    setMascotId,
    progress,
    dailyQuests,
  } = useLearning();

  const karaokeHref = buildDugongKaraokeHref({
    query: 'english',
    sourceLang: accent,
  });

  // Settle the 32 px right-rail selected mascot from happy to idle after ~2 cycles.
  const [railHappy, setRailHappy] = useState(true);
  useEffect(() => {
    setRailHappy(true);
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) return;
    let timer: number | undefined = window.setTimeout(() => {
      timer = undefined;
      setRailHappy(false);
    }, RAIL_HAPPY_SETTLE_MS);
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
  }, [mascotId]);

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
        {/* Desktop left navigation sidebar */}
        <aside
          aria-label="Navigasi samping"
          className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[220px] lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-[var(--border)] lg:bg-[var(--bg)] lg:px-3.5 lg:py-5 xl:w-[236px] xl:px-4"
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
                <span className="block text-[12px] font-semibold text-[var(--accent)]">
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
                    className={`relative flex min-h-12 items-center gap-3 rounded-2xl px-3.5 text-[14px] font-bold tracking-[0.02em] ${
                      active
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="sidebar-nav-pill"
                        transition={SPRING_CRITICALLY_DAMPED}
                        className="absolute inset-0 rounded-2xl border-2 border-[var(--accent-border)] bg-[var(--accent-tint)]"
                      />
                    ) : null}
                    <Icon className="relative z-10 h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="tactile-secondary flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl px-3.5 text-[13px] font-bold"
            >
              <span>{theme === 'dark' ? 'Mode terang' : 'Mode gelap'}</span>
              <ThemeIcon theme={theme} />
            </button>
          </div>
        </aside>

        {/* Center frame (includes mobile header + bottom tab bar) */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile / Tablet compact top status bar (< lg) */}
          <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/94 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xl lg:hidden">
            <div className="mx-auto flex h-14 w-full items-center justify-between gap-1.5 px-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <Link
                  href="/"
                  aria-label="Beranda Dugongin Inggris"
                  className="hit-44 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                >
                  <img
                    src="/icon-192.png"
                    alt=""
                    width={30}
                    height={30}
                    className="brand-logo h-7.5 w-7.5 rounded-lg"
                  />
                </Link>

                <button
                  type="button"
                  onClick={() => setAccent(accent === 'en-us' ? 'en-gb' : 'en-us')}
                  aria-label={`Aksen saat ini ${accent === 'en-gb' ? 'British' : 'Amerika'}. Ketuk untuk ganti.`}
                  className="hit-44 inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 text-[11px] font-bold text-[var(--ink)]"
                >
                  <AccentFlag accent={accent} className="h-2.5 w-3.5" />
                  <span>{accent === 'en-gb' ? 'UK' : 'US'}</span>
                </button>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <span
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--streak-border)] bg-[var(--streak-soft)] px-2 text-[12px] font-bold text-[var(--streak)] tabular-nums"
                  title="Streak harian"
                >
                  <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {fmtNum.format(progress.streakDays)}
                </span>

                <span
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--gem-border)] bg-[var(--gem-soft)] px-2 text-[12px] font-bold text-[var(--gem)] tabular-nums"
                  title="Permata lokal"
                >
                  <Gem className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {fmtNum.format(progress.gems)}
                </span>

                <span
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--heart-border)] bg-[var(--heart-soft)] px-2 text-[12px] font-bold text-[var(--heart)] tabular-nums"
                  title="Nyawa belajar"
                >
                  <Heart className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
                  {progress.hearts}
                </span>

                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                  className="hit-44 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)]"
                >
                  <ThemeIcon theme={theme} />
                </button>
              </div>
            </div>
          </header>

          <StatusNotices offsetForSidebar />

          <main className="mx-auto flex w-full max-w-[740px] flex-1 flex-col px-4 pt-5 pb-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] sm:px-6 sm:pt-7 lg:px-7 lg:pt-6 lg:pb-12">
            {children}
          </main>

          {/* Mobile / Tablet frosted bottom tab bar (< lg) */}
          <nav
            aria-label="Navigasi bawah"
            className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--bg)]/94 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur-2xl lg:hidden"
          >
            <div className="mx-auto grid h-17 max-w-lg grid-cols-5 gap-1 px-2 py-1.5">
              {NAV_ITEMS.map((item) => {
                const active = isNavActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-bold ${
                      active
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="mobile-nav-pill"
                        transition={SPRING_CRITICALLY_DAMPED}
                        className="absolute inset-x-0.5 inset-y-0.5 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-tint)]"
                      />
                    ) : null}
                    <Icon className="relative z-10 h-4.5 w-4.5" aria-hidden="true" />
                    <span className="relative z-10 truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>

        {/* Desktop sticky right status & widgets rail */}
        <aside
          aria-label="Status belajar dan misi harian"
          className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[296px] lg:shrink-0 lg:flex-col lg:gap-4 lg:overflow-y-auto lg:px-4 lg:py-5 xl:w-[324px] xl:px-5"
        >
          {/* Top stats strip */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <AccentToggle
                value={accent}
                onChange={setAccent}
                layoutId="rail-accent-pill"
                compact
              />
              <span
                title="Nyawa belajar"
                className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--heart-border)] bg-[var(--heart-soft)] px-2.5 text-[12px] font-bold text-[var(--heart)] tabular-nums"
              >
                <Heart className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                {progress.hearts}/{MAX_HEARTS}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div
                title="Streak harian"
                className="flex items-center justify-between rounded-2xl border border-[var(--streak-border)] bg-[var(--streak-soft)] px-3 py-2 text-[var(--streak)]"
              >
                <span className="inline-flex items-center gap-1 text-[12px] font-semibold">
                  <Flame className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Streak
                </span>
                <span className="text-[13px] font-bold tabular-nums">
                  {fmtNum.format(progress.streakDays)}
                </span>
              </div>

              <div
                title="Permata hasil belajar"
                className="flex items-center justify-between rounded-2xl border border-[var(--gem-border)] bg-[var(--gem-soft)] px-3 py-2 text-[var(--gem)]"
              >
                <span className="inline-flex items-center gap-1 text-[12px] font-semibold">
                  <Gem className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Permata
                </span>
                <span className="text-[13px] font-bold tabular-nums">
                  {fmtNum.format(progress.gems)}
                </span>
              </div>
            </div>
          </div>

          {/* Daily Quests live widget */}
          <section className="editor-card flex flex-col gap-3 rounded-3xl p-4" aria-label="Misi harian">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-bold text-[var(--ink)]">Misi harian</h2>
              <Link
                href="/quests"
                className="hit-44 inline-flex items-center text-[12px] font-bold text-[var(--accent)] hover:underline"
              >
                Lihat semua
              </Link>
            </div>

            <ul className="flex flex-col gap-3">
              {dailyQuests.map((quest) => {
                const ratio = quest.target > 0 ? Math.min(1, quest.current / quest.target) : 0;
                const Icon =
                  quest.id === 'xp-40'
                    ? Zap
                    : quest.id === 'lesson-1'
                      ? BookOpen
                      : MessageSquareText;
                return (
                  <li key={quest.id} className="flex items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                        quest.completed
                          ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]'
                          : 'border-[var(--xp-border)] bg-[var(--xp-soft)] text-[var(--xp)]'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-[12px]">
                        <span className="truncate font-semibold text-[var(--ink)]">
                          {quest.title}
                        </span>
                        <span className="shrink-0 font-bold text-[var(--ink-muted)] tabular-nums">
                          {quest.current}/{quest.target}
                        </span>
                      </div>
                      <ProgressBar
                        value={ratio * 100}
                        max={100}
                        label={quest.title}
                        heightClass="h-2.5"
                        fillClass={quest.completed ? 'bg-[var(--success)]' : 'bg-[var(--accent)]'}
                        minVisibleRatio={0.06}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Companion quick switcher */}
          <section className="editor-card flex flex-col gap-2.5 rounded-3xl p-4" aria-label="Pendamping belajar">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-bold text-[var(--ink)]">Pendamping</h2>
              <span className="text-[12px] font-semibold text-[var(--accent)]">
                {MASCOT_RIGS[mascotId].displayName}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Pilih maskot pendamping"
              className="grid grid-cols-4 gap-1.5"
            >
              {MASCOT_IDS.map((id) => {
                const rig = MASCOT_RIGS[id];
                const selected = mascotId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setMascotId(id)}
                    className={`tactile-chip relative flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-1 py-1.5 text-[11px] font-semibold ${
                      selected
                        ? 'border-[var(--accent-border)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {selected ? (
                      <motion.span
                        layoutId="rail-mascot-pill"
                        transition={SPRING_CRITICALLY_DAMPED}
                        className="absolute inset-0 rounded-2xl bg-[var(--accent-tint)]"
                      />
                    ) : null}
                    <span className="relative z-10 flex flex-col items-center gap-0.5">
                      <Mascot
                        character={id}
                        state={selected && railHappy ? 'happy' : 'idle'}
                        size={32}
                      />
                      <span className="truncate">{rig.displayName}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Free DugonginAja Karaoke bridge card (replaces Duolingo Super paywall slot) */}
          <section
            aria-label="Karaoke DugonginAja"
            className="flex flex-col gap-3 rounded-3xl p-4 text-white"
            style={{
              background: 'var(--hero-gradient)',
              boxShadow: '0 5px 0 var(--hero-lip)',
            }}
          >
            <div className="flex items-start gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Music className="h-4.5 w-4.5 text-white" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <h2 className="text-[14px] font-bold text-white">Coba nyanyi di DugonginAja</h2>
                <p className="text-[12px] leading-snug text-white/85">
                  Gratis. Latih pelafalan dari lirik lagu favoritmu.
                </p>
              </div>
            </div>
            <a
              href={karaokeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="tactile-white inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl px-3 text-[12px] font-bold"
            >
              Buka karaoke
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </section>
        </aside>
      </div>
    </LayoutGroup>
  );
}
