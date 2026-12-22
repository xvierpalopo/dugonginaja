'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MASCOT_IDS, MASCOT_RIGS, Mascot, type MascotId } from '@dugongin/mascot';
import { X } from 'lucide-react';
import { VoicePreview } from '@/components/VoicePreview';
import { MASCOT_INTRO } from '@/lib/mascot-lines';
import { POPOVER_ENTER, POPOVER_EXIT } from '@/lib/motion';
import { stopSpeech, voiceLips } from '@/lib/speech';
import { victoryMusic } from '@/lib/victory-music';
import { t, tr } from '@/lib/i18n';

interface MascotPickerModalProps {
  open: boolean;
  value: MascotId;
  onSelect: (id: MascotId) => void;
  onClose: () => void;
}

export function MascotPickerModal({
  open,
  value,
  onSelect,
  onClose,
}: MascotPickerModalProps) {
  const [draft, setDraft] = useState<MascotId>(value);

  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  // Another character, or no dialog: the voice that was speaking stops.
  useEffect(() => stopSpeech, [open, draft]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activeRig = MASCOT_RIGS[draft];

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mascot-picker-title"
        >
          <motion.button
            type="button"
            aria-label={t('picker.close')}
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="absolute inset-0 bg-black/55 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: POPOVER_ENTER }}
            exit={{ opacity: 0, scale: 0.96, y: 6, transition: POPOVER_EXIT }}
            className="editor-card relative z-10 flex w-full max-w-md flex-col gap-5 rounded-3xl p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 id="mascot-picker-title" className="text-[20px] font-bold text-[var(--ink)]">
                  {t('picker.title')}
                </h2>
                <p className="text-[13px] text-[var(--ink-muted)]">
                  {t('picker.note')}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('common.close')}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Active preview slot */}
            <div className="flex flex-col items-center gap-1 rounded-2xl bg-[var(--surface-subtle)] px-4 pt-4 pb-5 text-center">
              <div
                data-mascot-slot={draft}
                className="flex h-32 w-32 items-center justify-center"
              >
                <Mascot character={draft} state="happy" size={148} lipSync={voiceLips} />
              </div>
              <p className="text-[16px] font-bold text-[var(--ink)]">{activeRig.displayName}</p>
              <p className="text-[13px] text-[var(--ink-muted)]">{tr(activeRig.role)}</p>
              <VoicePreview character={draft} className="mt-2" />
              <p className="mt-1 min-h-10 max-w-[30ch] text-[14px] text-balance leading-snug font-semibold">
                “{tr(MASCOT_INTRO[draft])}”
              </p>
            </div>

            {/* Character slots */}
            <div
              role="radiogroup"
              aria-label={t('picker.list')}
              className="grid grid-cols-5 gap-1.5 sm:gap-2"
            >
              {MASCOT_IDS.map((id) => {
                const rig = MASCOT_RIGS[id];
                const selected = draft === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setDraft(id)}
                    className="tactile-option flex min-h-20 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl py-2"
                    data-state={selected ? 'selected' : 'default'}
                  >
                    <Mascot character={id} state={selected ? 'happy' : 'idle'} size={56} />
                    <span className="text-[11px] font-bold">{rig.displayName}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  onSelect(draft);
                  victoryMusic.prepare(draft);
                  onClose();
                }}
                className="tactile-primary min-h-12 w-full rounded-2xl text-[14px] font-bold tracking-wide uppercase"
              >
                {t('picker.use', { name: activeRig.displayName })}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-2xl text-[13px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                {t('common.later')}
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
