'use client';

import { Mascot } from '@dugongin/mascot';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { LANGUAGE_BY_CODE } from '@/lib/languages';

/**
 * Page loading: the dugong warms up over the outline of a lyric stage.
 * `.load-in` waits 150 ms, so a page that is ready sooner never flashes this screen.
 */
export function SingerLoadingScreen() {
  const { selectedLang } = usePreferences();
  const line =
    selectedLang === 'auto'
      ? 'Tarik napas dulu, bentar lagi nyanyi.'
      : `Bentar lagi nyanyi lagu ${LANGUAGE_BY_CODE[selectedLang].label.replace(' (UK)', '')}.`;

  return (
    <div role="status" className="load-in relative min-h-[70dvh] flex-1 bg-[var(--bg)] px-6">
      <div aria-hidden="true" className="mx-auto flex max-w-2xl flex-col items-center gap-9 pt-28">
        {['w-[62%]', 'w-[84%]', 'w-full', 'w-[90%]', 'w-[74%]', 'w-[96%]', 'w-[58%]', 'w-[80%]'].map((width) => (
          <span key={width} className={`${width} h-9 rounded-full bg-[var(--surface-subtle)]`} />
        ))}
      </div>
      <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center px-6">
        <div className="flex flex-col items-center gap-3 rounded-[36px] bg-[var(--bg)] px-8 py-6 text-center">
          <Mascot character="dugong" state="speaking" size={136} sizeLg={152} quirks={false} />
          <p className="font-display max-w-[24ch] text-base font-bold text-balance text-[var(--ink)]">{line}</p>
        </div>
      </div>
    </div>
  );
}
