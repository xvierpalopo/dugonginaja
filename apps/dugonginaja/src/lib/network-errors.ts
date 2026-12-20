const NETWORK_FAILURE_RE = /failed to fetch|networkerror|network request failed|load failed|fetch failed|err_internet|err_network/i;

/** True for the errors `fetch` throws when the request never got an HTTP answer (offline, DNS, dropped connection). */
export function isNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return err instanceof TypeError || (err instanceof Error && NETWORK_FAILURE_RE.test(err.message));
}

/**
 * Turns a raw fetch failure into a message a person can act on ("Failed to fetch" means nothing to them).
 * Errors that carry a deliberate Indonesian message from our own code pass through untouched.
 */
export function describeNetworkError(err: unknown, fallback: string): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'Tidak ada koneksi internet. Sambungkan dulu, lalu coba lagi.';
  }
  if (err instanceof TypeError || (err instanceof Error && NETWORK_FAILURE_RE.test(err.message))) {
    return 'Koneksi internet bermasalah atau terputus. Coba lagi sebentar.';
  }
  return err instanceof Error && err.message ? err.message : fallback;
}
