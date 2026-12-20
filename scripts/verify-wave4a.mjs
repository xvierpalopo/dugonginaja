import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import ts from 'typescript';

const ROOT = process.cwd();
const SORAMIMI_DIR = path.join(ROOT, 'apps', 'dugonginaja', 'public', 'models', 'soramimi');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dugong-wave4a-test-'));

const COMPILE_FILES = [
  'packages/phonetic-engine/src/types.ts',
  'packages/phonetic-engine/src/asset-progress.ts',
  'packages/phonetic-engine/src/asset-url.ts',
  'packages/phonetic-engine/src/asset-cache.ts',
  'packages/phonetic-engine/src/ml/syllabifier.ts',
  'packages/phonetic-engine/src/g2p/detector.ts',
  'packages/phonetic-engine/src/g2p/korean.ts',
  'packages/phonetic-engine/src/g2p/espeak.ts',
  'packages/phonetic-engine/src/g2p/japanese.ts',
  'packages/phonetic-engine/src/g2p/chinese.ts',
  'packages/phonetic-engine/src/g2p/thai.ts',
  'packages/phonetic-engine/src/g2p/filipino.ts',
  'packages/phonetic-engine/src/phonetics/targets/ipa-syllables.ts',
  'packages/phonetic-engine/src/phonetics/targets/toIndonesian.ts',
  'packages/phonetic-engine/src/phonetics/targets/toRomaji.ts',
  'packages/phonetic-engine/src/phonetics/soramimi.ts',
  'apps/dugonginaja/src/lib/types.ts',
  'apps/dugonginaja/src/lib/translate/provider.ts',
];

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
      if (relFiles.some((f) => path.resolve(tmpDir, f.replace(/\.ts$/, '.cjs')) === absCandidate)) {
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

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const VOICE_TAG_RE = /\([a-zA-Z0-9_-]{1,12}\)/g;
function stripTags(s) {
  return s.replace(VOICE_TAG_RE, '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
}

try {
  compileToCjs(COMPILE_FILES);
  const req = createRequire(import.meta.url);
  const load = (rel) => req(path.join(tmpDir, rel.replace(/\.ts$/, '.cjs')));

  const {
    DEFAULT_GEMINI_MODEL,
    createGeminiProvider,
    createTranslationService,
    LruCache,
  } = load('apps/dugonginaja/src/lib/translate/provider.ts');
  const { detectLatinClauseLang, segmentLineForAutoDetect } = load('packages/phonetic-engine/src/g2p/detector.ts');
  const {
    SORAMIMI_TARGET_CHOICES,
    indexSoramimiLexicon,
    convertWordIpasToSoramimi,
    findSoramimiCandidates,
  } = load('packages/phonetic-engine/src/phonetics/soramimi.ts');
  const { phonemizeKoreanWord } = load('packages/phonetic-engine/src/g2p/korean.ts');
  const { katakanaToIpa } = load('packages/phonetic-engine/src/g2p/japanese.ts');

  // -------------------------------------------------------------------------
  // 1. Architecture & guardrails check
  // -------------------------------------------------------------------------
  const pureFiles = [
    ...walkFiles(path.join(ROOT, 'packages/phonetic-engine/src')),
    ...walkFiles(path.join(ROOT, 'apps/dugonginaja/src/lib')),
    ...walkFiles(path.join(ROOT, 'apps/dugonginaja/src/workers')),
  ];
  const forbiddenImportRe = /(?:from|require\()\s*['"](?:react|react-dom|next(?:\/[^'"]*)?)['"]/i;
  for (const file of pureFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      forbiddenImportRe.test(content),
      false,
      `Forbidden React/Next.js import in ${path.relative(ROOT, file)}`
    );
  }
  const swText = fs.readFileSync(path.join(ROOT, 'apps/dugonginaja/public/sw.js'), 'utf8');
  assert.equal(swText.includes('soramimi'), false, 'public/sw.js must NOT precache soramimi');
  assert.ok(fs.existsSync(path.join(ROOT, '.env.example')), 'Missing .env.example');
  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.match(envExample, /^GEMINI_API_KEY=$/m, '.env.example must list empty GEMINI_API_KEY=');
  assert.match(
    envExample,
    /^GEMINI_TRANSLATE_MODEL=gemini-3\.5-flash-lite$/m,
    '.env.example must document GEMINI_TRANSLATE_MODEL=gemini-3.5-flash-lite'
  );
  const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(Boolean(pkgJson.dependencies?.['@google/genai']), false, 'Must not add Gemini npm SDK');
  assert.equal(Boolean(pkgJson.dependencies?.['@google/generative-ai']), false, 'Must not add legacy Gemini SDK');
  console.log(`[PASS] Guardrails: 0 React/Next imports across ${pureFiles.length} pure files, no SW precache, clean .env.example, no Gemini npm pkg`);

  // -------------------------------------------------------------------------
  // 2. Gemini contextual translate + fallback + cooldown + redaction tests
  // -------------------------------------------------------------------------
  console.log('\n=== 1. GEMINI TRANSLATE & CIRCUIT-BREAKER TESTS ===');
  const FAKE_KEY = 'FAKE_TEST_GEMINI_KEY_987654';
  assert.equal(DEFAULT_GEMINI_MODEL, 'gemini-3.5-flash-lite');
  assert.equal(createGeminiProvider(undefined).isAvailable(), false);
  assert.equal(createGeminiProvider('   ').isAvailable(), false);

  // 2a. Successful contextual JSON translation (header auth, NO key in URL, blank line & batching)
  const capturedCalls = [];
  const geminiOk = createGeminiProvider(FAKE_KEY, {
    model: 'gemini-3.5-flash-lite',
    fetchImpl: async (url, init) => {
      capturedCalls.push({ url: String(url), init });
      assert.equal(String(url).includes(FAKE_KEY), false, 'API key must NEVER be in URL query string');
      assert.equal(
        String(url),
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'
      );
      assert.equal(init.method, 'POST');
      assert.equal(init.headers['x-goog-api-key'], FAKE_KEY);
      const parsedBody = JSON.parse(init.body);
      assert.equal(parsedBody.generationConfig.responseMimeType, 'application/json');
      assert.equal(parsedBody.generationConfig.temperature, 0.2);
      assert.ok(parsedBody.generationConfig.responseSchema, 'Must send responseSchema');
      const items = JSON.parse(parsedBody.contents[0].parts[0].text);
      const reply = items.map((it) => ({
        index: it.index,
        text: it.text.trim() === '' ? '' : it.text === 'la la la' ? 'la la la' : `ID:${it.text}`,
      }));
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }],
          };
        },
      };
    },
  });

  // Direct batch with blank line + vocalization + >40 lines (45 lines -> 2 batches)
  const batch45 = Array.from({ length: 45 }, (_, i) =>
    i === 2 ? '' : i === 5 ? 'la la la' : `Line ${i}`
  );
  const directOut = await geminiOk.translateBatch({
    texts: batch45,
    sourceLang: 'en-us',
    targetLang: 'id',
  });
  assert.equal(capturedCalls.length, 2, '45 lines must split into 2 batches (max 40 per batch)');
  assert.equal(directOut.length, 45);
  assert.equal(directOut[2], '');
  assert.equal(directOut[5], 'la la la');
  assert.equal(directOut[44], 'ID:Line 44');

  // Via translation service + cache reuse
  let gtxCalled = 0;
  const okSvc = createTranslationService({
    cache: new LruCache(500),
    providers: [
      geminiOk,
      {
        id: 'google-gtx',
        isAvailable: () => true,
        async translateBatch(r) {
          gtxCalled += 1;
          return r.texts.map((t) => `GTX:${t}`);
        },
      },
    ],
  });
  const okRes = await okSvc.translate({
    texts: ['Hold me close', '', 'la la la'],
    sourceLang: 'en',
    targetLang: 'id',
  });
  assert.equal(okRes.provider, 'gemini');
  assert.deepEqual(okRes.translations, ['ID:Hold me close', '', 'la la la']);
  assert.equal(gtxCalled, 0);

  // 2b. Empty key falls back cleanly to google-gtx
  const emptyKeySvc = createTranslationService({
    providers: [
      createGeminiProvider(''),
      {
        id: 'google-gtx',
        isAvailable: () => true,
        async translateBatch(r) {
          gtxCalled += 1;
          return r.texts.map((t) => `GTX:${t}`);
        },
      },
    ],
  });
  const emptyRes = await emptyKeySvc.translate({
    texts: ['Hello'],
    sourceLang: 'en',
    targetLang: 'id',
  });
  assert.equal(emptyRes.provider, 'google-gtx');
  assert.deepEqual(emptyRes.translations, ['GTX:Hello']);
  assert.equal(gtxCalled, 1);

  // 2c. HTTP 429 trips 60s circuit breaker so next call skips Gemini instantly
  let clock = 1_000_000;
  let gemini429Calls = 0;
  const gemini429 = createGeminiProvider(FAKE_KEY, {
    now: () => clock,
    fetchImpl: async () => {
      gemini429Calls += 1;
      return { ok: false, status: 429, async json() { return {}; } };
    },
  });
  const cbSvc = createTranslationService({
    providers: [
      gemini429,
      {
        id: 'google-gtx',
        isAvailable: () => true,
        async translateBatch(r) {
          return r.texts.map((t) => `GTX:${t}`);
        },
      },
    ],
  });
  const r1 = await cbSvc.translate({ texts: ['First line'], sourceLang: 'en', targetLang: 'id' });
  assert.equal(r1.provider, 'google-gtx');
  assert.equal(gemini429Calls, 1);
  assert.equal(gemini429.isAvailable(), false, '429 must start 60s cooldown');
  clock += 30_000;
  assert.equal(gemini429.isAvailable(), false, 'Still in cooldown at +30s');
  const r2 = await cbSvc.translate({ texts: ['Second line'], sourceLang: 'en', targetLang: 'id' });
  assert.equal(r2.provider, 'google-gtx');
  assert.equal(gemini429Calls, 1, 'Gemini must be skipped while cooling down');
  clock += 31_000;
  assert.equal(gemini429.isAvailable(), true, 'Cooldown should expire after 60s');

  // 2d. HTTP 401/403 trips 5m cooldown and never leaks key in error
  let authClock = 2_000_000;
  const gemini403 = createGeminiProvider(FAKE_KEY, {
    now: () => authClock,
    fetchImpl: async () => ({
      ok: false,
      status: 403,
      async json() { return { error: { message: `bad ${FAKE_KEY}` } }; },
    }),
  });
  const authOnlySvc = createTranslationService({ providers: [gemini403] });
  const authRes = await authOnlySvc.translate({ texts: ['Secret test'], sourceLang: 'en', targetLang: 'id' });
  assert.equal(authRes.provider, 'none');
  assert.equal(authRes.fallback, true);
  assert.equal((authRes.error ?? '').includes(FAKE_KEY), false, 'API key must NEVER leak in error');
  assert.equal(gemini403.isAvailable(), false);
  authClock += 299_000;
  assert.equal(gemini403.isAvailable(), false, '403 cooldown must last 5 minutes');
  authClock += 2_000;
  assert.equal(gemini403.isAvailable(), true, '403 cooldown expires after 5m');

  // 2d-2. HTTP 503 overload falls back immediately with short cooldown (<= 15s)
  let overloadClock = 3_000_000;
  let overloadCalls = 0;
  const gemini503 = createGeminiProvider(FAKE_KEY, {
    now: () => overloadClock,
    fetchImpl: async () => {
      overloadCalls += 1;
      return { ok: false, status: 503, async json() { return {}; } };
    },
  });
  const overloadSvc = createTranslationService({
    providers: [
      gemini503,
      {
        id: 'google-gtx',
        isAvailable: () => true,
        async translateBatch(r) { return r.texts.map((t) => `GTX:${t}`); },
      },
    ],
  });
  const o1 = await overloadSvc.translate({ texts: ['Overload line'], sourceLang: 'en', targetLang: 'id' });
  assert.equal(o1.provider, 'google-gtx');
  assert.equal(overloadCalls, 1);
  overloadClock += 15_000;
  assert.equal(gemini503.isAvailable(), true, '503 cooldown must expire within 15s');

  // 2e. Timeout & redaction on thrown fetch error containing key
  const geminiTimeout = createGeminiProvider(FAKE_KEY, {
    timeoutMs: 30,
    fetchImpl: (_url, init) =>
      new Promise((_, reject) => {
        init.signal.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      }),
  });
  const timeoutSvc = createTranslationService({
    providers: [
      geminiTimeout,
      {
        id: 'google-gtx',
        isAvailable: () => true,
        async translateBatch(r) { return r.texts.map((t) => `GTX:${t}`); },
      },
    ],
  });
  const timeoutRes = await timeoutSvc.translate({ texts: ['Slow line'], sourceLang: 'en', targetLang: 'id' });
  assert.equal(timeoutRes.provider, 'google-gtx');

  const geminiThrowKey = createGeminiProvider(FAKE_KEY, {
    fetchImpl: async () => {
      throw new Error(`network failure carrying ${FAKE_KEY}`);
    },
  });
  const leakSvc = createTranslationService({ providers: [geminiThrowKey] });
  const leakRes = await leakSvc.translate({ texts: ['Leak check'], sourceLang: 'en', targetLang: 'id' });
  assert.equal((leakRes.error ?? '').includes(FAKE_KEY), false, 'Caught error must redact API key');
  assert.match(leakRes.error ?? '', /\[REDACTED\]/);

  // 2f. Array length mismatch falls back smoothly to google-gtx
  const geminiMismatch = createGeminiProvider(FAKE_KEY, {
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          candidates: [
            { content: { parts: [{ text: JSON.stringify([{ index: 0, text: 'Only one' }]) }] } },
          ],
        };
      },
    }),
  });
  const mismatchSvc = createTranslationService({
    providers: [
      geminiMismatch,
      {
        id: 'google-gtx',
        isAvailable: () => true,
        async translateBatch(r) { return r.texts.map((t) => `GTX:${t}`); },
      },
    ],
  });
  const mmRes = await mismatchSvc.translate({
    texts: ['One', 'Two'],
    sourceLang: 'en',
    targetLang: 'id',
  });
  assert.equal(mmRes.provider, 'google-gtx');
  assert.deepEqual(mmRes.translations, ['GTX:One', 'GTX:Two']);

  console.log('[PASS] Gemini auth header, 40-line batching, blank preservation, 429/403 cooldown, timeout, mismatch fallback, and key redaction all passed');

  // -------------------------------------------------------------------------
  // 3. Detector adversarial suite (24 cases across all 7 Latin languages)
  // -------------------------------------------------------------------------
  console.log('\n=== 2. DETECTOR ADVERSARIAL SUITE (7 LATIN LANGUAGES) ===');
  const detectorCases = [
    // Indonesian short everyday & ambiguous collisions
    { text: 'ayam sayur', expect: 'id' },
    { text: 'ayam goreng', expect: 'id' },
    { text: 'nasi padang', expect: 'id' },
    { text: 'kopi susu', expect: 'id' },
    { text: 'bakso urat', expect: 'id' },
    { text: 'es teh manis', expect: 'id' },
    { text: 'aku sayang kamu', expect: 'id' },
    { text: 'makan malam di rumah', expect: 'id' },
    { text: 'menggoreng tempe', expect: 'id' },
    { text: 'terbangun di pagi hari', expect: 'id' },
    // Tagalog
    { text: 'mahal kita', expect: 'tl' },
    { text: 'sayang naman', expect: 'tl' },
    { text: 'ako ay masaya', expect: 'tl' },
    // Spanish
    { text: 'es la vida', expect: 'es' },
    { text: 'te quiero mucho', expect: 'es' },
    // German
    { text: 'es ist gut', expect: 'de' },
    { text: 'ich liebe dich', expect: 'de' },
    // Italian
    { text: 'di notte', expect: 'it' },
    { text: 'ti amo', expect: 'it' },
    // French
    { text: "c'est la vie", expect: 'fr-fr' },
    { text: "est-ce que tu m'aimes", expect: 'fr-fr' },
    // English
    { text: 'ice tea', expect: 'en-us' },
    { text: 'fried chicken', expect: 'en-us' },
    { text: 'i love you', expect: 'en-us' },
  ];

  for (const tc of detectorCases) {
    const clauseLang = detectLatinClauseLang(tc.text);
    const segments = segmentLineForAutoDetect(tc.text, 'auto');
    const segLangs = [...new Set(segments.filter((s) => s.isWordLike).map((s) => s.lang))];
    assert.equal(clauseLang, tc.expect, `detectLatinClauseLang("${tc.text}") expected ${tc.expect}, got ${clauseLang}`);
    assert.deepEqual(segLangs, [tc.expect], `segmentLineForAutoDetect("${tc.text}") expected [${tc.expect}], got [${segLangs.join(', ')}]`);
  }
  console.log(`[PASS] ${detectorCases.length}/${detectorCases.length} adversarial detector cases passed across 7 Latin languages`);

  // -------------------------------------------------------------------------
  // 4. Soramimi frequency buckets, gzip budget, tie-breaking, & real outputs
  // -------------------------------------------------------------------------
  console.log('\n=== 3. SORAMIMI FREQUENCY RANKING & GZIP BUDGET ===');
  const lexicons = new Map();
  const sizeTable = [];
  for (const opt of SORAMIMI_TARGET_CHOICES) {
    const filePath = path.join(SORAMIMI_DIR, `${opt.id}.json`);
    const raw = fs.readFileSync(filePath, 'utf8');
    const data = JSON.parse(raw);
    assert.equal(data.v, 2, `Expected lexicon v2 with frequency buckets for ${opt.id}`);
    assert.equal(typeof data.f, 'string', `Missing compact frequency string f for ${opt.id}`);
    assert.equal(data.f.length, data.n, `Frequency string length mismatch for ${opt.id}`);
    assert.match(data.f, /^[0-9]+$/, `Frequency string must be digits 0-9 only for ${opt.id}`);

    const gzKB = Number((zlib.gzipSync(Buffer.from(raw, 'utf8')).byteLength / 1024).toFixed(1));
    assert.ok(gzKB <= 35, `Lexicon ${opt.id} exceeds 35 KB gzip budget: ${gzKB} KB`);
    sizeTable.push({ lang: opt.id, words: data.n, rawKB: Number((Buffer.byteLength(raw, 'utf8') / 1024).toFixed(1)), gzipKB: gzKB });
    lexicons.set(opt.id, indexSoramimiLexicon(data));
  }
  console.table(sizeTable);

  // Verify backward-compatibility when `f` is absent
  const legacyLex = indexSoramimiLexicon({
    l: 'en',
    v: 1,
    n: 2,
    w: [['psi', 'saj'], ['sigh', 'saj']],
  });
  assert.equal(legacyLex.entries[0].freq, 5);
  assert.equal(legacyLex.entries[1].freq, 5);

  // Verify frequency tie-breaker puts higher-frequency homophone ahead of alphabetical order
  const tieLex = indexSoramimiLexicon({
    l: 'en',
    v: 2,
    n: 2,
    w: [['alpha', 'saj'], ['zeta', 'saj']],
    f: '29',
  });
  const tieCands = findSoramimiCandidates('saj', tieLex, { maxCandidates: 2 });
  assert.equal(tieCands[0].text, 'zeta', 'Higher frequency bucket must win over alphabetical order');

  // Verify psi & od are filtered out of EN/IT lexicons
  assert.equal(lexicons.get('en').entries.some((e) => e.surface.toLowerCase() === 'psi'), false, 'psi must not exist in en.json');
  assert.equal(lexicons.get('en').entries.some((e) => e.surface.toLowerCase() === 'od'), false, 'od must not exist in en.json');
  assert.equal(lexicons.get('it').entries.some((e) => e.surface.toLowerCase() === 'od'), false, 'od must not exist in it.json');

  // Real eSpeak-NG outputs
  const espeakModPath = pathToFileURL(
    path.join(ROOT, 'node_modules/@echogarden/espeak-ng-emscripten/espeak-ng.js')
  ).href;
  const espeakMod = await import(espeakModPath);
  const ESpeakNg = espeakMod.default;
  const dataBuf = fs.readFileSync(path.join(ROOT, 'apps/dugonginaja/public/espeak/espeak-ng.data')).buffer;
  const mod = await ESpeakNg({
    getPreloadedPackage: () => dataBuf,
    print: () => {},
    printErr: () => {},
  });
  const espeak = new mod.eSpeakNGWorker();

  function phonemizeId(text) {
    espeak.set_voice('id', 0);
    return text.trim().split(/\s+/).filter(Boolean).map((w) => stripTags(espeak.synthesize_ipa(w).ipa));
  }

  const cases = [
    { source: 'ayam sayur', target: 'en' },
    { source: 'ayam sayur', target: 'it' },
    { source: 'ayam sayur', target: 'ja' },
    { source: 'aku sayang kamu', target: 'en' },
    { source: 'aku sayang kamu', target: 'ja' },
    { source: 'aku sayang kamu', target: 'ko' },
  ];
  for (const tc of cases) {
    const res = convertWordIpasToSoramimi(phonemizeId(tc.source), lexicons.get(tc.target), { maxCandidates: 5 });
    assert.ok(res.candidates.length >= 1, `No candidates for ${tc.source} -> ${tc.target}`);
    for (const cand of res.candidates) {
      const tokens = cand.text.toLowerCase().split(/\s+/);
      assert.equal(tokens.includes('psi'), false, `psi leaked in ${tc.source} -> ${tc.target}: ${cand.text}`);
      assert.equal(tokens.includes('od'), false, `od leaked in ${tc.source} -> ${tc.target}: ${cand.text}`);
    }
    console.log(`\n[ID -> ${tc.target.toUpperCase()}] "${tc.source}" (${res.inputPhonemes})`);
    res.candidates.slice(0, 5).forEach((c, idx) => {
      const readStr = c.reading ? ` [baca: ${c.reading}]` : '';
      console.log(`  ${idx + 1}. ${c.text}${readStr} (score: ${c.score})`);
    });
  }

  // Keep unused imports clean for sanity
  assert.equal(typeof phonemizeKoreanWord('사랑'), 'string');
  assert.equal(typeof katakanaToIpa('サユル'), 'string');

  console.log('\nALL WAVE 4A CHECKS PASSED!');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
