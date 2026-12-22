'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MASCOT_RIGS, Mascot, type MascotId } from '@dugongin/mascot';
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

/** The five mascots take turns singing and answer a tap. Phones show the middle three. */
export function SingerLineup() {
  const { selectedLang } = usePreferences();
  const [turn, setTurn] = useState(0);
  const [taps, setTaps] = useState<Partial<Record<MascotId, number>>>({});
  const [said, setSaid] = useState<{ id: MascotId; text: string } | null>(null);

  useEffect(() => {
    if (turn >= TURNS) return;
    const timer = window.setTimeout(() => setTurn((t) => t + 1), TURN_MS);
    return () => window.clearTimeout(timer);
  }, [turn]);

  useEffect(() => {
    if (!said) return;
    const timer = window.setTimeout(() => setSaid(null), BUBBLE_MS);
    return () => window.clearTimeout(timer);
  }, [said]);

  const language =
    selectedLang === 'auto' ? 'asing' : LANGUAGE_BY_CODE[selectedLang].label.replace(' (UK)', '');
  const tap = (id: MascotId) => {
    const count = taps[id] ?? 0;
    const line = LINES[id][count % 3];
    setTaps({ ...taps, [id]: count + 1 });
    setSaid({ id, text: typeof line === 'string' ? line : line(language) });
  };

  // The dugong opens, the others follow outwards.
  const singer = turn < TURNS ? LINEUP[(turn + 2) % LINEUP.length] : null;

  return (
    <div className="mt-14 mb-6 flex items-end justify-center sm:gap-1">
      {LINEUP.map((id, i) => (
        <span key={id} className={`relative ${i === 0 || i === LINEUP.length - 1 ? 'hidden sm:block' : ''}`}>
          <button
            type="button"
            data-singer={id}
            onClick={() => tap(id)}
            aria-label={`Sapa ${MASCOT_RIGS[id].displayName}`}
            className="block cursor-pointer rounded-3xl"
          >
            <Mascot
              character={id}
              state={id === singer ? 'speaking' : 'idle'}
              size={id === 'dugong' ? 120 : 104}
              sizeLg={id === 'dugong' ? 148 : 128}
              activity
              quirks={false}
              poke={taps[id] ?? 0}
            />
          </button>
          <AnimatePresence>
            {said?.id === id ? (
              <motion.span
                key={said.text}
                role="status"
                data-testid="singer-bubble"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1, transition: { duration: 0.18, ease: EASE_OUT } }}
                exit={{ opacity: 0, transition: { duration: 0.12 } }}
                className="pointer-events-none absolute bottom-full left-1/2 z-20 -ml-[84px] flex w-[168px] origin-bottom justify-center"
              >
                <span className="relative rounded-xl border-2 border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm leading-snug font-bold text-balance text-[var(--ink)]">
                  {said.text}
                  <span className="absolute -bottom-[8px] left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[var(--line)] bg-[var(--bg)]" />
                </span>
              </motion.span>
            ) : null}
          </AnimatePresence>
        </span>
      ))}
    </div>
  );
}
