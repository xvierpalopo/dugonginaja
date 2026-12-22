import type { CSSProperties } from 'react';
import type { MascotId } from '@dugongin/mascot';

const COLORS: Readonly<Record<MascotId, readonly string[]>> = {
  nath: ['#FDCB00', '#38BDF8', '#F43F5E', '#FFFFFF'],
  jejes: ['#FB923C', '#FDCB00', '#F43F5E', '#94A3B8'],
  vanvan: ['#22C5B8', '#FDCB00', '#F43F5E', '#A78BFA'],
  zazam: ['#A78BFA', '#FDCB00', '#38BDF8', '#CBD5E1'],
  // The yellow of the campus march.
  dugong: ['#FDCB00', '#FFE27A', '#5B8FB9', '#F59E0B'],
};
const PIECES = 22;
/** Spread without clumps; the same on every device. */
const spread = (i: number, k: number) => ((i + 1) * k) % 1;

/** One light burst. `run` restarts it. */
export function Confetti({ run, character }: { run: number; character: MascotId }) {
  const colors = COLORS[character];
  return (
    <span key={run} aria-hidden="true" className="confetti">
      {Array.from({ length: PIECES }, (_, i) => {
        const side = spread(i, 0.618) * 2 - 1;
        return (
          <i
            key={i}
            style={
              {
                backgroundColor: colors[i % colors.length],
                '--x': `${Math.round(side * 172)}px`,
                '--up': `${-Math.round(70 + spread(i, 0.414) * 120)}px`,
                '--down': `${Math.round(90 + spread(i, 0.732) * 110)}px`,
                '--turn': `${Math.round(240 + spread(i, 0.271) * 480) * (side < 0 ? -1 : 1)}deg`,
                animationDelay: `${Math.round(spread(i, 0.173) * 160)}ms`,
              } as CSSProperties
            }
          />
        );
      })}
    </span>
  );
}
