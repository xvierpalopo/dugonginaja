'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MASCOT_RIGS, Mascot, useLipSync, type MascotId } from '@dugongin/mascot';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { LANGUAGE_BY_CODE } from '@/lib/languages';
import { EASE_OUT } from '@/lib/motion';

const LINEUP: readonly MascotId[] = ['jejes', 'nath', 'dugong', 'vanvan', 'zazam'];
const TURN_MS = 2600;
/** Two rounds of solos, then everyone goes back to their own thing. */
const TURNS = LINEUP.length * 2;
const BUBBLE_MS = 2800;

/** What each singer answers to a tap. The first line names the language picked for the lyrics. */
const LINES: Record<MascotId, readonly [(language: string) => string, string, string]> = {
  nath: [(l) => `Lagu ${l}? Aku ambil nada tinggi!`, 'Reff-nya bareng, ya.', 'Fals dikit, gas terus.'],
  jejes: [(l) => `Lagu ${l}. Fokus ke ketukannya.`, 'Tarik napas. Mulai.', 'Satu lagu sampai habis.'],
  dugong: [(l) => `Lagu ${l}? Aku bagian blub-nya.`, 'Geli! Nyanyi, yuk.', 'Aku tahan napas lima menit.'],
  vanvan: [(l) => `Aku cuma hafal reff lagu ${l}.`, 'Santai, aku suara dua.', 'Mikrofonku mana, ya?'],
  zazam: [(l) => `Dengar dulu lagu ${l}, baru ikut.`, 'Baca liriknya pelan-pelan.', 'Bait dua lebih dalam.'],
};

function Singer({
  id,
  singing,
  language,
  front,
  onTap,
}: {
  id: MascotId;
  singing: boolean;
  language: string;
  /** Tapped last: the only one with a speech bubble. */
  front: boolean;
  onTap: () => void;
}) {
  const lips = useLipSync();
  const [taps, setTaps] = useState(0);
  const [said, setSaid] = useState<string | null>(null);

  useEffect(() => {
    if (!said) return;
    const timer = window.setTimeout(() => setSaid(null), BUBBLE_MS);
    return () => window.clearTimeout(timer);
  }, [said, taps]);

  useEffect(() => {
    if (front) return;
    setSaid(null);
    lips.stop();
  }, [front, lips]);

  const tap = () => {
    onTap();
    const line = LINES[id][taps % 3];
    const text = typeof line === 'string' ? line : line(language);
    setTaps(taps + 1);
    setSaid(text);
    lips.play(text, { delay: 160 });
  };

  return (
    <>
      <button
        type="button"
        data-singer={id}
        onClick={tap}
        aria-label={`Sapa ${MASCOT_RIGS[id].displayName}`}
        className="block cursor-pointer rounded-3xl"
      >
        <Mascot
          character={id}
          state={singing ? 'speaking' : 'idle'}
          size={id === 'dugong' ? 120 : 104}
          sizeLg={id === 'dugong' ? 148 : 128}
          activity
          quirks={false}
          poke={taps}
          lipSync={lips}
        />
      </button>
      <AnimatePresence>
        {said ? (
          <motion.span
            key={taps}
            role="status"
            data-testid="singer-bubble"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1, transition: { duration: 0.18, ease: EASE_OUT } }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            className="pointer-events-none absolute bottom-full left-1/2 z-20 -ml-[84px] flex w-[168px] origin-bottom justify-center"
          >
            <span className="relative rounded-xl border-2 border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm leading-snug font-bold text-balance text-[var(--ink)]">
              {said}
              <span className="absolute -bottom-[8px] left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[var(--line)] bg-[var(--bg)]" />
            </span>
          </motion.span>
        ) : null}
      </AnimatePresence>
    </>
  );
}

/** The five mascots take turns singing and answer a tap. Phones show the middle three. */
export function SingerLineup() {
  const { selectedLang } = usePreferences();
  const [turn, setTurn] = useState(0);
  const [front, setFront] = useState<MascotId | null>(null);

  useEffect(() => {
    if (turn >= TURNS) return;
    const timer = window.setTimeout(() => setTurn((t) => t + 1), TURN_MS);
    return () => window.clearTimeout(timer);
  }, [turn]);

  const language =
    selectedLang === 'auto' ? 'asing' : LANGUAGE_BY_CODE[selectedLang].label.replace(' (UK)', '');
  // The dugong opens, the others follow outwards.
  const singer = turn < TURNS ? LINEUP[(turn + 2) % LINEUP.length] : null;

  return (
    <div className="mt-14 mb-6 flex items-end justify-center sm:gap-1">
      {LINEUP.map((id, i) => (
        <span key={id} className={`relative ${i === 0 || i === LINEUP.length - 1 ? 'hidden sm:block' : ''}`}>
          <Singer id={id} singing={id === singer} language={language} front={front === id} onTap={() => setFront(id)} />
        </span>
      ))}
    </div>
  );
}
