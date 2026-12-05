'use client';

import { useEffect } from 'react';
import './globals.css';

// Replaces the root layout (and so the providers) when the layout itself crashes: keep it dependency-free.
const THEME_SCRIPT = `try{var t=localStorage.getItem('dugongin-theme');if(t!=='dark'&&t!=='light'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}`;

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="id" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        <main className="flex min-h-dvh w-full items-center justify-center bg-[var(--bg)] px-4 py-16">
          <div className="ocean-glass w-full max-w-[420px] space-y-4 rounded-3xl p-7 text-center">
            <div className="mx-auto h-2.5 w-2.5 rounded-[2px] bg-[var(--accent)]" aria-hidden="true" />
            <p className="text-[11px] font-bold tracking-wide text-[var(--accent)] uppercase">
              Ada kendala
            </p>
            <h1 className="font-display text-lg font-bold text-[var(--ink)]">
              DugonginAja berhenti sebentar
            </h1>
            <p className="text-[13px] leading-relaxed text-[var(--ink-muted)]">
              Aplikasi mengalami kesalahan serius dan perlu dimuat ulang. Teks dan riwayatmu tetap
              tersimpan di peramban.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={reset}
                className="ocean-pill-btn ocean-active-pill inline-flex h-10 cursor-pointer items-center justify-center px-5 text-xs font-semibold"
              >
                Coba Lagi
              </button>
              {/* Full document load on purpose: the router may be what broke. */}
              <a
                href="/"
                className="ocean-pill-btn inline-flex h-10 cursor-pointer items-center justify-center border border-[var(--border-strong)] bg-[var(--surface-low)] px-5 text-xs font-semibold text-[var(--ink)]"
              >
                Kembali ke Beranda
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
