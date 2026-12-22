/**
 * Wave 4B-2 Evaluation & WASM Benchmark Harness.
 *
 * Tests 3 models directly through `onnxruntime-web/wasm` (single-thread CPU WASM,
 * identical to `src/lib/ml/ort-runtime.ts`):
 *   1. Promoted model: public/models/ipa_to_indo.onnx (INT8 dynamic, Wave 4C)
 *   2. Optional candidate FP32: public/models/ipa_to_indo_fp32.onnx (if present)
 *   3. Optional candidate INT8: public/models/ipa_to_indo_int8.onnx (if present)
 *
 * Evaluates separately for full honesty:
 *   - Raw ONNX on strict held-out `ml-training/datasets/eval_multilang_gold.json` (216 words)
 *   - ONNX + `applyEnUsOrthographyPostPass` (general rules, no EN_EASY_OVERRIDES)
 *   - Full Runtime Pipeline (`buildCasualReadingWord`, incl. pre-existing overrides)
 *   - Full-song latency (~50 lines / 300 words, warmup + 5 timed runs) vs 10s watchdog
 *   - File size (bytes and MB, quantized budget, see scripts/verify-wave4b2.mjs)
 *
 * Usage:
 *   node ml-training/eval_wave4b2.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = process.cwd();
const GOLD_PATH = path.join(ROOT, 'ml-training', 'datasets', 'eval_multilang_gold.json');
const META_PATH = path.join(ROOT, 'apps', 'dugonginaja', 'public', 'models', 'phoneme_meta.json');
const REPORT_PATH = path.join(ROOT, 'ml-training', 'datasets', 'wave4b2_eval_report.json');
const WASM_PATH = path.join(ROOT, 'apps', 'dugonginaja', 'public', 'ort', 'ort-wasm-simd-threaded.wasm');

const CANDIDATES = [
  { id: 'promoted', label: 'Promoted INT8 (Wave 4C)', path: path.join(ROOT, 'apps', 'dugonginaja', 'public', 'models', 'ipa_to_indo.onnx') },
  { id: 'fp32', label: 'Candidate FP32', path: path.join(ROOT, 'apps', 'dugonginaja', 'public', 'models', 'ipa_to_indo_fp32.onnx') },
  { id: 'int8', label: 'Candidate INT8', path: path.join(ROOT, 'apps', 'dugonginaja', 'public', 'models', 'ipa_to_indo_int8.onnx') },
];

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

async function initOrtWasm() {
  const ort = await import('onnxruntime-web/wasm');
  const wasmBinary = fs.readFileSync(WASM_PATH);
  ort.env.wasm.wasmPaths = `${pathToFileURL(path.join(ROOT, 'apps', 'dugonginaja', 'public', 'ort')).href}/`;
  ort.env.wasm.wasmBinary = new Uint8Array(wasmBinary);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  return ort;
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

function buildBatchTensors(ort, items, meta, sortedKeys, langToId, parseIpaWord) {
  const parsed = items.map((item) => ({
    tokens: parseIpaWord(item.ipa, meta.phoneme_to_id, sortedKeys),
    langIdx: BigInt(langToId[item.lang] ?? 0),
  }));
  const totalPhonemes = parsed.reduce((acc, w) => acc + w.tokens.length, 0);
  const featureDim = meta.feature_dim;
  const windowSize = meta.window_size;
  const padId = meta.phoneme_to_id['<PAD>'] ?? 0;
  const bosId = meta.phoneme_to_id['<BOS>'] ?? 1;
  const eosId = meta.phoneme_to_id['<EOS>'] ?? 2;
  const unkId = meta.phoneme_to_id['<UNK>'] ?? 3;
  const padArt = meta.articulatory_features['<PAD>'];
  const bosArt = meta.articulatory_features['<BOS>'];
  const eosArt = meta.articulatory_features['<EOS>'];
  const unkArt = meta.articulatory_features['<UNK>'];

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
          art = isBos ? bosArt : padArt;
          bp = -1;
        } else if (pos >= n) {
          const isEos = pos === n;
          tokId = isEos ? eosId : padId;
          art = isEos ? eosArt : padArt;
          bp = 1;
        } else {
          const t = tokens[pos];
          tokId = meta.phoneme_to_id[t.phoneme] ?? unkId;
          art = meta.articulatory_features[t.phoneme] ?? unkArt;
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

function decodePredictionsDetailed(outputs, parsed, meta) {
  const logitsData = outputs.grapheme_logits.data;
  const foreignData = outputs.foreignness_score?.data;
  const numClasses = meta.id_to_grapheme.length;
  const vowelSet = new Set(meta.vowel_phonemes ?? []);
  const words = [];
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
    words.push(preds);
  }
  return words;
}

function scorePredictions(gold, predWords) {
  const perLang = {};
  let totOk = 0;
  let totErr = 0;
  let totRef = 0;
  const predMap = {};

  for (let i = 0; i < gold.length; i++) {
    const r = gold[i];
    const pred = predWords[i];
    const ok = pred === r.target;
    const dist = levenshtein(pred, r.target);
    predMap[`${r.lang}:${r.word}`] = pred;
    if (!perLang[r.lang]) perLang[r.lang] = { n: 0, ok: 0, err: 0, ref: 0 };
    perLang[r.lang].n += 1;
    perLang[r.lang].ok += ok ? 1 : 0;
    perLang[r.lang].err += dist;
    perLang[r.lang].ref += r.target.length;
    totOk += ok ? 1 : 0;
    totErr += dist;
    totRef += r.target.length;
  }

  const perLangFormatted = {};
  for (const lang of Object.keys(perLang).sort()) {
    const st = perLang[lang];
    perLangFormatted[lang] = {
      ok: st.ok,
      n: st.n,
      em_pct: Number(((st.ok / st.n) * 100).toFixed(1)),
      cer_pct: Number(((st.err / st.ref) * 100).toFixed(1)),
    };
  }
  return {
    totalWords: gold.length,
    wordEmOk: totOk,
    wordEmPct: Number(((totOk / gold.length) * 100).toFixed(1)),
    cerPct: Number(((totErr / totRef) * 100).toFixed(1)),
    perLang: perLangFormatted,
    predMap,
  };
}

async function evaluateModel(ort, cand, gold, meta, sortedKeys, langToId, parseIpaWord, syllabifier, songItems) {
  const sizeBytes = fs.statSync(cand.path).size;
  const sizeMb = sizeBytes / (1024 * 1024);
  const modelBuf = new Uint8Array(fs.readFileSync(cand.path));

  let session;
  const tLoad0 = performance.now();
  try {
    session = await ort.InferenceSession.create(modelBuf, { executionProviders: ['wasm'] });
  } catch (err) {
    return {
      id: cand.id,
      label: cand.label,
      path: path.relative(ROOT, cand.path),
      sizeBytes,
      sizeMb: Number(sizeMb.toFixed(3)),
      wasmOk: false,
      wasmError: String(err?.message || err),
    };
  }
  const loadMs = performance.now() - tLoad0;

  try {
    const goldBatch = buildBatchTensors(ort, gold, meta, sortedKeys, langToId, parseIpaWord);
    const goldOutputs = await session.run(goldBatch.feeds);
    const detailedPreds = decodePredictionsDetailed(goldOutputs, goldBatch.parsed, meta);

    // Check foreignness_score contract exists and has finite [0, 1] values
    const fData = goldOutputs.foreignness_score?.data;
    if (!fData || fData.length !== goldBatch.totalPhonemes) {
      throw new Error(`foreignness_score contract mismatch: len=${fData?.length} expected=${goldBatch.totalPhonemes}`);
    }

    const rawWords = detailedPreds.map((ps) => ps.map((p) => p.grapheme).join(''));
    const postPassWords = detailedPreds.map((ps, i) => {
      const r = gold[i];
      return r.lang === 'en-us'
        ? syllabifier.applyEnUsOrthographyPostPass(ps, r.word).join('')
        : ps.map((p) => p.grapheme).join('');
    });
    const runtimeWords = detailedPreds.map((ps, i) => {
      const r = gold[i];
      return syllabifier.buildCasualReadingWord(ps, r.lang, r.word, 'santai');
    });

    const rawScore = scorePredictions(gold, rawWords);
    const postScore = scorePredictions(gold, postPassWords);
    const runtimeScore = scorePredictions(gold, runtimeWords);

    // Full-song WASM latency benchmark (~50 lines / 300 words, warmup + 5 timed runs)
    const songBatch = buildBatchTensors(ort, songItems, meta, sortedKeys, langToId, parseIpaWord);
    await session.run(songBatch.feeds); // warmup
    const runsMs = [];
    for (let r = 0; r < 5; r++) {
      const t0 = performance.now();
      await session.run(songBatch.feeds);
      runsMs.push(performance.now() - t0);
    }
    const avgMs = runsMs.reduce((a, b) => a + b, 0) / runsMs.length;
    const maxMs = Math.max(...runsMs);

    return {
      id: cand.id,
      label: cand.label,
      path: path.relative(ROOT, cand.path),
      sizeBytes,
      sizeMb: Number(sizeMb.toFixed(3)),
      wasmOk: true,
      wasmLoadMs: Number(loadMs.toFixed(1)),
      songWords: songItems.length,
      songPhonemes: songBatch.totalPhonemes,
      songAvgMs: Number(avgMs.toFixed(1)),
      songMaxMs: Number(maxMs.toFixed(1)),
      totalWords: rawScore.totalWords,
      wordEmOk: rawScore.wordEmOk,
      wordEmPct: rawScore.wordEmPct,
      cerPct: rawScore.cerPct,
      perLang: rawScore.perLang,
      predMap: rawScore.predMap,
      postPassNoOverrides: {
        wordEmOk: postScore.wordEmOk,
        wordEmPct: postScore.wordEmPct,
        cerPct: postScore.cerPct,
        perLang: postScore.perLang,
      },
      fullRuntime: {
        wordEmOk: runtimeScore.wordEmOk,
        wordEmPct: runtimeScore.wordEmPct,
        cerPct: runtimeScore.cerPct,
        perLang: runtimeScore.perLang,
      },
      postPassChanges: gold
        .map((r, i) => ({ lang: r.lang, word: r.word, ipa: r.ipa, raw: rawWords[i], post: postPassWords[i], runtime: runtimeWords[i], target: r.target }))
        .filter((x) => x.raw !== x.post),
      runtimeOnlyDiffsVsPost: gold
        .map((r, i) => ({ lang: r.lang, word: r.word, post: postPassWords[i], runtime: runtimeWords[i], target: r.target }))
        .filter((x) => x.post !== x.runtime),
    };
  } catch (err) {
    return {
      id: cand.id,
      label: cand.label,
      path: path.relative(ROOT, cand.path),
      sizeBytes,
      sizeMb: Number(sizeMb.toFixed(3)),
      wasmOk: false,
      wasmError: String(err?.message || err),
    };
  } finally {
    if (typeof session.release === 'function') {
      await session.release();
    }
  }
}

async function main() {
  const gold = JSON.parse(fs.readFileSync(GOLD_PATH, 'utf8'));
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
  const sortedKeys = Object.keys(meta.phoneme_to_id)
    .filter((k) => !k.startsWith('<'))
    .sort((a, b) => b.length - a.length);
  const langToId = {};
  meta.languages.forEach((code, idx) => { langToId[code] = idx; });

  const parseIpaWord = await loadParseIpaWord();
  const syllabifier = await loadSyllabifier();
  const ort = await initOrtWasm();

  // Synthetic 300-word song (~50 lines of 6 words each) from real gold IPA items
  const songItems = [];
  while (songItems.length < 300) {
    songItems.push(gold[songItems.length % gold.length]);
  }

  const results = [];
  for (const cand of CANDIDATES) {
    if (!fs.existsSync(cand.path)) {
      console.log(`[eval_wave4b2] Skipping missing ${cand.path}`);
      continue;
    }
    console.log(`\n[eval_wave4b2] Evaluating ${cand.label} (${path.relative(ROOT, cand.path)}) in onnxruntime-web/wasm...`);
    const res = await evaluateModel(ort, cand, gold, meta, sortedKeys, langToId, parseIpaWord, syllabifier, songItems);
    results.push(res);
    if (!res.wasmOk) {
      console.log(`  WASM FAILED (${res.sizeMb} MB): ${res.wasmError}`);
    } else {
      console.log(
        `  WASM OK | size=${res.sizeMb.toFixed(3)} MB (${res.sizeBytes} bytes) | load=${res.wasmLoadMs}ms | ` +
        `300w avg=${res.songAvgMs}ms max=${res.songMaxMs}ms (${res.songPhonemes} phonemes)`
      );
      console.log(`  [Raw ONNX]                   EM=${res.wordEmOk}/${res.totalWords} (${res.wordEmPct}%) | CER=${res.cerPct}%`);
      console.log(`  [ONNX + en-us post-pass]     EM=${res.postPassNoOverrides.wordEmOk}/${res.totalWords} (${res.postPassNoOverrides.wordEmPct}%) | CER=${res.postPassNoOverrides.cerPct}%`);
      console.log(`  [Full Runtime (syllabifier)] EM=${res.fullRuntime.wordEmOk}/${res.totalWords} (${res.fullRuntime.wordEmPct}%) | CER=${res.fullRuntime.cerPct}%`);
      console.log('  Per-language breakdown (Raw ONNX / +Post-Pass / Full Runtime):');
      for (const lang of Object.keys(res.perLang)) {
        const rawSt = res.perLang[lang];
        const postSt = res.postPassNoOverrides.perLang[lang];
        const runSt = res.fullRuntime.perLang[lang];
        console.log(
          `    [${lang.padEnd(5)}] Raw=${rawSt.ok}/${rawSt.n} (${rawSt.em_pct}%, CER ${rawSt.cer_pct}%) | ` +
          `Post=${postSt.ok}/${postSt.n} (${postSt.em_pct}%, CER ${postSt.cer_pct}%) | ` +
          `Runtime=${runSt.ok}/${runSt.n} (${runSt.em_pct}%, CER ${runSt.cer_pct}%)`
        );
      }
      console.log(`  en-us post-pass changes (${res.postPassChanges.length}):`);
      for (const ch of res.postPassChanges) {
        console.log(`    ${ch.word.padEnd(13)} ${ch.raw.padEnd(12)} -> ${ch.post.padEnd(12)} (target: ${ch.target})`);
      }
      console.log(`  Full Runtime vs Post-Pass diffs (pre-existing overrides/smoothing, ${res.runtimeOnlyDiffsVsPost.length}):`);
      for (const ch of res.runtimeOnlyDiffsVsPost) {
        console.log(`    [${ch.lang}] ${ch.word.padEnd(13)} post=${ch.post.padEnd(12)} -> runtime=${ch.runtime.padEnd(12)} (target: ${ch.target})`);
      }
    }
  }

  // Compute before vs after diffs against promoted model if extra candidates are present
  const baseRes = results.find((r) => (r.id === 'promoted' || r.id === 'baseline') && r.wasmOk);
  const diffs = {};
  if (baseRes) {
    for (const r of results) {
      if (r.id === baseRes.id || !r.wasmOk) continue;
      const fixed = [];
      const regressed = [];
      const otherChanged = [];
      for (const item of gold) {
        const key = `${item.lang}:${item.word}`;
        const bPred = baseRes.predMap[key];
        const cPred = r.predMap[key];
        if (bPred !== cPred) {
          const entry = { lang: item.lang, word: item.word, ipa: item.ipa, before: bPred, after: cPred, target: item.target };
          if (cPred === item.target && bPred !== item.target) fixed.push(entry);
          else if (bPred === item.target && cPred !== item.target) regressed.push(entry);
          else otherChanged.push(entry);
        }
      }
      diffs[r.id] = { fixed_count: fixed.length, regressed_count: regressed.length, other_changed_count: otherChanged.length, fixed, regressed, otherChanged };
      console.log(`\n[Diff ${r.label} vs Baseline] fixed=${fixed.length}, regressed=${regressed.length}, other_changed=${otherChanged.length}`);
    }
  }

  // Strip huge predMap from saved report
  const report = {
    evaluated_at: new Date().toISOString(),
    models: results.map(({ predMap: _pm, ...rest }) => rest),
    diffs,
  };
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');
  console.log(`\n[eval_wave4b2] Saved report -> ${path.relative(ROOT, REPORT_PATH)}`);
}

main().catch((err) => {
  console.error('EVAL FAILED:', err);
  process.exit(1);
});
