/**
 * Wave 4B-2 Verification Suite (100% offline, tests promoted model in onnxruntime-web/wasm).
 *
 * Checks:
 *  1. Zero React/Next.js imports in src/lib/** and src/workers/**
 *  2. No leftover temporary candidate ONNX files in public/models/ (size must match phoneme_meta.json) and phoneme_meta.json intact
 *  3. public/models/ipa_to_indo.onnx loads cleanly in onnxruntime-web/wasm with held-out eval + en-gb override guard
 *  4. Full-song latency (~50 lines / 300 words) is far below the 10,000 ms watchdog
 *  5. Key benchmark words print actual promoted ONNX predictions directly from WASM
 *  6. End-to-end en-us orthography-aware post-pass (no overrides + full runtime) passes 35 regression words + 3 synthetic checks
 *  7. Zero overlap between silver_train/silver_val/espeak filtered set and eval_multilang_gold.json
 *  8. ko/ja retention stays 15/15 in promoted ONNX
 *  9. Full-runtime en-gb guard: water, better, never, mother, brother are not overwritten by en-us overrides
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = process.cwd();
const PY_BIN = path.join(ROOT, 'ml-training', '.venv', 'bin', 'python');
const MODELS_DIR = path.join(ROOT, 'apps', 'dugonginaja', 'public', 'models');
const ONNX_PATH = path.join(MODELS_DIR, 'ipa_to_indo.onnx');
const META_PATH = path.join(MODELS_DIR, 'phoneme_meta.json');
const GOLD_PATH = path.join(ROOT, 'ml-training', 'datasets', 'eval_multilang_gold.json');
const WASM_PATH = path.join(ROOT, 'apps', 'dugonginaja', 'public', 'ort', 'ort-wasm-simd-threaded.wasm');

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (/\.(ts|tsx|js|mjs|cjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function checkNoReactOrNextImports() {
  const dirs = [
    path.join(ROOT, 'packages', 'phonetic-engine', 'src'),
    path.join(ROOT, 'apps', 'dugonginaja', 'src', 'lib'),
    path.join(ROOT, 'apps', 'dugonginaja', 'src', 'workers'),
  ];
  const bad = [];
  const importRe = /(?:from\s+['"]|import\s*\(\s*['"]|require\s*\(\s*['"])(react|react-dom|next(?:\/[^'"]*)?)['"]/g;
  for (const d of dirs) {
    for (const file of walkFiles(d)) {
      const text = fs.readFileSync(file, 'utf8');
      if (importRe.test(text)) bad.push(path.relative(ROOT, file));
      importRe.lastIndex = 0;
    }
  }
  assert.deepEqual(bad, [], `Forbidden React/Next.js imports found: ${bad.join(', ')}`);
  console.log('[1/9] Pure TS check PASSED (0 React/Next.js imports in engine, app lib & workers)');
}

function checkArtifactsAndMeta() {
  assert.ok(!fs.existsSync(path.join(MODELS_DIR, 'ipa_to_indo_fp32.onnx')), 'Temp fp32 candidate must be deleted');
  assert.ok(!fs.existsSync(path.join(MODELS_DIR, 'ipa_to_indo_int8.onnx')), 'Temp int8 candidate must be deleted');
  assert.ok(fs.existsSync(ONNX_PATH), 'ipa_to_indo.onnx missing');
  const bytes = fs.statSync(ONNX_PATH).size;
  const mb = bytes / (1024 * 1024);
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
  assert.equal(bytes, meta.metrics?.model_size_bytes, 'ipa_to_indo.onnx does not match phoneme_meta.json');
  assert.deepEqual(meta.languages, ['es', 'en-us', 'en-gb', 'fr-fr', 'de', 'it', 'ko', 'ja']);
  assert.equal(Object.keys(meta.phoneme_to_id).length, 145);
  assert.equal(meta.id_to_grapheme.length, 70);
  assert.equal(meta.window_size, 5);
  assert.equal(meta.feature_dim, 25);
  assert.equal(meta.quantization, 'int8_dynamic');
  assert.equal(meta.metrics?.pipeline, 'wave4b2_two_stage_zero_skew_silver');
  assert.equal(meta.metrics?.quantization, 'int8_dynamic');
  console.log(`[2/9] Model artifact & metadata PASSED (${mb.toFixed(2)} MB / ${bytes} bytes, v${meta.version} int8_dynamic, 8 langs, 145->25->70)`);
  return { meta, bytes, mb };
}

async function loadTsModule(relPath) {
  const srcPath = path.join(ROOT, relPath);
  const code = fs.readFileSync(srcPath, 'utf8');
  const transpiled = ts.transpileModule(code, {
    fileName: srcPath,
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(transpiled, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

async function loadParseIpaWord() {
  return (await loadTsModule('packages/phonetic-engine/src/ml/ipa-parser.ts')).parseIpaWord;
}

async function loadSyllabifier() {
  return loadTsModule('packages/phonetic-engine/src/ml/syllabifier.ts');
}

function levenshtein(a, b) {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] !== b[j - 1] ? 1 : 0));
      prev = cur;
    }
  }
  return dp[b.length];
}

function buildFeeds(ort, items, meta, sortedKeys, langToId, parseIpaWord) {
  const parsed = items.map((item) => ({
    tokens: parseIpaWord(item.ipa, meta.phoneme_to_id, sortedKeys),
    langIdx: BigInt(langToId[item.lang] ?? 0),
  }));
  const totalPhonemes = parsed.reduce((acc, w) => acc + w.tokens.length, 0);
  const windowSize = meta.window_size;
  const featureDim = meta.feature_dim;
  const padId = meta.phoneme_to_id['<PAD>'];
  const bosId = meta.phoneme_to_id['<BOS>'];
  const eosId = meta.phoneme_to_id['<EOS>'];
  const unkId = meta.phoneme_to_id['<UNK>'];

  const windowIds = new BigInt64Array(totalPhonemes * windowSize);
  const windowFeats = new Float32Array(totalPhonemes * windowSize * featureDim);
  const langIds = new BigInt64Array(totalPhonemes);

  let row = 0;
  for (const { tokens, langIdx } of parsed) {
    const n = tokens.length;
    for (let idx = 0; idx < n; idx++) {
      langIds[row] = langIdx;
      for (let w = 0; w < windowSize; w++) {
        const pos = idx + w - 2;
        const idOff = row * windowSize + w;
        const fOff = (row * windowSize + w) * featureDim;
        let tokId;
        let art;
        let ps = 0;
        let ss = 0;
        let bp = 0;
        if (pos < 0) {
          const isBos = pos === -1;
          tokId = isBos ? bosId : padId;
          art = meta.articulatory_features[isBos ? '<BOS>' : '<PAD>'];
          bp = -1;
        } else if (pos >= n) {
          const isEos = pos === n;
          tokId = isEos ? eosId : padId;
          art = meta.articulatory_features[isEos ? '<EOS>' : '<PAD>'];
          bp = 1;
        } else {
          const t = tokens[pos];
          tokId = meta.phoneme_to_id[t.phoneme] ?? unkId;
          art = meta.articulatory_features[t.phoneme] ?? meta.articulatory_features['<UNK>'];
          ps = t.primaryStress ? 1 : 0;
          ss = t.secondaryStress ? 1 : 0;
          bp = t.boundaryPos;
        }
        windowIds[idOff] = BigInt(tokId);
        for (let f = 0; f < 22; f++) windowFeats[fOff + f] = art[f] ?? 0;
        windowFeats[fOff + 22] = ps;
        windowFeats[fOff + 23] = ss;
        windowFeats[fOff + 24] = bp;
      }
      row += 1;
    }
  }
  return {
    parsed,
    totalPhonemes,
    feeds: {
      window_phoneme_ids: new ort.Tensor('int64', windowIds, [totalPhonemes, windowSize]),
      window_features: new ort.Tensor('float32', windowFeats, [totalPhonemes, windowSize, featureDim]),
      lang_id: new ort.Tensor('int64', langIds, [totalPhonemes]),
    },
  };
}

function decodeWordPreds(outputs, parsed, meta) {
  const logitsData = outputs.grapheme_logits.data;
  const foreignData = outputs.foreignness_score?.data;
  const numClasses = meta.id_to_grapheme.length;
  const vowelSet = new Set(meta.vowel_phonemes ?? []);
  const all = [];
  let cursor = 0;
  for (const { tokens } of parsed) {
    const preds = [];
    for (let i = 0; i < tokens.length; i++) {
      const base = cursor * numClasses;
      let bestC = 0;
      let bestV = -Infinity;
      for (let c = 0; c < numClasses; c++) {
        if (logitsData[base + c] > bestV) {
          bestV = logitsData[base + c];
          bestC = c;
        }
      }
      const ipa = tokens[i].phoneme;
      preds.push({
        ipa,
        grapheme: meta.id_to_grapheme[bestC] ?? '',
        isVowel: vowelSet.has(ipa),
        primaryStress: tokens[i].primaryStress,
        secondaryStress: tokens[i].secondaryStress,
        foreignScore: Number(foreignData?.[cursor] ?? 0),
        hint: null,
      });
      cursor += 1;
    }
    all.push(preds);
  }
  return all;
}

async function checkWasmInference(meta) {
  const ort = await import('onnxruntime-web/wasm');
  ort.env.wasm.wasmPaths = `${pathToFileURL(path.join(ROOT, 'apps', 'dugonginaja', 'public', 'ort')).href}/`;
  ort.env.wasm.wasmBinary = new Uint8Array(fs.readFileSync(WASM_PATH));
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;

  const parseIpaWord = await loadParseIpaWord();
  const syllabifier = await loadSyllabifier();
  const sortedKeys = Object.keys(meta.phoneme_to_id)
    .filter((k) => !k.startsWith('<'))
    .sort((a, b) => b.length - a.length);
  const langToId = {};
  meta.languages.forEach((c, i) => { langToId[c] = i; });

  const session = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(ONNX_PATH)), {
    executionProviders: ['wasm'],
  });
  try {
    // 3. Tensor contract & held-out eval (Raw ONNX + Post-Pass + Full Runtime)
    const gold = JSON.parse(fs.readFileSync(GOLD_PATH, 'utf8'));
    const goldBatch = buildFeeds(ort, gold, meta, sortedKeys, langToId, parseIpaWord);
    const out = await session.run(goldBatch.feeds);
    assert.ok(out.grapheme_logits && out.foreignness_score, 'Both output tensors must exist');
    assert.equal(out.foreignness_score.data.length, goldBatch.totalPhonemes);
    assert.equal(out.grapheme_logits.data.length, goldBatch.totalPhonemes * 70);
    const predDetails = decodeWordPreds(out, goldBatch.parsed, meta);
    const preds = predDetails.map((ps) => ps.map((p) => p.grapheme).join(''));
    const postPreds = predDetails.map((ps, i) =>
      gold[i].lang === 'en-us'
        ? syllabifier.applyEnUsOrthographyPostPass(ps, gold[i].word).join('')
        : ps.map((p) => p.grapheme).join('')
    );
    const runtimePreds = predDetails.map((ps, i) =>
      syllabifier.buildCasualReadingWord(ps, gold[i].lang, gold[i].word, 'santai')
    );

    let ok = 0;
    let err = 0;
    let ref = 0;
    let postOk = 0;
    let postErr = 0;
    let rtOk = 0;
    let rtErr = 0;
    const byLang = {};
    const predByKey = {};
    for (let i = 0; i < gold.length; i++) {
      const r = gold[i];
      const p = preds[i];
      const pp = postPreds[i];
      const rp = runtimePreds[i];
      predByKey[`${r.lang}:${r.word}`] = p;
      if (r.lang !== 'en-us') {
        assert.equal(pp, p, `en-us post-pass must not modify ${r.lang}:${r.word}`);
      }
      const d = levenshtein(p, r.target);
      const pd = levenshtein(pp, r.target);
      const rd = levenshtein(rp, r.target);
      if (!byLang[r.lang]) byLang[r.lang] = { ok: 0, n: 0, err: 0, ref: 0, postOk: 0, rtOk: 0 };
      byLang[r.lang].n += 1;
      byLang[r.lang].ok += p === r.target ? 1 : 0;
      byLang[r.lang].postOk += pp === r.target ? 1 : 0;
      byLang[r.lang].rtOk += rp === r.target ? 1 : 0;
      byLang[r.lang].err += d;
      byLang[r.lang].ref += r.target.length;
      ok += p === r.target ? 1 : 0;
      err += d;
      postOk += pp === r.target ? 1 : 0;
      postErr += pd;
      rtOk += rp === r.target ? 1 : 0;
      rtErr += rd;
      ref += r.target.length;
    }
    const emPct = (ok / gold.length) * 100;
    const cerPct = (err / ref) * 100;
    const postEmPct = (postOk / gold.length) * 100;
    const postCerPct = (postErr / ref) * 100;
    const rtEmPct = (rtOk / gold.length) * 100;
    const rtCerPct = (rtErr / ref) * 100;
    assert.ok(emPct > 77.3, `Promoted model EM ${emPct.toFixed(1)}% did not beat baseline 77.3%`);
    assert.ok(cerPct < 5.1, `Promoted model CER ${cerPct.toFixed(1)}% did not beat baseline 5.1%`);
    assert.ok(postOk >= ok, `en-us post-pass regressed EM: ${postOk} < ${ok}`);
    assert.ok(postErr <= err, `en-us post-pass regressed CER: ${postErr} > ${err}`);
    console.log(
      `[3/9] WASM tensor contract & held-out eval PASSED:\n` +
      `      Raw ONNX:        EM=${ok}/${gold.length} (${emPct.toFixed(1)}%), CER=${cerPct.toFixed(1)}%\n` +
      `      +en-us PostPass: EM=${postOk}/${gold.length} (${postEmPct.toFixed(1)}%), CER=${postCerPct.toFixed(1)}%\n` +
      `      Full Runtime:    EM=${rtOk}/${gold.length} (${rtEmPct.toFixed(1)}%), CER=${rtCerPct.toFixed(1)}%`
    );
    for (const lang of Object.keys(byLang).sort()) {
      const st = byLang[lang];
      console.log(
        `      [${lang.padEnd(5)}] Raw=${st.ok}/${st.n} (${((st.ok / st.n) * 100).toFixed(1)}%) CER=${((st.err / st.ref) * 100).toFixed(1)}%` +
        (lang === 'en-us' || lang === 'en-gb' ? ` | Post=${st.postOk}/${st.n} | Runtime=${st.rtOk}/${st.n}` : '')
      );
    }

    // 9. Assert full-runtime en-gb words are never overwritten by en-us overrides/regexes
    const enGbGuardedWords = ['water', 'better', 'never', 'mother', 'brother'];
    const enGbCheckLog = [];
    for (const w of enGbGuardedWords) {
      const idx = gold.findIndex((r) => r.lang === 'en-gb' && r.word === w);
      assert.ok(idx >= 0, `Missing en-gb gold entry for "${w}"`);
      const rawPred = preds[idx];
      const rtPred = runtimePreds[idx];
      assert.equal(
        rtPred,
        rawPred,
        `en-gb "${w}" overwritten in full runtime: got "${rtPred}", expected raw "${rawPred}"`
      );
      enGbCheckLog.push(`${w}->${rtPred}`);
    }
    // The sound rules after the model apply to every language: they may only fix words, never break one.
    const broken = gold
      .filter((r, i) => preds[i] === r.target && runtimePreds[i] !== r.target)
      .map((r) => `${r.lang}:${r.word}`);
    assert.deepEqual(broken, [], 'words the model had right and the rules broke');
    const runtimeTotal = gold.filter((r, i) => runtimePreds[i] === r.target).length;
    assert.ok(runtimeTotal >= 204, `full runtime EM fell to ${runtimeTotal}/${gold.length} (Phase 6: 204)`);

    // 4. Full-song latency (~50 lines / 300 words) vs 10s watchdog
    const songItems = [];
    while (songItems.length < 300) songItems.push(gold[songItems.length % gold.length]);
    const songBatch = buildFeeds(ort, songItems, meta, sortedKeys, langToId, parseIpaWord);
    await session.run(songBatch.feeds); // warmup
    const t0 = performance.now();
    await session.run(songBatch.feeds);
    const ms = performance.now() - t0;
    assert.ok(ms < 2500, `Full-song WASM inference too slow: ${ms.toFixed(1)} ms (limit 2500 ms, watchdog 10000 ms)`);
    console.log(`[4/9] Full-song WASM latency PASSED: ${ms.toFixed(1)} ms for 300 words (${songBatch.totalPhonemes} phonemes, watchdog 10000 ms)`);

    // 5. Key benchmark word sanity outputs
    const keyWords = [
      ['en-us', 'memories'],
      ['en-us', 'beautiful'],
      ['en-us', 'forever'],
      ['en-us', 'because'],
      ['en-us', 'rhythm'],
      ['en-gb', 'water'],
      ['en-gb', 'schedule'],
      ['fr-fr', 'maintenant'],
      ['fr-fr', 'monde'],
      ['fr-fr', 'demain'],
      ['de', 'zurück'],
      ['de', 'glück'],
      ['es', 'gracias'],
      ['es', 'playa'],
      ['it', 'sogno'],
    ];
    console.log('[5/9] Key benchmark word outputs (raw ONNX WASM):');
    for (const [lang, word] of keyWords) {
      const target = gold.find((r) => r.lang === lang && r.word === word)?.target ?? '?';
      console.log(`      [${lang.padEnd(5)}] ${word.padEnd(12)} -> ${String(predByKey[`${lang}:${word}`]).padEnd(12)} (target: ${target})`);
    }
    assert.equal(predByKey['en-gb:water'], 'wote');
    assert.equal(predByKey['en-gb:schedule'], 'syejul');
    assert.equal(predByKey['de:zurück'], 'tsuryuk');
    assert.equal(predByKey['es:gracias'], 'grasias');
    assert.equal(predByKey['es:playa'], 'playa');
    assert.equal(predByKey['it:sogno'], 'sonyo');
    assert.equal(predByKey['fr-fr:monde'], 'mongd');
    assert.equal(predByKey['fr-fr:demain'], 'demeng');

    // 8. End-to-end en-us orthography-aware post-pass regression suite (20+ words outside benchmark)
    const espeakMod = await import(
      pathToFileURL(path.join(ROOT, 'apps/dugonginaja/public/espeak/espeak-core-v1.js')).href
    );
    const dataBuf = fs.readFileSync(path.join(ROOT, 'apps/dugonginaja/public/espeak/espeak-core-v1.data')).buffer;
    const emMod = await espeakMod.default({ getPreloadedPackage: () => dataBuf, print: () => {}, printErr: () => {} });
    const espeak = new emMod.eSpeakNGWorker();
    assert.equal(espeak.set_voice('en-us', 0), 0, 'en-us eSpeak voice failed');

    const regressionExpectations = [
      // Flap t words (verified via applyEnUsOrthographyPostPass, bypassing EN_EASY_OVERRIDES)
      ['better', 'beter'],
      ['city', 'siti'],
      ['little', 'litel'],
      ['party', 'parti'],
      ['matter', 'meter'],
      ['water', 'woter'],
      ['pretty', 'priti'],
      ['letter', 'leter'],
      ['butter', 'bater'],
      ['bottle', 'batel'],
      ['hospital', 'hospitel'],
      ['computer', 'kempyuter'],
      ['daughter', 'doter'],
      ['editor', 'editer'],
      ['saturday', 'seterdei'],
      ['creative', 'krieitiv'],
      // Authentic d words (must remain d!)
      ['daddy', 'dedi'],
      ['ready', 'redi'],
      ['body', 'bodi'],
      ['ladder', 'leder'],
      ['shadow', 'syedow'],
      ['wedding', 'weding'],
      // Rhotic or vs non-or controls
      ['history', 'histori'],
      ['memory', 'memori'],
      ['favorite', 'feivorit'],
      ['factory', 'fektori'],
      ['her', 'her'],
      ['hurt', 'hert'],
      ['world', 'werld'],
      ['sorry', 'sari'],
      ['worry', 'wari'],
      ['mirror', 'mirer'],
      ['tomorrow', 'temarow'],
      ['generous', 'jeneres'],
      ['natural', 'necerel'],
    ];
    const regItems = regressionExpectations.map(([word]) => ({
      lang: 'en-us',
      word,
      ipa: espeak.synthesize_ipa(word).ipa.replace(/\([a-zA-Z0-9_-]{1,12}\)/g, '').trim().replace(/\s+/g, '_'),
    }));
    const regBatch = buildFeeds(ort, regItems, meta, sortedKeys, langToId, parseIpaWord);
    const regOut = await session.run(regBatch.feeds);
    const regPredDetails = decodeWordPreds(regOut, regBatch.parsed, meta);

    for (let i = 0; i < regressionExpectations.length; i++) {
      const [word, expected] = regressionExpectations[i];
      const post = syllabifier.applyEnUsOrthographyPostPass(regPredDetails[i], word).join('');
      assert.equal(post, expected, `en-us post-pass mismatch for "${word}": got "${post}", expected "${expected}"`);
    }

    // Synthetic double-r collapse check for ɚ + ɹ producing "rr" (e.g. legacy "ferrever" / "memerriz")
    const dummyForever = [
      { ipa: 'f', grapheme: 'f', isVowel: false, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'ɚ', grapheme: 'er', isVowel: true, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'ɹ', grapheme: 'r', isVowel: false, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'ɛ', grapheme: 'e', isVowel: true, primaryStress: true, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'v', grapheme: 'v', isVowel: false, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'ɚ', grapheme: 'er', isVowel: true, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
    ];
    assert.equal(syllabifier.buildCasualReadingWord(dummyForever, 'en-us', 'forever'), 'forever');

    const dummyMemories = [
      { ipa: 'm', grapheme: 'm', isVowel: false, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'ɛ', grapheme: 'e', isVowel: true, primaryStress: true, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'm', grapheme: 'm', isVowel: false, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'ɚ', grapheme: 'er', isVowel: true, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'ɹ', grapheme: 'r', isVowel: false, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'i', grapheme: 'i', isVowel: true, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'z', grapheme: 'z', isVowel: false, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
    ];
    assert.equal(syllabifier.buildCasualReadingWord(dummyMemories, 'en-us', 'memories'), 'memoriz');

    const dummyGenerousRr = [
      { ipa: 'dʒ', grapheme: 'j', isVowel: false, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'ɛ', grapheme: 'e', isVowel: true, primaryStress: true, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'n', grapheme: 'n', isVowel: false, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'ɚ', grapheme: 'er', isVowel: true, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'ɹ', grapheme: 'r', isVowel: false, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'ə', grapheme: 'e', isVowel: true, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 's', grapheme: 's', isVowel: false, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
    ];
    assert.equal(syllabifier.buildCasualReadingWord(dummyGenerousRr, 'en-us', 'generous'), 'jeneres');

    console.log(`[6/9] en-us orthography-aware post-pass PASSED: ${regressionExpectations.length}/${regressionExpectations.length} general words + 3 synthetic ɚ_ɹ rr-collapse checks`);
    return enGbCheckLog;
  } finally {
    if (typeof session.release === 'function') await session.release();
  }
}

function checkZeroHeldOutLeakage() {
  const py = `
import json, sys
sys.path.insert(0, 'ml-training')
from silver_aligner import load_clean_silver_and_split, load_held_out_sets, normalize_word_nfc
from train_and_export import build_stage1_records

nfc_ho, _, _ = load_held_out_sets()
tr, va, summary = load_clean_silver_and_split()
sval_keys = {(r.lang, normalize_word_nfc(r.word)) for r in va}
s1_tr, s1_va, s1_info = build_stage1_records(sval_keys, seed=42)
assert {(r.lang, normalize_word_nfc(r.word)) for r in tr}.isdisjoint(nfc_ho)
assert sval_keys.isdisjoint(nfc_ho)
assert {(l, w) for l, w, _ in s1_tr}.isdisjoint(nfc_ho)
assert {(l, w) for l, w, _ in s1_tr}.isdisjoint(sval_keys)
print(json.dumps({
    'silver_accepted': summary['total_accepted'],
    'silver_raw': summary['total_raw'],
    's1_ho_dropped': s1_info['espeak_held_out_dropped'],
    'gold_ho_dropped': s1_info['gold_words_held_out_dropped'],
    'latin_share_pct': s1_info['s1_latin_window_share_pct'],
}))
`;
  const proc = spawnSync(PY_BIN, ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(proc.status, 0, `Leakage check failed: ${proc.stderr || proc.stdout}`);
  console.log(`[7/9] Zero held-out leakage PASSED: ${proc.stdout.trim()}`);
}

function checkKoJaRetentionInOnnx() {
  const py = `
import json, sys, numpy as np, onnxruntime as ort
sys.path.insert(0, 'ml-training')
from phonology_data import GOLD_WORDS, PHONEME_TO_ID, ARTICULATORY_FEATURES, GRAPHEME_VOCAB, LANG_TO_ID
sess = ort.InferenceSession('apps/dugonginaja/public/models/ipa_to_indo.onnx', providers=['CPUExecutionProvider'])
ok = 0; tot = 0
for lang, seq in GOLD_WORDS:
    if lang not in ('ko', 'ja'): continue
    n = len(seq)
    wi = np.zeros((n, 5), dtype=np.int64)
    wf = np.zeros((n, 5, 25), dtype=np.float32)
    li = np.full((n,), LANG_TO_ID[lang], dtype=np.int64)
    for idx in range(n):
        for w in range(5):
            pos = idx + w - 2
            if pos < 0: t = '<BOS>' if pos==-1 else '<PAD>'; ps=0; ss=0; bp=-1
            elif pos >= n: t = '<EOS>' if pos==n else '<PAD>'; ps=0; ss=0; bp=1
            else: t, _, ps, ss = seq[pos]; bp = -1 if pos==0 else (1 if pos==n-1 else 0)
            wi[idx, w] = PHONEME_TO_ID.get(t, PHONEME_TO_ID['<UNK>'])
            wf[idx, w, :22] = ARTICULATORY_FEATURES.get(t, ARTICULATORY_FEATURES['<UNK>'])
            wf[idx, w, 22] = ps; wf[idx, w, 23] = ss; wf[idx, w, 24] = bp
    logits, _ = sess.run(None, {'window_phoneme_ids': wi, 'window_features': wf, 'lang_id': li})
    pred = ''.join(GRAPHEME_VOCAB[int(c)] for c in logits.argmax(axis=-1))
    tgt = ''.join(t[1] for t in seq)
    tot += 1
    if pred == tgt: ok += 1
assert ok == tot, f'ko/ja retention dropped: {ok}/{tot}'
print(f'{ok}/{tot}')
`;
  const proc = spawnSync(PY_BIN, ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(proc.status, 0, `ko/ja retention failed: ${proc.stderr || proc.stdout}`);
  console.log(`[8/9] ko/ja retention PASSED: ${proc.stdout.trim()}`);
}

async function main() {
  checkNoReactOrNextImports();
  const { meta } = checkArtifactsAndMeta();
  const enGbCheckLog = await checkWasmInference(meta);
  checkZeroHeldOutLeakage();
  checkKoJaRetentionInOnnx();
  console.log(`[9/9] Full-runtime en-gb override guard PASSED: ${enGbCheckLog.join(', ')}`);
  console.log('\nALL WAVE 4B-2 / 4C CHECKS PASSED.');
}

main().catch((err) => {
  console.error('WAVE 4B-2 CHECK FAILED:', err);
  process.exit(1);
});
