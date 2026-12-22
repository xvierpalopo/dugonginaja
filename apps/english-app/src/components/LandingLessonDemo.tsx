'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { BoltIcon, CheckIcon, HeartIcon, MicIcon, SpeakerIcon } from '@/components/icons';
import { EASE_OUT } from '@/lib/motion';
import { readingIn } from '@/lib/reading-script';
import { t, tr, type MessageKey, uiLocale } from '@/lib/i18n';

export type DemoPhase = 'prompt' | 'act' | 'press' | 'correct' | 'leave';
export type DemoScene = 'order' | 'meaning' | 'speak';

export interface DemoState {
  scene: DemoScene;
  phase: DemoPhase;
  step: number;
}

/* Sentences, options and XP come from Unit 1 in data/courses/en.ts; the reading is engine output. */
const SCENES: Record<DemoScene, { title: MessageKey; steps: number; praise: MessageKey }> = {
  order: { title: 'lesson.order', steps: 5, praise: 'demo.praise1' },
  meaning: { title: 'lesson.meaning', steps: 1, praise: 'demo.praise2' },
  speak: { title: 'demo.speak', steps: 3, praise: 'demo.praise3' },
};
const ORDER: readonly DemoScene[] = ['order', 'meaning', 'speak'];
const TOKENS = ['Nice', 'to', 'meet', 'you', 'finally'];
const BANK = ['meet', 'finally', 'Nice', 'you', 'to'];
const OPTIONS = ['Boleh saya minta segelas air?', 'Senang akhirnya bisa ketemu kamu.'];
const LESSON_XP = 40;

const HOLD: Record<DemoPhase, number> = { prompt: 900, act: 380, press: 260, correct: 1900, leave: 260 };

export const DEMO_START: DemoState = { scene: 'order', phase: 'prompt', step: 0 };
/** Finished first exercise: the still frame for reduced motion. */
export const DEMO_STILL: DemoState = { scene: 'order', phase: 'correct', step: TOKENS.length };

function advance({ scene, phase, step }: DemoState): DemoState {
  const total = SCENES[scene].steps;
  if (phase === 'prompt') return { scene, phase: 'act', step: 1 };
  if (phase === 'act') return step < total ? { scene, phase, step: step + 1 } : { scene, phase: 'press', step };
  if (phase === 'press') return { scene, phase: 'correct', step };
  if (phase === 'correct') return { scene, phase: 'leave', step };
  return { scene: ORDER[(ORDER.indexOf(scene) + 1) % ORDER.length], phase: 'prompt', step: 0 };
}

/** Loops the three exercises while `running`; pausing keeps the current frame. */
export function useLessonDemo(running: boolean): DemoState {
  const [state, setState] = useState<DemoState>(DEMO_START);
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setState(advance), HOLD[state.phase]);
    return () => window.clearTimeout(timer);
  }, [running, state]);
  return state;
}

const POP = { type: 'spring', stiffness: 460, damping: 24, mass: 0.7 } as const;

function Tile({ children, used = false }: { children: ReactNode; used?: boolean }) {
  return (
    <span
      className={`inline-flex h-8 items-center rounded-xl px-2.5 text-[12.5px] font-bold ${
        used ? 'tactile-tile-slot' : 'tactile-tile'
      }`}
    >
      {children}
    </span>
  );
}

function OrderScene({ step }: { step: number }) {
  return (
    <>
      <p className="text-[13px] leading-snug font-semibold text-[var(--ink-muted)]">
        {tr('Senang akhirnya bisa ketemu kamu.')}
      </p>
      <div className="relative mt-3 h-[84px]">
        <span className="absolute inset-x-0 top-[37px] h-0.5 rounded-full bg-[var(--border-strong)]" />
        <span className="absolute inset-x-0 top-[81px] h-0.5 rounded-full bg-[var(--border-strong)]" />
        <div className="relative flex flex-wrap gap-x-1.5 gap-y-3">
          {TOKENS.slice(0, step).map((t) => (
            <motion.span
              key={t}
              initial={{ opacity: 0, y: 26, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={POP}
              className="inline-flex"
            >
              <Tile>{t}</Tile>
            </motion.span>
          ))}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-x-1.5 gap-y-2.5">
        {BANK.map((t) => (
          <Tile key={t} used={TOKENS.indexOf(t) < step}>
            {t}
          </Tile>
        ))}
      </div>
    </>
  );
}

function MeaningScene({ step, solved }: { step: number; solved: boolean }) {
  return (
    <>
      <div className="flex items-center gap-2.5">
        <span className="tactile-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
          <SpeakerIcon className="h-5 w-5" />
        </span>
        <p className="text-[14px] leading-snug font-bold">Could I get a glass of water?</p>
      </div>
      <div className="mt-5 flex flex-col gap-2.5">
        {OPTIONS.map((o, i) => (
          <span
            key={o}
            data-state={i === 0 && step > 0 ? (solved ? 'correct' : 'selected') : 'default'}
            className="tactile-option rounded-2xl px-3 py-2.5 text-[12.5px] leading-snug font-semibold"
          >
            {tr(o)}
          </span>
        ))}
      </div>
    </>
  );
}

function SpeakScene({ step, live }: { step: number; live: boolean }) {
  return (
    <>
      <p className="text-[16px] leading-snug font-bold">How are you doing today?</p>
      <div className="mt-2.5 rounded-2xl border-2 border-[var(--accent-border)] bg-[var(--accent-tint)] px-3 py-2">
        <p className="text-[10px] font-bold text-[var(--accent)]">{t('common.reading')}</p>
        <p className="text-[14px] leading-snug font-bold">{readingIn(uiLocale(), 'en', 'Hau ar yu duing tudei?')}</p>
      </div>
      <div className="mt-5 flex items-center justify-center gap-3">
        <span className="flex h-9 w-9 items-center justify-end gap-1 text-[var(--accent)]">
          {[0.5, 1, 0.7].map((h, i) => (
            <span
              key={i}
              className={`h-7 w-1.5 rounded-full bg-current ${live ? 'mascot-wave-bar' : ''}`}
              style={{ transform: `scaleY(${live ? h : 0.2})`, animationDelay: `${i * 0.14}s` }}
            />
          ))}
        </span>
        <span
          className={`flex h-16 w-16 items-center justify-center rounded-full ${
            step > 0 ? 'tactile-danger' : 'tactile-primary'
          }`}
        >
          <MicIcon className="h-7 w-7" />
        </span>
        <span className="flex h-9 w-9 items-center gap-1 text-[var(--accent)]">
          {[0.7, 1, 0.5].map((h, i) => (
            <span
              key={i}
              className={`h-7 w-1.5 rounded-full bg-current ${live ? 'mascot-wave-bar' : ''}`}
              style={{ transform: `scaleY(${live ? h : 0.2})`, animationDelay: `${0.42 - i * 0.14}s` }}
            />
          ))}
        </span>
      </div>
    </>
  );
}

/** The phone's screen: a real exercise loop, authored at 208 × 432 and scaled by the phone. */
export function LandingLessonDemo({ demo }: { demo: DemoState }) {
  const { scene, phase, step } = demo;
  const solved = phase === 'correct' || phase === 'leave';
  const index = ORDER.indexOf(scene);
  const filled = (index + (solved ? 1 : 0)) / ORDER.length;
  const ready = phase === 'press' || solved || (scene !== 'speak' && step === SCENES[scene].steps);
  const last = scene === 'speak';

  return (
    <div className="relative flex h-[432px] w-[208px] flex-col overflow-hidden bg-[var(--phone-screen)] text-[var(--ink)]">
      <div className="flex items-center gap-2 px-3.5 pt-8">
        <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-[var(--surface-high)]">
          <div
            className="relative h-full w-full overflow-hidden rounded-full bg-[var(--success)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ transform: `translateX(${(Math.max(0.08, filled) - 1) * 100}%)` }}
          >
            <span className="absolute inset-x-1.5 top-[2px] h-[28%] rounded-full bg-white/35" />
          </div>
          {solved ? (
            <motion.span
              key={scene}
              initial={{ x: -40, opacity: 0.9 }}
              animate={{ x: 180, opacity: 0 }}
              transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.1 }}
              className="absolute inset-y-0 left-0 w-8 -skew-x-12 bg-white/60"
            />
          ) : null}
        </div>
        <span className="inline-flex items-center gap-0.5 text-[12px] font-bold text-[var(--heart)] tabular-nums">
          <HeartIcon className="h-4 w-4" />5
        </span>
      </div>

      <motion.div
        key={scene}
        initial={{ opacity: 0, x: 16 }}
        animate={phase === 'leave' ? { opacity: 0, x: -16 } : { opacity: 1, x: 0 }}
        transition={{ duration: 0.24, ease: EASE_OUT }}
        className="flex-1 px-3.5 pt-5"
      >
        <p className="mb-2.5 text-[17px] leading-tight font-bold tracking-tight">{t(SCENES[scene].title)}</p>
        {scene === 'order' ? (
          <OrderScene step={step} />
        ) : scene === 'meaning' ? (
          <MeaningScene step={step} solved={solved} />
        ) : (
          <SpeakScene step={step} live={phase === 'act'} />
        )}
      </motion.div>

      <div className="relative px-3.5 pt-3 pb-5">
        <motion.div
          initial={false}
          animate={{ y: phase === 'correct' ? '0%' : '105%' }}
          transition={{ duration: 0.26, ease: EASE_OUT }}
          className="absolute inset-x-0 -top-14 bottom-0 bg-[var(--success-banner)] px-3.5 pt-3"
        >
          <span className="flex items-center gap-2 text-[15px] font-bold text-[var(--success)]">
            <motion.span
              initial={false}
              animate={{ scale: phase === 'correct' ? 1 : 0.4 }}
              transition={POP}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--success)] text-[var(--success-ink)]"
            >
              <CheckIcon className="h-4 w-4" />
            </motion.span>
            {t(SCENES[scene].praise)}
            {last ? (
              <span className="ml-auto inline-flex items-center gap-0.5 text-[13px] text-[var(--xp)] tabular-nums">
                <BoltIcon className="h-4 w-4" />+{LESSON_XP} XP
              </span>
            ) : null}
          </span>
        </motion.div>
        <span
          data-demo-button={phase}
          className={`relative flex h-10 items-center justify-center rounded-2xl text-[13px] font-bold tracking-[0.03em] uppercase ${
            solved ? 'tactile-success' : 'tactile-primary'
          }`}
          style={{
            opacity: ready ? 1 : 0.45,
            ...(phase === 'press'
              ? { transform: 'translateY(var(--lip-md))', boxShadow: '0 0 0 var(--accent-lip)' }
              : null),
          }}
        >
          {t(solved ? 'demo.continue' : 'lesson.check')}
        </span>
      </div>
    </div>
  );
}
