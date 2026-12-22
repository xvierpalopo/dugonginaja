/**
 * Zero-Skew Offline IPA Corpus Exporter for DugonginAja (Wave 4B-1).
 *
 * Uses the exact bundled browser runtime (`public/espeak/espeak-core-v1.js` +
 * `public/espeak/espeak-core-v1.data`) inside Node to export deterministic IPA for
 * 10k-12k top frequency words per Latin language (`en-us`, `en-gb`, `fr-fr`,
 * `de`, `es`, `it`) plus unique Latin lyric tokens from local LRCLIB cache.
 *
 * Usage:
 *   node ml-training/export_espeak_ipa.mjs [--limit 12000]
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const OUT_PATH = path.join(ROOT, 'ml-training', 'datasets', 'espeak_ipa_corpus.jsonl');
const ESPEAK_JS = path.join(ROOT, 'apps', 'dugonginaja', 'public', 'espeak', 'espeak-core-v1.js');
const ESPEAK_DATA = path.join(ROOT, 'apps', 'dugonginaja', 'public', 'espeak', 'espeak-core-v1.data');
const PY_BIN = path.join(ROOT, 'ml-training', '.venv', 'bin', 'python');

const VOICE_MAP = {
  'en-us': 'en-us',
  'en-gb': 'en-gb-x-rp',
  'fr-fr': 'fr',
  de: 'de',
  es: 'es',
  it: 'it',
};

const WF_LANG_MAP = {
  'en-us': 'en',
  'en-gb': 'en',
  'fr-fr': 'fr',
  de: 'de',
  es: 'es',
  it: 'it',
};

const VOICE_TAG_RE = /\([a-zA-Z0-9_-]{1,12}\)/g;

function stripEspeakTags(raw) {
  return String(raw || '')
    .replace(VOICE_TAG_RE, '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseLimitArg() {
  const idx = process.argv.indexOf('--limit');
  if (idx >= 0 && process.argv[idx + 1]) {
    const val = Number.parseInt(process.argv[idx + 1], 10);
    if (Number.isFinite(val) && val >= 500) return val;
  }
  return 12000;
}

function collectCandidateWords(limitPerLang) {
  const pyCode = `
import json, re
from pathlib import Path
from wordfreq import top_n_list

limit = ${limitPerLang}
wf_map = ${JSON.stringify(WF_LANG_MAP)}
patterns = {
    "en-us": re.compile(r"^[a-z]+(?:'[a-z]+)?$"),
    "en-gb": re.compile(r"^[a-z]+(?:'[a-z]+)?$"),
    "fr-fr": re.compile(r"^[a-zàâçèéêëîïôùûüœæ]+(?:'[a-zàâçèéêëîïôùûüœæ]+)?$"),
    "de": re.compile(r"^[a-zäöüß]+$"),
    "es": re.compile(r"^[a-záéíóúüñ]+$"),
    "it": re.compile(r"^[a-zàèéìòóù]+$"),
}

out = {k: [] for k in wf_map}
seen = {k: set() for k in wf_map}

def push(lang, w, source):
    w = w.strip().lower().replace("’", "'").strip("'")
    if len(w) < 1 or len(w) > 28:
        return
    if not patterns[lang].fullmatch(w):
        return
    if w in seen[lang]:
        return
    seen[lang].add(w)
    out[lang].append({"w": w, "s": source})

# 1. Local LRCLIB cached lyric words first (highest domain relevance)
base = Path("ml-training")
seeds_path = base / "seed_songs.json"
lrclib_dir = base / ".cache" / "lrclib"
slug_lang = {}
if seeds_path.exists():
    for item in json.loads(seeds_path.read_text(encoding="utf-8")):
        raw = f"{item.get('artist', '')}_{item.get('title', '')}"
        asc = re.sub(r"[^a-zA-Z0-9]+", "_", raw.encode("ascii", "ignore").decode("ascii")).strip("_").lower()[:80]
        slug_lang[asc] = str(item.get("language") or "en-us")

latin_re = re.compile(r"[A-Za-zÀ-ÖØ-öø-ÿœæß]+(?:'[A-Za-zÀ-ÖØ-öø-ÿ]+)?")
if lrclib_dir.exists():
    for cf in sorted(lrclib_dir.glob("*.json")):
        lang_hint = slug_lang.get(cf.stem, "en-us")
        target_langs = [lang_hint] if lang_hint in wf_map else ["en-us"]
        try:
            payload = json.loads(cf.read_text(encoding="utf-8"))
            tracks = payload.get("tracks") if isinstance(payload, dict) else payload
            if not tracks:
                continue
            raw_lyrics = str(tracks[0].get("syncedLyrics") or tracks[0].get("plainLyrics") or "")
            cleaned = re.sub(r"\\[\\d{1,3}:\\d{2}(?:[.:]\\d{1,3})?\\]", " ", raw_lyrics).replace("’", "'")
            for tok in latin_re.findall(cleaned):
                for tl in target_langs:
                    push(tl, tok, "lrclib")
        except Exception:
            continue

# 2. High-frequency wordfreq vocabulary up to limitPerLang
for lang, wf_code in wf_map.items():
    for w in top_n_list(wf_code, int(limit * 1.4)):
        if len(out[lang]) >= limit:
            break
        push(lang, w, "wordfreq")

print(json.dumps(out, ensure_ascii=False))
`;

  const proc = spawnSync(PY_BIN, ['-c', pyCode], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (proc.status !== 0) {
    throw new Error(`Python word collector failed: ${proc.stderr || proc.stdout}`);
  }
  return JSON.parse(proc.stdout);
}

async function main() {
  const t0 = Date.now();
  const limitPerLang = parseLimitArg();

  if (!fs.existsSync(ESPEAK_JS) || !fs.existsSync(ESPEAK_DATA)) {
    throw new Error('Bundled eSpeak assets missing under apps/dugonginaja/public/espeak/. Run npm run postinstall first.');
  }

  console.log(`[export_espeak_ipa] Collecting up to ${limitPerLang} words per language...`);
  const candidatesByLang = collectCandidateWords(limitPerLang);

  const mod = await import(pathToFileURL(ESPEAK_JS).href);
  const ESpeakNg = mod.default;
  const dataBuf = fs.readFileSync(ESPEAK_DATA).buffer;
  const inst = await ESpeakNg({
    getPreloadedPackage: () => dataBuf,
    print: () => {},
    printErr: () => {},
  });
  const worker = new inst.eSpeakNGWorker();

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  const ws = fs.createWriteStream(OUT_PATH, { encoding: 'utf8' });

  const stats = {};
  const samples = {};
  let totalWritten = 0;

  for (const [lang, voiceId] of Object.entries(VOICE_MAP)) {
    const ret = worker.set_voice(voiceId, 0);
    if (ret !== 0) {
      throw new Error(`eSpeak set_voice('${voiceId}') failed with code ${ret} for lang '${lang}'`);
    }

    const items = candidatesByLang[lang] || [];
    let count = 0;
    let skippedEmpty = 0;
    let lrclibCount = 0;
    const langSamples = [];

    for (const item of items) {
      const rawIpa = worker.synthesize_ipa(item.w).ipa;
      const ipa = stripEspeakTags(rawIpa).replace(/\s+/g, '_');
      if (!ipa) {
        skippedEmpty += 1;
        continue;
      }
      ws.write(`${JSON.stringify({ lang, word: item.w, ipa, src: item.s })}\n`);
      count += 1;
      totalWritten += 1;
      if (item.s === 'lrclib') lrclibCount += 1;
      if (langSamples.length < 5 && item.w.length >= 4) {
        langSamples.push({ word: item.w, ipa });
      }
    }

    stats[lang] = { voice: voiceId, count, lrclibCount, skippedEmpty };
    samples[lang] = langSamples;
    console.log(
      `[export_espeak_ipa] ${lang.padEnd(5)} (voice=${voiceId.padEnd(10)} ret=0) -> ${count} words (lrclib=${lrclibCount}, skipped=${skippedEmpty})`
    );
  }

  await new Promise((resolve, reject) => {
    ws.on('finish', resolve);
    ws.on('error', reject);
    ws.end();
  });

  const sizeMb = (fs.statSync(OUT_PATH).size / (1024 * 1024)).toFixed(2);
  const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`[export_espeak_ipa] Wrote ${totalWritten} entries to ${OUT_PATH} (${sizeMb} MB) in ${elapsedSec}s`);
  console.log('[export_espeak_ipa] Samples:', JSON.stringify(samples, null, 2));
}

main().catch((err) => {
  console.error('[export_espeak_ipa] ERROR:', err);
  process.exit(1);
});
