import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import ts from 'typescript';

const ROOT = process.cwd();
const WORDLIST_DIR = path.join(ROOT, 'scripts', 'soramimi-wordlists');
const OUT_DIR = path.join(ROOT, 'apps', 'dugonginaja', 'public', 'models', 'soramimi');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dugong-soramimi-build-'));

const COMPILE_FILES = [
  'packages/phonetic-engine/src/types.ts',
  'packages/phonetic-engine/src/asset-progress.ts',
  'packages/phonetic-engine/src/asset-url.ts',
  'packages/phonetic-engine/src/asset-cache.ts',
  'packages/phonetic-engine/src/ml/syllabifier.ts',
  'packages/phonetic-engine/src/g2p/korean.ts',
  'packages/phonetic-engine/src/g2p/espeak.ts',
  'packages/phonetic-engine/src/g2p/japanese.ts',
  'packages/phonetic-engine/src/g2p/chinese.ts',
  'packages/phonetic-engine/src/g2p/thai.ts',
  'packages/phonetic-engine/src/g2p/filipino.ts',
  'packages/phonetic-engine/src/phonetics/targets/ipa-syllables.ts',
  'packages/phonetic-engine/src/phonetics/targets/toIndonesian.ts',
  'packages/phonetic-engine/src/phonetics/targets/toRomaji.ts',
  'packages/phonetic-engine/src/phonetics/soramimi.ts',
];

function compileToCjs(relFiles) {
  for (const rel of relFiles) {
    const srcPath = path.join(ROOT, rel);
    const outPath = path.join(tmpDir, rel.replace(/\.ts$/, '.cjs'));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    let code = fs.readFileSync(srcPath, 'utf8');
    code = code.replace(/from\s+['"]@dugongin\/phonetic-engine\/([^'"]+)['"]/g, (_, target) => {
      const targetOut = path.join(tmpDir, 'packages', 'phonetic-engine', 'src', target.replace(/\.ts$/, ''));
      let relReq = path.relative(path.dirname(outPath), targetOut).replace(/\\/g, '/');
      if (!relReq.startsWith('.')) relReq = `./${relReq}`;
      return `from '${relReq}'`;
    });
    code = code.replace(/from\s+['"]@\/([^'"]+)['"]/g, (_, target) => {
      const targetOut = path.join(tmpDir, 'apps', 'dugonginaja', 'src', target.replace(/\.ts$/, ''));
      let relReq = path.relative(path.dirname(outPath), targetOut).replace(/\\/g, '/');
      if (!relReq.startsWith('.')) relReq = `./${relReq}`;
      return `from '${relReq}'`;
    });
    const transpiled = ts.transpileModule(code, {
      fileName: srcPath,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
    });
    let js = transpiled.outputText;
    js = js.replace(/require\((['"])(\.[^'"]+)\1\)/g, (full, quote, reqPath) => {
      if (reqPath.endsWith('.cjs') || reqPath.endsWith('.json')) return full;
      const absCandidate = path.resolve(path.dirname(outPath), `${reqPath}.cjs`);
      if (relFiles.some((f) => path.resolve(tmpDir, f.replace(/\.ts$/, '.cjs')) === absCandidate)) {
        return `require(${quote}${reqPath}.cjs${quote})`;
      }
      const absIndex = path.resolve(path.dirname(outPath), reqPath, 'index.cjs');
      if (relFiles.some((f) => path.resolve(tmpDir, f.replace(/\.ts$/, '.cjs')) === absIndex)) {
        return `require(${quote}${reqPath}/index.cjs${quote})`;
      }
      return full;
    });
    fs.writeFileSync(outPath, js, 'utf8');
  }
}

function readWordlist(fileName) {
  const fullPath = path.join(WORDLIST_DIR, fileName);
  if (!fs.existsSync(fullPath)) return [];
  const raw = fs.readFileSync(fullPath, 'utf8');
  const seen = new Set();
  const out = [];
  for (const line of raw.split(/\r?\n/)) {
    const cleaned = line.trim();
    if (!cleaned || cleaned.startsWith('#')) continue;
    if (seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  return out;
}

const EN_SKIP_JARGON = new Set([
  'noone', 'oring', 'recv', 'stat', 'url', 'api', 'cd', 'mp3', 'wav', 'async',
  'await', 'enum', 'struct', 'tuple', 'auth', 'logout', 'signup', 'unfollow',
  'tarte', 'hihat', 'tablas', 'stache', 'dj', 'mc', 'tv', 'ai', 'brb', 'col',
  'min', 'sec', 'sub', 'pub', 'log', 'mid', 'lo', 'fi', 'hi', 'eta', 'xi',
  'psi', 'od',
]);

// Literary/archaic short words that beat common words in pun matching despite low everyday use
const LANG_SKIP_SHORT = {
  it: new Set(['od']),
  fr: new Set(['xlr', 'wav', 'mms', 'pvc', 'vtc', 'irm', 'suv']),
};

const LATIN_SHORT_FILTER_LANGS = new Set(['en', 'id', 'es', 'fr', 'de', 'it', 'tl']);
const SHORT_WORD_MIN_ZIPF = 3.6;
const EN_KEEP_COMMON_SHORT = new Set([
  'i', 'a', 'am', 'my', 'no', 'go', 'do', 'oh', 'saw', 'say', 'eye', 'our',
  'you', 'are', 'the', 'all', 'or', 'yes', 'hey', 'hi', 'ok', 'shy', 'sigh',
]);

function scoreFrequencies(langWordsMap) {
  const pythonBin = path.join(ROOT, 'ml-training', '.venv', 'bin', 'python');
  const scorerPath = path.join(ROOT, 'scripts', 'score-soramimi-freq.py');

  if (fs.existsSync(pythonBin) && fs.existsSync(scorerPath)) {
    const res = spawnSync(pythonBin, [scorerPath], {
      input: JSON.stringify({ languages: langWordsMap }),
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    });
    if (res.status === 0 && res.stdout) {
      return JSON.parse(res.stdout);
    }
    console.warn(`[freq] scorer exited ${res.status}: ${(res.stderr || '').trim()}; falling back to wordlist order`);
  } else {
    console.warn('[freq] ml-training/.venv/bin/python not found; falling back to wordlist order');
  }

  const fallback = {};
  for (const [lang, words] of Object.entries(langWordsMap)) {
    const denom = Math.max(1, words.length - 1);
    const zipf = words.map((_, i) => Number((6.5 - (i / denom) * 2.8).toFixed(3)));
    const buckets = zipf
      .map((z) => Math.max(0, Math.min(9, Math.round((z - 2.0) * 1.8))))
      .join('');
    fallback[lang] = { source: 'wordlist-fallback', zipf, buckets };
  }
  return fallback;
}

function loadSystemEnglishDict() {
  const dictPath = '/usr/share/dict/words';
  if (!fs.existsSync(dictPath)) return null;
  const set = new Set();
  const raw = fs.readFileSync(dictPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const w = line.trim().toLowerCase();
    if (w) set.add(w);
  }
  return set;
}

const VOICE_TAG_RE = /\([a-zA-Z0-9_-]{1,12}\)/g;
function stripEspeakTags(raw) {
  return raw.replace(VOICE_TAG_RE, '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
}

function espeakWordIpa(worker, word) {
  const { ipa } = worker.synthesize_ipa(word);
  return stripEspeakTags(ipa);
}

function espeakBatchIpa(worker, words, batchSize = 80) {
  const out = new Array(words.length);
  for (let start = 0; start < words.length; start += batchSize) {
    const slice = words.slice(start, start + batchSize);
    // Use newline-separated synthesis per word for exact 1-to-1 fidelity without coarticulation glitches
    for (let i = 0; i < slice.length; i++) {
      out[start + i] = espeakWordIpa(worker, slice[i]);
    }
  }
  return out;
}

function buildCompactReadingFallback(raw) {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function countRoughSyllables(corePhonemes) {
  const matches = corePhonemes.match(/[aEeViyuo]+/g);
  return matches ? matches.length : 0;
}

function finalizeEntries(rawEntries, maxEntries = 3500) {
  const seenSurface = new Set();
  const valid = [];

  for (const item of rawEntries) {
    const surface = item.surface.trim();
    const phonemes = item.phonemes.trim();
    if (!surface || !phonemes) continue;
    if (phonemes.length < 1 || phonemes.length > 13) continue;
    const sylls = countRoughSyllables(phonemes);
    if (sylls < 1 || sylls > 4) continue;
    if (seenSurface.has(surface.toLowerCase())) continue;
    seenSurface.add(surface.toLowerCase());
    const bucket = Math.max(0, Math.min(9, Number.isFinite(item.bucket) ? item.bucket : 5));
    const tuple = item.reading
      ? [surface, phonemes, item.reading.trim()]
      : [surface, phonemes];
    valid.push({ tuple, bucket, len: phonemes.length, surface });
  }

  // Prefer higher-frequency words when trimming to maxEntries so everyday words survive.
  valid.sort((a, b) => {
    if (b.bucket !== a.bucket) return b.bucket - a.bucket;
    if (a.len !== b.len) return a.len - b.len;
    return a.surface.localeCompare(b.surface);
  });

  const kept = valid.slice(0, maxEntries);
  return {
    w: kept.map((x) => x.tuple),
    f: kept.map((x) => String(x.bucket)).join(''),
  };
}

try {
  compileToCjs(COMPILE_FILES);
  const req = createRequire(import.meta.url);
  const load = (rel) => req(path.join(tmpDir, rel.replace(/\.ts$/, '.cjs')));

  const { normalizeIpaToCorePhonemes } = load('packages/phonetic-engine/src/phonetics/soramimi.ts');
  const { phonemizeKoreanWord, hasHangul } = load('packages/phonetic-engine/src/g2p/korean.ts');
  const { katakanaToIpa, toKatakana } = load('packages/phonetic-engine/src/g2p/japanese.ts');
  const { chineseWordToIpa, extractMandarinPinyinSyllables, hasUnknownHanzi } = load('packages/phonetic-engine/src/g2p/chinese.ts');
  const { thaiWordToIpa, thaiWordToEasyLyrics, hasThai } = load('packages/phonetic-engine/src/g2p/thai.ts');
  const { filipinoWordToIpa } = load('packages/phonetic-engine/src/g2p/filipino.ts');
  const { renderToRomaji } = load('packages/phonetic-engine/src/phonetics/targets/toRomaji.ts');

  const espeakModPath = pathToFileURL(
    path.join(ROOT, 'node_modules/@echogarden/espeak-ng-emscripten/espeak-ng.js')
  ).href;
  const espeakMod = await import(espeakModPath);
  const ESpeakNg = espeakMod.default;
  const dataBuf = fs.readFileSync(path.join(ROOT, 'apps/dugonginaja/public/espeak/espeak-ng.data')).buffer;
  const mod = await ESpeakNg({
    getPreloadedPackage: () => dataBuf,
    print: () => {},
    printErr: () => {},
  });
  const espeak = new mod.eSpeakNGWorker();

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const systemEn = loadSystemEnglishDict();
  const report = [];

  // Pre-load candidate word lists for all 11 languages so we can batch-score frequencies once
  const idCandidates = readWordlist('id.txt').filter((w) => /^[a-zA-Z]{1,18}$/.test(w));
  const skippedEn = [];
  const enCandidates = readWordlist('en.txt').filter((w) => {
    if (!/^[a-zA-Z]{1,16}$/.test(w)) return false;
    if (w.length === 1 && w !== 'I' && w !== 'a' && w !== 'A') return false;
    const lower = w.toLowerCase();
    if (EN_SKIP_JARGON.has(lower)) {
      skippedEn.push(w);
      return false;
    }
    return true;
  });
  const esCandidates = readWordlist('es.txt').filter((w) => /^[\p{L}]{1,18}$/u.test(w));
  const frCandidates = readWordlist('fr.txt').filter(
    (w) => /^[\p{L}]{1,18}$/u.test(w) && !LANG_SKIP_SHORT.fr.has(w.toLowerCase())
  );
  const deCandidates = readWordlist('de.txt').filter((w) => /^[\p{L}]{1,18}$/u.test(w));
  const itCandidates = readWordlist('it.txt').filter(
    (w) => /^[\p{L}]{1,18}$/u.test(w) && !LANG_SKIP_SHORT.it.has(w.toLowerCase())
  );
  const koCandidates = readWordlist('ko.txt').filter(
    (w) => hasHangul(w) && /^[\uAC00-\uD7A3]{1,4}$/.test(w)
  );
  const jaKanjiRaw = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'apps/dugonginaja/public/models/ja_kanji_lexicon.json'), 'utf8')
  );
  const jaCandidates = [];
  const seenJa = new Set();
  for (const line of readWordlist('ja.txt')) {
    const [surface, kanaRaw] = line.split('\t').map((s) => s.trim());
    if (!surface || !kanaRaw || seenJa.has(surface)) continue;
    const kata = toKatakana(kanaRaw);
    if (!/^[ァ-ヴー]+$/.test(kata) || kata.length < 1 || kata.length > 6) continue;
    seenJa.add(surface);
    jaCandidates.push({ surface, kata });
  }
  for (const [surface, reading] of Object.entries(jaKanjiRaw)) {
    if (seenJa.has(surface)) continue;
    if (typeof reading !== 'string') continue;
    if (surface.length < 1 || surface.length > 4) continue;
    if (surface.endsWith('っ') || reading.endsWith('ッ') || reading.includes('ッッ')) continue;
    if (/[\u4E00-\u9FFF][ぁ-ん]$/.test(surface) && /[さかきがちになばまらわ]$/.test(surface)) continue;
    const kata = toKatakana(reading);
    if (!/^[ァ-ヴー]{2,6}$/.test(kata)) continue;
    seenJa.add(surface);
    jaCandidates.push({ surface, kata });
  }
  const zhCandidates = readWordlist('zh.txt').filter(
    (w) => /^[\u4E00-\u9FFF]{1,3}$/.test(w) && !hasUnknownHanzi(w)
  );
  const thCandidates = readWordlist('th.txt').filter(
    (w) => hasThai(w) && /^[\u0E00-\u0E7F]{1,12}$/.test(w)
  );
  const tlCandidates = readWordlist('tl.txt').filter((w) => /^[a-zA-ZñÑ]{1,16}$/.test(w));

  const freqMap = scoreFrequencies({
    id: idCandidates,
    en: enCandidates,
    es: esCandidates,
    fr: frCandidates,
    de: deCandidates,
    it: itCandidates,
    ko: koCandidates,
    ja: jaCandidates.map((x) => x.surface),
    zh: zhCandidates,
    th: thCandidates,
    tl: tlCandidates,
  });

  console.log('\n=== Frequency Scorer Sources ===');
  for (const [lang, info] of Object.entries(freqMap)) {
    console.log(`  [${lang}] ${info.source} (${info.zipf.length} words)`);
  }

  const filterRareShort = (langId, surface, zipf) => {
    if (!LATIN_SHORT_FILTER_LANGS.has(langId)) return true;
    const len = surface.length;
    if (len < 2 || len > 3) return true;
    if (langId === 'en' && EN_KEEP_COMMON_SHORT.has(surface.toLowerCase())) return true;
    return zipf >= SHORT_WORD_MIN_ZIPF;
  };

  // Helper for eSpeak-backed Latin languages
  const buildEspeakLang = (langId, voice, candidates) => {
    const fInfo = freqMap[langId];
    const kept = [];
    const keptBuckets = [];
    let droppedShort = 0;

    for (let i = 0; i < candidates.length; i++) {
      const surface = candidates[i];
      const zipf = fInfo?.zipf?.[i] ?? 4.5;
      const bucket = Number(fInfo?.buckets?.[i] ?? '5');
      if (!filterRareShort(langId, surface, zipf)) {
        droppedShort += 1;
        continue;
      }
      kept.push(surface);
      keptBuckets.push(bucket);
    }

    if (droppedShort > 0) {
      console.log(`[${langId}] dropped ${droppedShort} rare 2-3 char words (zipf < ${SHORT_WORD_MIN_ZIPF})`);
    }
    if (kept.length === 0) {
      throw new Error(`Empty filtered candidate list for ${langId}`);
    }

    espeak.set_voice(voice, 0);
    const ipas = espeakBatchIpa(espeak, kept);
    const items = [];
    for (let i = 0; i < kept.length; i++) {
      const surface = kept[i];
      const rawIpa = ipas[i];
      if (!rawIpa || VOICE_TAG_RE.test(rawIpa)) {
        VOICE_TAG_RE.lastIndex = 0;
      }
      const core = normalizeIpaToCorePhonemes(rawIpa);
      if (!core) continue;
      items.push({ surface, phonemes: core, bucket: keptBuckets[i] });
    }
    return finalizeEntries(items);
  };

  // 1. Indonesian (id)
  const idEntries = buildEspeakLang('id', 'id', idCandidates);

  // 2. English (en)
  const enEntries = buildEspeakLang('en', 'en-us', enCandidates);
  if (skippedEn.length > 0) {
    console.log(`[en] skipped ${skippedEn.length} jargon/abbr tokens`);
  }
  if (systemEn) {
    const inWeb2 = enEntries.w.filter(([s]) => systemEn.has(s.toLowerCase())).length;
    console.log(`[en] ${inWeb2}/${enEntries.w.length} entries present in macOS web2 (+ common inflections/modern words)`);
  }

  // 3. Spanish (es)
  const esEntries = buildEspeakLang('es', 'es', esCandidates);

  // 4. French (fr)
  const frEntries = buildEspeakLang('fr', 'fr', frCandidates);

  // 5. German (de)
  const deEntries = buildEspeakLang('de', 'de', deCandidates);

  // 6. Italian (it)
  const itEntries = buildEspeakLang('it', 'it', itCandidates);

  // 7. Korean (ko) — exact runtime phonemizeKoreanWord + Revised Romanization reading
  const koEntries = finalizeEntries(
    koCandidates.map((surface, i) => {
      const rawIpa = phonemizeKoreanWord(surface);
      const core = normalizeIpaToCorePhonemes(rawIpa);
      const reading = buildCompactReadingFallback(renderToRomaji(rawIpa, 'ko', surface).readingText);
      const bucket = Number(freqMap.ko?.buckets?.[i] ?? '5');
      return { surface, phonemes: core, reading, bucket };
    })
  );

  // 8. Japanese (ja) — ja_kanji_lexicon.json + ja.txt curated everyday words
  const jaEntries = finalizeEntries(
    jaCandidates.map(({ surface, kata }, i) => {
      const rawIpa = katakanaToIpa(kata);
      const core = normalizeIpaToCorePhonemes(rawIpa);
      const reading = buildCompactReadingFallback(
        renderToRomaji(rawIpa, 'ja', surface, kata).readingText
      );
      const bucket = Number(freqMap.ja?.buckets?.[i] ?? '5');
      return { surface, phonemes: core, reading, bucket };
    }),
    3200
  );

  // 9. Mandarin Chinese (zh) — exact runtime chineseWordToIpa + unaccented Pinyin reading
  const zhEntries = finalizeEntries(
    zhCandidates.map((surface, i) => {
      const rawIpa = chineseWordToIpa(surface);
      const core = normalizeIpaToCorePhonemes(rawIpa);
      const py = extractMandarinPinyinSyllables(surface);
      const reading = py && py.length > 0 ? py.join('') : surface;
      const bucket = Number(freqMap.zh?.buckets?.[i] ?? '5');
      return { surface, phonemes: core, reading, bucket };
    })
  );

  // 10. Thai (th) — exact runtime thaiWordToIpa + casual Latin reading (wordlist fallback)
  const thEntries = finalizeEntries(
    thCandidates.map((surface, i) => {
      const rawIpa = thaiWordToIpa(surface);
      const core = normalizeIpaToCorePhonemes(rawIpa);
      const reading = thaiWordToEasyLyrics(surface, 'santai').replace(/\s+/g, '');
      const bucket = Number(freqMap.th?.buckets?.[i] ?? '5');
      return { surface, phonemes: core, reading, bucket };
    })
  );

  // 11. Filipino / Tagalog (tl) — exact runtime filipinoWordToIpa
  const tlItems = [];
  let droppedTlShort = 0;
  for (let i = 0; i < tlCandidates.length; i++) {
    const surface = tlCandidates[i];
    const zipf = freqMap.tl?.zipf?.[i] ?? 4.5;
    if (!filterRareShort('tl', surface, zipf)) {
      droppedTlShort += 1;
      continue;
    }
    const rawIpa = filipinoWordToIpa(surface);
    const core = normalizeIpaToCorePhonemes(rawIpa);
    const bucket = Number(freqMap.tl?.buckets?.[i] ?? '5');
    tlItems.push({ surface, phonemes: core, bucket });
  }
  if (droppedTlShort > 0) {
    console.log(`[tl] dropped ${droppedTlShort} rare 2-3 char words (zipf < ${SHORT_WORD_MIN_ZIPF})`);
  }
  const tlEntries = finalizeEntries(tlItems);

  const outputs = [
    ['id', idEntries],
    ['en', enEntries],
    ['es', esEntries],
    ['fr', frEntries],
    ['de', deEntries],
    ['it', itEntries],
    ['ko', koEntries],
    ['ja', jaEntries],
    ['zh', zhEntries],
    ['th', thEntries],
    ['tl', tlEntries],
  ];

  for (const [lang, { w, f }] of outputs) {
    if (w.length < 1000) {
      console.warn(`WARNING: [${lang}] has only ${w.length} entries (target 1500-3500)`);
    }
    const payload = { l: lang, v: 2, n: w.length, w, f };
    const json = JSON.stringify(payload);
    const outPath = path.join(OUT_DIR, `${lang}.json`);
    fs.writeFileSync(outPath, json, 'utf8');
    const gzipped = zlib.gzipSync(Buffer.from(json, 'utf8'));
    report.push({
      lang,
      source: freqMap[lang]?.source ?? 'unknown',
      count: w.length,
      rawKB: (Buffer.byteLength(json, 'utf8') / 1024).toFixed(1),
      gzipKB: (gzipped.byteLength / 1024).toFixed(1),
      sample: w.slice(0, 4),
    });
  }

  console.table(report.map(({ sample, ...rest }) => rest));
  for (const r of report) {
    console.log(`${r.lang} sample:`, JSON.stringify(r.sample));
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
