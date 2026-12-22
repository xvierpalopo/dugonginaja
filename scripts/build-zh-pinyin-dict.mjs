/**
 * Builds the compact lazy Mandarin Pinyin binary lookup table (`zh_pinyin_v1.bin`)
 * covering all CJK Unified Ideographs (Basic `U+4E00..U+9FFF` + Ext A `U+3400..U+4DBF`)
 * from `@echogarden/espeak-ng-emscripten`'s `cmn_dict`, replacing the 1.57 MB runtime
 * `espeak-cmn-v1.dict` download with a ~31 KB raw (~19 KB Brotli) O(1) lookup table.
 *
 * Binary format (ZHPY v1):
 *   Header (12 bytes):
 *     [0..3]   ASCII "ZHPY"
 *     [4..5]   uint16 LE version = 1
 *     [6..7]   uint16 LE syllableCount (1..S; 0 means unknown)
 *     [8..9]   uint16 LE rangeCount
 *     [10..11] uint16 LE syllableBlobBytes
 *   Syllable table:
 *     syllableBlobBytes ASCII bytes: S syllables separated by 0x00
 *   Ranges (repeated rangeCount times):
 *     uint32 LE startCodePoint
 *     uint32 LE count
 *     uint8[count] lowPlane (bits 0..7 of 9-bit syllable ID)
 *     uint8[ceil(count/8)] highPlane (bit 8 of 9-bit syllable ID, LSB-first)
 *
 * Usage:
 *   node scripts/build-zh-pinyin-dict.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildEspeakCore } from './build-espeak-core.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');

export const ZH_PINYIN_BIN = 'zh_pinyin_v1.bin';

const RANGES = [
  { start: 0x3400, end: 0x4dbf }, // CJK Extension A (6,592 code points)
  { start: 0x4e00, end: 0x9fff }, // CJK Unified Ideographs (20,992 code points)
];

const ESPEAK_INITIALS = {
  p: 'b', ph: 'p', t: 'd', th: 't', k: 'g', kh: 'k', m: 'm', n: 'n', l: 'l', f: 'f', s: 's',
  'χ': 'h', 'ʐ': 'r', 'ts.': 'zh', 'ts.h': 'ch', 's.': 'sh', ts: 'z', tsh: 'c', 'tɕ': 'j', 'tɕh': 'q', 'ɕ': 'x',
};

const ESPEAK_FINALS = {
  'ɑ': 'a', a: 'a', ai: 'ai', 'ɑu': 'ao', ei: 'ei', ou: 'ou', o: 'o', 'o-': 'e', 'ə': 'e', 'ər': 'er',
  i: 'i', 'i.': 'i', 'i̪': 'i', 'iɑ': 'ia', 'iɛ': 'ie', io: 'io', iou: 'iu', u: 'u', ua: 'ua', uo: 'uo', uai: 'uai',
  uei: 'ui', 'uə': 'ue', 'onɡ': 'ong', y: 'v', 'yɛ': 've', 'yæ': 'va', 'yə': 'v', yi: 'v',
};

function splitEspeakSyllables(ipa) {
  const phones = ipa
    .replace(/\([a-z-]+\)/g, '')
    .split('_')
    .map((phone) => phone.replace(/[ˈˌ]|[1-5ɜ]+$/g, ''))
    .filter(Boolean);
  const isVowel = (phone) => phone !== undefined && phone in ESPEAK_FINALS;
  const out = [];
  let current = [];
  let hasVowel = false;
  phones.forEach((phone, i) => {
    const next = phones[i + 1];
    const opensNext = isVowel(next) || next === 'j' || next === 'w';
    const isCoda = hasVowel && (phone === 'ŋ' || (phone === 'n' && !opensNext));
    if (hasVowel && !isCoda) {
      out.push(current);
      current = [];
      hasVowel = false;
    }
    current.push(phone);
    if (isVowel(phone)) hasVowel = true;
  });
  if (current.length > 0) out.push(current);
  return out;
}

function espeakSyllableToPinyin(syllable) {
  if (syllable.length === 1 && syllable[0] === 'ŋ-') return 'en';
  const phones = [...syllable];
  const initial = ESPEAK_INITIALS[phones[0]] !== undefined ? ESPEAK_INITIALS[phones.shift()] : '';
  const glide = phones[0] === 'j' || phones[0] === 'w' ? phones.shift() : '';
  const nucleus = ESPEAK_FINALS[phones.shift() ?? ''];
  if (nucleus === undefined || phones.length > 1) return null;
  const coda = phones[0] === 'ŋ' ? 'ng' : phones[0] === 'n' ? 'n' : '';
  if (phones.length === 1 && !coda) return null;

  let final = nucleus + coda;
  if (final === 'ien') final = 'ian';
  if (final === 'uen') final = 'un';

  if (initial) {
    if (glide === 'j') final = `i${final}`;
    if (glide === 'w' && !final.startsWith('u')) final = `u${final}`;
    if (final === 'uei') final = 'ui';
    if (final === 'uen') final = 'un';
    return initial + (/^[jqx]$/.test(initial) ? final.replace(/^v/, 'u') : final);
  }
  if (glide === 'j') {
    if (final === 'io') return 'yo';
    if (final.startsWith('v')) return `yu${final.slice(1)}`;
    if (final === 'iu') return 'you';
    return /^i(?:n|ng)?$/.test(final) ? `y${final}` : `y${final.replace(/^i/, '')}`;
  }
  if (glide === 'w') {
    if (final === 'un') return 'wen';
    return final === 'u' ? 'wu' : `w${final.replace(/^u/, '')}`;
  }
  return final;
}

export async function buildZhPinyinBinary(espeakPackageDir) {
  const core = buildEspeakCore(espeakPackageDir);
  const espeakJsPath = path.join(rootDir, 'apps', 'dugonginaja', 'public', 'espeak', 'espeak-core-v1.js');
  const { default: ESpeakNg } = await import(pathToFileURL(espeakJsPath).href);
  const dataBuf = core.data.buffer.slice(core.data.byteOffset, core.data.byteOffset + core.data.byteLength);
  const mod = await ESpeakNg({
    getPreloadedPackage: () => dataBuf,
    print: () => {},
    printErr: () => {},
  });
  mod.FS.createDataFile('/usr/share/espeak-ng-data/cmn_dict', null, new Uint8Array(core.mandarinDict), true, true, true);
  const worker = new mod.eSpeakNGWorker();
  worker.set_voice('cmn', 0);

  const rangeValues = [];
  const syllableFreq = new Map();
  let mappedCount = 0;

  for (const { start, end } of RANGES) {
    const count = end - start + 1;
    const arr = new Array(count).fill('');
    for (let i = 0; i < count; i++) {
      const ch = String.fromCodePoint(start + i);
      const ipa = worker.synthesize_ipa(ch).ipa.trim();
      if (!ipa || ipa.includes('(en)')) continue;
      const syls = splitEspeakSyllables(ipa);
      const py = syls.length === 1 ? espeakSyllableToPinyin(syls[0]) : null;
      if (py && /^[a-zv]+$/.test(py)) {
        arr[i] = py;
        syllableFreq.set(py, (syllableFreq.get(py) ?? 0) + 1);
        mappedCount += 1;
      }
    }
    rangeValues.push({ start, count, arr });
  }

  // Sort syllables by descending frequency so the most frequent 255 stay in lowPlane (highPlane ~90%+ zeros).
  const syllables = [...syllableFreq.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([s]) => s);
  if (syllables.length > 511) {
    throw new Error(`Expected <= 511 unique Pinyin syllables for 9-bit table, got ${syllables.length}`);
  }
  const sylToId = new Map();
  syllables.forEach((s, idx) => sylToId.set(s, idx + 1)); // 0 reserved for unknown

  const sylBlob = Buffer.from(syllables.join('\0'), 'ascii');
  const header = Buffer.alloc(12);
  header.write('ZHPY', 0, 4, 'ascii');
  header.writeUInt16LE(1, 4);
  header.writeUInt16LE(syllables.length, 6);
  header.writeUInt16LE(rangeValues.length, 8);
  header.writeUInt16LE(sylBlob.length, 10);

  const chunks = [header, sylBlob];
  for (const { start, count, arr } of rangeValues) {
    const meta = Buffer.alloc(8);
    meta.writeUInt32LE(start, 0);
    meta.writeUInt32LE(count, 4);
    const low = Buffer.alloc(count);
    const high = Buffer.alloc(Math.ceil(count / 8));
    for (let i = 0; i < count; i++) {
      const id = arr[i] ? sylToId.get(arr[i]) : 0;
      low[i] = id & 0xff;
      if (id & 0x100) {
        high[i >> 3] |= 1 << (i & 7);
      }
    }
    chunks.push(meta, low, high);
  }

  const binary = Buffer.concat(chunks);
  return {
    binary,
    syllableCount: syllables.length,
    mappedCount,
    totalSlots: rangeValues.reduce((acc, r) => acc + r.count, 0),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const espeakPkg = path.join(rootDir, 'node_modules', '@echogarden', 'espeak-ng-emscripten');
  const outPath = path.join(rootDir, 'apps', 'dugonginaja', 'public', 'models', ZH_PINYIN_BIN);
  const res = await buildZhPinyinBinary(espeakPkg);
  fs.writeFileSync(outPath, res.binary);
  const gz = zlib.gzipSync(res.binary, { level: 9 }).byteLength;
  const br = zlib.brotliCompressSync(res.binary, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 },
  }).byteLength;
  console.log(
    `[build-zh-pinyin-dict] Wrote ${path.relative(rootDir, outPath)}: ` +
      `${res.mappedCount}/${res.totalSlots} chars, ${res.syllableCount} syllables | ` +
      `raw=${res.binary.byteLength} B (${(res.binary.byteLength / 1024).toFixed(1)} KB), ` +
      `gzip=${gz} B (${(gz / 1024).toFixed(1)} KB), ` +
      `br=${br} B (${(br / 1024).toFixed(1)} KB)`
  );
}
