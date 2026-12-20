'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { PRIMARY_BUTTON, SECONDARY_BUTTON, StatusScreen } from '@/components/StatusScreen';

export default function RouteError({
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
    <StatusScreen
      eyebrow="Ada kendala"
      title="Halaman ini belum bisa dimuat"
      description="Terjadi kesalahan tak terduga. Musik yang sedang diputar tidak terganggu. Coba muat ulang halaman ini, atau kembali ke beranda."
    >
      <button type="button" onClick={reset} className={PRIMARY_BUTTON}>
        Coba Lagi
      </button>
      <Link href="/" className={SECONDARY_BUTTON}>
        Kembali ke Beranda
      </Link>
    </StatusScreen>
  );
}
