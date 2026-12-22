'use client';

import { useState } from 'react';
import { Mascot, sayLine } from '@dugongin/mascot';
import { useLearning } from '@/components/providers/LearningProvider';
import { loadingLine } from '@/lib/loading-lines';
import { tr } from '@/lib/i18n';

type Shape = 'path' | 'practice' | 'lesson';

let screens = 0;
const bone = 'bg-[var(--surface-high)]';

/** Rough outline of the page that is on its way, so nothing jumps when it arrives. */
function PageOutline({ shape }: { shape: Shape }) {
  if (shape === 'path') {
    return (
      <div className="pt-2 lg:pt-6">
        <div className={`${bone} h-[78px] w-full rounded-[13px] lg:h-[90px]`} />
        <div className="flex flex-col items-center gap-[26px] pt-[74px]">
          {[0, -45, -70, -45].map((x, i) => (
            <span key={i} className={`${bone} h-[65px] w-[70px] rounded-[50%]`} style={{ transform: `translateX(${x}px)` }} />
          ))}
        </div>
      </div>
    );
  }
  if (shape === 'practice') {
    return (
      <div className="pt-1">
        <div className={`${bone} h-8 w-44 rounded-full`} />
        <div className={`${bone} mt-5 h-52 w-full rounded-2xl`} />
        <div className={`${bone} mt-7 h-72 w-full rounded-2xl`} />
      </div>
    );
  }
  return (
    <div className="flex h-dvh flex-col">
      <div className="mx-auto w-full max-w-[1080px] px-14 pt-6.5 sm:px-24 lg:pt-12.5">
        <div className={`${bone} h-4 w-full rounded-full`} />
      </div>
      <div className="mx-auto w-full max-w-[632px] flex-1 px-4 pt-10 sm:pt-[14vh]">
        <div className={`${bone} h-8 w-52 rounded-full`} />
        <div className="mt-6 flex items-center gap-5">
          <div className={`${bone} h-28 w-24 shrink-0 rounded-[50%]`} />
          <div className={`${bone} h-20 w-full max-w-72 rounded-xl`} />
        </div>
      </div>
      <div className="h-[84px] border-t-2 border-[var(--line)] sm:h-[140px]" />
    </div>
  );
}

/**
 * Page loading: the dugong, one line in the language being learned, and the outline of the page behind.
 * `.load-in` waits 150 ms, so a page that is ready sooner never flashes this screen.
 */
export function MascotLoadingScreen({ shape }: { shape: Shape }) {
  const { course, hydrated } = useLearning();
  // The language's own “one moment” and a tip from the dugong take turns.
  const [count] = useState(() => (screens += 1));
  const line = count % 2 === 0 ? tr(sayLine('dugong', 'loading_tip', count >> 1)) : loadingLine(hydrated ? course.id : null);

  return (
    <div role="status" data-testid="mascot-loading-screen" className={`load-in relative min-h-[70dvh] w-full flex-1 bg-[var(--bg)] ${shape === 'lesson' ? '' : 'px-4 lg:px-0'}`}>
      <div aria-hidden="true">
        <PageOutline shape={shape} />
      </div>
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="flex flex-col items-center gap-3 rounded-[36px] bg-[var(--bg)] px-9 py-7">
          <Mascot character="dugong" state="speaking" size={136} sizeLg={152} quirks={false} />
          <p className="max-w-[24ch] text-[16px] font-bold text-balance text-[var(--ink)]">
            {line}
          </p>
        </div>
      </div>
    </div>
  );
}
