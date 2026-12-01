'use client';

import type { HistoryItem } from '@/lib/history';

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
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#090A0F]/65 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Riwayat Bacaan"
    >
      <div
        className="ocean-glass flex h-full w-full max-w-[390px] flex-col rounded-l-3xl border-l border-[var(--border)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--ink)]">
              Riwayat Terakhir
            </h2>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Tersimpan otomatis di peramban (maks. 8 item)
            </p>
          </div>
          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="rounded-md px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg)] hover:text-[var(--ink)] transition-colors"
              >
                Bersihkan
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md px-2 py-1 text-[12px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg)] hover:text-[var(--ink)] transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--border)] p-6 text-center">
              <p className="text-[13px] text-[var(--ink-muted)]">
                Belum ada riwayat teks atau lagu tersimpan.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="group rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-3 hover:border-[var(--ink-muted)] transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(item);
                      onClose();
                    }}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="rounded bg-[var(--surface)] border border-[var(--border)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink)]">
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
                    <p className="text-[13px] font-medium text-[var(--ink)] truncate">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--ink-muted)] line-clamp-2">
                      {item.sourceText.replace(/\[[^\]]+\]/g, '').trim()}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    className="shrink-0 rounded p-1 text-[11px] text-[var(--ink-muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)] transition-colors"
                    title="Hapus riwayat ini"
                    aria-label="Hapus riwayat ini"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
