import {
  assetDisplayName,
  beginAssetTransfer,
  endAssetTransfer,
  updateAssetTransfer,
} from './asset-progress';
import { resolveRuntimeUrl } from './asset-url';

/**
 * The ONE Cache Storage bucket for heavy static assets (/models/, /ort/, /espeak/, /dict/).
 * public/sw.js uses the very same name; keep both in sync when bumping the version.
 */
export const ASSET_CACHE_NAME = 'dugonginaja-assets-v2';

/** Storage used by earlier releases. Removed on SW activate and again from the app (see below). */
const LEGACY_CACHE_NAMES = ['dugonginaja-assets-v1', 'dugonginaja-v4'];
const LEGACY_IDB_NAME = 'dugonginaja-asset-db';

/**
 * Marks fetches made by this module. The service worker still serves them cache-first but leaves the
 * write to us, so a 24 MB file is not stored twice on every first visit.
 */
export const ASSET_FETCH_HEADER = 'X-Dugongin-Asset';

export class AssetDownloadError extends Error {
  readonly asset: string;
  readonly status: number | null;

  constructor(url: string, status: number | null, cause?: unknown) {
    const name = assetDisplayName(url);
    super(
      status !== null
        ? `Gagal mengunduh ${name} (HTTP ${status}).`
        : `Gagal mengunduh ${name}. Periksa koneksi internet.`
    );
    this.name = 'AssetDownloadError';
    this.asset = name;
    this.status = status;
    if (cause !== undefined) this.cause = cause;
  }
}

async function readFromCacheStorage(url: string): Promise<Response | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(ASSET_CACHE_NAME);
    return (await cache.match(url)) ?? null;
  } catch {
    return null;
  }
}

async function writeToCacheStorage(url: string, response: Response): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(ASSET_CACHE_NAME);
    await cache.put(url, response);
  } catch {
    // Quota exceeded or private mode: the asset just is not persisted.
  }
}

/** Reads a response body fully while reporting progress into the shared tracker. */
async function readBodyWithProgress(res: Response, url: string): Promise<ArrayBuffer> {
  const encoded = res.headers.get('content-encoding');
  const lengthHeader = Number(res.headers.get('content-length') ?? 0);
  // With content-encoding the header counts compressed bytes while the stream yields decoded ones,
  // so the percentage would overshoot: report "unknown total" instead.
  const total = !encoded || encoded === 'identity' ? lengthHeader : 0;
  updateAssetTransfer(url, 0, total);

  if (!res.body) {
    const buf = await res.arrayBuffer();
    updateAssetTransfer(url, buf.byteLength, buf.byteLength);
    return buf;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    updateAssetTransfer(url, received);
  }

  const out = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out.buffer;
}

/**
 * Fetches a binary asset: shared Cache Storage bucket first, network otherwise (then persisted there).
 * Network transfers are reported through asset-progress from the moment the request starts, so waiting
 * for a slow first byte also counts as "downloading" rather than "hung".
 * Throws AssetDownloadError on any network or HTTP failure.
 */
export async function cachedFetchArrayBuffer(pathOrUrl: string): Promise<ArrayBuffer> {
  const url = resolveRuntimeUrl(pathOrUrl);

  const cachedRes = await readFromCacheStorage(url);
  if (cachedRes) return cachedRes.arrayBuffer();

  beginAssetTransfer(url);
  let buf: ArrayBuffer;
  let persist: Promise<void> = Promise.resolve();
  try {
    const res = await fetch(url, { headers: { [ASSET_FETCH_HEADER]: '1' } });
    if (!res.ok) throw new AssetDownloadError(url, res.status);
    // Only complete 200s can be stored (Cache.put rejects 206 partials).
    if (res.status === 200) persist = writeToCacheStorage(url, res.clone());
    buf = await readBodyWithProgress(res, url);
  } catch (err) {
    throw err instanceof AssetDownloadError ? err : new AssetDownloadError(url, null, err);
  } finally {
    endAssetTransfer(url);
  }
  await persist;
  return buf;
}

/** Fetches JSON dictionaries or model metadata through the same single cache bucket. */
export async function cachedFetchJson<T>(pathOrUrl: string): Promise<T> {
  const buf = await cachedFetchArrayBuffer(pathOrUrl);
  return JSON.parse(new TextDecoder().decode(buf)) as T;
}

/** Deletes the IndexedDB database of the old triple-cache design. Never throws, never hangs. */
function deleteLegacyIndexedDb(): Promise<void> {
  if (typeof indexedDB === 'undefined') return Promise.resolve();
  return new Promise<void>((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(LEGACY_IDB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      // Another tab still holds it open: it is deleted as soon as that tab lets go.
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

let legacyCleanupStarted = false;

/** One-shot, fire-and-forget cleanup for contexts where the service worker has not activated (dev, first load). */
export function cleanupLegacyAssetStores(): void {
  if (legacyCleanupStarted) return;
  legacyCleanupStarted = true;
  void deleteLegacyIndexedDb();
  if (typeof caches === 'undefined') return;
  for (const name of LEGACY_CACHE_NAMES) {
    caches.delete(name).catch(() => {});
  }
}
