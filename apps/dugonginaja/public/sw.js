/*
 * DugonginAja service worker.
 *
 * Two buckets, with different lifetimes:
 *  - ASSET_CACHE: heavy, versioned-by-name assets (/models/, /ort/, /espeak/, /dict/). The SAME bucket that
 *    src/lib/asset-cache.ts reads and writes, so every byte is stored exactly once. Bump the suffix only when
 *    the assets themselves change (and change it in asset-cache.ts too).
 *  - SHELL_CACHE: app pages, Next.js static chunks and small static files. Safe to bump on any SW change
 *    without making users re-download 40+ MB of engine assets.
 */
const ASSET_CACHE = 'dugonginaja-assets-v2';
const SHELL_CACHE = 'dugonginaja-shell-v1';
const OUR_CACHES = [ASSET_CACHE, SHELL_CACHE];
const LEGACY_IDB_NAME = 'dugonginaja-asset-db';

/** Real App Router pages. `/karaoke/<id>` (the stage) reuses the `/karaoke` shell. */
const APP_ROUTES = ['/', '/teks', '/teleprompter', '/karaoke'];
const OFFLINE_URL = '/offline.html';

const SHELL_PRECACHE = [
  ...APP_ROUTES,
  OFFLINE_URL,
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/logo.jpeg',
];
const ASSET_PRECACHE = ['/models/phoneme_meta.json', '/models/ja_kanji_lexicon.json'];

const HEAVY_PREFIXES = ['/models/', '/ort/', '/espeak/', '/dict/'];
const STATIC_FILES = new Set([
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/logo.jpeg',
  OFFLINE_URL,
]);

/** Requests made by src/lib/asset-cache.ts carry this header and persist their own result. */
const APP_ASSET_HEADER = 'x-dugongin-asset';

/** With a cached page in hand, a slow network may only delay navigation this long. */
const NAV_NETWORK_TIMEOUT_MS = 4000;
/** Hashed Next.js chunks pile up with every deploy; keep the newest ones. */
const MAX_STATIC_CHUNKS = 120;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const [shell, assets] = await Promise.all([caches.open(SHELL_CACHE), caches.open(ASSET_CACHE)]);
      // allSettled: one missing file must not abort the whole install.
      await Promise.allSettled([
        ...SHELL_PRECACHE.map((url) => shell.add(url)),
        ...ASSET_PRECACHE.map((url) => assets.add(url)),
      ]);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Removes dugonginaja-v4, dugonginaja-assets-v1 and any other superseded bucket of ours.
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith('dugonginaja') && !OUR_CACHES.includes(name))
          .map((name) => caches.delete(name))
      );
      await deleteLegacyIndexedDb();
      await self.clients.claim();
    })()
  );
});

/** IndexedDB copy of the assets from the old triple-cache design. Never throws, never blocks activation. */
function deleteLegacyIndexedDb() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(LEGACY_IDB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      // A tab still running the old code holds it open; the browser finishes the delete once that tab closes.
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Never cache API answers or OAuth callbacks (they carry one-time codes).
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return;
  if (req.headers.has('range')) return;

  if (HEAVY_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(heavyAsset(event));
    return;
  }

  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(nextStaticChunk(event));
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(navigation(event));
    return;
  }

  if (STATIC_FILES.has(url.pathname)) {
    event.respondWith(staticFile(event));
  }
});

/** Cache-first. Immutable by contract: the bucket name carries the version. */
async function heavyAsset(event) {
  const req = event.request;
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;

  const res = await fetch(req);
  // The app's own downloads persist themselves (and report progress); everything else lands here:
  // Kuromoji's XHR, the eSpeak module import, anything fetched without the app header.
  if (res.status === 200 && !req.headers.has(APP_ASSET_HEADER)) {
    event.waitUntil(cache.put(req, res.clone()).catch(() => {}));
  }
  return res;
}

/** Cache-first for content-hashed chunks, trimmed so deploys do not grow the cache forever. */
async function nextStaticChunk(event) {
  const req = event.request;
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;

  const res = await fetch(req);
  if (res.status === 200) {
    event.waitUntil(
      cache
        .put(req, res.clone())
        .then(() => trimStaticChunks(cache))
        .catch(() => {})
    );
  }
  return res;
}

async function trimStaticChunks(cache) {
  const keys = (await cache.keys()).filter((r) => new URL(r.url).pathname.startsWith('/_next/static/'));
  // keys() is in insertion order: drop the oldest first.
  const excess = keys.length - MAX_STATIC_CHUNKS;
  for (let i = 0; i < excess; i++) await cache.delete(keys[i]);
}

async function staticFile(event) {
  const req = event.request;
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res.status === 200) event.waitUntil(cache.put(req, res.clone()).catch(() => {}));
  return res;
}

/** The cache key of a page: its pathname. Unknown routes (404s, /auth/*) are never stored. */
function shellKey(url) {
  if (url.pathname === '/') {
    // `/?mode=dokumen` is a legacy deep link the middleware redirects: not the Welcome page.
    return url.search === '' ? '/' : null;
  }
  const path = url.pathname.replace(/\/$/, '');
  return APP_ROUTES.includes(path) ? path : null;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Network-first navigation. A cached copy is only a safety net: it is served when the network fails,
 * answers 5xx, or takes longer than NAV_NETWORK_TIMEOUT_MS (the fresh page still lands in the cache).
 */
async function navigation(event) {
  const req = event.request;
  const url = new URL(req.url);
  const key = shellKey(url);
  const cache = await caches.open(SHELL_CACHE);
  const cached = key ? await cache.match(key, { ignoreVary: true }) : null;

  const pendingWrites = [];
  const network = fetch(req).then((res) => {
    if (key && res.ok && !res.redirected) {
      pendingWrites.push(cache.put(key, res.clone()).catch(() => {}));
    }
    return res;
  });
  // Keep the worker alive until the page is stored, even if the timeout already answered.
  event.waitUntil(network.then(() => Promise.all(pendingWrites), () => {}));

  try {
    const res = cached
      ? await Promise.race([network, wait(NAV_NETWORK_TIMEOUT_MS).then(() => null)])
      : await network;
    if (cached && (!res || res.status >= 500)) return cached;
    return res;
  } catch {
    return offlineResponse(cache, url, cached);
  }
}

/** Best offline answer: the exact page, its section's shell, the Welcome shell, then the static offline page. */
async function offlineResponse(cache, url, exact) {
  if (exact) return exact;

  const isStage = url.pathname.startsWith('/karaoke/');
  const fallbackKeys = isStage ? ['/karaoke', '/'] : url.pathname.startsWith('/auth/') ? [] : ['/'];
  for (const k of fallbackKeys) {
    const hit = await cache.match(k, { ignoreVary: true });
    if (hit) return hit;
  }

  const offline = await cache.match(OFFLINE_URL);
  return (
    offline ||
    new Response('Kamu sedang offline. Sambungkan internet lalu muat ulang halaman ini.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  );
}
