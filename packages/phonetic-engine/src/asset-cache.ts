import {
  assetDisplayName,
  beginAssetTransfer,
  endAssetTransfer,
  updateAssetTransfer,
} from './asset-progress';
import { RETIRED_ASSET_PATHS, resolveRuntimeUrl } from './asset-url';

/**
 * The ONE Cache Storage bucket for heavy static assets (/models/, /ort/, /espeak/, /dict/).
 * public/sw.js uses the very same name; keep both in sync when bumping the version.
 */
export const ASSET_CACHE_NAME = 'dugonginaja-assets-v3';

/** Default storage used by earlier DugonginAja releases. Removed on SW activate and again from the app. */
const DEFAULT_LEGACY_CACHE_NAMES = ['dugonginaja-assets-v2', 'dugonginaja-assets-v1', 'dugonginaja-v4'];
const DEFAULT_LEGACY_IDB_NAME = 'dugonginaja-asset-db';

/**
 * Default header marking fetches made by this module. The service worker still serves them cache-first
 * but leaves the write to us, so a large file is not stored twice on every first visit.
 */
export const ASSET_FETCH_HEADER = 'X-Dugongin-Asset';

export interface AssetCacheConfig {
  cacheName?: string;
  fetchHeader?: string;
  legacyCacheNames?: readonly string[];
  legacyIdbName?: string | null;
}

interface ResolvedAssetCacheConfig {
  cacheName: string;
  fetchHeader: string;
  legacyCacheNames: string[];
  legacyIdbName: string | null;
}

let assetCacheConfig: ResolvedAssetCacheConfig = {
  cacheName: ASSET_CACHE_NAME,
  fetchHeader: ASSET_FETCH_HEADER,
  legacyCacheNames: [...DEFAULT_LEGACY_CACHE_NAMES],
  legacyIdbName: DEFAULT_LEGACY_IDB_NAME,
};

export function configureAssetCache(config: AssetCacheConfig): void {
  const nextCacheName =
    config.cacheName !== undefined && config.cacheName.trim().length > 0
      ? config.cacheName.trim()
      : assetCacheConfig.cacheName;
  const nextHeader =
    config.fetchHeader !== undefined && config.fetchHeader.trim().length > 0
      ? config.fetchHeader.trim()
      : assetCacheConfig.fetchHeader;
  const nextLegacyCaches =
    config.legacyCacheNames !== undefined
      ? config.legacyCacheNames.filter((name) => name.trim().length > 0)
      : assetCacheConfig.legacyCacheNames;
  const nextLegacyIdb =
    config.legacyIdbName !== undefined
      ? config.legacyIdbName && config.legacyIdbName.trim().length > 0
        ? config.legacyIdbName.trim()
        : null
      : assetCacheConfig.legacyIdbName;

  assetCacheConfig = {
    cacheName: nextCacheName,
    fetchHeader: nextHeader,
    legacyCacheNames: [...nextLegacyCaches],
    legacyIdbName: nextLegacyIdb,
  };
}

export function getAssetCacheConfig(): Readonly<{
  cacheName: string;
  fetchHeader: string;
  legacyCacheNames: readonly string[];
  legacyIdbName: string | null;
}> {
  return assetCacheConfig;
}

export function resetAssetCacheConfig(): void {
  assetCacheConfig = {
    cacheName: ASSET_CACHE_NAME,
    fetchHeader: ASSET_FETCH_HEADER,
    legacyCacheNames: [...DEFAULT_LEGACY_CACHE_NAMES],
    legacyIdbName: DEFAULT_LEGACY_IDB_NAME,
  };
  legacyCleanupStarted = false;
}

export class AssetDownloadError extends Error {
  readonly asset: string;
  readonly status: number | null;

  constructor(url: string, status: number | null, cause?: unknown) {
    const name = assetDisplayName(url);
    super(
      status !== null
        ? 'Unduhan belum berhasil. Coba lagi sebentar.'
        : 'Unduhan belum berhasil. Cek internetmu, lalu coba lagi.'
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
    const cache = await caches.open(assetCacheConfig.cacheName);
    return (await cache.match(url)) ?? null;
  } catch {
    return null;
  }
}

async function writeToCacheStorage(url: string, response: Response): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(assetCacheConfig.cacheName);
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
    const res = await fetch(url, { headers: { [assetCacheConfig.fetchHeader]: '1' } });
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

/** Deletes the configured legacy IndexedDB database (if any). Never throws, never hangs. */
function deleteLegacyIndexedDb(dbName: string | null): Promise<void> {
  if (!dbName || typeof indexedDB === 'undefined') return Promise.resolve();
  return new Promise<void>((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(dbName);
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
export function cleanupLegacyAssetStores(options?: {
  force?: boolean;
  legacyCacheNames?: readonly string[];
  legacyIdbName?: string | null;
}): void {
  if (legacyCleanupStarted && !options?.force) return;
  legacyCleanupStarted = true;
  const idbName =
    options?.legacyIdbName !== undefined ? options.legacyIdbName : assetCacheConfig.legacyIdbName;
  const legacyCaches = options?.legacyCacheNames ?? assetCacheConfig.legacyCacheNames;
  void deleteLegacyIndexedDb(idbName);
  if (typeof caches === 'undefined') return;
  for (const name of legacyCaches) {
    caches.delete(name).catch(() => {});
  }
  void removeRetiredAssets();
}

async function removeRetiredAssets(): Promise<void> {
  try {
    const cache = await caches.open(assetCacheConfig.cacheName);
    await Promise.all(RETIRED_ASSET_PATHS.map((path) => cache.delete(resolveRuntimeUrl(path))));
  } catch {
    // Storage blocked or full: the old entry simply stays until the browser evicts it.
  }
}
