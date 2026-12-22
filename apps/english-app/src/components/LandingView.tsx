'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ExternalLink } from 'lucide-react';
import { AccentFlag, AccentToggle } from '@/components/AccentToggle';
import { LandingPhoneStage } from '@/components/LandingPhoneStage';
import {
  DugongLogo,
  HeadphonesIcon,
  KaraokeIcon,
  OfflineIcon,
  ReadingIcon,
} from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { ThemeIcon } from '@/components/ui/ThemeIcon';
import { buildDugongKaraokeHref } from '@/lib/bridge-config';
import { EASE_OUT } from '@/lib/motion';

/* Readings are output of the app's own phonetic engine. */
const ACCENT_PAIRS = [
  { word: 'water', us: 'woder', uk: 'wote' },
  { word: 'schedule', us: 'skejul', uk: 'syejul' },
  { word: 'dance', us: 'dens', uk: 'dans' },
] as const;

const FEATURES = [
  {
    icon: ReadingIcon,
    title: 'Ejaan yang kebaca',
    text: 'Setiap kalimat ditulis ulang dengan bunyi yang akrab di lidah Indonesia.',
  },
  {
    icon: HeadphonesIcon,
    title: 'Dengar, lalu tirukan',
    text: 'Putar 1,0× atau 0,75×, lalu cocokkan ucapanmu dengan mikrofon.',
  },
  {
    icon: OfflineIcon,
    title: 'Tetap jalan offline',
    text: 'Unduh mesin bacanya sekali. Latihan membaca tetap jalan tanpa internet.',
  },
] as const;

const reveal = (index = 0) => ({
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.3 },
  transition: { duration: 0.32, ease: EASE_OUT, delay: index * 0.06 },
});

export function LandingView() {
  const { accent, setAccent, theme, toggleTheme } = useLearning();
  const [ctaActive, setCtaActive] = useState(false);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--ink)]">
      <header
        data-bubble-avoid="8"
        className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/92 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xl"
      >
        <div className="mx-auto flex h-16 w-full max-w-[1140px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex min-h-11 min-w-0 items-center gap-2 text-[var(--ink)]">
            <DugongLogo className="h-10 w-10" />
            <span className="text-[15px] font-bold tracking-tight whitespace-nowrap sm:text-[18px]">
              Dugongin <span className="text-[var(--accent)] max-[374px]:hidden">Inggris</span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <AccentToggle value={accent} onChange={setAccent} layoutId="landing-accent-pill" compact />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)]"
            >
              <ThemeIcon theme={theme} />
            </button>
          </div>
        </div>
      </header>

      <main className="flex w-full flex-1 flex-col">
        <section className="mx-auto grid w-full max-w-[1120px] grid-cols-1 items-center gap-10 px-4 pt-3 pb-14 sm:px-6 sm:pt-6 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-10 lg:px-8 lg:py-6">
          <LandingPhoneStage ctaActive={ctaActive} />

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: 0.08, ease: EASE_OUT }}
            className="mx-auto flex w-full max-w-[480px] flex-col gap-7 lg:mx-0"
          >
            <div data-bubble-avoid="4" className="space-y-3.5">
              <h1 className="text-[29px] leading-[1.14] font-bold tracking-tight sm:text-[40px]">
                Latihan ngomong Inggris,{' '}
                <span className="whitespace-nowrap">lima menit sehari.</span>
              </h1>
              <p className="max-w-[42ch] text-[16px] leading-relaxed text-[var(--ink-muted)]">
                Dengar kalimatnya, baca ejaan gaya Indonesia, lalu tirukan. Mulai dari level A1.
              </p>
            </div>

            <div
              data-bubble-avoid="12"
              className="flex w-full flex-col gap-3.5"
              onPointerEnter={() => setCtaActive(true)}
              onPointerLeave={() => setCtaActive(false)}
              onFocus={() => setCtaActive(true)}
              onBlur={() => setCtaActive(false)}
            >
              <Link
                href="/learn"
                className="tactile-primary cta-gloss relative inline-flex min-h-14 w-full items-center justify-center overflow-hidden rounded-2xl px-6 text-[15px] font-bold tracking-[0.02em] uppercase"
              >
                Mulai belajar
              </Link>
              <Link
                href="/practice"
                className="tactile-secondary inline-flex min-h-14 w-full items-center justify-center rounded-2xl px-6 text-[15px] font-bold tracking-[0.02em] text-[var(--accent)] uppercase"
              >
                Coba satu kalimat
              </Link>
            </div>
          </motion.div>
        </section>

        {/* Accent comparison: the product's own output, not a claim about it. */}
        <section
          aria-labelledby="landing-accent-heading"
          className="border-t border-[var(--border)] bg-[var(--surface-subtle)]"
        >
          <div className="mx-auto grid w-full max-w-[1060px] grid-cols-1 items-center gap-8 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:gap-14 lg:px-8 lg:py-20">
            <motion.div {...reveal()} className="space-y-3">
              <h2
                id="landing-accent-heading"
                className="text-[26px] leading-tight font-bold text-balance sm:text-[32px]"
              >
                Satu kata, dua bunyi.
              </h2>
              <p className="max-w-[42ch] text-[15px] leading-relaxed text-[var(--ink-muted)]">
                Ganti aksen kapan saja. Ejaannya ikut berubah, jadi bedanya langsung kelihatan.
              </p>
            </motion.div>

            <motion.table {...reveal(1)} className="w-full border-separate border-spacing-y-2.5 text-left">
              <thead>
                <tr className="text-[13px] text-[var(--ink-muted)]">
                  <th scope="col" className="pl-4 font-semibold">
                    Kata
                  </th>
                  <th scope="col" className="font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <AccentFlag accent="en-us" className="h-3.5 w-5" />
                      Amerika
                    </span>
                  </th>
                  <th scope="col" className="font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <AccentFlag accent="en-gb" className="h-3.5 w-5" />
                      British
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ACCENT_PAIRS.map((row) => (
                  <tr key={row.word} className="text-[16px] font-bold sm:text-[18px]">
                    <th
                      scope="row"
                      className="rounded-l-2xl bg-[var(--surface-elevated)] py-3.5 pl-4 font-bold"
                    >
                      {row.word}
                    </th>
                    <td className="bg-[var(--surface-elevated)] text-[var(--accent)]">{row.us}</td>
                    <td className="rounded-r-2xl bg-[var(--surface-elevated)] text-[var(--streak)]">
                      {row.uk}
                    </td>
                  </tr>
                ))}
              </tbody>
            </motion.table>
          </div>
        </section>

        <section aria-label="Yang bisa kamu latih" className="border-t border-[var(--border)]">
          <div className="mx-auto w-full max-w-[1060px] px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
            <ul className="grid grid-cols-1 gap-9 sm:grid-cols-3 sm:gap-8">
              {FEATURES.map((item, i) => (
                <motion.li key={item.title} {...reveal(i)} className="group flex gap-4 sm:flex-col">
                  <item.icon className="feature-icon h-13 w-13" />
                  <div className="space-y-1">
                    <h2 className="text-[18px] font-bold">{item.title}</h2>
                    <p className="max-w-[34ch] text-[14px] leading-relaxed text-[var(--ink-muted)]">
                      {item.text}
                    </p>
                  </div>
                </motion.li>
              ))}
            </ul>

            <motion.div
              {...reveal()}
              className="mt-14 flex flex-col gap-5 rounded-3xl bg-[var(--panel-bg)] p-6 text-white shadow-[0_6px_0_var(--hero-lip)] sm:flex-row sm:items-center sm:gap-6 sm:p-8"
            >
              <KaraokeIcon className="h-16 w-16" />
              <div className="flex-1 space-y-1">
                <h2 className="text-[21px] leading-snug font-bold sm:text-[24px]">
                  Lanjut nyanyi di DugonginAja
                </h2>
                <p className="max-w-[46ch] text-[14px] leading-relaxed text-white/85">
                  Buka lirik lagu favoritmu, lalu kirim kata yang susah ke latihan di sini. Gratis.
                </p>
              </div>
              <a
                href={buildDugongKaraokeHref({ query: 'english', sourceLang: accent })}
                target="_blank"
                rel="noopener noreferrer"
                className="tactile-white inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-6 text-[14px] font-bold"
              >
                Buka karaoke
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            </motion.div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] pb-[env(safe-area-inset-bottom,0px)]">
        <div className="mx-auto flex w-full max-w-[1060px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-6 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2 text-[14px] font-bold">
            <DugongLogo className="h-8 w-8" />
            Dugongin Inggris
          </span>
          <nav aria-label="Tautan bawah" className="flex gap-1 text-[14px] font-semibold text-[var(--ink-muted)]">
            {[
              ['/learn', 'Belajar'],
              ['/practice', 'Latihan'],
              ['/profile', 'Profil'],
            ].map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className="inline-flex min-h-11 items-center rounded-xl px-3 hover:text-[var(--ink)]"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
