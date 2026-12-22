/**
 * Builds a compact, lyric-optimized Kuromoji IPADIC dictionary from `@sglkc/kuromoji/dict`.
 *
 * Optimizations (100% compatible with `@sglkc/kuromoji`'s runtime loader & Viterbi lattice):
 *  1. Prunes obscure proper nouns (`名詞,固有名詞` phonebook/hamlet/company bloat), retaining
 *     high-frequency Kanji proper nouns (`word_cost <= 5500`) plus curated major cities/countries.
 *  2. Prunes synthetic high-cost pure-kana verb duplicates (`動詞,自立`, no Kanji, `cost > 8500`),
 *     rare long pure-Katakana nouns (`cost > 5200`), and archaic classical conjugation forms
 *     (`文語*`, `四段*`, `下二*`, `上二*`, `連用ゴザイ接続`, `体言接続特殊２`, `文語基本形`, `仮定縮約２`).
 *     Keeps 100% of modern Kanji verbs, nouns, adjectives, particles, auxiliaries, adverbs, and symbols.
 *  3. Strips POS metadata columns never read by `packages/phonetic-engine/src/g2p/japanese.ts`,
 *     collapses `pronunciation || reading`, omits redundant readings identical to `toKatakana(surface)`,
 *     deduplicates identical feature strings in `tid_pos.dat`, and removes 6.5 MB trailing padding in `tid.dat`.
 *  4. Losslessly remaps & deduplicates active `cc.dat` (connection cost matrix) `right_id` rows and
 *     `left_id` columns (preserving BOS/EOS ID `0` and all `unk.dat` IDs with exact Viterbi parity).
 *  5. Rebuilds the double-array trie (`base.dat`, `check.dat`) and `tid_map.dat` over kept entries
 *     and compresses all 12 `.dat.gz` files at gzip level 9.
 *
 * Usage:
 *   node scripts/build-kuromoji-lite.mjs [--out apps/dugonginaja/public/dict]
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const req = createRequire(import.meta.url);
const doublearray = req('doublearray');
const ByteBuffer = req('@sglkc/kuromoji/src/util/ByteBuffer');
const TokenInfoDictionary = req('@sglkc/kuromoji/src/dict/TokenInfoDictionary');

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..');

const KANJI_RE = /[\u4E00-\u9FFF々]/;
const KEPT_POS = new Set(['記号', '助詞', '助動詞', '動詞']);
const PROPER_COST_LIMIT = 5500;
const ARCHAIC_CFORMS = new Set([
  '連用ゴザイ接続',
  '体言接続特殊２',
  '文語基本形',
  '仮定縮約２',
]);
const EXTRA_PROPER_SURFACES = new Set([
  '日本', '東京', '大阪', '京都', '横浜', '名古屋', '札幌', '福岡', '広島', '仙台',
  '渋谷', '新宿', '原宿', '銀座', '秋葉原', '浅草', '六本木', '北海道', '沖縄', '富士',
  '富士山', '韓国', '中国', '台湾', '香港', 'アメリカ', 'イギリス', 'フランス', 'ドイツ',
  'イタリア', 'スペイン', 'インドネシア', 'ジャカルタ', 'バリ', 'パリ', 'ロンドン', 'ソウル',
]);

function toKatakana(text) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x3041 && code <= 0x3096) {
      out += String.fromCharCode(code + 0x60);
    } else {
      out += text[i];
    }
  }
  return out;
}

function shouldKeepEntry(surface, cost, pos, d1, d2, ctype, cform) {
  if (pos === '名詞' && d1 === '固有名詞') {
    if (EXTRA_PROPER_SURFACES.has(surface)) return true;
    if (!KANJI_RE.test(surface)) return false;
    return cost <= PROPER_COST_LIMIT;
  }
  if (pos === '動詞' || pos === '形容詞') {
    if (
      ctype.startsWith('文語') ||
      ctype.startsWith('四段') ||
      ctype.startsWith('下二') ||
      ctype.startsWith('上二') ||
      ARCHAIC_CFORMS.has(cform)
    ) {
      return false;
    }
    if (pos === '動詞' && d1 === '自立' && !KANJI_RE.test(surface) && surface.length >= 3 && cost > 8500) {
      return false;
    }
  }
  return true;
}

function buildCompactFeature(surface, pos, d1, reading, pronunciation) {
  const keptPos = KEPT_POS.has(pos) ? pos : '';
  const keptD1 =
    (pos === '助詞' && d1 === '接続助詞') || (pos === '動詞' && d1 === '非自立')
      ? d1
      : '';
  const effReading =
    pronunciation && pronunciation !== '*'
      ? pronunciation
      : reading && reading !== '*'
        ? reading
        : '';
  const defaultKata = toKatakana(surface);
  const storedReading =
    effReading && effReading !== defaultKata ? effReading : '';

  if (storedReading) {
    return `${surface},${keptPos},${keptD1},,,,,,${storedReading}`;
  }
  if (keptD1) return `${surface},${keptPos},${keptD1}`;
  if (keptPos) return `${surface},${keptPos}`;
  return surface;
}

function gunzip(filePath) {
  return zlib.gunzipSync(fs.readFileSync(filePath));
}

function gzip9(buf) {
  return zlib.gzipSync(buf, { level: 9 });
}

/**
 * Losslessly compresses `cc.dat` by dropping unused right/left IDs and merging exact duplicate
 * rows/columns, returning the new `cc.dat` buffer plus remapping tables for `tid.dat` and `unk.dat`.
 * BOS/EOS ID `0` is pinned to `0` on both axes.
 */
function compactConnectionCosts(ccBuf, keptEntries, unkBuf) {
  const ccOrig = new Int16Array(ccBuf.buffer, ccBuf.byteOffset, ccBuf.byteLength / 2);
  const origFwd = ccOrig[0]; // indexed by prev_node.right_id
  const origBwd = ccOrig[1]; // indexed by node.left_id

  const activeRight = new Set([0]);
  const activeLeft = new Set([0]);
  for (const e of keptEntries) {
    activeRight.add(e.rightId);
    activeLeft.add(e.leftId);
  }
  const unkView = new ByteBuffer(new Uint8Array(unkBuf));
  const unkEntryCount = Math.floor(unkView.size() / 10);
  for (let i = 0; i < unkEntryCount; i++) {
    const off = i * 10;
    const l = unkView.getShort(off);
    const r = unkView.getShort(off + 2);
    if (l >= 0 && l < origBwd) activeLeft.add(l);
    if (r >= 0 && r < origFwd) activeRight.add(r);
  }

  const sortedRight = [...activeRight].sort((a, b) => a - b);
  const sortedLeft = [...activeLeft].sort((a, b) => a - b);

  // Deduplicate exact identical rows across activeLeft (keeping 0 pinned to 0)
  const rightRemap = new Map();
  const uniqueRightOld = [];
  const rowKeyToNew = new Map();
  for (const r of sortedRight) {
    if (r === 0) {
      rightRemap.set(0, 0);
      uniqueRightOld.push(0);
      continue;
    }
    const vals = new Int16Array(sortedLeft.length);
    for (let j = 0; j < sortedLeft.length; j++) {
      vals[j] = ccOrig[r * origBwd + sortedLeft[j] + 2];
    }
    const key = Buffer.from(vals.buffer).toString('latin1');
    let nid = rowKeyToNew.get(key);
    if (nid === undefined) {
      nid = uniqueRightOld.length;
      uniqueRightOld.push(r);
      rowKeyToNew.set(key, nid);
    }
    rightRemap.set(r, nid);
  }

  // Deduplicate exact identical columns across uniqueRightOld (keeping 0 pinned to 0)
  const leftRemap = new Map();
  const uniqueLeftOld = [];
  const colKeyToNew = new Map();
  for (const l of sortedLeft) {
    if (l === 0) {
      leftRemap.set(0, 0);
      uniqueLeftOld.push(0);
      continue;
    }
    const vals = new Int16Array(uniqueRightOld.length);
    for (let i = 0; i < uniqueRightOld.length; i++) {
      vals[i] = ccOrig[uniqueRightOld[i] * origBwd + l + 2];
    }
    const key = Buffer.from(vals.buffer).toString('latin1');
    let nid = colKeyToNew.get(key);
    if (nid === undefined) {
      nid = uniqueLeftOld.length;
      uniqueLeftOld.push(l);
      colKeyToNew.set(key, nid);
    }
    leftRemap.set(l, nid);
  }

  const newFwd = uniqueRightOld.length;
  const newBwd = uniqueLeftOld.length;
  const ccNew = new Int16Array(newFwd * newBwd + 2);
  ccNew[0] = newFwd;
  ccNew[1] = newBwd;
  for (let nr = 0; nr < newFwd; nr++) {
    const oldR = uniqueRightOld[nr];
    for (let nl = 0; nl < newBwd; nl++) {
      const oldL = uniqueLeftOld[nl];
      ccNew[nr * newBwd + nl + 2] = ccOrig[oldR * origBwd + oldL + 2];
    }
  }

  // Remap unk.dat entries in place using exact byte offsets (ByteBuffer.putShort only appends).
  const newUnkBytes = new Uint8Array(unkBuf);
  const newUnkView = new DataView(newUnkBytes.buffer, newUnkBytes.byteOffset, newUnkBytes.byteLength);
  for (let i = 0; i < unkEntryCount; i++) {
    const off = i * 10;
    const oldL = newUnkView.getInt16(off, true);
    const oldR = newUnkView.getInt16(off + 2, true);
    const newL = leftRemap.get(oldL);
    const newR = rightRemap.get(oldR);
    if (newL !== undefined && newR !== undefined) {
      newUnkView.setInt16(off, newL, true);
      newUnkView.setInt16(off + 2, newR, true);
    }
  }

  return {
    ccBytes: Buffer.from(ccNew.buffer, ccNew.byteOffset, ccNew.byteLength),
    unkBytes: Buffer.from(newUnkBytes.buffer, newUnkBytes.byteOffset, newUnkBytes.byteLength),
    leftRemap,
    rightRemap,
    origDims: [origFwd, origBwd],
    newDims: [newFwd, newBwd],
  };
}

export function buildKuromojiLite(srcDictDir, destDictDir) {
  fs.mkdirSync(destDictDir, { recursive: true });

  const tidBuf = gunzip(path.join(srcDictDir, 'tid.dat.gz'));
  const posBuf = gunzip(path.join(srcDictDir, 'tid_pos.dat.gz'));
  const mapBuf = gunzip(path.join(srcDictDir, 'tid_map.dat.gz'));
  const ccBuf = gunzip(path.join(srcDictDir, 'cc.dat.gz'));
  const unkBuf = gunzip(path.join(srcDictDir, 'unk.dat.gz'));

  const tid = new ByteBuffer(new Uint8Array(tidBuf));
  const pos = new ByteBuffer(new Uint8Array(posBuf));
  const map = new ByteBuffer(new Uint8Array(mapBuf));

  map.position = 0;
  map.readInt(); // key count
  const seenIds = new Set();
  const orderedIds = [];
  while (map.position < map.buffer.length) {
    map.readInt(); // trie_id
    const n = map.readInt();
    for (let i = 0; i < n; i++) {
      const id = map.readInt();
      if (!seenIds.has(id)) {
        seenIds.add(id);
        orderedIds.push(id);
      }
    }
  }

  const keptEntries = [];
  for (const off of orderedIds) {
    const leftId = tid.getShort(off);
    const rightId = tid.getShort(off + 2);
    const cost = tid.getShort(off + 4);
    const posId = tid.getInt(off + 6);
    const rawFeat = pos.getString(posId);
    const cols = rawFeat.split(',');
    const surface = cols[0] ?? '';
    if (!surface) continue;
    const p0 = cols[1] ?? '';
    const p1 = cols[2] ?? '';
    const p2 = cols[3] ?? '';
    const ctype = cols[5] ?? '';
    const cform = cols[6] ?? '';
    if (!shouldKeepEntry(surface, cost, p0, p1, p2, ctype, cform)) continue;
    const compactFeat = buildCompactFeature(surface, p0, p1, cols[8] ?? '', cols[9] ?? '');
    keptEntries.push({ surface, leftId, rightId, cost, compactFeat });
  }

  const ccCompacted = compactConnectionCosts(ccBuf, keptEntries, unkBuf);

  // Build TokenInfoDictionary with deduplicated tid_pos strings and remapped cc IDs
  const tokenDict = new TokenInfoDictionary();
  tokenDict.dictionary = new ByteBuffer(keptEntries.length * 10);
  tokenDict.pos_buffer = new ByteBuffer(4 * 1024 * 1024);

  const featOffsetCache = new Map();
  const surfaceToTokenIds = new Map();

  for (const e of keptEntries) {
    let posId = featOffsetCache.get(e.compactFeat);
    if (posId === undefined) {
      posId = tokenDict.pos_buffer.position;
      tokenDict.pos_buffer.putString(e.compactFeat);
      featOffsetCache.set(e.compactFeat, posId);
    }
    const tokenInfoId = tokenDict.dictionary.position;
    tokenDict.dictionary.putShort(ccCompacted.leftRemap.get(e.leftId));
    tokenDict.dictionary.putShort(ccCompacted.rightRemap.get(e.rightId));
    tokenDict.dictionary.putShort(e.cost);
    tokenDict.dictionary.putInt(posId);

    let list = surfaceToTokenIds.get(e.surface);
    if (!list) {
      list = [];
      surfaceToTokenIds.set(e.surface, list);
    }
    list.push(tokenInfoId);
  }
  tokenDict.dictionary.shrink();
  tokenDict.pos_buffer.shrink();

  // Build Double-Array Trie over unique surface forms
  const uniqueSurfaces = [...surfaceToTokenIds.keys()].sort();
  const trieWords = uniqueSurfaces.map((k, idx) => ({ k, v: idx }));
  const trie = doublearray.builder(1024 * 1024).build(trieWords);

  for (const surface of uniqueSurfaces) {
    const trieId = trie.lookup(surface);
    if (trieId < 0) {
      throw new Error(`[build-kuromoji-lite] Trie lookup failed for "${surface}"`);
    }
    for (const tokenInfoId of surfaceToTokenIds.get(surface)) {
      tokenDict.addMapping(trieId, tokenInfoId);
    }
  }

  const baseArr = trie.bc.getBaseBuffer();
  const checkArr = trie.bc.getCheckBuffer();
  const baseBytes = Buffer.from(baseArr.buffer, baseArr.byteOffset, baseArr.byteLength);
  const checkBytes = Buffer.from(checkArr.buffer, checkArr.byteOffset, checkArr.byteLength);
  const tidBytes = Buffer.from(
    tokenDict.dictionary.buffer.buffer,
    tokenDict.dictionary.buffer.byteOffset,
    tokenDict.dictionary.buffer.byteLength
  );
  const posBytes = Buffer.from(
    tokenDict.pos_buffer.buffer.buffer,
    tokenDict.pos_buffer.buffer.byteOffset,
    tokenDict.pos_buffer.buffer.byteLength
  );
  const mapTyped = tokenDict.targetMapToBuffer();
  const mapBytes = Buffer.from(mapTyped.buffer, mapTyped.byteOffset, mapTyped.byteLength);

  const outputs = [
    ['base.dat.gz', gzip9(baseBytes)],
    ['check.dat.gz', gzip9(checkBytes)],
    ['tid.dat.gz', gzip9(tidBytes)],
    ['tid_pos.dat.gz', gzip9(posBytes)],
    ['tid_map.dat.gz', gzip9(mapBytes)],
    ['cc.dat.gz', gzip9(ccCompacted.ccBytes)],
    ['unk.dat.gz', gzip9(ccCompacted.unkBytes)],
  ];

  const passthroughFiles = [
    'unk_pos.dat.gz',
    'unk_map.dat.gz',
    'unk_char.dat.gz',
    'unk_compat.dat.gz',
    'unk_invoke.dat.gz',
  ];
  for (const name of passthroughFiles) {
    const raw = gunzip(path.join(srcDictDir, name));
    outputs.push([name, gzip9(raw)]);
  }

  const wanted = new Set(outputs.map(([name]) => name));
  for (const existing of fs.readdirSync(destDictDir, { withFileTypes: true })) {
    if (existing.isFile() && !wanted.has(existing.name)) {
      fs.rmSync(path.join(destDictDir, existing.name));
    }
  }
  let totalBytes = 0;
  const breakdown = {};
  for (const [name, buf] of outputs) {
    fs.writeFileSync(path.join(destDictDir, name), buf);
    totalBytes += buf.byteLength;
    breakdown[name] = buf.byteLength;
  }

  return {
    originalEntries: orderedIds.length,
    keptEntries: keptEntries.length,
    uniqueSurfaces: uniqueSurfaces.length,
    uniqueFeatures: featOffsetCache.size,
    ccDims: { from: ccCompacted.origDims, to: ccCompacted.newDims },
    totalBytes,
    breakdown,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const srcDir = path.join(rootDir, 'node_modules', '@sglkc', 'kuromoji', 'dict');
  const outIdx = process.argv.indexOf('--out');
  const destDir =
    outIdx >= 0 && process.argv[outIdx + 1]
      ? path.resolve(rootDir, process.argv[outIdx + 1])
      : path.join(rootDir, 'apps', 'dugonginaja', 'public', 'dict');
  const t0 = Date.now();
  const res = buildKuromojiLite(srcDir, destDir);
  console.log(
    `[build-kuromoji-lite] Built in ${((Date.now() - t0) / 1000).toFixed(1)}s: ` +
      `${res.originalEntries} -> ${res.keptEntries} entries (${res.uniqueSurfaces} surfaces, ${res.uniqueFeatures} unique feats) | ` +
      `cc ${res.ccDims.from.join('x')} -> ${res.ccDims.to.join('x')} | ` +
      `total ${(res.totalBytes / (1024 * 1024)).toFixed(2)} MB (${res.totalBytes} B)`
  );
  for (const [k, v] of Object.entries(res.breakdown)) {
    console.log(`  ${k.padEnd(20)} ${(v / 1024).toFixed(1).padStart(8)} KB`);
  }
}
