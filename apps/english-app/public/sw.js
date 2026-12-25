/*
 * English App service worker.
 *
 * Dual-cache buckets isolated from DugonginAja:
 *  - ASSET_CACHE: core phonetic engine assets (/models/, /ort/, /espeak/). No Kuromoji /dict/ or soramimi.
 *    Must stay in sync with configureAssetCache() in src/lib/phonetic-worker.ts.
 *  - SHELL_CACHE: app routes, Next.js static chunks, and small static assets.
 */
const ASSET_CACHE = 'englishapp-assets-v1';
const SHELL_CACHE = 'englishapp-shell-v7';
/** Recorded voices, one by one as they are played. Filled by src/lib/voice-clips.ts, only kept alive here. */
const AUDIO_CACHE = 'englishapp-audio-v1';
const OUR_CACHES = [ASSET_CACHE, SHELL_CACHE, AUDIO_CACHE];

const APP_ROUTES = ['/', '/learn', '/lagu', '/lagu/ko-blueming', '/lagu/ja-lemon', '/lagu/en-yellow', '/ulangan', '/practice', '/quests', '/shop', '/profile', '/settings', '/leaderboard', '/tentang', '/panduan', '/privasi', '/bantuan'];
const OFFLINE_URL = '/offline.html';

const SHELL_PRECACHE = [
  ...APP_ROUTES,
  OFFLINE_URL,
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
];
const ASSET_PRECACHE = ['/models/phoneme_meta.json'];

const HEAVY_PREFIXES = ['/models/', '/ort/', '/espeak/'];
const STATIC_FILES = new Set([
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  OFFLINE_URL,
]);

/** Matches X-EnglishApp-Asset sent by @dugongin/phonetic-engine asset-cache. */
const APP_ASSET_HEADER = 'x-englishapp-asset';

/** Network-first navigation timeout before falling back to a cached shell. */
const NAV_NETWORK_TIMEOUT_MS = 4000;
const MAX_STATIC_CHUNKS = 120;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const [shell, assets] = await Promise.all([
        caches.open(SHELL_CACHE),
        caches.open(ASSET_CACHE),
      ]);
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
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith('englishapp') && !OUR_CACHES.includes(name))
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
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

async function heavyAsset(event) {
  const req = event.request;
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;

  const res = await fetch(req);
  // Dedupe: requests with X-EnglishApp-Asset are persisted directly by asset-cache.ts.
  if (res.status === 200 && !req.headers.has(APP_ASSET_HEADER)) {
    event.waitUntil(cache.put(req, res.clone()).catch(() => {}));
  }
  return res;
}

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
  const keys = (await cache.keys()).filter((r) =>
    new URL(r.url).pathname.startsWith('/_next/static/')
  );
  const excess = keys.length - MAX_STATIC_CHUNKS;
  for (let i = 0; i < excess; i++) {
    await cache.delete(keys[i]);
  }
}

async function staticFile(event) {
  const req = event.request;
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res.status === 200) {
    event.waitUntil(cache.put(req, res.clone()).catch(() => {}));
  }
  return res;
}

function shellKey(url) {
  if (url.pathname === '/') {
    return url.search === '' ? '/' : null;
  }
  const normalized = url.pathname.replace(/\/$/, '');
  if (APP_ROUTES.includes(normalized)) return normalized;
  if (/^\/learn\/[a-z0-9-]+$/i.test(normalized)) return normalized;
  return null;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

async function offlineResponse(cache, url, exact) {
  if (exact) return exact;

  const fallbackKeys = url.pathname.startsWith('/learn/') ? ['/'] : ['/'];
  for (const key of fallbackKeys) {
    const hit = await cache.match(key, { ignoreVary: true });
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
