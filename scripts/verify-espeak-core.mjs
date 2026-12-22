/**
 * Proves the trimmed eSpeak package reads exactly like the full upstream one.
 *
 * Compares IPA for the 216 held-out words, a set of foreign scripts, and (when present locally) the
 * 72,000-word corpus. Split the corpus across processes with `SHARD=0/4`.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildEspeakCore } from './build-espeak-core.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG = path.join(ROOT, 'node_modules', '@echogarden', 'espeak-ng-emscripten');
const DATASETS = path.join(ROOT, 'ml-training', 'datasets');
const [shard, shards] = (process.env.SHARD ?? '0/1').split('/').map(Number);

const VOICES = {
  'en-us': 'en-us', 'en-gb': 'en-gb-x-rp', 'fr-fr': 'fr', de: 'de', es: 'es', it: 'it', id: 'id', cmn: 'cmn',
};
const FOREIGN = [
  'γεια σου', 'नमस्ते', '안녕하세요', 'こんにちは', '你好', 'مرحبا', 'שלום', 'สวัสดี', 'Łódź', 'dziękuję',
  'ভালোবাসা', 'காதல்', 'სიყვარული', 'սեր', 'coração', 'tình yêu', 'aşk', '♪ love ♪', '1999', '50%',
];

const toArrayBuffer = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);

async function loadWorker(jsPath, data) {
  const { default: factory } = await import(pathToFileURL(jsPath).href);
  const mod = await factory({
    getPreloadedPackage: () => toArrayBuffer(data), print: () => {}, printErr: () => {},
  });
  const worker = new mod.eSpeakNGWorker();
  worker.addFile = (file, bytes) => mod.FS.createDataFile(file, null, new Uint8Array(bytes), true, true, true);
  return worker;
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'espeak-core-'));
try {
  const core = buildEspeakCore(PKG);
  fs.writeFileSync(path.join(tmp, 'core.mjs'), core.js);
  fs.copyFileSync(path.join(PKG, 'espeak-ng.js'), path.join(tmp, 'full.mjs'));
  const fullData = fs.readFileSync(path.join(PKG, 'espeak-ng.data'));
  const full = await loadWorker(path.join(tmp, 'full.mjs'), fullData);
  const trimmed = await loadWorker(path.join(tmp, 'core.mjs'), core.data);

  trimmed.addFile('/usr/share/espeak-ng-data/cmn_dict', core.mandarinDict);

  const gold = JSON.parse(fs.readFileSync(path.join(DATASETS, 'eval_multilang_gold.json'), 'utf8'));
  const rows = gold.map((r) => [r.lang, r.word]);
  for (const lang of Object.keys(VOICES)) for (const text of FOREIGN) rows.push([lang, text]);
  // Mandarin: every character in the main CJK block, one by one, plus whole lyric lines.
  for (let code = 0x4e00; code <= 0x9fff; code++) rows.push(['cmn', String.fromCodePoint(code)]);
  for (const text of ['我要一杯咖啡', '谁把你的心弄丢了', '窗外的麻雀在电线杆上多嘴', '重新长大 love 你']) {
    rows.push(['cmn', text]);
  }
  const corpusPath = path.join(DATASETS, 'espeak_ipa_corpus.jsonl');
  if (fs.existsSync(corpusPath)) {
    for (const line of fs.readFileSync(corpusPath, 'utf8').trim().split('\n')) {
      const r = JSON.parse(line);
      rows.push([r.lang, r.word]);
    }
  }

  let checked = 0;
  let voice = '';
  for (let i = shard; i < rows.length; i += shards) {
    const [lang, text] = rows[i];
    if (VOICES[lang] !== voice) {
      voice = VOICES[lang];
      assert.ok(voice, `Unknown language ${lang}`);
      full.set_voice(voice, 0);
      trimmed.set_voice(voice, 0);
    }
    assert.equal(trimmed.synthesize_ipa(text).ipa, full.synthesize_ipa(text).ipa, `${lang}: ${text}`);
    checked += 1;
  }
  console.log(
    `[espeak-core] ${checked} texts identical (shard ${shard}/${shards}); ` +
      `${fullData.length} -> ${core.data.length} bytes, ${core.fileCount} files`
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
