import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ESPEAK_CORE_DATA,
  ESPEAK_CORE_JS,
  buildEspeakCore,
} from './build-espeak-core.mjs';
import { buildKuromojiLite } from './build-kuromoji-lite.mjs';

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

/** Writes generated files ([name, content] pairs) and removes everything else in destDir. */
function writeGeneratedFiles(destDir, files) {
  fs.mkdirSync(destDir, { recursive: true });
  const wanted = new Set(files.map(([name]) => name));
  for (const existing of fs.readdirSync(destDir, { withFileTypes: true })) {
    if (existing.isFile() && !wanted.has(existing.name)) {
      fs.rmSync(path.join(destDir, existing.name));
    }
  }
  for (const [name, content] of files) fs.writeFileSync(path.join(destDir, name), content);
  return files.length;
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

// Browser ONNX inference now uses pure-TS `mini-ort.ts` (0 bytes of `/ort/` WASM shipped to clients).
// Lightweight English App core models only (skip Kuromoji dict, ja_kanji_lexicon, zh_pinyin_v1, and soramimi).
const ENGLISH_CORE_MODELS = new Set([
  'ipa_to_indo.onnx',
  'acronym_clf.onnx',
  'entity_ner.onnx',
  'phoneme_meta.json',
]);

// Remove any retired /ort/ WASM binaries left from earlier builds so deployments stay lean.
const ortDest = path.join(appPublicDir, 'ort');
if (fs.existsSync(ortDest)) {
  fs.rmSync(ortDest, { recursive: true, force: true });
}

const kuromojiDictSrc = path.join(resolvePackageDir('@sglkc', 'kuromoji'), 'dict');
const kuromojiDictDest = path.join(appPublicDir, 'dict');
const kuromojiBuild = fs.existsSync(kuromojiDictSrc)
  ? buildKuromojiLite(kuromojiDictSrc, kuromojiDictDest)
  : null;
const dictCount = kuromojiBuild ? Object.keys(kuromojiBuild.breakdown).length : 0;

const espeakSrc = resolvePackageDir('@echogarden', 'espeak-ng-emscripten');
const espeakDest = path.join(appPublicDir, 'espeak');
const espeakCore = fs.existsSync(espeakSrc) ? buildEspeakCore(espeakSrc) : null;
const espeakFiles = espeakCore
  ? [
      [ESPEAK_CORE_JS, espeakCore.js],
      [ESPEAK_CORE_DATA, espeakCore.data],
    ]
  : [];
const espeakCount = espeakCore
  ? writeGeneratedFiles(espeakDest, espeakFiles)
  : 0;

console.log(
  `[copy-wasm-assets] Built ${dictCount} compact Kuromoji dict files to apps/dugonginaja/public/dict and ${espeakCount} eSpeak data files to apps/dugonginaja/public/espeak (ORT WASM retired; pure-TS mini-ort active).`
);

// Whoever gets eSpeak NG also gets its license.
const licenses = [
  path.join(rootDir, 'THIRD_PARTY_NOTICES.md'),
  path.join(resolvePackageDir('@sglkc', 'kuromoji'), 'NOTICE.md'),
  path.join(rootDir, 'LICENSE'),
]
  .filter((file) => fs.existsSync(file))
  .map((file) => fs.readFileSync(file, 'utf8').trim())
  .join(`\n\n${'='.repeat(78)}\n\n`);
for (const dir of [appPublicDir, englishPublicDir]) {
  if (fs.existsSync(dir)) fs.writeFileSync(path.join(dir, 'licenses.txt'), `${licenses}\n`);
}

if (fs.existsSync(englishAppDir)) {
  // Mascot artwork lives in the learning app; DugonginAja serves a copy.
  const mascotDir = path.join('mascot', 'svg');
  syncFiles(path.join(englishPublicDir, mascotDir), path.join(appPublicDir, mascotDir), (name) => name.endsWith('.svg'));

  const enEspeakCount = espeakCore
    ? writeGeneratedFiles(path.join(englishPublicDir, 'espeak'), espeakFiles)
    : 0;
  const modelsSrc = path.join(appPublicDir, 'models');
  const enModelsDest = path.join(englishPublicDir, 'models');
  const enModelCount = syncFiles(modelsSrc, enModelsDest, (name) => ENGLISH_CORE_MODELS.has(name));

  // Guarantee excluded/retired directories from any older run never remain inside apps/english-app/public.
  for (const excludedDir of [
    path.join(englishPublicDir, 'ort'),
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
    `[copy-wasm-assets] Synced ${enEspeakCount} eSpeak files and ${enModelCount} core models to apps/english-app/public (skipped ort/, dict/, and models/soramimi/).`
  );
}
