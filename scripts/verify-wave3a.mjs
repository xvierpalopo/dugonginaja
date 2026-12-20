import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';

const ROOT = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dugong-wave3a-test-'));

function compileToCjs(relFiles) {
  for (const rel of relFiles) {
    const srcPath = path.join(ROOT, rel);
    const outPath = path.join(tmpDir, rel.replace(/\.ts$/, '.cjs'));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    let code = fs.readFileSync(srcPath, 'utf8');
    code = code.replace(/from\s+['"]@dugongin\/phonetic-engine\/([^'"]+)['"]/g, (_, target) => {
      const targetOut = path.join(tmpDir, 'packages', 'phonetic-engine', 'src', target.replace(/\.ts$/, ''));
      let relReq = path.relative(path.dirname(outPath), targetOut).replace(/\\/g, '/');
      if (!relReq.startsWith('.')) relReq = `./${relReq}`;
      return `from '${relReq}'`;
    });
    code = code.replace(/from\s+['"]@\/([^'"]+)['"]/g, (_, target) => {
      const targetOut = path.join(tmpDir, 'apps', 'dugonginaja', 'src', target.replace(/\.ts$/, ''));
      let relReq = path.relative(path.dirname(outPath), targetOut).replace(/\\/g, '/');
      if (!relReq.startsWith('.')) relReq = `./${relReq}`;
      return `from '${relReq}'`;
    });
    const transpiled = ts.transpileModule(code, {
      fileName: srcPath,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
    });
    let js = transpiled.outputText;
    js = js.replace(/require\((['"])(\.[^'"]+)\1\)/g, (full, quote, reqPath) => {
      if (reqPath.endsWith('.cjs') || reqPath.endsWith('.json')) return full;
      const absCandidate = path.resolve(path.dirname(outPath), `${reqPath}.cjs`);
      if (
        fs.existsSync(absCandidate) ||
        relFiles.some((f) => path.resolve(tmpDir, f.replace(/\.ts$/, '.cjs')) === absCandidate)
      ) {
        return `require(${quote}${reqPath}.cjs${quote})`;
      }
      const absIndex = path.resolve(path.dirname(outPath), reqPath, 'index.cjs');
      if (relFiles.some((f) => path.resolve(tmpDir, f.replace(/\.ts$/, '.cjs')) === absIndex)) {
        return `require(${quote}${reqPath}/index.cjs${quote})`;
      }
      return full;
    });
    fs.writeFileSync(outPath, js, 'utf8');
  }
}

const files = [
  'packages/phonetic-engine/src/types.ts',
  'apps/dugonginaja/src/lib/types.ts',
  'apps/dugonginaja/src/lib/lyrics/sanitize-title.ts',
  'apps/dugonginaja/src/lib/spotify-capability.ts',
  'apps/dugonginaja/src/lib/recommendations/catalog.ts',
  'apps/dugonginaja/src/lib/recommendations/engine.ts',
];

try {
  compileToCjs(files);
  const req = createRequire(import.meta.url);
  const cap = req(path.join(tmpDir, 'apps/dugonginaja/src/lib/spotify-capability.cjs'));
  const catalog = req(path.join(tmpDir, 'apps/dugonginaja/src/lib/recommendations/catalog.cjs'));
  const engine = req(path.join(tmpDir, 'apps/dugonginaja/src/lib/recommendations/engine.cjs'));

  // --- 1. spotify-capability.ts state machine tests ---
  const desktopPremiumReady = cap.resolveSpotifyCapability({
    isConnected: true,
    product: 'premium',
    isPremium: true,
    isDesktop: true,
    emeSupported: true,
    sdkFailed: false,
  });
  assert.equal(desktopPremiumReady.mode, 'spotify-premium-desktop');
  assert.equal(desktopPremiumReady.audioEngine, 'spotify-sdk');
  assert.equal(desktopPremiumReady.canUseSpotifySdk, true);
  assert.equal(desktopPremiumReady.libraryEnabled, true);
  assert.equal(desktopPremiumReady.badgeLabel, 'Spotify Premium');

  const desktopPremiumFallback = cap.resolveSpotifyCapability({
    isConnected: true,
    product: 'premium',
    isPremium: true,
    isDesktop: true,
    emeSupported: true,
    sdkFailed: true,
  });
  assert.equal(desktopPremiumFallback.mode, 'spotify-premium-desktop');
  assert.equal(desktopPremiumFallback.audioEngine, 'youtube');
  assert.equal(desktopPremiumFallback.canUseSpotifySdk, false);
  assert.equal(desktopPremiumFallback.libraryEnabled, true);

  const desktopPremiumNoEme = cap.resolveSpotifyCapability({
    isConnected: true,
    product: 'premium',
    isPremium: true,
    isDesktop: true,
    emeSupported: false,
  });
  assert.equal(desktopPremiumNoEme.audioEngine, 'youtube');
  assert.equal(desktopPremiumNoEme.canUseSpotifySdk, false);

  const desktopFree = cap.resolveSpotifyCapability({
    isConnected: true,
    product: 'free',
    isPremium: false,
    isDesktop: true,
    emeSupported: true,
  });
  assert.equal(desktopFree.mode, 'spotify-free');
  assert.equal(desktopFree.audioEngine, 'youtube');
  assert.equal(desktopFree.canUseSpotifySdk, false);
  assert.equal(desktopFree.libraryEnabled, true);
  assert.match(desktopFree.badgeLabel, /Free/i);

  const mobileIosPremium = cap.resolveSpotifyCapability({
    isConnected: true,
    product: 'premium',
    isPremium: true,
    isDesktop: cap.detectIsDesktopBrowser({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
      platform: 'iPhone',
      maxTouchPoints: 5,
    }),
  });
  assert.equal(mobileIosPremium.mode, 'spotify-mobile');
  assert.equal(mobileIosPremium.audioEngine, 'youtube');
  assert.equal(mobileIosPremium.canUseSpotifySdk, false);
  assert.equal(mobileIosPremium.libraryEnabled, true);
  assert.match(mobileIosPremium.badgeLabel, /Browser HP/i);

  const mobileIpadOsDesktopUa = cap.detectIsDesktopBrowser({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    platform: 'MacIntel',
    maxTouchPoints: 5,
  });
  assert.equal(mobileIpadOsDesktopUa, false, 'iPadOS Safari with MacIntel UA must be treated as mobile');

  const mobileAndroidFree = cap.resolveSpotifyCapability({
    isConnected: true,
    product: 'free',
    isPremium: false,
    isDesktop: cap.detectIsDesktopBrowser({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)',
      platform: 'Linux armv8l',
      maxTouchPoints: 5,
    }),
  });
  assert.equal(mobileAndroidFree.mode, 'spotify-mobile');
  assert.equal(mobileAndroidFree.audioEngine, 'youtube');
  assert.equal(mobileAndroidFree.libraryEnabled, true);

  const guest = cap.resolveSpotifyCapability({
    isConnected: false,
    isDesktop: true,
  });
  assert.equal(guest.mode, 'guest-youtube');
  assert.equal(guest.audioEngine, 'youtube');
  assert.equal(guest.canUseSpotifySdk, false);
  assert.equal(guest.libraryEnabled, false);
  assert.equal(guest.badgeLabel, 'Mode YouTube');

  const devModeBlocked = cap.resolveSpotifyCapability({
    isConnected: true,
    product: 'premium',
    isPremium: true,
    isDesktop: true,
    devModeBlocked: true,
  });
  assert.equal(devModeBlocked.mode, 'guest-youtube');
  assert.equal(devModeBlocked.audioEngine, 'youtube');
  assert.equal(devModeBlocked.libraryEnabled, false);

  const devModeErr = cap.classifySpotifyAuthError({
    status: 403,
    message: 'Check settings on developer.spotify.com/dashboard, the user may not be registered.',
  });
  assert.equal(devModeErr.kind, 'dev-mode-forbidden');
  assert.equal(devModeErr.isDevMode403, true);
  assert.match(devModeErr.message, /YouTube/i);

  assert.equal(cap.SPOTIFY_PRE_LOGIN_NOTES.length, 3);
  console.log('PASS: spotify-capability state machine & error classification');

  // --- 2. Guardrail check: zero React/Next imports in packages/phonetic-engine/src, app lib & workers ---
  const scanPure = (dir, strictEngine = false) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) scanPure(full, strictEngine);
      else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
        const txt = fs.readFileSync(full, 'utf8');
        const re = strictEngine
          ? /from\s+['"](?:react|react-dom|next|framer-motion|node:[^'"]*)(?:\/[^'"]*)?['"]/
          : /from\s+['"](?:react|next)(?:\/[^'"]*)?['"]/;
        assert.doesNotMatch(
          txt,
          re,
          `Forbidden framework/node import in ${full}`
        );
      }
    }
  };
  scanPure(path.join(ROOT, 'packages/phonetic-engine/src'), true);
  scanPure(path.join(ROOT, 'apps/dugonginaja/src/lib'));
  scanPure(path.join(ROOT, 'apps/dugonginaja/src/workers'));
  console.log('PASS: packages/phonetic-engine/src (incl. framer-motion/node:*), apps/dugonginaja/src/lib & src/workers remain pure');

  // --- 3. recommendations/engine.ts tests ---
  const makeTrack = (id, title, artist, durationSeconds = 200) => ({
    id,
    uri: `spotify:track:${id}`,
    title,
    artist,
    album: 'Test Album',
    durationSeconds,
    artworkUrl: `https://example.com/${id}.jpg`,
  });

  // 3a. Deduplication (same ID & normalized artist+title variants)
  const deduped = engine.deduplicateTracks([
    {
      id: 'sp:1',
      title: 'Idol (Official Audio)',
      artist: 'YOASOBI',
      durationSeconds: 226,
      artworkUrl: null,
      spotifyUri: 'spotify:track:1',
      lang: 'ja',
      langBucket: 'ja',
      reason: 'A',
      score: 40,
      source: 'spotify-recent',
    },
    {
      id: 'sp:2',
      title: 'Idol',
      artist: 'YOASOBI',
      durationSeconds: 226,
      artworkUrl: 'https://example.com/idol.jpg',
      spotifyUri: 'spotify:track:2',
      lang: 'ja',
      langBucket: 'ja',
      reason: 'B',
      score: 60,
      source: 'spotify-top-short',
    },
    {
      id: 'sp:1',
      title: 'Idol',
      artist: 'YOASOBI',
      durationSeconds: 226,
      artworkUrl: null,
      spotifyUri: 'spotify:track:1',
      lang: 'ja',
      langBucket: 'ja',
      reason: 'C',
      score: 10,
      source: 'spotify-saved',
    },
  ]);
  assert.equal(deduped.length, 1, 'Duplicate ID and normalized title/artist must collapse into 1 track');
  assert.equal(deduped[0].score, 60);
  assert.equal(deduped[0].reason, 'B');
  assert.equal(deduped[0].artworkUrl, 'https://example.com/idol.jpg');

  // 3b. Anti-repeat penalty + Artist diversity cap (max 2 per artist per shelf) + fresh exploration
  const now = new Date('2026-12-19T12:00:00Z');
  const spotifyResult = engine.buildRecommendations({
    isSpotifyConnected: true,
    now,
    maxPerShelf: 6,
    maxPerArtist: 2,
    localHistory: [
      {
        title: 'Yoru ni Kakeru - YOASOBI',
        mode: 'karaoke',
        updatedAt: now.getTime() - 2 * 60 * 60 * 1000, // 2 hours ago
      },
    ],
    spotifyData: {
      topShort: [
        makeTrack('y1', 'Yoru ni Kakeru', 'YOASOBI'),
        makeTrack('y2', 'Idol', 'YOASOBI'),
        makeTrack('y3', 'Racing Into The Night', 'YOASOBI'),
        makeTrack('y4', 'Monster', 'YOASOBI'),
        makeTrack('k1', 'Super Shy', 'NewJeans'),
        makeTrack('k2', 'Ditto', 'NewJeans'),
        makeTrack('k3', 'Hype Boy', 'NewJeans'),
        makeTrack('i1', 'Hati-Hati di Jalan', 'Tulus'),
      ],
      topMedium: [
        makeTrack('b1', 'Yellow', 'Coldplay'),
        makeTrack('j1', 'Lemon', 'Kenshi Yonezu'),
      ],
      recentlyPlayed: [makeTrack('y1', 'Yoru ni Kakeru', 'YOASOBI')],
      savedTracks: [
        makeTrack('i2', 'Monokrom', 'Tulus'),
        makeTrack('e1', 'Fix You', 'Coldplay'),
      ],
      topArtists: [
        { id: 'a1', name: 'YOASOBI' },
        { id: 'a2', name: 'NewJeans' },
      ],
      artistExploreTracks: [
        // Must be filtered OUT of Eksplorasi because already in topShort / recent
        makeTrack('y1', 'Yoru ni Kakeru', 'YOASOBI'),
        makeTrack('k1', 'Super Shy', 'NewJeans'),
        // Fresh tracks from top artists: must appear in Eksplorasi
        makeTrack('y5', 'Gunjou', 'YOASOBI'),
        makeTrack('y6', 'Kaibutsu', 'YOASOBI'),
        makeTrack('k4', 'ETA', 'NewJeans'),
        makeTrack('k5', 'OMG', 'NewJeans'),
      ],
      partialFailure: false,
    },
  });

  assert.equal(spotifyResult.mode, 'spotify');
  assert.equal(spotifyResult.shelves.length, 3);
  assert.equal(spotifyResult.shelves[0].title, 'Pas Buat Kamu Nyanyiin');
  assert.equal(spotifyResult.shelves[1].title, 'Eksplorasi Mirip Seleramu');
  assert.equal(spotifyResult.shelves[2].title, 'Seru Buat Latihan Pelafalan');

  for (const shelf of spotifyResult.shelves) {
    assert.ok(shelf.tracks.length > 0 && shelf.tracks.length <= 6);
    const counts = new Map();
    for (const t of shelf.tracks) {
      const k = engine.normalizeTrackArtistKey(t.artist);
      counts.set(k, (counts.get(k) ?? 0) + 1);
      assert.ok(
        counts.get(k) <= 2,
        `Shelf ${shelf.id} exceeded max 2 per artist for ${k}: ${counts.get(k)}`
      );
    }
  }

  // Anti-repeat check: Yoru ni Kakeru (played 2h ago) must NOT rank #1 ahead of Idol
  const personalIds = spotifyResult.shelves[0].tracks.map((t) => t.id);
  assert.notEqual(
    personalIds[0],
    'sp:y1',
    'Recently played track in local history should be penalized by anti-repeat'
  );

  // Exploration freshness check: Gunjou / ETA should appear, Yoru ni Kakeru / Super Shy must NOT
  const exploreIds = new Set(spotifyResult.shelves[1].tracks.map((t) => t.id));
  assert.equal(exploreIds.has('sp:y1'), false, 'Exploration must exclude recently played tracks');
  assert.equal(exploreIds.has('sp:k1'), false, 'Exploration must exclude topShort tracks');
  assert.ok(
    exploreIds.has('sp:y5') || exploreIds.has('sp:k4'),
    'Exploration should include fresh tracks from favorite artists'
  );

  // 3c. Partial failure & empty Spotify account graceful fallback
  const partialSpotify = engine.buildRecommendations({
    isSpotifyConnected: true,
    now,
    spotifyData: {
      topShort: [],
      topMedium: [],
      recentlyPlayed: [makeTrack('r1', 'Dynamite', 'BTS')],
      savedTracks: [],
      topArtists: [],
      artistExploreTracks: [],
      partialFailure: true,
    },
  });
  assert.equal(partialSpotify.mode, 'spotify');
  assert.equal(partialSpotify.degraded, true);
  assert.ok(partialSpotify.shelves.every((s) => s.tracks.length === 6));

  const emptySpotify = engine.buildRecommendations({
    isSpotifyConnected: true,
    now,
    spotifyData: {
      topShort: [],
      topMedium: [],
      recentlyPlayed: [],
      savedTracks: [],
      topArtists: [],
      artistExploreTracks: [],
      partialFailure: true,
    },
  });
  assert.equal(emptySpotify.mode, 'guest');
  assert.equal(emptySpotify.degraded, true);
  assert.ok(emptySpotify.shelves.every((s) => s.tracks.length === 6));

  // 3d. Guest daily seeded rotation determinism (local calendar day)
  const day1A = engine.buildRecommendations({
    isSpotifyConnected: false,
    now: new Date(2026, 11, 19, 8, 0, 0),
  });
  const day1B = engine.buildRecommendations({
    isSpotifyConnected: false,
    now: new Date(2026, 11, 19, 23, 59, 0),
  });
  const day2 = engine.buildRecommendations({
    isSpotifyConnected: false,
    now: new Date(2026, 11, 20, 8, 0, 0),
  });
  assert.deepEqual(
    day1A.shelves.map((s) => s.tracks.map((t) => t.id)),
    day1B.shelves.map((s) => s.tracks.map((t) => t.id)),
    'Guest recommendations must be deterministic within the same day'
  );
  assert.notDeepEqual(
    day1A.shelves.map((s) => s.tracks.map((t) => t.id)),
    day2.shelves.map((s) => s.tracks.map((t) => t.id)),
    'Guest recommendations must rotate on a different day'
  );
  assert.ok(catalog.CURATED_CATALOG.length >= 20);
  console.log('PASS: recommendations/engine.ts dedupe, anti-repeat, artist cap, fallback, daily seed');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
