'use client';

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MASCOT_RIGS, Mascot, type MascotId } from '@dugongin/mascot';
import { Sparkles, Star } from 'lucide-react';
import { EASE_OUT } from '@/lib/motion';

interface RadialSlot {
  id: MascotId;
  xOpen: number;
  yOpen: number;
  rotateOpen: number;
  scaleOpen: number;
  delay: number;
  sizeClass: string;
  sizePx: number;
  label: string;
}

const RADIAL_SLOTS: readonly RadialSlot[] = [
  {
    id: 'nath',
    xOpen: -124,
    yOpen: -76,
    rotateOpen: -10,
    scaleOpen: 0.96,
    delay: 0.14,
    sizeClass: 'h-20 w-20 sm:h-24 sm:w-24',
    sizePx: 76,
    label: 'Nath',
  },
  {
    id: 'jejes',
    xOpen: -10,
    yOpen: -116,
    rotateOpen: -4,
    scaleOpen: 0.96,
    delay: 0.2,
    sizeClass: 'h-20 w-20 sm:h-24 sm:w-24',
    sizePx: 76,
    label: 'Jejes',
  },
  {
    id: 'vanvan',
    xOpen: 122,
    yOpen: -22,
    rotateOpen: 8,
    scaleOpen: 1.06,
    delay: 0.08,
    sizeClass: 'h-24 w-24 sm:h-28 sm:w-28',
    sizePx: 96,
    label: 'Vanvan',
  },
  {
    id: 'zazam',
    xOpen: -102,
    yOpen: 82,
    rotateOpen: 7,
    scaleOpen: 0.94,
    delay: 0.26,
    sizeClass: 'h-20 w-20 sm:h-24 sm:w-24',
    sizePx: 72,
    label: 'Zazam',
  },
];

const SPARK_TOKENS = [
  { x: 76, y: -112, rotate: 16, delay: 0.22, kind: 'star' as const },
  { x: 96, y: 82, rotate: -14, delay: 0.3, kind: 'coin' as const },
  { x: -124, y: 12, rotate: 22, delay: 0.34, kind: 'spark' as const },
  { x: 32, y: 98, rotate: 8, delay: 0.38, kind: 'coin' as const },
];

const HAPPY_SETTLE_MS = 3200;

/**
 * 2.5D/3D tilting phone stage that reveals all 4 <Mascot /> slots radially.
 * Swapping in final SVG/Rive mascot rigs requires zero layout changes.
 */
export function LandingPhoneStage({ activeMascot }: { activeMascot: MascotId }) {
  const systemReduced = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const prefersReduced = mounted && Boolean(systemReduced);
  const [stageOpen, setStageOpen] = useState(false);
  const [settled, setSettled] = useState(false);
  const [replayCount, setReplayCount] = useState(0);
  const isStageOpen = prefersReduced || stageOpen;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    if (prefersReduced) {
      setStageOpen(true);
      setSettled(false);
      return;
    }
    setStageOpen(false);
    setSettled(false);
    const timer = window.setTimeout(() => {
      setStageOpen(true);
    }, 560);
    return () => window.clearTimeout(timer);
  }, [mounted, prefersReduced, replayCount]);

  // Calm down from the happy jump loop after ~2 cycles unless reduced motion is active.
  useEffect(() => {
    if (!mounted || prefersReduced || !stageOpen) return;
    const timer = window.setTimeout(() => {
      setSettled(true);
    }, HAPPY_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [mounted, prefersReduced, stageOpen, replayCount]);

  const handleReplay = () => {
    if (prefersReduced) return;
    setReplayCount((c) => c + 1);
  };

  return (
    <div className="relative mx-auto flex w-full max-w-[420px] flex-col items-center">
      <button
        type="button"
        onClick={handleReplay}
        aria-label="Putar ulang animasi ponsel dan empat maskot Dugongin Inggris"
        className="group relative flex h-[310px] w-full max-w-[330px] items-center justify-center rounded-[2.5rem] focus-visible:outline-2 focus-visible:outline-[var(--accent)] sm:h-[380px] sm:max-w-[420px]"
        style={{ perspective: '1100px' }}
      >
        {/* Subtle ground ellipse */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-5 h-7 w-56 rounded-full bg-[var(--accent)]/12 blur-md sm:w-72"
        />

        {/* Ambient float wrapper (GPU transform only) */}
        <div
          className={`relative flex h-full w-full items-center justify-center ${
            prefersReduced ? '' : 'phone-ambient-float'
          }`}
        >
          {/* 3D Phone Frame */}
          <motion.div
            initial={false}
            animate={
              isStageOpen
                ? {
                    rotateX: 48,
                    rotateY: 14,
                    rotateZ: -28,
                    y: 44,
                    scale: 0.88,
                  }
                : {
                    rotateX: 10,
                    rotateY: -18,
                    rotateZ: -8,
                    y: 0,
                    scale: 1,
                  }
            }
            transition={
              prefersReduced
                ? { duration: 0 }
                : { type: 'spring', stiffness: 120, damping: 18, mass: 1.05 }
            }
            className="relative flex h-[230px] w-[144px] items-center justify-center rounded-[28px] border-[5px] p-2 sm:h-[268px] sm:w-[168px] sm:rounded-[34px] sm:border-[6px]"
            style={{
              backgroundColor: 'var(--phone-screen)',
              borderColor: 'var(--phone-body)',
              boxShadow:
                '-8px 10px 0 var(--phone-side), -16px 26px 36px -14px rgba(7, 27, 43, 0.34)',
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Speaker pill */}
            <span
              aria-hidden="true"
              className="absolute top-2.5 left-1/2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-[var(--border-strong)]"
            />

            {/* Inside screen peek mascot (visible clearly during closed phase) */}
            <motion.div
              initial={false}
              animate={
                isStageOpen
                  ? { opacity: 0.18, scale: 0.72 }
                  : { opacity: 1, scale: 1 }
              }
              transition={prefersReduced ? { duration: 0 } : { duration: 0.32, ease: EASE_OUT }}
              className="flex flex-col items-center gap-2"
            >
              <div
                data-mascot-peek={activeMascot}
                className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[var(--accent-tint)]"
              >
                <Mascot
                  character={activeMascot}
                  state={settled && !prefersReduced ? 'idle' : 'happy'}
                  size={68}
                />
              </div>
              <div aria-hidden="true" className="flex gap-1.5">
                <span className="h-2.5 w-6 rounded-full bg-[var(--xp)]/70" />
                <span className="h-2.5 w-10 rounded-full bg-[var(--accent)]/45" />
              </div>
            </motion.div>

            {/* Bottom 2.5D glowing screen discs echoing reference coins */}
            <motion.div
              aria-hidden="true"
              initial={false}
              animate={
                isStageOpen
                  ? { opacity: 1, y: 0 }
                  : { opacity: 0, y: 12 }
              }
              transition={prefersReduced ? { duration: 0 } : { duration: 0.28, delay: 0.18 }}
              className="pointer-events-none absolute inset-x-3 bottom-4 grid grid-cols-2 gap-2"
            >
              <span className="h-9 rounded-xl border-b-4 border-[var(--xp)]/60 bg-[var(--xp-soft)]" />
              <span className="h-9 rounded-xl border-b-4 border-[var(--accent-border)] bg-[var(--accent-tint)]" />
            </motion.div>
          </motion.div>

          {/* Radial popping mascot slots */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center scale-[0.82] sm:scale-100">
            {RADIAL_SLOTS.map((slot) => (
              <motion.div
                key={`${slot.id}-${replayCount}`}
                data-mascot-slot={slot.id}
                initial={false}
                animate={
                  isStageOpen
                    ? {
                        x: slot.xOpen,
                        y: slot.yOpen,
                        rotate: slot.rotateOpen,
                        scale: slot.scaleOpen,
                        opacity: 1,
                      }
                    : {
                        x: 0,
                        y: 12,
                        rotate: 0,
                        scale: 0.28,
                        opacity: 0,
                      }
                }
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : {
                        type: 'spring',
                        stiffness: 230,
                        damping: 17,
                        mass: 0.78,
                        delay: stageOpen ? slot.delay : 0,
                      }
                }
                className={`absolute flex flex-col items-center justify-center ${slot.sizeClass}`}
              >
                <Mascot
                  character={slot.id}
                  state={isStageOpen ? (settled && !prefersReduced ? 'idle' : 'happy') : 'idle'}
                  size={slot.sizePx}
                  ariaLabel={`${MASCOT_RIGS[slot.id].displayName}, ${MASCOT_RIGS[slot.id].role}`}
                />
                <span className="mt-0.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)]/95 px-2 py-0.5 text-[10px] font-bold text-[var(--ink)] shadow-xs">
                  {slot.label}
                </span>
              </motion.div>
            ))}

            {/* Small geometric coin & star accents */}
            {SPARK_TOKENS.map((spark, idx) => (
              <motion.span
                key={`spark-${idx}-${replayCount}`}
                aria-hidden="true"
                initial={false}
                animate={
                  isStageOpen
                    ? { x: spark.x, y: spark.y, rotate: spark.rotate, scale: 1, opacity: 1 }
                    : { x: 0, y: 0, rotate: 0, scale: 0, opacity: 0 }
                }
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : {
                        type: 'spring',
                        stiffness: 260,
                        damping: 20,
                        delay: stageOpen ? spark.delay : 0,
                      }
                }
                className={`absolute flex items-center justify-center ${
                  spark.kind === 'coin'
                    ? 'h-6 w-6 rounded-full border-2 border-[var(--xp)] bg-[var(--xp-soft)] shadow-xs'
                    : 'text-[var(--xp)]'
                }`}
              >
                {spark.kind === 'star' ? (
                  <Star className="h-5 w-5 fill-current" />
                ) : spark.kind === 'spark' ? (
                  <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                ) : (
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--xp)]" />
                )}
              </motion.span>
            ))}
          </div>
        </div>
      </button>

      {prefersReduced ? null : (
        <p className="text-[12px] font-medium text-[var(--ink-muted)]">
          Ketuk panggung untuk putar ulang animasi
        </p>
      )}
    </div>
  );
}
