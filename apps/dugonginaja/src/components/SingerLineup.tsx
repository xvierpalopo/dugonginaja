'use client';

import { useEffect, useState } from 'react';
import { Mascot, type MascotId } from '@dugongin/mascot';

const LINEUP: readonly MascotId[] = ['jejes', 'nath', 'dugong', 'vanvan', 'zazam'];
const TURN_MS = 2600;
/** Two rounds of solos, then everyone just sways: the page should not keep moving on its own. */
const TURNS = LINEUP.length * 2;

/** The five mascots take turns singing. Phones show the middle three. */
export function SingerLineup() {
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    if (turn >= TURNS) return;
    const timer = window.setTimeout(() => setTurn((t) => t + 1), TURN_MS);
    return () => window.clearTimeout(timer);
  }, [turn]);

  // The dugong opens, the others follow outwards.
  const singer = turn < TURNS ? LINEUP[(turn + 2) % LINEUP.length] : null;

  return (
    <div aria-hidden="true" className="mb-6 flex items-end justify-center sm:gap-1">
      {LINEUP.map((id, i) => (
        <span key={id} className={i === 0 || i === LINEUP.length - 1 ? 'hidden sm:block' : ''}>
          <Mascot character={id} state={id === singer ? 'speaking' : 'idle'} size={id === 'dugong' ? 120 : 104} sizeLg={id === 'dugong' ? 148 : 128} />
        </span>
      ))}
    </div>
  );
}
