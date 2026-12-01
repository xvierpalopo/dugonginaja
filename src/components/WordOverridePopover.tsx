'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, RotateCcw, Volume2, X } from 'lucide-react';

interface WordOverridePopoverProps {
  sourceText: string;
  currentReading: string;
  isCustomOverride: boolean;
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

  const popoverWidth = 280;
  const maxLeft =
    typeof window !== 'undefined' ? Math.max(12, window.innerWidth - popoverWidth - 16) : 600;
  const left = Math.min(Math.max(12, anchorRect.left), maxLeft);
  const top = anchorRect.top + 8;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label={`Ubah ejaan untuk ${sourceText}`}
      style={{ top: `${top}px`, left: `${left}px`, width: `${popoverWidth}px` }}
      className="ocean-glass fixed z-50 rounded-2xl p-3.5 shadow-xl"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="min-w-0">
          <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
            Ubah Ejaan Kata
          </span>
          <p className="text-[12px] font-medium text-[var(--ink)] truncate">
            Asli: {sourceText}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onSpeakWord(sourceText)}
            title={`Dengar: ${sourceText}`}
            aria-label="Dengar pelafalan"
            className="h-6 w-6 inline-flex items-center justify-center rounded border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
          >
            <Volume2 size={12} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="h-6 w-6 inline-flex items-center justify-center rounded text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X size={13} strokeWidth={1.5} />
          </button>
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
          className="h-8 w-full rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[13px] text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
        />

        <div className="flex items-center justify-between gap-1.5">
          <button
            type="submit"
            disabled={!draft.trim()}
            className="flex-1 h-7 rounded-[6px] bg-[var(--accent)] text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            Simpan
          </button>
          {isCustomOverride ? (
            <button
              type="button"
              onClick={() => {
                onResetWord(sourceText);
                onClose();
              }}
              className="h-7 px-2.5 inline-flex items-center gap-1 rounded-[6px] border border-[var(--border)] bg-[var(--bg)] text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              title="Kembalikan ke prediksi model"
            >
              <RotateCcw size={11} strokeWidth={1.5} />
              <span>Reset</span>
            </button>
          ) : null}
        </div>
      </form>

      {customDictCount > 0 ? (
        <div className="mt-2.5 pt-2 border-t border-[var(--border)] flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
          <span>{customDictCount} kata di kamus</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportDict}
              className="inline-flex items-center gap-1 hover:text-[var(--ink)] cursor-pointer"
              title="Ekspor kamus pribadi (.json)"
            >
              <Download size={11} strokeWidth={1.5} />
              <span>JSON</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClearAllDict();
                onClose();
              }}
              className="hover:text-[var(--accent)] cursor-pointer"
            >
              Reset Semua
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
