import { Suspense } from 'react';
import { PracticeView } from '@/components/PracticeView';

export default function PracticePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-4xl py-10 text-[14px] text-[var(--ink-muted)]">
          Memuat halaman latihan…
        </div>
      }
    >
      <PracticeView />
    </Suspense>
  );
}
