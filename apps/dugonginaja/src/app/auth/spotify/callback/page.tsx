'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { SpotifyIcon } from '@/components/icons/SpotifyIcon';
import { completeSpotifyCallback } from '@/lib/spotify-auth';
import {
  classifySpotifyAuthError,
  type ClassifiedSpotifyAuthError,
} from '@/lib/spotify-capability';

function SpotifyCallbackInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const startedRef = useRef(false);
  const [authError, setAuthError] = useState<ClassifiedSpotifyAuthError | null>(null);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const error = searchParams.get('error');
    const code = searchParams.get('code');
    const state = searchParams.get('state');

    if (error) {
      // Anything but a plain "no" is Spotify's own trouble, not something the user chose.
      setAuthError(
        classifySpotifyAuthError({
          code: error === 'access_denied' ? 'cancelled' : 'token-exchange',
        })
      );
      return;
    }

    if (!code) {
      setAuthError(classifySpotifyAuthError({ code: 'missing-code' }));
      return;
    }

    completeSpotifyCallback(code, state)
      .then(() => {
        router.replace('/karaoke');
      })
      .catch((err) => {
        setAuthError(classifySpotifyAuthError(err));
      });
  }, [router, searchParams]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-[var(--bg)] px-4">
      <div className="ocean-glass w-full max-w-[400px] rounded-3xl p-6 text-center space-y-3.5">
        <SpotifyIcon className="mx-auto h-9 w-9 text-[#1DB954]" />
        {authError ? (
          <>
            <h1 className="font-display text-base font-bold text-[var(--ink)]">
              {authError.title}
            </h1>
            <p className="text-[13px] leading-relaxed text-[var(--ink-muted)]">
              {authError.message}
            </p>
            {authError.isDevMode403 ? (
              <p className="rounded-2xl border border-[#0E6370]/25 bg-[#0E6370]/10 px-3.5 py-2 text-xs leading-relaxed text-[var(--ink)] dark:border-[#38BDF8]/25 dark:bg-[#38BDF8]/10">
                Lirik dan cara baca tetap ikut lagunya.
              </p>
            ) : null}
            <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => router.replace('/karaoke')}
                className="ocean-pill-btn ocean-active-pill min-h-11 whitespace-nowrap cursor-pointer px-4 text-xs font-bold"
              >
                Karaoke lewat YouTube
              </button>
              <button
                type="button"
                onClick={() => router.replace('/')}
                className="ocean-pill-btn min-h-11 whitespace-nowrap cursor-pointer border border-[var(--border-strong)] bg-[var(--surface-low)] px-4 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)]"
              >
                Kembali ke Beranda
              </button>
            </div>
          </>
        ) : (
          <>
            <h1 className="font-display text-base font-bold text-[var(--ink)]">
              Menghubungkan akun Spotify…
            </h1>
            <p className="text-[12.5px] leading-relaxed text-[var(--ink-muted)]">
              Sebentar, ya.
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
          <div className="ocean-glass w-full max-w-[400px] rounded-3xl p-6 text-center">
            <p className="text-[13px] text-[var(--ink-muted)]">
              Menghubungkan akun Spotify…
            </p>
          </div>
        </main>
      }
    >
      <SpotifyCallbackInner />
    </Suspense>
  );
}
