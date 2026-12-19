import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import ts from 'typescript';

const ROOT = process.cwd();
const WORDLIST_DIR = path.join(ROOT, 'scripts', 'soramimi-wordlists');
const OUT_DIR = path.join(ROOT, 'public', 'models', 'soramimi');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dugong-soramimi-build-'));

const COMPILE_FILES = [
  'src/lib/types.ts',
  'src/lib/asset-progress.ts',
  'src/lib/asset-url.ts',
  'src/lib/asset-cache.ts',
  'src/lib/ml/syllabifier.ts',
  'src/lib/g2p/korean.ts',
  'src/lib/g2p/espeak.ts',
  'src/lib/g2p/japanese.ts',
  'src/lib/g2p/chinese.ts',
  'src/lib/g2p/thai.ts',
  'src/lib/g2p/filipino.ts',
  'src/lib/phonetics/targets/ipa-syllables.ts',
  'src/lib/phonetics/targets/toIndonesian.ts',
  'src/lib/phonetics/targets/toRomaji.ts',
  'src/lib/phonetics/soramimi.ts',
];

function compileToCjs(relFiles) {
  for (const rel of relFiles) {
    const srcPath = path.join(ROOT, rel);
    const outPath = path.join(tmpDir, rel.replace(/\.ts$/, '.cjs'));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    let code = fs.readFileSync(srcPath, 'utf8');
    code = code.replace(/from\s+['"]@\/([^'"]+)['"]/g, (_, target) => {
      const targetOut = path.join(tmpDir, 'src', target.replace(/\.ts$/, ''));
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
]);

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
    if (item.reading) {
      valid.push([surface, phonemes, item.reading.trim()]);
    } else {
      valid.push([surface, phonemes]);
    }
  }

  valid.sort((a, b) => {
    if (a[1].length !== b[1].length) return a[1].length - b[1].length;
    return a[0].localeCompare(b[0]);
  });

  return valid.slice(0, maxEntries);
}

try {
  compileToCjs(COMPILE_FILES);
  const req = createRequire(import.meta.url);
  const load = (rel) => req(path.join(tmpDir, rel.replace(/\.ts$/, '.cjs')));

  const { normalizeIpaToCorePhonemes } = load('src/lib/phonetics/soramimi.ts');
  const { phonemizeKoreanWord, hasHangul } = load('src/lib/g2p/korean.ts');
  const { katakanaToIpa, toKatakana } = load('src/lib/g2p/japanese.ts');
  const { chineseWordToIpa, extractMandarinPinyinSyllables, hasUnknownHanzi } = load('src/lib/g2p/chinese.ts');
  const { thaiWordToIpa, thaiWordToEasyLyrics, hasThai } = load('src/lib/g2p/thai.ts');
  const { filipinoWordToIpa } = load('src/lib/g2p/filipino.ts');
  const { renderToRomaji } = load('src/lib/phonetics/targets/toRomaji.ts');

  const espeakModPath = pathToFileURL(
    path.join(ROOT, 'node_modules/@echogarden/espeak-ng-emscripten/espeak-ng.js')
  ).href;
  const espeakMod = await import(espeakModPath);
  const ESpeakNg = espeakMod.default;
  const dataBuf = fs.readFileSync(path.join(ROOT, 'public/espeak/espeak-ng.data')).buffer;
  const mod = await ESpeakNg({
    getPreloadedPackage: () => dataBuf,
    print: () => {},
    printErr: () => {},
  });
  const espeak = new mod.eSpeakNGWorker();

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const systemEn = loadSystemEnglishDict();
  const report = [];

  // Helper for eSpeak-backed Latin languages
  const buildEspeakLang = (langId, voice, fileName, extraFilter) => {
    const rawWords = readWordlist(fileName);
    const filtered = extraFilter ? rawWords.filter(extraFilter) : rawWords;
    if (filtered.length === 0) {
      throw new Error(`Missing or empty wordlist: ${fileName}`);
    }
    espeak.set_voice(voice, 0);
    const ipas = espeakBatchIpa(espeak, filtered);
    const items = [];
    for (let i = 0; i < filtered.length; i++) {
      const surface = filtered[i];
      const rawIpa = ipas[i];
      if (!rawIpa || VOICE_TAG_RE.test(rawIpa)) {
        VOICE_TAG_RE.lastIndex = 0;
      }
      const core = normalizeIpaToCorePhonemes(rawIpa);
      if (!core) continue;
      items.push({ surface, phonemes: core });
    }
    return finalizeEntries(items);
  };

  // 1. Indonesian (id)
  const idEntries = buildEspeakLang('id', 'id', 'id.txt', (w) => /^[a-zA-Z]{1,18}$/.test(w));

  // 2. English (en, using eSpeak en-us; skip tech jargon/abbreviations while keeping real inflections)
  const skippedEn = [];
  const enEntries = buildEspeakLang('en', 'en-us', 'en.txt', (w) => {
    if (!/^[a-zA-Z]{1,16}$/.test(w)) return false;
    // Only allow single-letter real words "I" and "a"
    if (w.length === 1 && w !== 'I' && w !== 'a' && w !== 'A') return false;
    const lower = w.toLowerCase();
    if (EN_SKIP_JARGON.has(lower)) {
      skippedEn.push(w);
      return false;
    }
    return true;
  });
  // Sanity-check against system dictionary only for reporting (web2 omits plurals/common words like "box", "has", "says")
  if (skippedEn.length > 0) {
    console.log(`[en] skipped ${skippedEn.length} jargon/abbr tokens`);
  }
  if (systemEn) {
    const inWeb2 = enEntries.filter(([s]) => systemEn.has(s.toLowerCase())).length;
    console.log(`[en] ${inWeb2}/${enEntries.length} entries present in macOS web2 (+ common inflections/modern words)`);
  }

  // 3. Spanish (es)
  const esEntries = buildEspeakLang('es', 'es', 'es.txt', (w) => /^[\p{L}]{1,18}$/u.test(w));

  // 4. French (fr)
  const frEntries = buildEspeakLang('fr', 'fr', 'fr.txt', (w) => /^[\p{L}]{1,18}$/u.test(w));

  // 5. German (de)
  const deEntries = buildEspeakLang('de', 'de', 'de.txt', (w) => /^[\p{L}]{1,18}$/u.test(w));

  // 6. Italian (it)
  const itEntries = buildEspeakLang('it', 'it', 'it.txt', (w) => /^[\p{L}]{1,18}$/u.test(w));

  // 7. Korean (ko) — exact runtime phonemizeKoreanWord + Revised Romanization reading
  const koWords = readWordlist('ko.txt').filter((w) => hasHangul(w) && /^[\uAC00-\uD7A3]{1,4}$/.test(w));
  const koEntries = finalizeEntries(
    koWords.map((surface) => {
      const rawIpa = phonemizeKoreanWord(surface);
      const core = normalizeIpaToCorePhonemes(rawIpa);
      const reading = buildCompactReadingFallback(renderToRomaji(rawIpa, 'ko', surface).readingText);
      return { surface, phonemes: core, reading };
    })
  );

  // 8. Japanese (ja) — ja_kanji_lexicon.json (filtered cleanly) + ja.txt curated everyday words
  const jaKanjiRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/models/ja_kanji_lexicon.json'), 'utf8'));
  const jaCandidates = [];
  const seenJa = new Set();

  // Prioritize curated everyday kana/kanji words first
  for (const line of readWordlist('ja.txt')) {
    const [surface, kanaRaw] = line.split('\t').map((s) => s.trim());
    if (!surface || !kanaRaw || seenJa.has(surface)) continue;
    const kata = toKatakana(kanaRaw);
    if (!/^[ァ-ヴー]+$/.test(kata) || kata.length < 1 || kata.length > 6) continue;
    seenJa.add(surface);
    jaCandidates.push({ surface, kata });
  }

  // Supplement from repo's ja_kanji_lexicon.json (exclude truncated stems ending in っ/ッ or double ッッ)
  for (const [surface, reading] of Object.entries(jaKanjiRaw)) {
    if (seenJa.has(surface)) continue;
    if (typeof reading !== 'string') continue;
    if (surface.length < 1 || surface.length > 4) continue;
    if (surface.endsWith('っ') || reading.endsWith('ッ') || reading.includes('ッッ')) continue;
    // Skip partial inflected verb fragments like 示さ/開け/飼わ where last char is plain a-row hiragana after kanji
    if (/[\u4E00-\u9FFF][ぁ-ん]$/.test(surface) && /[さかきがちになばまらわ]$/.test(surface)) continue;
    const kata = toKatakana(reading);
    if (!/^[ァ-ヴー]{2,6}$/.test(kata)) continue;
    seenJa.add(surface);
    jaCandidates.push({ surface, kata });
  }

  const jaEntries = finalizeEntries(
    jaCandidates.map(({ surface, kata }) => {
      const rawIpa = katakanaToIpa(kata);
      const core = normalizeIpaToCorePhonemes(rawIpa);
      const reading = buildCompactReadingFallback(
        renderToRomaji(rawIpa, 'ja', surface, kata).readingText
      );
      return { surface, phonemes: core, reading };
    }),
    3200
  );

  // 9. Mandarin Chinese (zh) — exact runtime chineseWordToIpa + unaccented Pinyin reading
  const zhWords = readWordlist('zh.txt').filter(
    (w) => /^[\u4E00-\u9FFF]{1,3}$/.test(w) && !hasUnknownHanzi(w)
  );
  const zhEntries = finalizeEntries(
    zhWords.map((surface) => {
      const rawIpa = chineseWordToIpa(surface);
      const core = normalizeIpaToCorePhonemes(rawIpa);
      const py = extractMandarinPinyinSyllables(surface);
      const reading = py && py.length > 0 ? py.join('') : surface;
      return { surface, phonemes: core, reading };
    })
  );

  // 10. Thai (th) — exact runtime thaiWordToIpa + casual Latin reading
  const thWords = readWordlist('th.txt').filter((w) => hasThai(w) && /^[\u0E00-\u0E7F]{1,12}$/.test(w));
  const thEntries = finalizeEntries(
    thWords.map((surface) => {
      const rawIpa = thaiWordToIpa(surface);
      const core = normalizeIpaToCorePhonemes(rawIpa);
      const reading = thaiWordToEasyLyrics(surface, 'santai').replace(/\s+/g, '');
      return { surface, phonemes: core, reading };
    })
  );

  // 11. Filipino / Tagalog (tl) — exact runtime filipinoWordToIpa
  const tlWords = readWordlist('tl.txt').filter((w) => /^[a-zA-ZñÑ]{1,16}$/.test(w));
  const tlEntries = finalizeEntries(
    tlWords.map((surface) => {
      const rawIpa = filipinoWordToIpa(surface);
      const core = normalizeIpaToCorePhonemes(rawIpa);
      return { surface, phonemes: core };
    })
  );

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

  for (const [lang, w] of outputs) {
    if (w.length < 1000) {
      console.warn(`WARNING: [${lang}] has only ${w.length} entries (target 1500-3500)`);
    }
    const payload = { l: lang, v: 1, n: w.length, w };
    const json = JSON.stringify(payload);
    const outPath = path.join(OUT_DIR, `${lang}.json`);
    fs.writeFileSync(outPath, json, 'utf8');
    const gzipped = zlib.gzipSync(Buffer.from(json, 'utf8'));
    report.push({
      lang,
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
