'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { FlowImage } from '@/components/FlowImage';
import { FreezeIcon } from '@/components/icons';
import { useLearning } from '@/components/providers/LearningProvider';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useOverlay } from '@/hooks/useOverlay';
import { usePromiseClaim } from '@/hooks/usePromiseClaim';
import { COMMITMENT_DAYS, LOYAL_TITLE, prizeOf, prizeText, type Commitment, type CommitmentDays, type CommitmentMode } from '@/lib/commitment';
import { POPOVER_ENTER, POPOVER_EXIT } from '@/lib/motion';
import { openStreakSheet, streakSheet } from '@/lib/streak-sheet';

const fmt = new Intl.NumberFormat('id-ID');
const MODES: readonly CommitmentMode[] = ['apresiasi', 'taruhan'];

function Prize({ mode, days }: { mode: CommitmentMode; days: CommitmentDays }) {
  const { xp, freezes, stake } = prizeOf(mode, days);
  const extra = days === 50 ? `Gelar ${LOYAL_TITLE}` : mode === 'apresiasi' ? 'Lencana' : null;
  return (
    <span className="mt-1.5 flex flex-col gap-0.5 text-[14px] leading-snug text-[var(--ink)] tabular-nums">
      <span className="font-bold text-[var(--xp)]">{stake ? `Balik ${fmt.format(xp)} XP` : `+${fmt.format(xp)} XP`}</span>
      {stake ? <span>Kunci {stake} XP</span> : null}
      <span>{freezes} Beku Streak</span>
      {extra ? <span>{extra}</span> : null}
    </span>
  );
}

/** Choose how long, and with or without XP at stake. */
function Offer({ first, onStart, onLater }: { first: CommitmentDays; onStart: (days: CommitmentDays, mode: CommitmentMode) => void; onLater: () => void }) {
  const { progress } = useLearning();
  const [days, setDays] = useState<CommitmentDays>(first);
  const [wish, setMode] = useState<CommitmentMode>('apresiasi');
  const { stake } = prizeOf('taruhan', days);
  const short = Math.max(0, stake - progress.xp);
  const mode = short > 0 ? 'apresiasi' : wish;
  return (
    <>
      <div role="radiogroup" aria-label="Lama komitmen" className="grid grid-cols-4 gap-2">
        {COMMITMENT_DAYS.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={n === days}
            data-days={n}
            data-state={n === days ? 'selected' : 'default'}
            onClick={() => setDays(n)}
            className="tactile-option flex min-h-15 flex-col items-center justify-center rounded-xl leading-none"
          >
            <span className="text-[21px] font-extrabold tabular-nums">{n}</span>
            <span className="mt-1 text-[13px] text-[var(--ink-muted)]">hari</span>
          </button>
        ))}
      </div>
      <p className="mt-2 min-h-5 text-[14px] font-bold text-[var(--accent)]">{days === 7 ? 'Paling sering dipilih' : ' '}</p>

      <div role="radiogroup" aria-label="Cara komitmen" className="mt-2 grid grid-cols-2 gap-2.5">
        {MODES.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={id === mode}
            data-mode={id}
            data-state={id === mode ? 'selected' : 'default'}
            disabled={id === 'taruhan' && short > 0}
            onClick={() => setMode(id)}
            className="tactile-option flex min-w-0 flex-col items-start rounded-2xl px-3.5 py-3 text-left disabled:opacity-60"
          >
            <span className="text-[17px] leading-tight font-bold">{id === 'apresiasi' ? 'Apresiasi' : 'Taruhan XP'}</span>
            <Prize mode={id} days={days} />
          </button>
        ))}
      </div>
      <p role="status" className="mt-3 min-h-10 text-[14px] leading-snug text-[var(--ink-muted)] tabular-nums">
        {mode === 'taruhan'
          ? `${stake} XP dikunci sekarang. Kalau streak putus, XP itu hangus.`
          : short > 0
            ? `Kalau putus, tidak ada yang hilang. Taruhan butuh ${stake} XP, kurang ${short} lagi.`
            : 'Kalau putus, tidak ada yang hilang.'}
      </p>
      <div className="mt-3 flex gap-3">
        <button type="button" onClick={onLater} className="tactile-secondary h-12.5 flex-1 rounded-2xl text-[15px] font-bold tracking-[0.04em] text-[var(--ink-muted)]! uppercase">
          Nanti dulu
        </button>
        <button type="button" data-testid="promise-start" onClick={() => onStart(days, mode)} className="tactile-primary h-12.5 flex-1 rounded-2xl text-[15px] font-bold tracking-[0.04em] uppercase">
          Mulai {days} hari
        </button>
      </div>
    </>
  );
}

function Running({ current }: { current: Commitment }) {
  const { progress } = useLearning();
  const { stake } = prizeOf(current.mode, current.days);
  return (
    <div className="rounded-2xl border-2 border-[var(--line)] px-4 py-3.5">
      <p className="text-[17px] font-bold tabular-nums">
        Hari {current.kept} dari {current.days}
      </p>
      <div className="mt-2">
        <ProgressBar value={current.kept} max={current.days} label="Komitmen streak" heightClass="h-4" trackClass="bg-[var(--line)]" fillClass="bg-[var(--quest)]" minVisibleRatio={0.04} />
      </div>
      <p className="mt-2.5 text-[15px] leading-snug text-[var(--ink-muted)] tabular-nums">
        Hadiahnya {prizeText(current.mode, current.days)}.{stake ? ` ${stake} XP-mu sedang dikunci.` : ''}
      </p>
      <p className="mt-2.5 flex items-center gap-2 border-t-2 border-[var(--line)] pt-2.5 text-[14px] leading-snug tabular-nums">
        <FreezeIcon className="h-7 w-7 shrink-0" />
        {progress.streakFreezes > 0 ? `${progress.streakFreezes} Beku Streak. Terpakai sendiri kalau kamu bolos sehari.` : 'Belum punya Beku Streak. Ada di Toko.'}
      </p>
    </div>
  );
}

function Sheet({ days, next, onClose }: { days: CommitmentDays; next: boolean; onClose: () => void }) {
  const { progress, startPromise, dismissPromise } = useLearning();
  const claim = usePromiseClaim();
  const panel = useRef<HTMLDivElement>(null);
  const { current } = progress.commitment;
  const { streakDays } = progress;
  const later = () => {
    dismissPromise();
    onClose();
  };
  useOverlay(true, later, panel);

  const title = next
    ? `Lanjut ke ${days} hari?`
    : current?.status === 'broken'
      ? 'Putus itu biasa. Mulai lagi, yuk.'
      : current
        ? `Streak ${streakDays} hari`
        : 'Mau konsisten berapa hari?';
  const note =
    current?.status === 'broken'
      ? `Kamu sempat bertahan ${current.kept} hari.${current.mode === 'taruhan' ? ` ${prizeOf('taruhan', current.days).stake} XP taruhannya hangus.` : ''}`
      : current
        ? null
        : 'Selesaikan 1 pelajaran setiap hari.';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <motion.div aria-hidden="true" onClick={later} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} className="absolute inset-0 bg-black/55" />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="streak-sheet-title"
        tabIndex={-1}
        data-testid="streak-sheet"
        data-status={current?.status ?? 'none'}
        initial={{ opacity: 0, y: 36 }}
        animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
        exit={{ opacity: 0, y: 28, transition: POPOVER_EXIT }}
        className="relative max-h-[92dvh] w-full max-w-[480px] overflow-y-auto overscroll-contain rounded-t-3xl border-2 border-[var(--line)] bg-[var(--bg)] px-4 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] outline-none sm:rounded-3xl sm:px-5"
      >
        <div className="mb-4 flex items-start gap-3">
          <FlowImage name={current?.status === 'won' ? 'piala' : 'api'} height={52} />
          <div className="min-w-0 flex-1 self-center">
            <h2 id="streak-sheet-title" className="text-[21px] leading-tight font-bold text-balance">{title}</h2>
            {note ? <p className="mt-1 text-[15px] leading-snug text-[var(--ink-muted)] tabular-nums">{note}</p> : null}
          </div>
          <button type="button" onClick={later} aria-label="Tutup" className="-mt-1 -mr-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)]">
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>
        {current?.status === 'won' ? (
          <button type="button" data-sound="none" data-testid="promise-claim" onClick={() => { onClose(); claim(() => {}); }} className="tactile-primary h-12.5 w-full rounded-2xl text-[15px] font-bold tracking-[0.04em] uppercase">
            Ambil hadiah
          </button>
        ) : current?.status === 'active' ? (
          <Running current={current} />
        ) : (
          <Offer
            key={days}
            first={current?.days ?? days}
            onLater={later}
            onStart={(n, mode) => {
              startPromise(n, mode);
              onClose();
            }}
          />
        )}
      </motion.div>
    </div>
  );
}

/** Streak, Beku Streak and the promise in one place. Mounted once; anything may open it. */
export function StreakSheet() {
  const open = useSyncExternalStore(streakSheet.subscribe, streakSheet.get, () => null);
  const { hydrated, progress } = useLearning();
  const pathname = usePathname();
  const broken = hydrated && progress.commitment.current?.status === 'broken';
  // A broken promise is worth a kind word, once, when the learner is back on the path.
  useEffect(() => {
    if (broken && pathname === '/learn') openStreakSheet();
  }, [broken, pathname]);
  return <AnimatePresence>{open ? <Sheet key="streak" days={open.days} next={Boolean(open.next)} onClose={() => streakSheet.set(null)} /> : null}</AnimatePresence>;
}
