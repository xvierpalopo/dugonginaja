/**
 * Builds the trimmed eSpeak-NG package shipped to browsers.
 *
 * The upstream package carries dictionaries for 100+ languages (24 MB, of which Russian alone is 8.5 MB).
 * The apps select the voices en, id, es, fr, de and it. eSpeak also switches dictionary by itself when
 * it meets a foreign script inside a sentence, so the small dictionaries for those scripts stay too.
 * Mandarin (1.6 MB) is a separate file that the engine adds only when a lyric has Chinese characters
 * outside its own table.
 * Output is byte-for-byte the same IPA as the full package; see scripts/verify-espeak-core.mjs.
 */

import fs from 'node:fs';
import path from 'node:path';

/**
 * Bump the suffix whenever the content changes: /espeak/* is served as immutable for a year, so reusing a
 * name could pair an old cached .js (which holds the file offsets) with a new .data.
 */
export const ESPEAK_CORE_JS = 'espeak-core-v1.js';
export const ESPEAK_CORE_DATA = 'espeak-core-v1.data';
export const ESPEAK_MANDARIN_DICT = 'espeak-cmn-v1.dict';

const SELECTED_VOICE_DICTS = ['en', 'id', 'es', 'fr', 'de', 'it'];
const SCRIPT_SWITCH_DICTS = [
  'el', 'hi', 'ko', 'pl', 'bn', 'ta', 'te', 'kn', 'ml', 'gu', 'pa', 'si', 'ka', 'hy',
];
const KEPT_DICTS = new Set([...SELECTED_VOICE_DICTS, ...SCRIPT_SWITCH_DICTS]);

const DATA_ROOT = '/usr/share/espeak-ng-data/';
const PACKAGE_RE = /loadPackage\(\{files:\[(.*?)\],remote_package_size:(\d+)\}\)/s;
const FILE_RE = /\{filename:"([^"]+)",start:(\d+),end:(\d+)\}/g;

function shouldKeep(filename) {
  const rel = filename.slice(DATA_ROOT.length);
  if (rel.endsWith('_dict')) return KEPT_DICTS.has(rel.slice(0, -'_dict'.length));
  return !rel.startsWith('voices/');
}

/** Returns `{ js, data, mandarinDict, fileCount }`. Throws when the upstream package layout is not the one we know. */
export function buildEspeakCore(espeakPackageDir) {
  const js = fs.readFileSync(path.join(espeakPackageDir, 'espeak-ng.js'), 'utf8');
  const data = fs.readFileSync(path.join(espeakPackageDir, 'espeak-ng.data'));

  const match = js.match(PACKAGE_RE);
  if (!match || Number(match[2]) !== data.length) {
    throw new Error('[espeak-core] Unknown espeak-ng package layout; check scripts/build-espeak-core.mjs.');
  }

  const parts = [];
  const entries = [];
  const keptNames = new Set();
  let offset = 0;
  let mandarinDict = null;
  for (const [, filename, start, end] of match[1].matchAll(FILE_RE)) {
    const chunk = data.subarray(Number(start), Number(end));
    if (filename === `${DATA_ROOT}cmn_dict`) mandarinDict = chunk;
    if (!shouldKeep(filename)) continue;
    parts.push(chunk);
    entries.push(`{filename:"${filename}",start:${offset},end:${offset + chunk.length}}`);
    keptNames.add(filename.slice(DATA_ROOT.length));
    offset += chunk.length;
  }

  for (const required of [
    'phondata', 'phonindex', 'phontab', 'intonations', ...[...KEPT_DICTS].map((d) => `${d}_dict`),
  ]) {
    if (!keptNames.has(required)) throw new Error(`[espeak-core] Missing ${required} in espeak-ng package.`);
  }

  if (!mandarinDict) throw new Error('[espeak-core] Missing cmn_dict in espeak-ng package.');

  return {
    mandarinDict,
    js: js.replace(
      PACKAGE_RE,
      () => `loadPackage({files:[${entries.join(',')}],remote_package_size:${offset}})`
    ),
    data: Buffer.concat(parts),
    fileCount: entries.length,
  };
}
