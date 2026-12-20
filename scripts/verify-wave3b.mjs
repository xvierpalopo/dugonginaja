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
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dugong-wave3b-test-'));

const COMPILE_FILES = [
  'packages/phonetic-engine/src/types.ts',
  'packages/phonetic-engine/src/asset-progress.ts',
  'packages/phonetic-engine/src/asset-url.ts',
  'packages/phonetic-engine/src/asset-cache.ts',
  'packages/phonetic-engine/src/ml/syllabifier.ts',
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
    SORAMIMI_TARGET_CHOICES,
    indexSoramimiLexicon,
    convertWordIpasToSoramimi,
    normalizeIpaToCorePhonemes,
    phonemeSubCost,
    CORE_PHONEMES,
  } = load('packages/phonetic-engine/src/phonetics/soramimi.ts');
  const { phonemizeKoreanWord } = load('packages/phonetic-engine/src/g2p/korean.ts');
  const { katakanaToIpa } = load('packages/phonetic-engine/src/g2p/japanese.ts');
  const { chineseWordToIpa } = load('packages/phonetic-engine/src/g2p/chinese.ts');
  const { thaiWordToIpa } = load('packages/phonetic-engine/src/g2p/thai.ts');
  const { filipinoWordToIpa } = load('packages/phonetic-engine/src/g2p/filipino.ts');

  // 1. Validate zero React/Next.js imports in packages/phonetic-engine/src, app lib & workers
  const engineFiles = walkFiles(path.join(ROOT, 'packages/phonetic-engine/src'));
  const appPureFiles = [
    ...walkFiles(path.join(ROOT, 'apps/dugonginaja/src/lib')),
    ...walkFiles(path.join(ROOT, 'apps/dugonginaja/src/workers')),
  ];
  const forbiddenEngineRe = /(?:from|require\()\s*['"](?:react|react-dom|next|framer-motion|node:[^'"]*)(?:\/[^'"]*)?['"]/i;
  const forbiddenImportRe = /(?:from|require\()\s*['"](?:react|react-dom|next(?:\/[^'"]*)?)['"]/i;
  for (const file of engineFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(forbiddenEngineRe.test(content), false, `Forbidden import in ${path.relative(ROOT, file)}`);
  }
  for (const file of appPureFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(forbiddenImportRe.test(content), false, `Forbidden React/Next.js import in ${path.relative(ROOT, file)}`);
  }
  console.log(`[PASS] Zero forbidden imports across ${engineFiles.length} engine + ${appPureFiles.length} app lib/worker files`);

  // 2. Validate sw.js does NOT precache soramimi lexicons
  const swText = fs.readFileSync(path.join(ROOT, 'apps/dugonginaja/public/sw.js'), 'utf8');
  assert.equal(swText.includes('soramimi'), false, 'public/sw.js must NOT precache soramimi lexicons');
  assert.equal(swText.includes("'/models/'"), true, 'public/sw.js must cache /models/ lazily on fetch');
  console.log('[PASS] public/sw.js caches /models/ on demand without precaching soramimi');

  // 3. Validate phoneme matrix properties
  const vowelStopPenalty = phonemeSubCost('a', 'k');
  const voicingPair = phonemeSubCost('p', 'b');
  const liquidPair = phonemeSubCost('l', 'r');
  assert.ok(vowelStopPenalty >= 2.0, `Expected heavy vowel<->stop penalty, got ${vowelStopPenalty}`);
  assert.ok(voicingPair < 0.4, `Expected low p<->b cost, got ${voicingPair}`);
  assert.ok(liquidPair < 0.35, `Expected low l<->r cost, got ${liquidPair}`);
  console.log(`[PASS] Phoneme matrix sanity: a<->k=${vowelStopPenalty}, p<->b=${voicingPair}, l<->r=${liquidPair}`);

  // 4. Validate all generated soramimi lexicons
  const coreSet = new Set(CORE_PHONEMES);
  const lexicons = new Map();
  const sizeRows = [];
  for (const opt of SORAMIMI_TARGET_CHOICES) {
    const filePath = path.join(SORAMIMI_DIR, `${opt.id}.json`);
    assert.ok(fs.existsSync(filePath), `Missing lexicon file: ${filePath}`);
    const raw = fs.readFileSync(filePath, 'utf8');
    const data = JSON.parse(raw);
    assert.equal(data.l, opt.id, `Lexicon lang mismatch for ${opt.id}`);
    assert.ok(Array.isArray(data.w) && data.w.length >= 1500, `${opt.id} has too few entries: ${data.w?.length}`);
    assert.equal(data.n, data.w.length, `${opt.id} count field mismatch`);
    for (const tuple of data.w) {
      assert.ok(Array.isArray(tuple) && tuple.length >= 2 && tuple.length <= 3, `Bad tuple in ${opt.id}: ${JSON.stringify(tuple)}`);
      assert.ok(typeof tuple[0] === 'string' && tuple[0].trim().length > 0, `Empty surface in ${opt.id}`);
      assert.ok(typeof tuple[1] === 'string' && tuple[1].length > 0, `Empty phonemes in ${opt.id}`);
      for (const ch of tuple[1]) {
        assert.ok(coreSet.has(ch), `Invalid core phoneme "${ch}" in ${opt.id}: ${JSON.stringify(tuple)}`);
      }
      if (opt.nonLatin) {
        assert.ok(typeof tuple[2] === 'string' && tuple[2].trim().length > 0, `Missing Latin reading for non-Latin ${opt.id}: ${JSON.stringify(tuple)}`);
      }
    }
    const gz = zlib.gzipSync(Buffer.from(raw, 'utf8'));
    sizeRows.push({
      lang: opt.id,
      words: data.n,
      rawKB: Number((Buffer.byteLength(raw, 'utf8') / 1024).toFixed(1)),
      gzipKB: Number((gz.byteLength / 1024).toFixed(1)),
      nonLatin: opt.nonLatin,
    });
    lexicons.set(opt.id, indexSoramimiLexicon(data));
  }
  console.log('\n=== Soramimi Lexicon Inventory ===');
  console.table(sizeRows);

  // 5. Real eSpeak-NG + runtime G2P end-to-end soramimi test cases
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

  function phonemizeWords(text, lang) {
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (lang === 'ko') return words.map((w) => phonemizeKoreanWord(w));
    if (lang === 'ja') return words.map((w) => katakanaToIpa(w));
    if (lang === 'zh') return words.map((w) => chineseWordToIpa(w));
    if (lang === 'th') return words.map((w) => thaiWordToIpa(w));
    if (lang === 'tl') return words.map((w) => filipinoWordToIpa(w));
    const voice = lang === 'en' ? 'en-us' : lang;
    espeak.set_voice(voice, 0);
    return words.map((w) => stripTags(espeak.synthesize_ipa(w).ipa));
  }

  const testCases = [
    { label: 'ID -> EN', source: 'id', target: 'en', text: 'ayam sayur' },
    { label: 'ID -> KO', source: 'id', target: 'ko', text: 'aku sayang kamu' },
    { label: 'ID -> JA', source: 'id', target: 'ja', text: 'aku sayang kamu' },
    { label: 'EN -> ID', source: 'en', target: 'id', text: 'give me a sign treat you better' },
    { label: 'JA -> ID', source: 'ja', target: 'id', text: 'アリガトウ ゴザイマス' },
    { label: 'KO -> ID', source: 'ko', target: 'id', text: '사랑해요' },
    { label: 'ID -> ZH', source: 'id', target: 'zh', text: 'aku sayang kamu' },
    { label: 'ID -> TH', source: 'id', target: 'th', text: 'aku sayang kamu' },
    { label: 'ID -> TL', source: 'id', target: 'tl', text: 'aku sayang kamu' },
    { label: 'ID -> ES', source: 'id', target: 'es', text: 'ayam sayur' },
    { label: 'ID -> FR', source: 'id', target: 'fr', text: 'ayam sayur' },
    { label: 'ID -> DE', source: 'id', target: 'de', text: 'ayam sayur' },
    { label: 'ID -> IT', source: 'id', target: 'it', text: 'ayam sayur' },
  ];

  console.log('\n=== Actual Soramimi Outputs ===');
  for (const tc of testCases) {
    const wordIpas = phonemizeWords(tc.text, tc.source);
    const t0 = performance.now();
    const res = convertWordIpasToSoramimi(wordIpas, lexicons.get(tc.target), { maxCandidates: 5 });
    const ms = (performance.now() - t0).toFixed(1);
    assert.ok(res.candidates.length >= 1, `No soramimi candidates for ${tc.label}: ${tc.text}`);
    assert.ok(Number(ms) < 1500, `Too slow for ${tc.label}: ${ms}ms`);
    console.log(`\n[${tc.label}] "${tc.text}" (phonemes: ${res.inputPhonemes}) — ${ms}ms`);
    res.candidates.slice(0, 5).forEach((c, i) => {
      const readStr = c.reading ? ` [baca: ${c.reading}]` : '';
      console.log(`  ${i + 1}. ${c.text}${readStr} (score: ${c.score})`);
    });
  }

  // Ensure ayam sayur -> EN stays fast and returns real English multi-word matches
  const ayamCore = phonemizeWords('ayam sayur', 'id').map((p) => normalizeIpaToCorePhonemes(p)).join('');
  assert.equal(ayamCore, 'ajamsajur', `Unexpected core phonemes for ayam sayur: ${ayamCore}`);

  console.log('\n[PASS] Wave 3B verification complete!');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
