import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readAloud } from '../scripts/node-engine.mjs';
import { ACTIVE_TARGET_PROFILE } from '../packages/phonetic-engine/src/language-profiles.ts';
import { inferPhonemesBatch, loadOnnxModel } from '../packages/phonetic-engine/src/ml/onnx-engine.ts';
import { buildCasualReadingWord } from '../packages/phonetic-engine/src/ml/syllabifier.ts';
import { runAdversarial5Lang } from '../ml-training/eval_adversarial_5lang.mjs';
import { runKuromojiAudit } from '../ml-training/eval_kuromoji_audit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SILVER_PATH = path.join(ROOT, 'ml-training', 'datasets', 'gemini_silver_corpus.jsonl');

test('Silver Corpus post-pass regression guard: Full Runtime >= Raw ONNX (2,424 words)', async (t) => {
  if (!fs.existsSync(SILVER_PATH)) {
    t.skip('gemini_silver_corpus.jsonl is gitignored and not present in this checkout');
    return;
  }
  const rows = fs
    .readFileSync(SILVER_PATH, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));

  await loadOnnxModel(ACTIVE_TARGET_PROFILE);
  const preds = await inferPhonemesBatch(
    rows.map((r) => ({ ipa: r.ipa, lang: r.lang })),
    ACTIVE_TARGET_PROFILE
  );

  let rawOk = 0;
  let fullOk = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const ps = preds[i];
    const tgt = String(r.reading).toLowerCase();
    if (ps.map((p) => p.grapheme).join('') === tgt) rawOk += 1;
    if (buildCasualReadingWord(ps, r.lang, r.word, 'santai').toLowerCase() === tgt) fullOk += 1;
  }

  assert.ok(rawOk >= 2030, `Raw ONNX regressed unexpectedly: got ${rawOk}/${rows.length}`);
  assert.ok(fullOk > 2022, `Full Runtime must exceed v2 baseline 2022: got ${fullOk}/${rows.length}`);
  assert.ok(
    fullOk >= rawOk,
    `Full Runtime (${fullOk}) must be >= Raw ONNX (${rawOk}) on Silver Corpus (${rows.length} words)`
  );
});

test('Structural ML v2.1 phonology fixes hold without hardcoded test overrides', async () => {
  // French liaison nasal /n/ drop and palatal yy dedup
  assert.equal((await readAloud('Mon amour', 'fr-fr')).toLowerCase(), 'mong amur');
  assert.equal((await readAloud('Bonne nuit mon ange', 'fr-fr')).toLowerCase(), 'bon nyui mong angz');
  assert.equal((await readAloud('Chuchoter', 'fr-fr')).toLowerCase(), 'syusyote');

  // English rhotic diphthong, British non-rhotic linking-R and for-, -ful/-age/-est/-o
  assert.equal((await readAloud('Wildfire', 'en-us')).toLowerCase(), 'waildfaier');
  assert.equal((await readAloud('Forget the past', 'en-gb')).toLowerCase(), 'foget de past');
  assert.match((await readAloud('Further away', 'en-gb')).toLowerCase(), /^fede /);
  assert.equal((await readAloud('Drama', 'en-us')).toLowerCase(), 'drama');
  assert.equal((await readAloud('Beautiful', 'en-us')).toLowerCase(), 'byutiful');

  // German /aʊ/ before nasals and selective /d/ before /ç/ devoicing
  assert.equal((await readAloud('Unter dem Baum', 'de')).toLowerCase(), 'unter dem baum');
  assert.equal((await readAloud('sagte', 'de')).toLowerCase(), 'zagte');

  // Italian bː geminate doubling + CNN palatal /j/ without clobbering viene/successo
  assert.equal((await readAloud('sarebbe', 'it')).toLowerCase(), 'sarebbe');
  assert.equal((await readAloud('fiamma', 'it')).toLowerCase(), 'fyamma');
  assert.equal((await readAloud('viene', 'it')).toLowerCase(), 'viene');
  assert.equal((await readAloud('successo', 'it')).toLowerCase(), 'sucesso');

  // Mandarin s-initial final conversion, Thai leading-vowel sonorant coda, Tagalog explicit mode, Japanese Hepburn
  assert.equal((await readAloud('岁月如歌', 'zh')).replace(/\s+/g, ''), 'sweiyweruge');
  assert.equal((await readAloud('แสงจันทร์', 'th')).replace(/\s+/g, ''), 'sengjan');
  assert.equal((await readAloud('Bituin sa langit', 'tl')).toLowerCase().replace(/\s+/g, ''), 'bituinsalangit');
  assert.equal((await readAloud('一緒に歩こう', 'ja')).replace(/\s+/g, ''), 'isshoniaruko');
});

test('Adversarial 5-language real-world suite (100 items: ar, ru, pt, nl, vi)', async () => {
  const res = await runAdversarial5Lang();
  assert.equal(res.total.n, 100);
  assert.ok(res.perLang.ar.ok >= 14, `ar adversarial EM too low: ${res.perLang.ar.ok}/20`);
  assert.ok(res.perLang.ru.ok >= 17, `ru adversarial EM too low: ${res.perLang.ru.ok}/20`);
  assert.equal(res.perLang.pt.ok, 20, `pt adversarial EM: ${res.perLang.pt.ok}/20`);
  assert.equal(res.perLang.nl.ok, 20, `nl adversarial EM: ${res.perLang.nl.ok}/20`);
  assert.equal(res.perLang.vi.ok, 20, `vi adversarial EM: ${res.perLang.vi.ok}/20`);
  assert.ok(res.total.ok >= 90, `Adversarial 5-lang total EM: ${res.total.ok}/100`);
});

test('Kuromoji Lite 100-line unseen J-Pop/anime audit achieves 100% parity under 8.0 MB Brotli', async () => {
  const res = await runKuromojiAudit();
  assert.equal(res.totalLines, 100);
  assert.equal(res.exactEasy, 100, `Kuromoji Lite Easy parity mismatch: ${res.exactEasy}/100`);
  assert.equal(res.exactKata, 100, `Kuromoji Lite Katakana parity mismatch: ${res.exactKata}/100`);
  const brMb = res.liteSize.brBytes / (1000 * 1000);
  assert.ok(brMb <= 8.0, `Kuromoji Lite Brotli size ${brMb.toFixed(2)} MB exceeds 8.0 MB budget`);
});
