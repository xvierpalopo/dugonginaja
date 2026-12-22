import { ENGINE_ASSET_PATHS, repairKuromojiUrl, resolveAssetPath } from './asset-url';

/**
 * Tracks heavy-asset downloads (ORT wasm, eSpeak data, ONNX models, Kuromoji dictionary) so the
 * phonetic worker can tell the main thread "I am downloading X, N MB of M MB" instead of looking hung.
 *
 * Cache hits never register here: only real network transfers count as the `downloading` phase.
 * Module state is per JS realm, so the worker and the main-thread fallback each get their own copy.
 */

export interface AssetProgressSnapshot {
  /** Number of transfers still running. > 0 means the engine is in the `downloading` phase. */
  active: number;
  /** Name of the running asset with the most bytes left (e.g. `espeak-core-v1.data`); the last one seen when idle. */
  assetName: string | null;
  /** Bytes received so far in the current download burst. */
  loadedBytes: number;
  /** Sum of all transfer sizes in the burst; 0 while any running transfer has no known size yet. */
  totalBytes: number;
}

interface Transfer {
  name: string;
  loaded: number;
  total: number; // 0 = unknown
  done: boolean;
  /** No byte progress is available at all (e.g. a dynamic import): counts as "downloading", never as bytes. */
  opaque: boolean;
}

type Listener = (snapshot: AssetProgressSnapshot) => void;

const transfers = new Map<string, Transfer>();
let listener: Listener | null = null;
let lastName: string | null = null;
let lastEmitAt = 0;

const EMIT_INTERVAL_MS = 150;

export function assetDisplayName(url: string): string {
  try {
    const path = new URL(url, 'http://localhost').pathname;
    return path.split('/').filter(Boolean).pop() ?? path;
  } catch {
    return url;
  }
}

export function getAssetProgressSnapshot(): AssetProgressSnapshot {
  let active = 0;
  let unknownActive = 0;
  let loadedAll = 0;
  let loadedKnown = 0;
  let totalKnown = 0;
  // Name the running transfer with the most bytes still to go: that is the one the user is really waiting
  // for, and the one to blame when nothing moves any more.
  let blameName: string | null = null;
  let blameRemaining = -1;
  for (const t of transfers.values()) {
    if (!t.done) {
      active += 1;
      const remaining = !t.opaque && t.total > 0 ? t.total - t.loaded : 0;
      if (remaining > blameRemaining) {
        blameRemaining = remaining;
        blameName = t.name;
      }
    }
    if (t.opaque) continue;
    loadedAll += t.loaded;
    if (t.total > 0) {
      totalKnown += t.total;
      loadedKnown += Math.min(t.loaded, t.total);
    } else if (!t.done) {
      unknownActive += 1;
    }
  }
  const assetName = blameName ?? lastName;
  // A percentage is only honest once every running transfer has told us its size (response headers),
  // otherwise the first tiny JSON that finishes would read as "99%". Until then: bytes only.
  return unknownActive > 0
    ? { active, assetName, loadedBytes: loadedAll, totalBytes: 0 }
    : { active, assetName, loadedBytes: loadedKnown, totalBytes: totalKnown };
}

function emit(force: boolean) {
  if (!listener) return;
  const now = Date.now();
  if (!force && now - lastEmitAt < EMIT_INTERVAL_MS) return;
  lastEmitAt = now;
  listener(getAssetProgressSnapshot());
}

/** One listener per realm: the worker's message pump, or worker-client when running on the main thread. */
export function setAssetProgressListener(next: Listener | null): void {
  listener = next;
}

export function beginAssetTransfer(url: string, total = 0, displayName?: string, opaque = false): void {
  // A new burst starts once everything before it finished: forget the old totals.
  if (getAssetProgressSnapshot().active === 0) transfers.clear();
  const name = displayName ?? assetDisplayName(url);
  lastName = name;
  transfers.set(url, { name, loaded: 0, total, done: false, opaque });
  emit(true);
}

export function updateAssetTransfer(url: string, loaded: number, total?: number): void {
  const t = transfers.get(url);
  if (!t) return;
  t.loaded = loaded;
  if (total !== undefined && total > 0) t.total = total;
  lastName = t.name;
  emit(false);
}

export function endAssetTransfer(url: string): void {
  const t = transfers.get(url);
  if (!t) return;
  t.done = true;
  if (t.total > 0) t.loaded = Math.max(t.loaded, t.total);
  emit(true);
}

/**
 * Marks an opaque load (e.g. a dynamic `import()` of a small script) as "downloading" for as long as it runs.
 * No byte progress is available, but the phase and the asset name still reach the UI and the watchdog.
 */
export async function trackAssetTask<T>(url: string, task: Promise<T>): Promise<T> {
  beginAssetTransfer(url, 0, undefined, true);
  try {
    return await task;
  } finally {
    endAssetTransfer(url);
  }
}

/**
 * Mirrors Kuromoji's own `/dict/` downloads into the tracker. The library fetches its 12 dictionary files
 * itself (BrowserDictionaryLoader -> `fetch(url).then(r => r.arrayBuffer())`) and offers no progress hook,
 * so the worker-side `fetch` is wrapped for `/dict/` URLs only: the body is passed through unchanged while
 * bytes are counted. Everything else, and the request itself (so the service worker still serves it
 * cache-first), is untouched. Safe to call more than once.
 */
let dictFetchObserved = false;
export function observeDictionaryFetch(): void {
  if (dictFetchObserved || typeof fetch === 'undefined') return;
  dictFetchObserved = true;

  const originalFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async function observedFetch(input: RequestInfo | URL, init?: RequestInit) {
    const rawUrl =
      typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
    const url = typeof input === 'string' ? repairKuromojiUrl(rawUrl) : rawUrl;
    const dictPrefix = resolveAssetPath(ENGINE_ASSET_PATHS.kuromojiDictDir);
    const isDictRequest =
      url.includes(ENGINE_ASSET_PATHS.kuromojiDictDir) ||
      (dictPrefix.length > 0 && url.includes(dictPrefix));
    if (!isDictRequest) return originalFetch(input, init);
    const fetchInput = typeof input === 'string' && url !== input ? url : input;

    const key = `dict:${url}`;
    beginAssetTransfer(key, 0, assetDisplayName(url));

    let res: Response;
    try {
      res = await originalFetch(fetchInput, init);
    } catch (err) {
      endAssetTransfer(key);
      throw err;
    }
    if (!res.ok || !res.body) {
      endAssetTransfer(key);
      return res;
    }

    const encoded = res.headers.get('content-encoding');
    const length = Number(res.headers.get('content-length') ?? 0);
    updateAssetTransfer(key, 0, !encoded || encoded === 'identity' ? length : 0);

    const reader = res.body.getReader();
    let loaded = 0;
    const counted = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) {
            endAssetTransfer(key);
            controller.close();
            return;
          }
          loaded += value.byteLength;
          updateAssetTransfer(key, loaded);
          controller.enqueue(value);
        } catch (err) {
          endAssetTransfer(key); // a dropped connection must not leave the phase stuck on "downloading"
          controller.error(err);
        }
      },
      cancel(reason) {
        endAssetTransfer(key);
        return reader.cancel(reason);
      },
    });
    return new Response(counted, { status: res.status, statusText: res.statusText, headers: res.headers });
  };
}
