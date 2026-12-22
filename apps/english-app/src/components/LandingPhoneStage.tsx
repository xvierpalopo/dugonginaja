'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import type { MascotExpression, MascotId } from '@dugongin/mascot';
import { CompanionMascot } from '@/components/CompanionMascot';
import {
  DEMO_STILL,
  LandingLessonDemo,
  useLessonDemo,
  type DemoScene,
  type DemoState,
} from '@/components/LandingLessonDemo';
import { suggestMascotBubble } from '@/components/MascotSpeechBubble';
import { useLearning } from '@/components/providers/LearningProvider';
import { nextMascotLine } from '@/lib/mascot-lines';

interface Spot {
  id: MascotId;
  size: number;
  /** Centre of the mascot, in percent of the stage: mobile, then ≥ 640 px. */
  className: string;
  /** Resting gaze (0–100): towards the phone screen. */
  look: readonly [number, number];
  enter: { delay: number; stiffness: number; damping: number; x: number };
}

/* Entrances follow character: nath bounces in, jejes lands dead on, zazam takes their time. */
const SPOTS: readonly Spot[] = [
  { id: 'nath', size: 150, className: 'left-[12%] top-[17%] sm:left-[14%] sm:top-[21%]', look: [84, 64], enter: { delay: 0.3, stiffness: 260, damping: 14, x: 60 } },
  { id: 'zazam', size: 140, className: 'left-[88%] top-[14%] sm:left-[87%] sm:top-[17%]', look: [14, 66], enter: { delay: 0.7, stiffness: 120, damping: 20, x: -60 } },
  { id: 'vanvan', size: 152, className: 'left-[88%] top-[46%] sm:left-[87%] sm:top-[48%]', look: [12, 50], enter: { delay: 0.38, stiffness: 240, damping: 16, x: -60 } },
  { id: 'jejes', size: 146, className: 'left-[85%] top-[80%] sm:left-[84%] sm:top-[81%]', look: [16, 30], enter: { delay: 0.52, stiffness: 210, damping: 28, x: -60 } },
  { id: 'dugong', size: 188, className: 'left-[16%] top-[70%] sm:left-[15%] sm:top-[75%]', look: [84, 32], enter: { delay: 0.16, stiffness: 130, damping: 15, x: 70 } },
];

const CHEERS: Record<DemoScene, readonly MascotId[]> = {
  order: ['dugong', 'jejes'],
  meaning: ['vanvan', 'zazam'],
  speak: ['nath', 'dugong'],
};

function stateFor(id: MascotId, { scene, phase }: DemoState): MascotExpression {
  if (phase === 'correct') return CHEERS[scene].includes(id) ? 'happy' : 'idle';
  if (phase === 'act' && id === 'zazam') return 'thinking';
  if (phase === 'act' && id === 'nath' && scene === 'speak') return 'listening';
  return 'idle';
}

const TALK_ORDER: readonly MascotId[] = ['dugong', 'nath', 'vanvan', 'jejes', 'zazam'];
const TALK_ROUNDS = 2;
const FIRST_LINE_MS = 2600;
const NEXT_LINE_MS = 8200;

/** Phone with a live lesson and the five mascots around it. The box has a fixed height (no CLS). */
export function LandingPhoneStage({ ctaActive }: { ctaActive: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const { course } = useLearning();
  const systemReduced = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [wide, setWide] = useState(false);
  const reduced = mounted && Boolean(systemReduced);
  const inView = useInView(stageRef, { amount: 0.25 });

  useEffect(() => {
    setMounted(true);
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const sync = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  const live = useLessonDemo(mounted && !reduced && inView && visible);
  const demo = reduced ? DEMO_STILL : live;

  // Pointer tilt (mouse only) and scroll tilt (≥ 1024 px) on top of the resting CSS tilt.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const spring = { stiffness: 150, damping: 20, mass: 0.6 };
  const rotateY = useSpring(useTransform(px, [-0.5, 0.5], [-5, 5]), spring);
  const pointerX = useSpring(useTransform(py, [-0.5, 0.5], [5, -5]), spring);
  const { scrollYProgress } = useScroll({ target: stageRef, offset: ['start start', 'end start'] });
  const rotateX = useTransform(() => pointerX.get() + (wide ? scrollYProgress.get() * 9 : 0));

  const handlePointer = (e: PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  };
  const resetPointer = () => {
    px.set(0);
    py.set(0);
  };

  // Mascots take turns introducing themselves, then leave the page alone after two rounds.
  const turn = useRef(0);
  useEffect(() => {
    if (!mounted || !inView || !visible) return;
    let timer = 0;
    const speak = () => {
      // On a phone vanvan's bubble would sit on the demo, so they only answer taps there.
      const order = window.innerWidth < 640 ? TALK_ORDER.filter((id) => id !== 'vanvan') : TALK_ORDER;
      if (turn.current >= order.length * TALK_ROUNDS) return;
      const id = order[turn.current % order.length];
      const trigger = turn.current < order.length ? 'greeting' : 'tap';
      const el = stageRef.current?.querySelector<HTMLElement>(`[data-mascot-slot="${id}"]`);
      if (el && suggestMascotBubble(el, id, () => nextMascotLine(id, trigger, course.id), 0)) turn.current += 1;
      timer = window.setTimeout(speak, NEXT_LINE_MS);
    };
    timer = window.setTimeout(speak, FIRST_LINE_MS);
    return () => window.clearTimeout(timer);
  }, [mounted, inView, visible, course.id]);

  return (
    <div
      ref={stageRef}
      data-testid="landing-stage"
      onPointerMove={handlePointer}
      onPointerLeave={resetPointer}
      className="relative mx-auto h-[420px] w-full max-w-[520px] sm:h-[540px]"
    >
      <p className="sr-only">
        Contoh latihan di ponsel: menyusun kalimat, memilih arti, dan menirukan ucapan, ditemani lima
        maskot DugonginBahasa.
      </p>

      <div
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center [perspective:1100px]"
      >
        <span className="absolute bottom-3 h-5 w-52 rounded-[50%] bg-[var(--surface-high)] sm:bottom-2 sm:h-7 sm:w-72" />
        <div className="[transform:rotateX(3deg)_rotateY(-7deg)] [transform-style:preserve-3d] sm:[transform:rotateX(5deg)_rotateY(-13deg)_rotateZ(1.5deg)]">
          <motion.div
            data-bubble-avoid="2"
            style={{ rotateX, rotateY }}
            className="landing-phone relative h-[336px] w-[168px] rounded-[30px] bg-[var(--phone-body)] p-1.5 sm:h-[448px] sm:w-[224px] sm:rounded-[38px] sm:p-2"
          >
            <div className="relative h-[324px] w-[156px] overflow-hidden rounded-[24px] bg-[var(--phone-screen)] sm:h-[432px] sm:w-[208px] sm:rounded-[30px]">
              <div className="[zoom:0.75] sm:[zoom:1]">
                <LandingLessonDemo demo={demo} />
              </div>
              <span className="absolute top-2 left-1/2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-[var(--phone-body)] sm:top-2.5 sm:h-2 sm:w-14" />
            </div>
          </motion.div>
        </div>
      </div>

      {SPOTS.map(({ id, size, className, look, enter }) => (
        <div
          key={id}
          className={`absolute -translate-x-1/2 -translate-y-1/2 scale-[0.66] sm:scale-100 ${className}`}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.4, x: enter.x }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            transition={{
              type: 'spring',
              stiffness: enter.stiffness,
              damping: enter.damping,
              delay: enter.delay,
              opacity: { duration: 0.18, delay: enter.delay },
            }}
          >
            <CompanionMascot
              character={id}
              size={size}
              state={stateFor(id, demo)}
              lookX={ctaActive ? (wide ? 100 : 50) : look[0]}
              lookY={ctaActive ? (wide ? 56 : 100) : look[1]}
            />
          </motion.div>
        </div>
      ))}
    </div>
  );
}
