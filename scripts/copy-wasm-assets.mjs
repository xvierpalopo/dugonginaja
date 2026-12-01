import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();

function copyMatchingFiles(srcDir, destDir, filterFn) {
  if (!fs.existsSync(srcDir)) {
    return 0;
  }
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  let count = 0;
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (filterFn && !filterFn(entry.name)) continue;
    fs.copyFileSync(path.join(srcDir, entry.name), path.join(destDir, entry.name));
    count += 1;
  }
  return count;
}

const ortSrc = path.join(rootDir, 'node_modules', 'onnxruntime-web', 'dist');
const ortDest = path.join(rootDir, 'public', 'ort');
const ortCount = copyMatchingFiles(
  ortSrc,
  ortDest,
  (name) => name.endsWith('.wasm') || name.endsWith('.mjs')
);

const kuromojiDictSrc = path.join(rootDir, 'node_modules', '@sglkc', 'kuromoji', 'dict');
const kuromojiDictDest = path.join(rootDir, 'public', 'dict');
const dictCount = copyMatchingFiles(kuromojiDictSrc, kuromojiDictDest);

const espeakSrc = path.join(rootDir, 'node_modules', '@echogarden', 'espeak-ng-emscripten');
const espeakDest = path.join(rootDir, 'public', 'espeak');
const espeakCount = copyMatchingFiles(
  espeakSrc,
  espeakDest,
  (name) => name === 'espeak-ng.data' || name === 'espeak-ng.js'
);

console.log(
  `[copy-wasm-assets] Copied ${ortCount} ORT files to public/ort, ${dictCount} Kuromoji dict files to public/dict, and ${espeakCount} eSpeak data files to public/espeak.`
);
