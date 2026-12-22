'use client';

import { Mascot } from '@dugongin/mascot';
import { useLearning } from '@/components/providers/LearningProvider';
import { loadingLine } from '@/lib/loading-lines';

type Shape = 'path' | 'practice' | 'lesson';

const bone = 'rounded-3xl bg-[var(--surface-subtle)]';

/** Rough outline of the page that is on its way, so nothing jumps when it arrives. */
function PageOutline({ shape }: { shape: Shape }) {
  if (shape === 'path') {
    return (
      <>
        <div className={`${bone} h-28 w-full`} />
        <div className="relative mx-auto mt-12 h-[420px] w-full max-w-[460px]">
          {[50, 36, 28, 44].map((left, i) => (
            <span
              key={left}
              className="absolute h-[70px] w-[70px] -translate-x-1/2 rounded-full bg-[var(--surface-subtle)]"
              style={{ left: `${left}%`, top: i * 108 }}
            />
          ))}
        </div>
      </>
    );
  }
  if (shape === 'practice') {
    return (
      <>
        <div className="h-7 w-44 rounded-full bg-[var(--surface-subtle)]" />
        <div className={`${bone} mt-4 h-52 w-full`} />
        <div className={`${bone} mt-7 h-72 w-full`} />
      </>
    );
  }
  return (
    <div className="mx-auto w-full max-w-[912px] px-4 pt-6">
      <div className="h-3 w-full rounded-full bg-[var(--surface-subtle)]" />
      <div className="mt-9 h-8 w-48 rounded-full bg-[var(--surface-subtle)]" />
      <div className={`${bone} mt-5 h-[420px] w-full lg:w-[72%]`} />
    </div>
  );
}

/**
 * Page loading: the dugong, one line in the language being learned, and the outline of the page behind.
 * `.load-in` waits 150 ms, so a page that is ready sooner never flashes this screen.
 */
export function MascotLoadingScreen({ shape }: { shape: Shape }) {
  const { course, hydrated } = useLearning();

  return (
    <div role="status" data-testid="mascot-loading-screen" className="load-in relative min-h-[70dvh] w-full flex-1 bg-[var(--bg)] px-4 pt-5 sm:px-6 sm:pt-7 lg:px-7 lg:pt-6">
      <div aria-hidden="true">
        <PageOutline shape={shape} />
      </div>
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="flex flex-col items-center gap-3 rounded-[36px] bg-[var(--bg)] px-9 py-7">
          <Mascot character="dugong" state="speaking" size={136} sizeLg={152} quirks={false} />
          <p className="max-w-[24ch] text-[16px] font-bold text-balance text-[var(--ink)]">
            {loadingLine(hydrated ? course.id : null)}
          </p>
        </div>
      </div>
    </div>
  );
}
