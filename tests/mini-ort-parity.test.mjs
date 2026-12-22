import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { miniOrt } from '../packages/phonetic-engine/src/ml/mini-ort.ts';
import { parseIpaWord } from '../packages/phonetic-engine/src/ml/ipa-parser.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODELS_DIR = path.join(ROOT, 'apps', 'dugonginaja', 'public', 'models');
const GOLD_PATH = path.join(ROOT, 'ml-training', 'datasets', 'eval_multilang_gold.json');

function resolveOrtWasmDir() {
  const candidates = [
    path.join(ROOT, 'node_modules', 'onnxruntime-web', 'dist'),
    path.join(ROOT, 'apps', 'dugonginaja', 'public', 'ort'),
  ];
  return candidates.find((d) => fs.existsSync(path.join(d, 'ort-wasm-simd-threaded.wasm')));
}

async function loadRefOrt() {
  const ort = await import('onnxruntime-web/wasm');
  const wasmDir = resolveOrtWasmDir();
  assert.ok(wasmDir, 'onnxruntime-web wasm binary missing');
  ort.env.wasm.wasmPaths = `${pathToFileURL(wasmDir).href}/`;
  ort.env.wasm.wasmBinary = new Uint8Array(
    fs.readFileSync(path.join(wasmDir, 'ort-wasm-simd-threaded.wasm'))
  );
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  return ort;
}

test('mini-ort matches onnxruntime-web/wasm on acronym_clf.onnx and entity_ner.onnx (< 1e-5)', async () => {
  const refOrt = await loadRefOrt();

  for (const [file, inputName, outName, featDim] of [
    ['acronym_clf.onnx', 'token_features', 'initialism_prob', 32],
    ['entity_ner.onnx', 'token_features', 'entity_prob', 22],
  ]) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(MODELS_DIR, file)));
    const [refSess, miniSess] = await Promise.all([
      refOrt.InferenceSession.create(bytes, { executionProviders: ['wasm'] }),
      miniOrt.InferenceSession.create(bytes),
    ]);
    const batch = 24;
    const feats = new Float32Array(batch * featDim);
    for (let i = 0; i < feats.length; i++) feats[i] = ((i * 37) % 101) / 50 - 1;

    const refOut = await refSess.run({ [inputName]: new refOrt.Tensor('float32', feats, [batch, featDim]) });
    const miniOut = await miniSess.run({ [inputName]: new miniOrt.Tensor('float32', feats, [batch, featDim]) });

    const a = refOut[outName].data;
    const b = miniOut[outName].data;
    assert.equal(a.length, b.length, `${file} length mismatch`);
    let maxDiff = 0;
    for (let i = 0; i < a.length; i++) {
      const d = Math.abs(Number(a[i]) - Number(b[i]));
      if (d > maxDiff) maxDiff = d;
    }
    assert.ok(maxDiff < 1e-5, `${file} max abs diff too high: ${maxDiff}`);
    if (typeof refSess.release === 'function') await refSess.release();
  }
});

test('mini-ort matches onnxruntime-web/wasm on ipa_to_indo.onnx across all 216 gold words', async () => {
  const refOrt = await loadRefOrt();
  const bytes = new Uint8Array(fs.readFileSync(path.join(MODELS_DIR, 'ipa_to_indo.onnx')));
  const meta = JSON.parse(fs.readFileSync(path.join(MODELS_DIR, 'phoneme_meta.json'), 'utf8'));
  const gold = JSON.parse(fs.readFileSync(GOLD_PATH, 'utf8'));

  const sortedKeys = Object.keys(meta.phoneme_to_id)
    .filter((k) => !k.startsWith('<'))
    .sort((a, b) => b.length - a.length);
  const langToId = {};
  meta.languages.forEach((c, i) => { langToId[c] = i; });

  const parsed = gold.map((item) => ({
    tokens: parseIpaWord(item.ipa, meta.phoneme_to_id, sortedKeys),
    langIdx: BigInt(langToId[item.lang] ?? 0),
  }));
  const totalPhonemes = parsed.reduce((acc, w) => acc + w.tokens.length, 0);
  const W = meta.window_size;
  const F = meta.feature_dim;
  const padId = meta.phoneme_to_id['<PAD>'];
  const bosId = meta.phoneme_to_id['<BOS>'];
  const eosId = meta.phoneme_to_id['<EOS>'];
  const unkId = meta.phoneme_to_id['<UNK>'];

  const windowIds = new BigInt64Array(totalPhonemes * W);
  const windowFeats = new Float32Array(totalPhonemes * W * F);
  const langIds = new BigInt64Array(totalPhonemes);

  let row = 0;
  for (const { tokens, langIdx } of parsed) {
    const n = tokens.length;
    for (let idx = 0; idx < n; idx++) {
      langIds[row] = langIdx;
      for (let w = 0; w < W; w++) {
        const pos = idx + w - 2;
        const idOff = row * W + w;
        const fOff = idOff * F;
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

  const [refSess, miniSess] = await Promise.all([
    refOrt.InferenceSession.create(bytes, { executionProviders: ['wasm'] }),
    miniOrt.InferenceSession.create(bytes),
  ]);

  const refOut = await refSess.run({
    window_phoneme_ids: new refOrt.Tensor('int64', windowIds, [totalPhonemes, W]),
    window_features: new refOrt.Tensor('float32', windowFeats, [totalPhonemes, W, F]),
    lang_id: new refOrt.Tensor('int64', langIds, [totalPhonemes]),
  });

  const t0 = performance.now();
  const miniOut = await miniSess.run({
    window_phoneme_ids: new miniOrt.Tensor('int64', windowIds, [totalPhonemes, W]),
    window_features: new miniOrt.Tensor('float32', windowFeats, [totalPhonemes, W, F]),
    lang_id: new miniOrt.Tensor('int64', langIds, [totalPhonemes]),
  });
  const miniMs = performance.now() - t0;

  const refLogits = refOut.grapheme_logits.data;
  const miniLogits = miniOut.grapheme_logits.data;
  const refForeign = refOut.foreignness_score.data;
  const miniForeign = miniOut.foreignness_score.data;
  const numClasses = meta.id_to_grapheme.length;

  assert.equal(refLogits.length, miniLogits.length);
  assert.equal(refForeign.length, miniForeign.length);

  let maxLogitDiff = 0;
  let maxForeignDiff = 0;
  let argmaxMatches = 0;
  for (let i = 0; i < totalPhonemes; i++) {
    const fd = Math.abs(Number(refForeign[i]) - Number(miniForeign[i]));
    if (fd > maxForeignDiff) maxForeignDiff = fd;
    let bestR = 0;
    let bestM = 0;
    for (let c = 0; c < numClasses; c++) {
      const idx = i * numClasses + c;
      const d = Math.abs(Number(refLogits[idx]) - Number(miniLogits[idx]));
      if (d > maxLogitDiff) maxLogitDiff = d;
      if (refLogits[idx] > refLogits[i * numClasses + bestR]) bestR = c;
      if (miniLogits[idx] > miniLogits[i * numClasses + bestM]) bestM = c;
    }
    if (bestR === bestM) argmaxMatches += 1;
  }

  console.log(
    `[mini-ort-parity] ${totalPhonemes} phonemes: argmax=${argmaxMatches}/${totalPhonemes}, ` +
      `maxLogitDiff=${maxLogitDiff.toExponential(2)}, maxForeignDiff=${maxForeignDiff.toExponential(2)}, ` +
      `miniMs=${miniMs.toFixed(1)}ms`
  );
  assert.equal(argmaxMatches, totalPhonemes, 'Every phoneme argmax must match onnxruntime-web/wasm');
  assert.ok(maxLogitDiff < 5e-2, `Logit drift too high: ${maxLogitDiff}`);
  assert.ok(maxForeignDiff < 5e-3, `Foreignness drift too high: ${maxForeignDiff}`);

  if (typeof refSess.release === 'function') await refSess.release();
});
