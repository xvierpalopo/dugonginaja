'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

const EVENT = 'dugongin:navigate';
/** Stop waiting after this long, so a failed request never hides the page for good. */
const GIVE_UP_MS = 10_000;

/** For buttons that call `router.push`: links are noticed on their own. */
export function announceNavigation(path: string): void {
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: path }));
}

/**
 * The page that was asked for but is not here yet. Next keeps the old page on screen until the new one
 * is ready, so without this a slow connection gives no answer to a tap.
 */
export function usePendingPath(): string | null {
  const pathname = usePathname();
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => setPending(null), [pathname]);

  useEffect(() => {
    if (pending === null) return;
    const timer = window.setTimeout(() => setPending(null), GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [pending]);

  useEffect(() => {
    const go = (path: string) => {
      if (path !== window.location.pathname) setPending(path);
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest('a') : null;
      if (!link || link.target === '_blank' || link.hasAttribute('download') || link.origin !== window.location.origin) return;
      go(link.pathname);
    };
    const onAnnounce = (e: Event) => go((e as CustomEvent<string>).detail);
    document.addEventListener('click', onClick);
    window.addEventListener(EVENT, onAnnounce);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener(EVENT, onAnnounce);
    };
  }, []);

  return pending;
}
