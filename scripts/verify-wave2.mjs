import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = process.cwd();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dugong-wave2-test-'));

function compileToCjs(relFiles) {
  for (const rel of relFiles) {
    const srcPath = path.join(ROOT, rel);
    const outPath = path.join(tmpDir, rel.replace(/\.ts$/, '.cjs'));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    let code = fs.readFileSync(srcPath, 'utf8');
    // Rewrite package & TS path aliases -> temp root relative require paths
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
    // Patch local requires to resolve `.cjs` files inside tmpDir
    js = js.replace(/require\((['"])(\.[^'"]+)\1\)/g, (full, quote, reqPath) => {
      if (reqPath.endsWith('.cjs') || reqPath.endsWith('.json')) return full;
      const absCandidate = path.resolve(path.dirname(outPath), `${reqPath}.cjs`);
      if (fs.existsSync(absCandidate) || relFiles.some((f) => path.resolve(tmpDir, f.replace(/\.ts$/, '.cjs')) === absCandidate)) {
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

const filesToCompile = [
  'packages/phonetic-engine/src/types.ts',
  'packages/phonetic-engine/src/asset-progress.ts',
  'packages/phonetic-engine/src/asset-url.ts',
  'packages/phonetic-engine/src/asset-cache.ts',
  'packages/phonetic-engine/src/language-profiles.ts',
  'packages/phonetic-engine/src/ml/syllabifier.ts',
  'packages/phonetic-engine/src/g2p/detector.ts',
  'packages/phonetic-engine/src/g2p/tokenizer.ts',
  'packages/phonetic-engine/src/g2p/espeak.ts',
  'packages/phonetic-engine/src/g2p/korean.ts',
  'packages/phonetic-engine/src/g2p/chinese.ts',
  'packages/phonetic-engine/src/g2p/japanese.ts',
  'packages/phonetic-engine/src/g2p/filipino.ts',
  'packages/phonetic-engine/src/g2p/thai.ts',
  'packages/phonetic-engine/src/phonetics/targets/ipa-syllables.ts',
  'packages/phonetic-engine/src/phonetics/targets/toIndonesian.ts',
  'packages/phonetic-engine/src/phonetics/targets/toHangul.ts',
  'packages/phonetic-engine/src/phonetics/targets/toKatakana.ts',
  'packages/phonetic-engine/src/phonetics/targets/toEnglishPhonics.ts',
  'packages/phonetic-engine/src/phonetics/targets/toRomaji.ts',
  'packages/phonetic-engine/src/phonetics/targets/index.ts',
  'apps/dugonginaja/src/lib/types.ts',
  'apps/dugonginaja/src/lib/languages.ts',
  'apps/dugonginaja/src/lib/lyrics/sanitize-title.ts',
  'apps/dugonginaja/src/lib/lyrics/word-timing.ts',
  'apps/dugonginaja/src/lib/lyrics/lrc-parser.ts',
  'apps/dugonginaja/src/lib/server/http-ipv4.ts',
  'apps/dugonginaja/src/lib/server/youtube-captions.ts',
  'apps/dugonginaja/src/lib/server/catalogue-song.ts',
  'apps/dugonginaja/src/lib/server/netease-lyrics.ts',
  'apps/dugonginaja/src/lib/translate/provider.ts',
];

try {
  compileToCjs(filesToCompile);
  const { createRequire } = await import('node:module');
  const req = createRequire(import.meta.url);
  const load = (rel) => req(path.join(tmpDir, rel.replace(/\.ts$/, '.cjs')));

  const { tokenizeParagraphs } = load('packages/phonetic-engine/src/g2p/tokenizer.ts');
  const { detectLatinClauseLang } = load('packages/phonetic-engine/src/g2p/detector.ts');
  const { resolveEspeakVoice } = load('packages/phonetic-engine/src/g2p/espeak.ts');
  const { renderToHangul } = load('packages/phonetic-engine/src/phonetics/targets/toHangul.ts');
  const { renderToKatakana } = load('packages/phonetic-engine/src/phonetics/targets/toKatakana.ts');
  const { renderToEnglishPhonics } = load('packages/phonetic-engine/src/phonetics/targets/toEnglishPhonics.ts');
  const { renderToRomaji } = load('packages/phonetic-engine/src/phonetics/targets/toRomaji.ts');
  const { renderToIndonesian } = load('packages/phonetic-engine/src/phonetics/targets/toIndonesian.ts');
  const { sanitizeMusicTitle, extractCleanArtistAndTitle } = load('apps/dugonginaja/src/lib/lyrics/sanitize-title.ts');
  const { parseLrcLyrics } = load('apps/dugonginaja/src/lib/lyrics/lrc-parser.ts');
  const {
    parseJson3Captions,
    parseVttOrSrtCaptions,
    parseXmlCaptions,
    formatCueRowsToLrc,
    pickBestCaptionTrack,
    extractLyricsFromDescription,
  } = load('apps/dugonginaja/src/lib/server/youtube-captions.ts');
  const { cleanLyrics } = load('apps/dugonginaja/src/lib/server/catalogue-song.ts');
  const {
    createGoogleGtxProvider,
    createGeminiProvider,
    createTranslationService,
    extractGoogleGtxText,
    normalizeTranslateSourceLang,
  } = load('apps/dugonginaja/src/lib/translate/provider.ts');

  // 1. Real eSpeak-NG WASM test for Indonesian -> KO / JA / EN / Romaji
  const espeakPath = pathToFileURL(
    path.join(ROOT, 'apps/dugonginaja/public/espeak/espeak-core-v1.js')
  ).href;
  const espeakMod = await import(espeakPath);
  const ESpeakNg = espeakMod.default;
  const dataBuf = fs.readFileSync(path.join(ROOT, 'apps/dugonginaja/public/espeak/espeak-core-v1.data')).buffer;
  const mod = await ESpeakNg({
    getPreloadedPackage: () => dataBuf,
    print: () => {},
    printErr: () => {},
  });
  const espeak = new mod.eSpeakNGWorker();
  espeak.set_voice('id', 0);

  const phonemizePhrase = (text) => {
    const words = tokenizeParagraphs(text).paragraphs.flat().filter((t) => t.kind === 'word');
    const ipaTokens = espeak
      .synthesize_ipa(words.map((w) => w.text).join(' '))
      .ipa.replace(/\([a-zA-Z0-9_-]{1,12}\)/g, '')
      .replace(/\r?\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ');
    return words.map((w, i) => ({
      surface: w.text,
      ipa:
        ipaTokens.length === words.length
          ? ipaTokens[i]
          : espeak.synthesize_ipa(w.text).ipa.trim().replace(/\s+/g, '_'),
    }));
  };

  console.log('\n=== 1. INDONESIAN -> KO / JA / EN / ROMAJI (eSpeak-NG voice: id) ===');
  const idPhrases = [
    'aku sayang kamu',
    'ayam sayur',
    'terima kasih',
    'jangan menyerah',
    'Hati-hati di jalan, sebab kau terlalu indah',
    'Semoga kita bertemu lagi di lain waktu',
    'nyanyi bunga mengejar cinta',
  ];

  for (const phrase of idPhrases) {
    const words = phonemizePhrase(phrase);
    const ko = words.map((w) => renderToHangul(w.ipa, 'id', w.surface).readingText).join(' ');
    const ja = words.map((w) => renderToKatakana(w.ipa, 'id', w.surface).readingText).join('・');
    const en = words.map((w) => renderToEnglishPhonics(w.ipa, 'id', w.surface).readingText).join(' ');
    const ro = words.map((w) => renderToRomaji(w.ipa, 'id', w.surface).readingText).join(' ');
    const autoLang = detectLatinClauseLang(phrase);

    console.log(`\nInput: "${phrase}" (auto-detect: ${autoLang})`);
    console.log(`  IPA:    ${words.map((w) => w.ipa).join(' ')}`);
    console.log(`  Hangul: ${ko}`);
    console.log(`  Kana:   ${ja}`);
    console.log(`  EN:     ${en}`);
    console.log(`  Romaji: ${ro}`);

    assert.match(ko, /[\uAC00-\uD7AF]/, `Hangul missing for: ${phrase}`);
    assert.doesNotMatch(ko, /[A-Za-z]/, `Latin leaked in Hangul for: ${phrase} -> ${ko}`);
    assert.match(ja, /[\u30A0-\u30FF]/, `Katakana missing for: ${phrase}`);
    assert.doesNotMatch(ja, /[A-Za-z]/, `Latin leaked in Katakana for: ${phrase} -> ${ja}`);
    assert.notEqual(
      en.toLowerCase(),
      phrase.replace(/[^A-Za-z\s]/g, '').toLowerCase(),
      `EN phonics fell back to raw text for: ${phrase}`
    );
    assert.ok(ro.length > 0, `Romaji empty for: ${phrase}`);
  }

  // Targeted phonetic quality assertions from real eSpeak id IPA
  const janganKo = phonemizePhrase('jangan').map((w) => renderToHangul(w.ipa, 'id', w.surface).readingText).join('');
  assert.equal(janganKo, '장안', `Expected jangan -> 장안, got ${janganKo}`);
  const bungaKo = phonemizePhrase('bunga').map((w) => renderToHangul(w.ipa, 'id', w.surface).readingText).join('');
  assert.equal(bungaKo, '붕아', `Expected bunga -> 붕아, got ${bungaKo}`);
  const kasihJa = phonemizePhrase('terima kasih').map((w) => renderToKatakana(w.ipa, 'id', w.surface).readingText).join(' ');
  assert.doesNotMatch(kasihJa, /ス$/, `Katakana kasih should not end in ス: ${kasihJa}`);
  const sayurJa = phonemizePhrase('ayam sayur').map((w) => renderToKatakana(w.ipa, 'id', w.surface).readingText).join(' ');
  assert.match(sayurJa, /サユル/, `Expected sayur -> サユル, got ${sayurJa}`);
  const janganJa = phonemizePhrase('jangan').map((w) => renderToKatakana(w.ipa, 'id', w.surface).readingText).join('');
  assert.equal(janganJa, 'ジャンガン', `Expected jangan -> ジャンガン, got ${janganJa}`);
  const bungaJa = phonemizePhrase('bunga').map((w) => renderToKatakana(w.ipa, 'id', w.surface).readingText).join('');
  assert.equal(bungaJa, 'ブンガ', `Expected bunga -> ブンガ, got ${bungaJa}`);

  // 2. Verify ipa_to_indo.onnx artifact integrity & 6-language eSpeak voices produce valid IPA
  console.log('\n=== 2. 6-LANGUAGE -> ID NON-REGRESSION CHECK ===');
  const onnxPath = path.join(ROOT, 'apps/dugonginaja/public/models/ipa_to_indo.onnx');
  const onnxStat = fs.statSync(onnxPath);
  const metaJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/dugonginaja/public/models/phoneme_meta.json'), 'utf8'));
  assert.equal(onnxStat.size, metaJson.metrics.model_size_bytes, 'ipa_to_indo.onnx does not match phoneme_meta.json');
  const sixSamples = [
    { voice: 'en-us', lang: 'en-us', text: 'treat you better' },
    { voice: 'en-gb', lang: 'en-gb', text: 'good morning London' },
    { voice: 'es', lang: 'es', text: 'buenos días señor' },
    { voice: 'fr', lang: 'fr-fr', text: 'bonjour merci beaucoup' },
    { voice: 'de', lang: 'de', text: 'guten abend' },
    { voice: 'it', lang: 'it', text: 'buongiorno famiglia' },
  ];
  for (const s of sixSamples) {
    const resolvedVoice = resolveEspeakVoice(s.voice);
    const voiceRet = espeak.set_voice(resolvedVoice, 0);
    assert.equal(voiceRet, 0, `eSpeak set_voice failed for ${s.voice} -> ${resolvedVoice} (ret=${voiceRet})`);
    const ipa = espeak.synthesize_ipa(s.text).ipa.trim();
    assert.ok(ipa.length > 0, `Empty IPA for ${s.voice}`);
    // Confirm renderer path still leaves Indonesian predictions intact when passed directly
    const dummyPreds = [
      { ipa: 'b', grapheme: 'b', isVowel: false, primaryStress: false, secondaryStress: false, foreignScore: 0, hint: null },
      { ipa: 'a', grapheme: 'a', isVowel: true, primaryStress: true, secondaryStress: false, foreignScore: 0, hint: null },
    ];
    const idOut = renderToIndonesian(dummyPreds, s.lang, s.text, 'santai', null);
    assert.equal(idOut.readingText, 'ba');
    console.log(`  [${s.lang} / ${resolvedVoice}] "${s.text}" -> IPA: ${ipa.replace(/\n/g, ' | ')}`);
  }
  console.log(`  ipa_to_indo.onnx intact (${onnxStat.size} bytes, vocab keys: ${Object.keys(metaJson).length})`);

  // 3. Lyrics sanitizer, LRC parser, YouTube caption parsers, NetEase cleaner, Description heuristic
  console.log('\n=== 3. LYRICS WATERFALL PARSERS & SANITIZER ===');
  assert.equal(sanitizeMusicTitle('Lagu Baru (Official MV) [Lyrics] feat. Penyanyi'), 'Lagu Baru');
  assert.equal(sanitizeMusicTitle('Song Title (Color Coded Lyrics) [Official Music Video]'), 'Song Title');
  const split = extractCleanArtistAndTitle('Tulus - Hati-Hati di Jalan (Official Lyric Video)');
  assert.equal(split.cleanArtist, 'Tulus');
  assert.equal(split.cleanTitle, 'Hati Hati di Jalan');

  const synced = parseLrcLyrics('[00:05.50] Baris satu\n[00:10.20] Baris dua');
  assert.equal(synced.isSynced, true);
  assert.equal(synced.lines.length, 2);
  assert.equal(synced.lines[0].timeSec, 5.5);

  const plain = parseLrcLyrics('Baris polos satu\nBaris polos dua\nBaris polos tiga');
  assert.equal(plain.isSynced, false);
  assert.equal(plain.lines.length, 3);

  const json3Rows = parseJson3Captions(
    JSON.stringify({
      events: [
        { tStartMs: 1200, segs: [{ utf8: 'Hello world' }] },
        { tStartMs: 3500, segs: [{ utf8: '[Music]' }] },
        { tStartMs: 4200, segs: [{ utf8: 'Second line' }] },
      ],
    })
  );
  const formattedJson3 = formatCueRowsToLrc(json3Rows);
  assert.equal(formattedJson3.lineCount, 2);
  assert.match(formattedJson3.lrc, /\[00:01\.20\] Hello world/);

  const xmlRows = parseXmlCaptions(
    '<transcript><text start="2.5">First &amp; line</text><text start="6.0">Second line</text></transcript>'
  );
  assert.equal(xmlRows.length, 2);
  assert.match(formatCueRowsToLrc(xmlRows).lrc, /First & line/);

  const vttRows = parseVttOrSrtCaptions(
    'WEBVTT\n\n00:00:03.000 --> 00:00:05.000\nLine A\n\n00:00:07.500 --> 00:00:09.000\nLine B'
  );
  assert.equal(vttRows.length, 2);

  const mixedTracks = [
    { baseUrl: 'https://example.com/asr', languageCode: 'en', kind: 'asr' },
    { baseUrl: 'https://example.com/manual', languageCode: 'id', vssId: '.id' },
  ];
  assert.equal(pickBestCaptionTrack(mixedTracks, 'manual')?.baseUrl, 'https://example.com/manual');
  assert.equal(pickBestCaptionTrack([{ baseUrl: 'https://example.com/asr', languageCode: 'en', kind: 'asr' }], 'manual'), null);
  assert.equal(pickBestCaptionTrack(mixedTracks, 'asr')?.baseUrl, 'https://example.com/asr');

  const descWithLyrics = `
Stream now: https://spotify.link/abc123
Lyrics:
Aku berjalan sendiri malam ini
Menatap bintang di langit yang tinggi
Rindu ini tak pernah ingin pergi
Menunggu kamu kembali ke sini

Credits:
Produced by: Someone
Instagram: @artist
  `;
  const extractedLyrics = extractLyricsFromDescription(descWithLyrics);
  assert.ok(extractedLyrics, 'Should extract lyrics from explicit Lyrics: section');
  assert.equal(extractedLyrics.split('\n').length, 4);
  assert.doesNotMatch(extractedLyrics, /https:\/\/|Produced by|Instagram/i);

  const descPromoOnly = `
Listen on Spotify: https://open.spotify.com/track/xyz
Follow us on Instagram: https://instagram.com/band
Produced by: Producer Name
Mixed by: Engineer Name
Mastered by: Studio X
0:00 Intro
0:45 Chorus
#music #newrelease #pop
  `;
  assert.equal(extractLyricsFromDescription(descPromoOnly), null, 'Promo-only description must be rejected');

  const cleanedNetEase = cleanLyrics(
    '{"t":0,"c":[{"tx":"作词: A"}]}\n[00:00.00] 作词 : Someone\n[00:12.34] Baris pertama\n[00:16.78] Baris kedua'
  );
  assert.doesNotMatch(cleanedNetEase, /作词|\{"t"/);
  assert.match(cleanedNetEase, /\[00:12\.34\] Baris pertama/);
  console.log('  All sanitizer, LRC, JSON3, XML, VTT, ASR-gate, description heuristic, and NetEase checks passed.');

  // 4. Translation provider contract tests (LRU cache, fallback chain, Gemini slot parked, outage safety)
  console.log('\n=== 4. TRANSLATION PROVIDER CONTRACT TESTS ===');
  assert.equal(normalizeTranslateSourceLang('en-us'), 'en');
  assert.equal(normalizeTranslateSourceLang('fr-fr'), 'fr');
  assert.equal(normalizeTranslateSourceLang('zh'), 'zh-CN');
  assert.equal(createGeminiProvider(undefined).isAvailable(), false);
  assert.equal(createGeminiProvider('').isAvailable(), false);
  assert.equal(createGeminiProvider('dummy-key').isAvailable(), true);
  assert.equal(extractGoogleGtxText([[['Halo dunia', 'Hello world']]]), 'Halo dunia');

  let gtxCalls = 0;
  let mmCalls = 0;
  const mockSvc = createTranslationService({
    providers: [
      {
        id: 'google-gtx',
        isAvailable: () => true,
        async translateBatch(r) {
          gtxCalls += 1;
          return r.texts.map((t) => `[ID] ${t}`);
        },
      },
      {
        id: 'mymemory',
        isAvailable: () => true,
        async translateBatch(r) {
          mmCalls += 1;
          return r.texts.map((t) => `[MM] ${t}`);
        },
      },
    ],
  });
  const first = await mockSvc.translate({ texts: ['Hello', 'World'], sourceLang: 'en-us', targetLang: 'id' });
  assert.equal(first.provider, 'google-gtx');
  assert.deepEqual(first.translations, ['[ID] Hello', '[ID] World']);
  assert.equal(gtxCalls, 1);

  const second = await mockSvc.translate({ texts: ['Hello', 'World'], sourceLang: 'en-us', targetLang: 'id' });
  assert.equal(second.provider, 'cache');
  assert.equal(second.cachedCount, 2);
  assert.equal(gtxCalls, 1);

  // Fallback to MyMemory when GTX fails
  const fallbackSvc = createTranslationService({
    providers: [
      {
        id: 'google-gtx',
        isAvailable: () => true,
        async translateBatch() {
          throw new Error('GTX offline');
        },
      },
      {
        id: 'mymemory',
        isAvailable: () => true,
        async translateBatch(r) {
          mmCalls += 1;
          return r.texts.map((t) => `[MM] ${t}`);
        },
      },
    ],
  });
  const fbRes = await fallbackSvc.translate({ texts: ['Peace'], sourceLang: 'en', targetLang: 'id' });
  assert.equal(fbRes.provider, 'mymemory');
  assert.deepEqual(fbRes.translations, ['[MM] Peace']);
  assert.equal(mmCalls, 1);

  // Total outage returns soft fallback without throwing
  const deadSvc = createTranslationService({
    providers: [
      {
        id: 'google-gtx',
        isAvailable: () => true,
        async translateBatch() {
          throw new Error('Network down');
        },
      },
    ],
  });
  const deadRes = await deadSvc.translate({ texts: ['Peace'], sourceLang: 'en', targetLang: 'id' });
  assert.equal(deadRes.fallback, true);
  assert.equal(deadRes.provider, 'none');

  // Verify GTX newline mismatch triggers per-line retry
  let fetchCount = 0;
  const gtxMismatch = createGoogleGtxProvider(async (url) => {
    fetchCount += 1;
    const u = new URL(String(url));
    const q = u.searchParams.get('q') ?? '';
    const body = q.includes('\n') ? [[['Merged line', q]]] : [[[`T:${q}`, q]]];
    return { ok: true, status: 200, async json() { return body; } };
  });
  const mismatchOut = await gtxMismatch.translateBatch({ texts: ['One', 'Two'], sourceLang: 'en', targetLang: 'id' });
  assert.deepEqual(mismatchOut, ['T:One', 'T:Two']);
  assert.equal(fetchCount, 3);
  console.log('  All translation cache, fallback, outage, mismatch-retry, and Gemini-slot checks passed.');

  console.log('\nALL WAVE 2 CHECKS PASSED!');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
