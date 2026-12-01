'use client';

import type { EngineStatus } from '@/lib/types';

interface StatusBarProps {
  status: EngineStatus;
  g2pEngineUsed: string;
  isProcessing: boolean;
  isJapanese: boolean;
}

export default function StatusBar({
  status,
  g2pEngineUsed,
  isProcessing,
  isJapanese,
}: StatusBarProps) {
  const g2pText = status.g2pReady ? 'WASM G2P Siap' : 'Memuat WASM G2P...';
  const onnxText = status.onnxReady ? 'Model ONNX Dimuat' : 'Memuat Model ONNX...';

  let extraText = '';
  if (isJapanese && status.kuromojiState === 'loading') {
    extraText = ' • Kamus Kanji Dimuat...';
  } else if (isJapanese && status.kuromojiState === 'ready') {
    extraText = ' • Kamus Kanji Siap';
  } else if (g2pEngineUsed) {
    extraText = ` • ${g2pEngineUsed}`;
  }

  const timingText = isProcessing
    ? 'Memproses lokal...'
    : status.lastInferenceMs !== null
      ? `Inferensi Lokal (${status.lastInferenceMs} ms)`
      : 'Siap di peramban (Tanpa LLM)';

  return (
    <footer className="min-h-[32px] border-t border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--ink-muted)]">
      <div className="flex items-center gap-2">
        <span
          className={`inline-block w-1.5 h-1.5 rounded-full ${
            status.error
              ? 'bg-[var(--accent)]'
              : status.g2pReady && status.onnxReady
                ? 'bg-emerald-600 dark:bg-emerald-500'
                : 'bg-amber-500'
          }`}
          aria-hidden="true"
        />
        <span>
          {status.error
            ? `Galat: ${status.error}`
            : `${g2pText} • ${onnxText} • ${timingText}${extraText}`}
        </span>
      </div>
      <div className="hidden sm:block text-[11px] text-[var(--ink-muted)]">
        100% Inferensi Lokal • Tanpa Server • Tanpa Kunci API
      </div>
    </footer>
  );
}
