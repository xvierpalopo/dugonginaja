import { resolveRuntimeUrl } from './asset-url';

const ASSET_CACHE_NAME = 'dugonginaja-assets-v1';
const IDB_NAME = 'dugonginaja-asset-db';
const IDB_STORE = 'blobs';
const IDB_VERSION = 1;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openAssetDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

async function readFromIdb(key: string): Promise<ArrayBuffer | null> {
  const db = await openAssetDb();
  if (!db) return null;
  return new Promise<ArrayBuffer | null>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val instanceof ArrayBuffer ? val : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeToIdb(key: string, buffer: ArrayBuffer): Promise<void> {
  const db = await openAssetDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(buffer, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function readFromCacheStorage(url: string): Promise<Response | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(ASSET_CACHE_NAME);
    const match = await cache.match(url);
    return match ?? null;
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
    // Ignore quota or private-mode errors cleanly
  }
}

/**
 * Fetches binary WASM/ONNX/G2P assets using Cache Storage first, then IndexedDB,
 * falling back to network fetch and persisting for zero-latency repeat visits.
 */
export async function cachedFetchArrayBuffer(pathOrUrl: string): Promise<ArrayBuffer> {
  const url = resolveRuntimeUrl(pathOrUrl);

  const cachedRes = await readFromCacheStorage(url);
  if (cachedRes) {
    return cachedRes.arrayBuffer();
  }

  const idbBuf = await readFromIdb(url);
  if (idbBuf) {
    return idbBuf;
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Gagal memuat aset (${res.status}): ${url}`);
  }

  await writeToCacheStorage(url, res.clone());
  const buf = await res.arrayBuffer();
  void writeToIdb(url, buf.slice(0));
  return buf;
}

/**
 * Fetches JSON dictionaries or model metadata using Cache Storage + IndexedDB persistence.
 */
export async function cachedFetchJson<T>(pathOrUrl: string): Promise<T> {
  const buf = await cachedFetchArrayBuffer(pathOrUrl);
  const text = new TextDecoder().decode(buf);
  return JSON.parse(text) as T;
}

/**
 * Silently warms small/immutable G2P assets into browser Cache Storage in background.
 */
export async function prewarmAssetsInCache(urls: string[]): Promise<void> {
  if (typeof fetch === 'undefined') return;
  await Promise.all(
    urls.map(async (u) => {
      try {
        const url = resolveRuntimeUrl(u);
        const hit = await readFromCacheStorage(url);
        if (hit) return;
        const res = await fetch(url);
        if (res.ok) {
          await writeToCacheStorage(url, res);
        }
      } catch {
        // Non-fatal background cache warm
      }
    })
  );
}
