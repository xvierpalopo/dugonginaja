import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');
const appPublicDir = path.join(rootDir, 'apps', 'dugonginaja', 'public');
const englishAppDir = path.join(rootDir, 'apps', 'english-app');
const englishPublicDir = path.join(englishAppDir, 'public');

/**
 * Copies files into destDir, first removing every file in destDir that is not on the new list.
 * Generated asset folders (public/{ort,dict,espeak} and apps/english-app/public/models) are
 * git-ignored, so stale files from older runs must not linger and end up in deployments.
 */
function syncFiles(srcDir, destDir, filterFn) {
  if (!fs.existsSync(srcDir)) {
    return 0;
  }
  fs.mkdirSync(destDir, { recursive: true });

  const wanted = fs
    .readdirSync(srcDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && (!filterFn || filterFn(entry.name)))
    .map((entry) => entry.name);

  const wantedSet = new Set(wanted);
  for (const existing of fs.readdirSync(destDir, { withFileTypes: true })) {
    if (existing.isFile() && !wantedSet.has(existing.name)) {
      fs.rmSync(path.join(destDir, existing.name));
    }
  }

  for (const name of wanted) {
    fs.copyFileSync(path.join(srcDir, name), path.join(destDir, name));
  }
  return wanted.length;
}

function resolvePackageDir(...segments) {
  const candidates = [
    path.join(rootDir, 'node_modules', ...segments),
    path.join(rootDir, 'apps', 'dugonginaja', 'node_modules', ...segments),
    path.join(rootDir, 'apps', 'english-app', 'node_modules', ...segments),
    path.join(rootDir, 'packages', 'phonetic-engine', 'node_modules', ...segments),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? candidates[0];
}

// Only the plain CPU WebAssembly variant is used at runtime (packages/phonetic-engine/src/ml/ort-runtime.ts
// imports `onnxruntime-web/wasm` with executionProviders: ['wasm']). The webgpu/jsep, jspi and asyncify
// builds and the dozens of ort.*.mjs bundles are never requested by the browser.
const ORT_RUNTIME_FILES = new Set(['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs']);
const ESPEAK_RUNTIME_FILES = new Set(['espeak-ng.data', 'espeak-ng.js']);
// Lightweight English App core models only (skip Kuromoji dict 17 MB, ja_kanji_lexicon, and soramimi lexicons).
const ENGLISH_CORE_MODELS = new Set([
  'ipa_to_indo.onnx',
  'acronym_clf.onnx',
  'entity_ner.onnx',
  'phoneme_meta.json',
]);

const ortSrc = path.join(resolvePackageDir('onnxruntime-web'), 'dist');
const ortDest = path.join(appPublicDir, 'ort');
const ortCount = syncFiles(ortSrc, ortDest, (name) => ORT_RUNTIME_FILES.has(name));

const kuromojiDictSrc = path.join(resolvePackageDir('@sglkc', 'kuromoji'), 'dict');
const kuromojiDictDest = path.join(appPublicDir, 'dict');
const dictCount = syncFiles(kuromojiDictSrc, kuromojiDictDest);

const espeakSrc = resolvePackageDir('@echogarden', 'espeak-ng-emscripten');
const espeakDest = path.join(appPublicDir, 'espeak');
const espeakCount = syncFiles(espeakSrc, espeakDest, (name) => ESPEAK_RUNTIME_FILES.has(name));

if (ortCount !== ORT_RUNTIME_FILES.size && fs.existsSync(ortSrc)) {
  console.warn(
    `[copy-wasm-assets] Expected ${ORT_RUNTIME_FILES.size} ORT runtime files but copied ${ortCount}. ` +
      'Did the onnxruntime-web file names change?'
  );
}

console.log(
  `[copy-wasm-assets] Synced ${ortCount} ORT files to apps/dugonginaja/public/ort, ${dictCount} Kuromoji dict files to apps/dugonginaja/public/dict, and ${espeakCount} eSpeak data files to apps/dugonginaja/public/espeak.`
);

if (fs.existsSync(englishAppDir)) {
  const enOrtCount = syncFiles(ortSrc, path.join(englishPublicDir, 'ort'), (name) =>
    ORT_RUNTIME_FILES.has(name)
  );
  const enEspeakCount = syncFiles(espeakSrc, path.join(englishPublicDir, 'espeak'), (name) =>
    ESPEAK_RUNTIME_FILES.has(name)
  );
  const modelsSrc = path.join(appPublicDir, 'models');
  const enModelsDest = path.join(englishPublicDir, 'models');
  const enModelCount = syncFiles(modelsSrc, enModelsDest, (name) => ENGLISH_CORE_MODELS.has(name));

  // Guarantee excluded directories from any older run never remain inside apps/english-app/public.
  for (const excludedDir of [
    path.join(englishPublicDir, 'dict'),
    path.join(enModelsDest, 'soramimi'),
  ]) {
    if (fs.existsSync(excludedDir)) {
      fs.rmSync(excludedDir, { recursive: true, force: true });
    }
  }

  if (enModelCount !== ENGLISH_CORE_MODELS.size && fs.existsSync(modelsSrc)) {
    console.warn(
      `[copy-wasm-assets] Expected ${ENGLISH_CORE_MODELS.size} core model files for english-app but copied ${enModelCount}.`
    );
  }

  console.log(
    `[copy-wasm-assets] Synced ${enOrtCount} ORT files, ${enEspeakCount} eSpeak files, and ${enModelCount} core models to apps/english-app/public (skipped dict/ and models/soramimi/).`
  );
}
