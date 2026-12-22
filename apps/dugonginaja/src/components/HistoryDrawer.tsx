'use client';

import { useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Trash2, X } from 'lucide-react';
import { useOverlay } from '@/hooks/useOverlay';
import type { HistoryItem } from '@/lib/history';
import {
  EASE_IN,
  EASE_OUT,
  LIST_STAGGER_SEC,
  MODAL_ENTER,
  MODAL_EXIT,
  PRESS_SCALE,
} from '@/lib/motion';
import { RubberBandContainer } from './MotionPrimitives';

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  items: HistoryItem[];
  onSelect: (item: HistoryItem) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Baru saja';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} mnt lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  return `${days} hari lalu`;
}

const MODE_LABEL: Record<HistoryItem['mode'], string> = {
  dokumen: 'Teks',
  teleprompter: 'Teleprompter',
  karaoke: 'Karaoke',
};

export function HistoryDrawer({
  open,
  onClose,
  items,
  onSelect,
  onDelete,
  onClearAll,
}: HistoryDrawerProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const reduceMotion = useReducedMotion();
  useOverlay(open, onClose, panelRef);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="history-drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: MODAL_ENTER }}
          exit={{ opacity: 0, pointerEvents: 'none', transition: MODAL_EXIT }}
          className="fixed inset-0 z-50 flex justify-end bg-[#090A0F]/65"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Riwayat Bacaan"
        >
          <motion.div
            key="history-drawer-panel"
            ref={panelRef}
            tabIndex={-1}
            initial={reduceMotion ? false : { x: '100%' }}
            animate={{ x: 0, transition: { duration: 0.25, ease: EASE_OUT } }}
            exit={reduceMotion ? undefined : { x: '100%', transition: { duration: 0.2, ease: EASE_IN } }}
            className="flex h-full w-full max-w-[390px] flex-col rounded-l-3xl border-l border-[var(--border)] bg-[#FFFDF9] pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] shadow-2xl outline-none dark:border-white/15 dark:bg-[#0B0D13]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
              <div>
                <h2 className="text-base font-bold text-[var(--ink)]">
                  Riwayat
                </h2>
                <p className="text-xs text-[var(--ink-muted)]">
                  8 terakhir, tersimpan di perangkat ini
                </p>
              </div>
              <div className="flex items-center gap-2">
                {items.length > 0 && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    onClick={onClearAll}
                    className="cursor-pointer whitespace-nowrap rounded-full px-3 py-2 text-xs font-semibold text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg)] hover:text-[var(--ink)]"
                  >
                    Bersihkan
                  </motion.button>
                )}
                <motion.button
                  type="button"
                  whileTap={{ scale: PRESS_SCALE }}
                  onClick={onClose}
                  aria-label="Tutup riwayat"
                  className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                >
                  <X size={20} strokeWidth={2.25} />
                </motion.button>
              </div>
            </div>

            <RubberBandContainer axis="y" className="flex-1 overflow-y-auto p-4">
              <div className="space-y-2.5">
                {items.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[var(--border)] p-6 text-center">
                    <p className="text-[13px] text-[var(--ink-muted)]">
                      Belum ada riwayat teks atau lagu tersimpan.
                    </p>
                  </div>
                ) : (
                  items.map((item, idx) => (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        transition: {
                          duration: 0.2,
                          delay: idx * LIST_STAGGER_SEC,
                          ease: EASE_OUT,
                        },
                      }}
                      className="group rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3 transition-colors hover:border-[var(--ink-muted)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelect(item);
                            onClose();
                          }}
                          className="min-w-0 flex-1 cursor-pointer text-left"
                        >
                          <div className="mb-1 flex items-center gap-1.5">
                            <span className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink)]">
                              {MODE_LABEL[item.mode]}
                            </span>
                            {item.youtubeUrl && (
                              <span className="rounded bg-[var(--accent-tint)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                                YouTube
                              </span>
                            )}
                            <span className="text-[11px] text-[var(--ink-muted)]">
                              {formatRelativeTime(item.updatedAt)}
                            </span>
                          </div>
                          <p className="truncate text-[13px] font-medium text-[var(--ink)]">
                            {item.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--ink-muted)]">
                            {item.sourceText.replace(/\[[^\]]+\]/g, '').trim()}
                          </p>
                        </button>

                        <motion.button
                          type="button"
                          whileTap={{ scale: PRESS_SCALE }}
                          onClick={() => onDelete(item.id)}
                          className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                          title="Hapus riwayat ini"
                          aria-label="Hapus riwayat ini"
                        >
                          <Trash2 size={16} strokeWidth={2} />
                        </motion.button>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </RubberBandContainer>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
