const MAX_TEXT = 200;

/** Trimmed query text; very long input is cut so it cannot blow up upstream URLs or cache keys. */
export function textParam(params: URLSearchParams, name: string): string {
  return (params.get(name) ?? '').trim().slice(0, MAX_TEXT);
}

/** Positive number, or `undefined` for anything else. */
export function numberParam(params: URLSearchParams, name: string): number | undefined {
  const value = Number(params.get(name));
  return Number.isFinite(value) && value > 0 && value < 24 * 3600 ? value : undefined;
}

export function videoIdParam(params: URLSearchParams): string | undefined {
  const value = textParam(params, 'videoId');
  return /^[A-Za-z0-9_-]{11}$/.test(value) ? value : undefined;
}

export const cacheHeader = (maxAgeSec: number): Record<string, string> => ({
  'Cache-Control':
    maxAgeSec > 0 ? `public, s-maxage=${maxAgeSec}, stale-while-revalidate=${maxAgeSec * 2}` : 'no-store',
});
