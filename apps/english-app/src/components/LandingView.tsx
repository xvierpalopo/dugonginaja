'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ExternalLink } from 'lucide-react';
import { LandingLanguages } from '@/components/LandingLanguages';
import { UiLocaleSwitcher } from '@/components/UiLocaleSwitcher';
import { LandingPhoneStage } from '@/components/LandingPhoneStage';
import { SongLessonCards } from '@/components/SongLessonCards';
import {
  DugongLogo,
  HeadphonesIcon,
  KaraokeIcon,
  OfflineIcon,
  ReadingIcon,
} from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { ThemeIcon } from '@/components/ui/ThemeIcon';
import { getDugongKaraokeBaseUrl, karaokeHrefFor } from '@/lib/bridge-config';
import { EASE_OUT } from '@/lib/motion';
import { t } from '@/lib/i18n';

const FEATURES = [
  {
    icon: ReadingIcon,
    title: 'landing.f1Title',
    text: 'landing.f1Text',
  },
  {
    icon: HeadphonesIcon,
    title: 'landing.f2Title',
    text: 'landing.f2Text',
  },
  {
    icon: OfflineIcon,
    title: 'landing.f3Title',
    text: 'landing.f3Text',
  },
] as const;

const reveal = (index = 0) => ({
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.3 },
  transition: { duration: 0.32, ease: EASE_OUT, delay: index * 0.06 },
});

export function LandingView() {
  const { course, accent, theme, toggleTheme } = useLearning();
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
              DugonginBahasa
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <UiLocaleSwitcher />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t(theme === 'dark' ? 'landing.toLight' : 'landing.toDark')}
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
                <span className="whitespace-nowrap">{t('landing.title1')}</span>{' '}
                <span className="whitespace-nowrap">{t('landing.title2')}</span>
              </h1>
              <p className="max-w-[42ch] text-[16px] leading-relaxed text-[var(--ink-muted)]">
                {t('landing.intro')}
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
                {t('landing.start')}
              </Link>
              <Link
                href="/lagu"
                className="tactile-secondary inline-flex min-h-14 w-full items-center justify-center rounded-2xl px-6 text-[15px] font-bold tracking-[0.02em] text-[var(--accent)] uppercase"
              >
                {t('songs.title')}
              </Link>
            </div>
          </motion.div>
        </section>

        <section aria-labelledby="landing-songs" className="border-t border-[var(--border)]">
          <motion.div {...reveal()} className="mx-auto w-full max-w-[1060px] px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
            <h2 id="landing-songs" className="text-[26px] leading-tight font-bold tracking-tight sm:text-[32px]">{t('songs.title')}</h2>
            <p className="mt-2 mb-7 text-[16px] text-[var(--ink-muted)]">{t('songs.note')}</p>
            <SongLessonCards />
          </motion.div>
        </section>

        <LandingLanguages />

        <section aria-label={t('landing.features')} className="border-t border-[var(--border)]">
          <div className="mx-auto w-full max-w-[1060px] px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
            <ul className="grid grid-cols-1 gap-9 sm:grid-cols-3 sm:gap-8">
              {FEATURES.map((item, i) => (
                <motion.li key={item.title} {...reveal(i)} className="group flex gap-4 sm:flex-col">
                  <item.icon className="feature-icon h-13 w-13" />
                  <div className="space-y-1">
                    <h2 className="text-[18px] font-bold">{t(item.title)}</h2>
                    <p className="max-w-[34ch] text-[14px] leading-relaxed text-[var(--ink-muted)]">
                      {t(item.text)}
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
                  {t('landing.karaokeTitle')}
                </h2>
                <p className="max-w-[46ch] text-[14px] leading-relaxed text-white/85">
                  {t('landing.karaokeText')}
                </p>
              </div>
              <a
                href={karaokeHrefFor(course, accent) ?? getDugongKaraokeBaseUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="tactile-white inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-6 text-[14px] font-bold"
              >
                {t('landing.karaokeOpen')}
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
            DugonginBahasa
          </span>
          <nav aria-label={t('landing.footerNav')} className="flex gap-1 text-[14px] font-semibold text-[var(--ink-muted)]">
            {[
              ['/learn', t('nav.learn')],
              ['/practice', t('nav.practice')],
              ['/settings', t('nav.settings')],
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
