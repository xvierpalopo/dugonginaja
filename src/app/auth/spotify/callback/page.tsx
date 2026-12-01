'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { completeSpotifyCallback } from '@/lib/spotify-auth';

function SpotifyCallbackInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const error = searchParams.get('error');
    const code = searchParams.get('code');
    const state = searchParams.get('state');

    if (error) {
      setErrorMsg('Koneksi ke akun Spotify dibatalkan.');
      return;
    }

    if (!code) {
      setErrorMsg('Kode konfirmasi Spotify tidak ditemukan.');
      return;
    }

    completeSpotifyCallback(code, state)
      .then(() => {
        router.replace('/?mode=karaoke');
      })
      .catch((err) => {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal menghubungkan akun Spotify.'
        );
      });
  }, [router, searchParams]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-[var(--bg)] px-4">
      <div className="w-full max-w-[380px] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center space-y-3 shadow-sm">
        <div className="w-2.5 h-2.5 rounded-[2px] bg-[var(--accent)] mx-auto" />
        {errorMsg ? (
          <>
            <h1 className="text-[15px] font-semibold text-[var(--ink)]">
              Belum Berhasil Terhubung
            </h1>
            <p className="text-[13px] text-[var(--ink-muted)]">{errorMsg}</p>
            <button
              type="button"
              onClick={() => router.replace('/?mode=karaoke')}
              className="mt-2 h-9 px-4 rounded-lg bg-[var(--ink)] text-[var(--surface)] text-[12.5px] font-medium hover:opacity-90 cursor-pointer"
            >
              Kembali ke DugonginAja
            </button>
          </>
        ) : (
          <>
            <h1 className="text-[15px] font-semibold text-[var(--ink)]">
              Menghubungkan Akun Spotify...
            </h1>
            <p className="text-[12.5px] text-[var(--ink-muted)]">
              Sebentar ya, kami sedang menyiapkan profil dan daftar lagu kamu.
            </p>
          </>
        )}
      </div>
    </main>
  );
}

export default function SpotifyCallbackPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-[var(--bg)] px-4">
          <div className="w-full max-w-[380px] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
            <p className="text-[13px] text-[var(--ink-muted)]">
              Menghubungkan Akun Spotify...
            </p>
          </div>
        </main>
      }
    >
      <SpotifyCallbackInner />
    </Suspense>
  );
}
