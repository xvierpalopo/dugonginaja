'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Mic,
  Moon,
  Music,
  SpellCheck,
  Sun,
  WifiOff,
} from 'lucide-react';
import { AccentFlag, AccentToggle } from '@/components/AccentToggle';
import { LandingPhoneStage } from '@/components/LandingPhoneStage';
import { useLearning } from '@/components/providers/LearningProvider';
import { EASE_OUT } from '@/lib/motion';

const FEATURE_ITEMS = [
  { id: 'us', label: 'Aksen Amerika', kind: 'flag' as const, accent: 'en-us' as const },
  { id: 'uk', label: 'Aksen British', kind: 'flag' as const, accent: 'en-gb' as const },
  { id: 'reading', label: 'Cara baca santai ID', kind: 'icon' as const, icon: SpellCheck },
  { id: 'shadow', label: 'Shadowing audio', kind: 'icon' as const, icon: Mic },
  { id: 'offline', label: 'Mode offline', kind: 'icon' as const, icon: WifiOff },
  { id: 'karaoke', label: 'Karaoke bridge', kind: 'icon' as const, icon: Music },
];

export function LandingView() {
  const { accent, setAccent, theme, toggleTheme, mascotId } = useLearning();
  const stripRef = useRef<HTMLDivElement>(null);

  const scrollStrip = (dir: -1 | 1) => {
    stripRef.current?.scrollBy({ left: dir * 240, behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--ink)]">
      {/* Minimal top bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/92 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[1140px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex min-h-11 min-w-0 items-center gap-2.5 text-[var(--ink)]"
          >
            <img
              src="/icon-192.png"
              alt=""
              width={36}
              height={36}
              className="brand-logo h-9 w-9 shrink-0 rounded-xl"
            />
            <span className="truncate text-[17px] font-bold tracking-tight">
              Dugongin <span className="text-[var(--accent)]">Inggris</span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <AccentToggle
              value={accent}
              onChange={setAccent}
              layoutId="landing-accent-pill"
              compact
            />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* 2-column centered hero */}
      <main className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col justify-center px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className="flex items-center justify-center"
          >
            <LandingPhoneStage activeMascot={mascotId} />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: 0.08, ease: EASE_OUT }}
            className="mx-auto flex w-full max-w-[420px] flex-col items-start gap-5 lg:mx-0"
          >
            <div className="space-y-3">
              <p className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-tint)] px-3 py-1 text-[12px] font-bold text-[var(--accent)]">
                Level A1 sampai A2
              </p>
              <h1 className="text-[30px] leading-[1.15] font-bold tracking-tight text-[var(--ink)] sm:text-[38px]">
                Belajar bicara bahasa Inggris setiap hari.
              </h1>
              <p className="max-w-[46ch] text-[15px] leading-relaxed text-[var(--ink-muted)]">
                Dengar aksen Amerika atau British, baca ejaan santai Indonesia, lalu latih ucapan
                langsung di perangkatmu.
              </p>
            </div>

            <div className="flex w-full flex-col gap-3 pt-1">
              <Link
                href="/learn"
                className="tactile-primary inline-flex min-h-13 w-full items-center justify-center rounded-2xl px-6 text-[15px] font-bold tracking-[0.02em] uppercase"
              >
                Mulai belajar
              </Link>
              <Link
                href="/practice"
                className="tactile-secondary inline-flex min-h-13 w-full items-center justify-center rounded-2xl px-6 text-[15px] font-bold tracking-[0.02em] uppercase text-[var(--accent)]"
              >
                Latihan kalimat
              </Link>
            </div>
          </motion.div>
        </div>
      </main>

      {/* Horizontal feature strip echoing reference footer */}
      <footer className="border-t border-[var(--border)] bg-[var(--surface-subtle)]/70 pb-[env(safe-area-inset-bottom,0px)]">
        <div className="mx-auto flex h-16 w-full max-w-[1140px] items-center gap-2 px-3 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => scrollStrip(-1)}
            aria-label="Geser fitur ke kiri"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--surface-high)] hover:text-[var(--ink)]"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <div
            ref={stripRef}
            className="flex flex-1 items-center gap-5 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {FEATURE_ITEMS.map((item) => (
              <div
                key={item.id}
                className="inline-flex shrink-0 items-center gap-2 text-[12px] font-bold tracking-[0.03em] whitespace-nowrap text-[var(--ink-muted)] uppercase"
              >
                {item.kind === 'flag' ? (
                  <AccentFlag accent={item.accent} className="h-3.5 w-5" />
                ) : (
                  <item.icon className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                )}
                <span>{item.label}</span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => scrollStrip(1)}
            aria-label="Geser fitur ke kanan"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--surface-high)] hover:text-[var(--ink)]"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </footer>
    </div>
  );
}
