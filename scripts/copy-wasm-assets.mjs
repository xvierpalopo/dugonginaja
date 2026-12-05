import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();

/**
 * Copies files into destDir, first removing every file in destDir that is not on the new list.
 * public/ort, public/dict and public/espeak are generated (git-ignored), so stale files from
 * older runs (e.g. the 29 MB `jsep` binary) must not linger and end up in deployments.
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

// Only the plain CPU WebAssembly variant is used at runtime (src/lib/ml/ort-runtime.ts imports
// `onnxruntime-web/wasm` with executionProviders: ['wasm']). The webgpu/jsep, jspi and asyncify
// builds and the dozens of ort.*.mjs bundles are never requested by the browser.
const ORT_RUNTIME_FILES = new Set(['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs']);

const ortSrc = path.join(rootDir, 'node_modules', 'onnxruntime-web', 'dist');
const ortDest = path.join(rootDir, 'public', 'ort');
const ortCount = syncFiles(ortSrc, ortDest, (name) => ORT_RUNTIME_FILES.has(name));

const kuromojiDictSrc = path.join(rootDir, 'node_modules', '@sglkc', 'kuromoji', 'dict');
const kuromojiDictDest = path.join(rootDir, 'public', 'dict');
const dictCount = syncFiles(kuromojiDictSrc, kuromojiDictDest);

const espeakSrc = path.join(rootDir, 'node_modules', '@echogarden', 'espeak-ng-emscripten');
const espeakDest = path.join(rootDir, 'public', 'espeak');
const espeakCount = syncFiles(
  espeakSrc,
  espeakDest,
  (name) => name === 'espeak-ng.data' || name === 'espeak-ng.js'
);

if (ortCount !== ORT_RUNTIME_FILES.size && fs.existsSync(ortSrc)) {
  console.warn(
    `[copy-wasm-assets] Expected ${ORT_RUNTIME_FILES.size} ORT runtime files but copied ${ortCount}. ` +
      'Did the onnxruntime-web file names change?'
  );
}

console.log(
  `[copy-wasm-assets] Synced ${ortCount} ORT files to public/ort, ${dictCount} Kuromoji dict files to public/dict, and ${espeakCount} eSpeak data files to public/espeak.`
);
