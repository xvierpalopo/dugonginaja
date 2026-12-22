'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Download, RotateCcw, Volume2, X } from 'lucide-react';
import {
  POPOVER_ENTER,
  POPOVER_EXIT,
  PRESS_SCALE,
  resolveTransformOrigin,
} from '@/lib/motion';

interface WordOverridePopoverProps {
  sourceText: string;
  currentReading: string;
  isCustomOverride: boolean;
  /** Practice page for this word in the sister app, when it teaches this language. */
  practiceHref?: string | null;
  anchorRect: { top: number; left: number; width: number };
  customDictCount: number;
  onSave: (sourceText: string, customReading: string) => void;
  onResetWord: (sourceText: string) => void;
  onClearAllDict: () => void;
  onExportDict: () => void;
  onSpeakWord: (sourceText: string) => void;
  onClose: () => void;
}

export function WordOverridePopover({
  sourceText,
  currentReading,
  isCustomOverride,
  practiceHref,
  anchorRect,
  customDictCount,
  onSave,
  onResetWord,
  onClearAllDict,
  onExportDict,
  onSpeakWord,
  onClose,
}: WordOverridePopoverProps) {
  const [draft, setDraft] = useState(currentReading);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraft(currentReading);
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 10);
  }, [sourceText, currentReading]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const popoverWidth = Math.min(280, Math.max(220, viewportW - 24));
  const maxLeft = Math.max(12, viewportW - popoverWidth - 12);
  const left = Math.min(Math.max(12, anchorRect.left), maxLeft);
  // Keep the whole card (~230 px) above the player and the home indicator.
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const top = Math.max(12, Math.min(anchorRect.top + 8, viewportH - 400));
  const origin = resolveTransformOrigin(null, anchorRect, 'top left');

  return (
    <motion.div
      ref={containerRef}
      role="dialog"
      aria-label={`Ubah ejaan untuk ${sourceText}`}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1, transition: POPOVER_ENTER }}
      exit={{ opacity: 0, scale: 0.95, transition: POPOVER_EXIT }}
      style={{
        top: `${top}px`,
        left: `${left}px`,
        width: `${popoverWidth}px`,
        maxWidth: 'calc(100vw - 24px)',
        transformOrigin: origin,
      }}
      className="fixed z-50 rounded-2xl border border-[var(--border-strong)] bg-[#FFFDF9] p-3.5 shadow-xl dark:bg-[#0B0D13]"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[10px] font-semibold tracking-[0.06em] text-[var(--ink-muted)] uppercase">
            Ubah ejaan
          </span>
          <p className="truncate text-[12px] font-medium text-[var(--ink)]">
            Asli: {sourceText}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={() => onSpeakWord(sourceText)}
            title={`Dengar: ${sourceText}`}
            aria-label="Dengar pelafalan"
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--accent)]"
          >
            <Volume2 size={16} strokeWidth={1.5} />
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: PRESS_SCALE }}
            onClick={onClose}
            aria-label="Tutup"
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            <X size={17} strokeWidth={1.5} />
          </motion.button>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) {
            onSave(sourceText, draft.trim());
            onClose();
          }
        }}
        className="space-y-2"
      >
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ketik ejaan Indonesia..."
          className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-base text-[var(--ink)] md:text-sm focus:border-[var(--accent)] focus:outline-none"
        />

        <div className="flex items-center justify-between gap-1.5">
          <motion.button
            type="submit"
            disabled={!draft.trim()}
            whileTap={{ scale: PRESS_SCALE }}
            className="ocean-active-pill h-11 flex-1 cursor-pointer rounded-lg text-[12px] font-semibold text-white hover:brightness-110 disabled:opacity-40"
          >
            Simpan
          </motion.button>
          {isCustomOverride ? (
            <motion.button
              type="button"
              whileTap={{ scale: PRESS_SCALE }}
              onClick={() => {
                onResetWord(sourceText);
                onClose();
              }}
              className="inline-flex h-11 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
              title="Kembalikan ke cara baca semula"
            >
              <RotateCcw size={11} strokeWidth={1.5} />
              <span>Semula</span>
            </motion.button>
          ) : null}
        </div>
      </form>

      {practiceHref ? (
        <a
          href={practiceHref}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 flex h-11 items-center justify-center rounded-lg border border-[var(--border)] text-[12px] font-semibold whitespace-nowrap text-[var(--accent)] hover:border-[var(--accent)]"
        >
          Latih kata ini
        </a>
      ) : null}

      {customDictCount > 0 ? (
        <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border)] pt-2 text-[11px] text-[var(--ink-muted)]">
          <span>{customDictCount} kata di kamus</span>
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: PRESS_SCALE }}
              onClick={onExportDict}
              className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--ink)]"
              title="Unduh kamus pribadimu"
            >
              <Download size={11} strokeWidth={1.5} />
              <span>Unduh</span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: PRESS_SCALE }}
              onClick={() => {
                onClearAllDict();
                onClose();
              }}
              className="cursor-pointer hover:text-[var(--accent)]"
            >
              Hapus semua
            </motion.button>
          </div>
        </div>
      ) : null}
    </motion.div>
  );
}
