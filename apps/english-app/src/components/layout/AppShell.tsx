'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGroup, motion } from 'framer-motion';
import { MASCOT_IDS, MASCOT_RIGS, Mascot } from '@dugongin/mascot';
import { ExternalLink } from 'lucide-react';
import { AccentFlag, AccentToggle } from '@/components/AccentToggle';
import {
  BoltIcon,
  BookIcon,
  DugongLogo,
  FlameIcon,
  GemIcon,
  HeartIcon,
  KaraokeIcon,
  LearnIcon,
  PracticeIcon,
  ProfileIcon,
  QuestIcon,
  ShopIcon,
} from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { showMascotBubble, suggestMascotBubble } from '@/components/MascotSpeechBubble';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ThemeIcon } from '@/components/ui/ThemeIcon';
import { buildDugongKaraokeHref } from '@/lib/bridge-config';
import { nextMascotLine } from '@/lib/mascot-lines';
import { SPRING_CRITICALLY_DAMPED } from '@/lib/motion';
import { MAX_HEARTS } from '@/lib/progress';
import { StatusNotices } from './StatusNotices';

const NAV_ITEMS = [
  { href: '/learn', label: 'Belajar', icon: LearnIcon },
  { href: '/practice', label: 'Latihan', icon: PracticeIcon },
  { href: '/quests', label: 'Misi', icon: QuestIcon },
  { href: '/shop', label: 'Toko', icon: ShopIcon },
  { href: '/profile', label: 'Profil', icon: ProfileIcon },
] as const;

const fmtNum = new Intl.NumberFormat('id-ID');
const RAIL_HAPPY_SETTLE_MS = 3200;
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

  // Now and then the companion says something on its own. `suggestMascotBubble` enforces the long
  // cooldown; practice and lessons are off limits because the learner is typing or answering there.
  const companionRef = useRef<HTMLDivElement>(null);
  const remarksAllowed = !isLandingRoute && !isLessonRoute && pathname !== '/practice';
  useEffect(() => {
    if (!remarksAllowed) return;
    const timer = window.setInterval(() => {
      const chip = companionRef.current?.querySelector<HTMLElement>('[aria-checked="true"]');
      if (chip) suggestMascotBubble(chip, mascotId, () => nextMascotLine(mascotId, 'quirk'));
    }, REMARK_CHECK_MS);
    return () => window.clearInterval(timer);
  }, [remarksAllowed, mascotId]);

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
              className="flex min-h-11 items-center gap-2.5 rounded-2xl px-2 py-1 text-[var(--ink)]"
            >
              <DugongLogo className="h-11 w-11" />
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
                    <Icon className="nav-icon relative z-10 h-7 w-7" />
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
          <header data-bubble-avoid="8"
            className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/94 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xl lg:hidden">
            <div className="mx-auto flex h-14 w-full items-center justify-between gap-1.5 px-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <Link
                  href="/"
                  aria-label="Beranda Dugongin Inggris"
                  className="hit-44 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                >
                  <DugongLogo className="h-9 w-9" />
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
                  <StatIcon icon={FlameIcon} value={progress.streakDays} className="h-4.5 w-4.5" />
                  {fmtNum.format(progress.streakDays)}
                </span>

                <span
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--gem-border)] bg-[var(--gem-soft)] px-2 text-[12px] font-bold text-[var(--gem)] tabular-nums"
                  title="Permata"
                >
                  <StatIcon icon={GemIcon} value={progress.gems} className="h-4.5 w-4.5" />
                  {fmtNum.format(progress.gems)}
                </span>

                <span
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[var(--heart-border)] bg-[var(--heart-soft)] px-2 text-[12px] font-bold text-[var(--heart)] tabular-nums"
                  title="Nyawa belajar"
                >
                  <StatIcon icon={HeartIcon} value={progress.hearts} className="h-4.5 w-4.5" />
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
            data-bubble-avoid="12"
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
                    <Icon className="nav-icon relative z-10 h-6.5 w-6.5" />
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
          <div data-bubble-avoid="6" className="flex flex-col gap-2.5">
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
                <StatIcon icon={HeartIcon} value={progress.hearts} className="h-5 w-5" />
                {progress.hearts}/{MAX_HEARTS}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div
                title="Streak harian"
                className="flex items-center justify-between rounded-2xl border border-[var(--streak-border)] bg-[var(--streak-soft)] px-3 py-2 text-[var(--streak)]"
              >
                <span className="inline-flex items-center gap-1 text-[12px] font-semibold">
                  <StatIcon icon={FlameIcon} value={progress.streakDays} className="h-6 w-6" />
                  Streak
                </span>
                <span className="text-[13px] font-bold tabular-nums">
                  {fmtNum.format(progress.streakDays)}
                </span>
              </div>

              <div
                title="Permata"
                className="flex items-center justify-between rounded-2xl border border-[var(--gem-border)] bg-[var(--gem-soft)] px-3 py-2 text-[var(--gem)]"
              >
                <span className="inline-flex items-center gap-1 text-[12px] font-semibold">
                  <StatIcon icon={GemIcon} value={progress.gems} className="h-6 w-6" />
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
                    ? BoltIcon
                    : quest.id === 'lesson-1'
                      ? BookIcon
                      : PracticeIcon;
                return (
                  <li key={quest.id} className="flex items-center gap-2.5">
                    <Icon className="h-8 w-8" />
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
              ref={companionRef}
              role="radiogroup"
              aria-label="Pilih maskot pendamping"
              className="-mx-1.5 grid grid-cols-5 gap-1"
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
                    onClick={(e) => {
                      setMascotId(id);
                      showMascotBubble(e.currentTarget, id, nextMascotLine(id, selected ? 'tap' : 'enter'));
                    }}
                    className={`tactile-chip relative flex min-h-18 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 py-1.5 text-[10.5px] font-semibold ${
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
                        size={36}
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
              backgroundColor: 'var(--panel-bg)',
              boxShadow: '0 5px 0 var(--hero-lip)',
            }}
          >
            <div className="flex items-start gap-2.5">
              <KaraokeIcon className="h-10 w-10" />
              <div className="min-w-0 space-y-0.5">
                <h2 className="text-[14px] font-bold text-white">Sambil nyanyi, yuk</h2>
                <p className="text-[12px] leading-snug text-white/85">
                  Latih ucapan dari lirik lagu di DugonginAja. Gratis.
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
