/** Phone-class client: narrow viewport or a mobile UA (DevTools device mode sets the UA). */
export function isMobileClient(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.innerWidth < 768 ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(window.navigator.userAgent)
  );
}

/** How long the client waits for /api/lyrics/resolve; allows multi-tier waterfall without premature aborts. */
export function lyricWaitMs(): number {
  return isMobileClient() ? 14000 : 11500;
}
