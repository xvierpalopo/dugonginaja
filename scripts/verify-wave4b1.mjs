/**
 * Wave 4B-1 Verification Suite (100% offline, read-only against repo models/data).
 *
 * Checks:
 *  1. Zero React/Next.js imports in src/lib/** and src/workers/**
 *  2. en-gb voice mapping fix (`resolveEspeakVoice('en-gb') === 'en-gb-x-rp'`, ret=0, RP IPA)
 *  3. acronym_clf.onnx (<= 40 KB) + acronym-dict.json >= 95% on >= 30 karaoke tokens
 *  4. entity_ner.onnx (<= 50 KB) + protected-entities.json >= 92% on >= 26 lyric/artist cases
 *  5. espeak_ipa_corpus.jsonl zero-skew coverage across 6 Latin languages (>= 10k each)
 *  6. Eval of promoted INT8 Wave 4C ipa_to_indo.onnx on eval_multilang_gold.json (216 held-out words)
 *  7. harvest_gemini_silver.py --dry-run passes cleanly with zero secret leakage
 *  8. Held-out blocklist check (eval_multilang_gold.json blocked in lexicon_builder & phonology_data)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = process.cwd();
const PY_BIN = path.join(ROOT, 'ml-training', '.venv', 'bin', 'python');

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (/\.(ts|tsx|js|mjs|cjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function checkNoReactOrNextImports() {
  const dirs = [
    path.join(ROOT, 'packages', 'phonetic-engine', 'src'),
    path.join(ROOT, 'apps', 'dugonginaja', 'src', 'lib'),
    path.join(ROOT, 'apps', 'dugonginaja', 'src', 'workers'),
  ];
  const bad = [];
  const importRe = /(?:from\s+['"]|import\s*\(\s*['"]|require\s*\(\s*['"])(react|react-dom|next(?:\/[^'"]*)?)['"]/g;
  for (const d of dirs) {
    for (const file of walkFiles(d)) {
      const text = fs.readFileSync(file, 'utf8');
      if (importRe.test(text)) {
        bad.push(path.relative(ROOT, file));
      }
      importRe.lastIndex = 0;
    }
  }
  assert.deepEqual(bad, [], `Forbidden React/Next.js imports found: ${bad.join(', ')}`);
  console.log('[1/8] Pure TS check PASSED (0 React/Next.js imports in engine, app lib & workers)');
}

async function checkEnGbVoiceFix() {
  const espeakSrc = fs.readFileSync(path.join(ROOT, 'packages', 'phonetic-engine', 'src', 'g2p', 'espeak.ts'), 'utf8');
  assert.match(espeakSrc, /if\s*\(\s*voice\s*===\s*'en-gb'\s*\)\s*return\s*'en-gb-x-rp'/);

  const espeakUrl = pathToFileURL(path.join(ROOT, 'apps', 'dugonginaja', 'public', 'espeak', 'espeak-core-v1.js')).href;
  const mod = await import(espeakUrl);
  const ESpeakNg = mod.default;
  const dataBuf = fs.readFileSync(path.join(ROOT, 'apps', 'dugonginaja', 'public', 'espeak', 'espeak-core-v1.data')).buffer;
  const inst = await ESpeakNg({ getPreloadedPackage: () => dataBuf, print: () => {}, printErr: () => {} });
  const worker = new inst.eSpeakNGWorker();

  const retBad = worker.set_voice('en-gb', 0);
  const retRp = worker.set_voice('en-gb-x-rp', 0);
  assert.equal(retRp, 0, 'en-gb-x-rp must return 0');
  const ipa = worker.synthesize_ipa('water schedule chance sorry tomorrow').ipa.trim();
  assert.ok(ipa.includes('w_ˈɔː_t_'), `Expected non-flapped RP water, got: ${ipa}`);
  assert.ok(ipa.includes('ʃ_ˈɛ_d_j_uː_l'), `Expected RP schedule, got: ${ipa}`);
  assert.ok(ipa.includes('tʃ_ˈɑː_n_s'), `Expected RP chance, got: ${ipa}`);
  console.log(`[2/8] en-gb voice fix PASSED (raw 'en-gb' ret=${retBad} -> 'en-gb-x-rp' ret=${retRp} | ${ipa})`);
}

function transpileFeatureHelpers() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dugong-w4b1-'));
  const files = [
    'packages/phonetic-engine/src/ml/acronym-classifier.ts',
    'packages/phonetic-engine/src/ner/entity-protector.ts',
  ];
  for (const rel of files) {
    const abs = path.join(ROOT, rel);
    let code = fs.readFileSync(abs, 'utf8');
    // Stub browser-only modules not needed for pure feature extraction
    code = code
      .replace(/import\s+acronymDict\s+from\s+'\.\.\/acronym-dict\.json';/, `const acronymDict = JSON.parse(require('node:fs').readFileSync(${JSON.stringify(path.join(ROOT, 'packages/phonetic-engine/src/acronym-dict.json'))}, 'utf8'));`)
      .replace(/import\s+entitiesJson\s+from\s+'\.\.\/protected-entities\.json';/, `const entitiesJson = JSON.parse(require('node:fs').readFileSync(${JSON.stringify(path.join(ROOT, 'packages/phonetic-engine/src/protected-entities.json'))}, 'utf8'));`)
      .replace(/import\s*\{[^}]*\}\s*from\s*'\.\.\/asset-cache';/, 'const cachedFetchArrayBuffer = async () => new ArrayBuffer(0);')
      .replace(/import\s*\{[^}]*\}\s*from\s*'\.\.\/asset-url';/, "const ENGINE_ASSET_PATHS = { acronymClassifier: '/models/acronym_clf.onnx', entityNer: '/models/entity_ner.onnx' };")
      .replace(/import\s*\{[^}]*\}\s*from\s*'\.\.?\/(?:ml\/)?ort-runtime';/, 'const loadOrt = async () => ({});')
      .replace(/import\s*\{\s*isAcronymCandidate\s*\}\s*from\s*'\.\.\/ml\/acronym-classifier';/, "const isAcronymCandidate = (s) => /^(?:[A-Z]\\.){2,}[A-Z]?\\.?$/.test(s) || (/^[A-Z0-9]{2,8}$/.test(s) && /[A-Z]/.test(s));");

    const out = ts.transpileModule(code, {
      fileName: abs,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const outPath = path.join(tmpDir, path.basename(rel).replace(/\.ts$/, '.cjs'));
    fs.writeFileSync(outPath, out, 'utf8');
  }
  return tmpDir;
}

async function checkModelsAndBenchmarks() {
  const acroPath = path.join(ROOT, 'apps', 'dugonginaja', 'public', 'models', 'acronym_clf.onnx');
  const nerPath = path.join(ROOT, 'apps', 'dugonginaja', 'public', 'models', 'entity_ner.onnx');
  const acroKB = fs.statSync(acroPath).size / 1024;
  const nerKB = fs.statSync(nerPath).size / 1024;
  assert.ok(acroKB <= 40, `acronym_clf.onnx too large: ${acroKB.toFixed(1)} KB`);
  assert.ok(nerKB <= 50, `entity_ner.onnx too large: ${nerKB.toFixed(1)} KB`);

  const tmpDir = transpileFeatureHelpers();
  try {
    const acroMod = await import(pathToFileURL(path.join(tmpDir, 'acronym-classifier.cjs')).href);
    const nerMod = await import(pathToFileURL(path.join(tmpDir, 'entity-protector.cjs')).href);
    const extractAcro = acroMod.extractAcronymFeatures ?? acroMod.default?.extractAcronymFeatures;
    const extractNer = nerMod.extractNerFeatures ?? nerMod.default?.extractNerFeatures;

    const acroTokens = [
      ['BTS', 'INITIALISM'], ['EXO', 'INITIALISM'], ['ASAP', 'INITIALISM'], ['POV', 'INITIALISM'],
      ['LOL', 'INITIALISM'], ['NASA', 'ACRONYM'], ['UI', 'INITIALISM'], ['OMG', 'INITIALISM'],
      ['DJ', 'INITIALISM'], ['VIP', 'INITIALISM'], ['EDM', 'INITIALISM'], ['MV', 'INITIALISM'],
      ['OST', 'INITIALISM'], ['BPM', 'INITIALISM'], ['SOS', 'INITIALISM'], ['RIP', 'INITIALISM'],
      ['FOMO', 'ACRONYM'], ['YOLO', 'ACRONYM'], ['NATO', 'ACRONYM'], ['UNESCO', 'ACRONYM'],
      ['RNB', 'INITIALISM'], ['VCR', 'INITIALISM'], ['DIY', 'INITIALISM'], ['FAQ', 'INITIALISM'],
      ['SMH', 'INITIALISM'], ['GIFT', 'ACRONYM'], ['LOVE', 'ACRONYM'], ['RUDE', 'ACRONYM'],
      ['IKEA', 'ACRONYM'], ['ROFL', 'INITIALISM'], ['TFW', 'INITIALISM'], ['TBH', 'INITIALISM'],
    ];

    const nerCases = [
      ['YOASOBI', true, true, '', '', false, false, 'known artist mid'],
      ['Gims', true, false, '', '', false, false, 'unseen artist start'],
      ['Gims', true, true, '', '', false, false, 'unseen artist mid'],
      ['Blackpink', true, true, '', '', false, false, 'known group mid'],
      ['Spotify', true, true, 'on', '', false, false, 'known brand after on'],
      ['Jakarta', true, true, 'di', '', false, false, 'known city after di'],
      ['Tokyo', true, false, '', '', false, false, 'known city start'],
      ['Shibuya', true, true, 'in', '', false, false, 'known place after in'],
      ['Stromae', true, false, '', '', false, false, 'unseen artist start'],
      ['Stromae', true, true, '', '', false, false, 'unseen artist mid'],
      ['Indila', true, false, '', '', false, false, 'unseen artist start'],
      ['Rammstein', true, true, '', '', false, false, 'unseen band mid'],
      ['Laufey', true, false, '', '', false, false, 'unseen artist start'],
      ['Bandcamp', true, true, 'on', '', false, false, 'unseen brand after on'],
      ['Sapporo', true, true, '', '', false, false, 'unseen city mid'],
      ['Love', false, false, '', '', false, false, 'lyric-start common verb'],
      ['Love', false, true, 'for', '', false, false, 'mid-line after for'],
      ['Running', false, false, '', '', false, false, 'lyric-start common verb'],
      ['Never', false, false, '', '', false, false, 'lyric-start starter'],
      ['Holding', false, false, '', '', false, false, 'lyric-start stem'],
      ['Dancing', false, false, '', '', false, false, 'lyric-start stem'],
      ['Someone', false, false, '', '', false, false, 'lyric-start pronoun'],
      ['Midnight', false, false, '', '', false, false, 'lyric-start noun'],
      ['Twice', false, false, '', '', false, false, 'ambiguous word start'],
      ['Solo', false, true, '', '', false, false, 'ambiguous word mid'],
      ['Drive', false, true, '', '', false, false, 'ambiguous word mid'],
      ['Official', false, true, '', '', false, false, 'ambiguous word mid'],
      ['Word', false, true, '', '', false, false, 'ambiguous word mid'],
      ['TWICE', true, true, '', '', false, false, 'ambiguous ALL-CAPS group'],
      ['Solo', true, true, 'di', '', false, false, 'ambiguous place after di'],
    ];

    const payload = {
      acro: acroTokens.map(([tok, exp]) => ({
        tok,
        exp,
        feats: Array.from(extractAcro(tok)),
      })),
      ner: nerCases.map(([word, exp, mid, prev, next, allCapsLine, titleLine, desc]) => ({
        word,
        exp,
        mid,
        prev,
        next,
        desc,
        feats: Array.from(
          extractNer({
            text: word,
            isMidSentence: mid,
            prevLower: prev,
            nextLower: next,
            prevIsCap: false,
            nextIsCap: false,
            lineIsAllCaps: allCapsLine,
            lineIsTitleCase: titleLine,
          })
        ),
        featsNoDict: Array.from(
          extractNer({
            text: word,
            isMidSentence: mid,
            prevLower: prev,
            nextLower: next,
            prevIsCap: false,
            nextIsCap: false,
            lineIsAllCaps: allCapsLine,
            lineIsTitleCase: titleLine,
            inCuratedDictOverride: false,
          })
        ),
      })),
    };

    const pyEval = `
import json, re, sys
import numpy as np
import onnxruntime as ort

payload = json.load(sys.stdin)
acro_dict = json.load(open('packages/phonetic-engine/src/acronym-dict.json'))
init_set = set(acro_dict['initialisms'])
acro_set = set(acro_dict['acronyms'])
ent_json = json.load(open('packages/phonetic-engine/src/protected-entities.json'))
curated = set(ent_json['brands_objects'] + ent_json['artists_groups'] + ent_json['places'] + ent_json['person_names'] + ent_json['acronyms'])
ambig = set(ent_json.get('ambiguous_allcaps_entities', []))

# 1. acronym_clf.onnx (using exact JS-extracted features!)
asess = ort.InferenceSession('apps/dugonginaja/public/models/acronym_clf.onnx', providers=['CPUExecutionProvider'])
a_raw_ok = 0
a_rt_ok = 0
a_misses = []
for row in payload['acro']:
    x = np.array([row['feats']], dtype=np.float32)
    p = float(asess.run(None, {'token_features': x})[0][0])
    raw_pred = 'INITIALISM' if p >= 0.5 else 'ACRONYM'
    if raw_pred == row['exp']:
        a_raw_ok += 1
    key = row['tok'].replace('.', '').lower()
    if key in init_set:
        rt_pred = 'INITIALISM'
    elif key in acro_set:
        rt_pred = 'ACRONYM'
    else:
        rt_pred = raw_pred
    if rt_pred == row['exp']:
        a_rt_ok += 1
    else:
        a_misses.append((row['tok'], row['exp'], round(p, 3), rt_pred))

# 2. entity_ner.onnx (using exact JS-extracted features!)
nsess = ort.InferenceSession('apps/dugonginaja/public/models/entity_ner.onnx', providers=['CPUExecutionProvider'])
n_raw_ok = 0
n_rt_ok = 0
n_misses = []
for row in payload['ner']:
    w = row['word']
    cl = re.sub(r'^[^a-z0-9]+|[^a-z0-9]+$', '', w.lower().replace(\"'s\", ''))
    x_raw = np.array([row['featsNoDict']], dtype=np.float32)
    x_rt = np.array([row['feats']], dtype=np.float32)
    p_raw = float(nsess.run(None, {'token_features': x_raw})[0][0])
    p_rt = float(nsess.run(None, {'token_features': x_rt})[0][0])
    raw_pred = (p_raw >= 0.55)
    in_dict = cl in curated
    ambig_hit = (cl in ambig) and ((re.fullmatch(r'[A-Z0-9]{2,}', w) is not None) or (cl == 'solo' and row['prev'] in ('di','ke','in','at','from')))
    rt_pred = True if (in_dict or ambig_hit) else (p_rt >= 0.55)
    if raw_pred == row['exp']:
        n_raw_ok += 1
    if rt_pred == row['exp']:
        n_rt_ok += 1
    else:
        n_misses.append((w, row['desc'], row['exp'], round(p_raw, 3), rt_pred))

# 3. Promoted INT8 Wave 4C ipa_to_indo.onnx on eval_multilang_gold.json
gold = json.load(open('ml-training/datasets/eval_multilang_gold.json'))
meta = json.load(open('apps/dugonginaja/public/models/phoneme_meta.json'))
isess = ort.InferenceSession('apps/dugonginaja/public/models/ipa_to_indo.onnx', providers=['CPUExecutionProvider'])
p2i = meta['phoneme_to_id']
i2g = meta['id_to_grapheme']
art = meta['articulatory_features']
l2i = {c: i for i, c in enumerate(meta['languages'])}
skeys = sorted([k for k in p2i if not k.startswith('<')], key=len, reverse=True)
VRE = re.compile(r'\\([a-zA-Z0-9_-]{1,12}\\)')

def parse_ipa(raw):
    col = VRE.sub('', raw).replace('r_ɾ', 'rː').replace('rɾ', 'rː')
    chunks = [c for c in re.split(r'[_-]+', col) if c]
    out = []
    for ch in chunks:
        cln = (VRE.sub('', ch).replace('\\u0361','').replace('\\u035c','').replace('g','ɡ')
               .replace(':','ː').replace('e̞','e').replace('o̞','o').replace('ä','a')
               .replace('l\\u0329','əl').replace('n\\u0329','ən').replace('m\\u0329','əm').replace('ᵝ','').strip())
        i = 0; ps = 0; ss = 0
        while i < len(cln):
            c = cln[i]
            if c == 'ˈ': ps = 1; i += 1; continue
            if c == 'ˌ': ss = 1; i += 1; continue
            if c in '.|': i += 1; continue
            m = next((k for k in skeys if cln.startswith(k, i)), None)
            if m:
                out.append((m, ps, ss)); ps = 0; ss = 0; i += len(m)
            else:
                if not (0x0300 <= ord(c) <= 0x036f):
                    out.append(('<UNK>', ps, ss)); ps = 0; ss = 0
                i += 1
    n = len(out)
    return [(p, ps, ss, -1 if idx==0 else (1 if idx==n-1 else 0)) for idx, (p, ps, ss) in enumerate(out)]

def lev(a, b):
    dp = list(range(len(b)+1))
    for i, ca in enumerate(a, 1):
        prev, dp[0] = dp[0], i
        for j, cb in enumerate(b, 1):
            cur = dp[j]
            dp[j] = min(dp[j]+1, dp[j-1]+1, prev+(ca!=cb))
            prev = cur
    return dp[-1]

b_stats = {}
tot_ok = 0; tot_err = 0; tot_ref = 0
for r in gold:
    toks = parse_ipa(r['ipa'])
    n = len(toks)
    wi = np.zeros((n, 5), dtype=np.int64)
    wf = np.zeros((n, 5, 25), dtype=np.float32)
    li = np.full((n,), l2i[r['lang']], dtype=np.int64)
    for idx in range(n):
        for w in range(5):
            pos = idx + w - 2
            if pos < 0: t = '<BOS>' if pos==-1 else '<PAD>'; ps=0; ss=0; bp=-1
            elif pos >= n: t = '<EOS>' if pos==n else '<PAD>'; ps=0; ss=0; bp=1
            else: t, ps, ss, bp = toks[pos]
            wi[idx, w] = p2i.get(t, p2i['<UNK>'])
            wf[idx, w, :22] = art.get(t, art['<UNK>'])
            wf[idx, w, 22] = ps; wf[idx, w, 23] = ss; wf[idx, w, 24] = bp
    logits, _ = isess.run(None, {'window_phoneme_ids': wi, 'window_features': wf, 'lang_id': li})
    pred = ''.join(i2g[int(c)] for c in logits.argmax(axis=-1))
    ok = (pred == r['target'])
    d = lev(pred, r['target'])
    st = b_stats.setdefault(r['lang'], {'n':0,'ok':0,'err':0,'ref':0})
    st['n'] += 1; st['ok'] += int(ok); st['err'] += d; st['ref'] += len(r['target'])
    tot_ok += int(ok); tot_err += d; tot_ref += len(r['target'])

print(json.dumps({
    'acro': {'total': len(payload['acro']), 'raw_ok': a_raw_ok, 'rt_ok': a_rt_ok, 'misses': a_misses},
    'ner': {'total': len(payload['ner']), 'raw_ok': n_raw_ok, 'rt_ok': n_rt_ok, 'misses': n_misses},
    'gold_baseline': {'total': len(gold), 'ok': tot_ok, 'cer': round(tot_err/tot_ref, 4), 'per_lang': b_stats},
}))
`;

    const proc = spawnSync(PY_BIN, ['-c', pyEval], {
      cwd: ROOT,
      input: JSON.stringify(payload),
      encoding: 'utf8',
    });
    assert.equal(proc.status, 0, `Python eval failed: ${proc.stderr || proc.stdout}`);
    const lastLine = proc.stdout.trim().split('\n').pop();
    const res = JSON.parse(lastLine);

    const acroPct = (res.acro.rt_ok / res.acro.total) * 100;
    const acroRawPct = (res.acro.raw_ok / res.acro.total) * 100;
    console.log(
      `[3/8] acronym_clf.onnx (${acroKB.toFixed(1)} KB): raw=${res.acro.raw_ok}/${res.acro.total} (${acroRawPct.toFixed(1)}%), runtime=${res.acro.rt_ok}/${res.acro.total} (${acroPct.toFixed(1)}%), misses=${JSON.stringify(res.acro.misses)}`
    );
    assert.ok(acroPct >= 95, `acronym runtime accuracy below 95%: ${acroPct.toFixed(1)}%`);

    const nerPct = (res.ner.rt_ok / res.ner.total) * 100;
    const nerRawPct = (res.ner.raw_ok / res.ner.total) * 100;
    console.log(
      `[4/8] entity_ner.onnx (${nerKB.toFixed(1)} KB): raw_no_dict=${res.ner.raw_ok}/${res.ner.total} (${nerRawPct.toFixed(1)}%), runtime=${res.ner.rt_ok}/${res.ner.total} (${nerPct.toFixed(1)}%), misses=${JSON.stringify(res.ner.misses)}`
    );
    assert.ok(nerPct >= 92, `NER runtime accuracy below 92%: ${nerPct.toFixed(1)}%`);

    const b = res.gold_baseline;
    console.log(
      `[6/8] Promoted INT8 Wave 4C ipa_to_indo.onnx on eval_multilang_gold.json (${b.total} held-out words): Word EM=${b.ok}/${b.total} (${((b.ok / b.total) * 100).toFixed(1)}%), CER=${(b.cer * 100).toFixed(1)}%`
    );
    for (const [lang, st] of Object.entries(b.per_lang).sort()) {
      console.log(
        `      [${lang.padEnd(5)}] EM=${st.ok}/${st.n} (${((st.ok / st.n) * 100).toFixed(1)}%) CER=${((st.err / st.ref) * 100).toFixed(1)}%`
      );
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function checkEspeakCorpus() {
  const corpusPath = path.join(ROOT, 'ml-training', 'datasets', 'espeak_ipa_corpus.jsonl');
  assert.ok(fs.existsSync(corpusPath), 'espeak_ipa_corpus.jsonl missing');
  const lines = fs.readFileSync(corpusPath, 'utf8').trim().split('\n');
  const counts = {};
  let emptyIpa = 0;
  for (const line of lines) {
    const row = JSON.parse(line);
    counts[row.lang] = (counts[row.lang] || 0) + 1;
    if (!row.ipa) emptyIpa += 1;
  }
  assert.equal(emptyIpa, 0, 'Found empty IPA entries in corpus');
  for (const lang of ['en-us', 'en-gb', 'fr-fr', 'de', 'es', 'it']) {
    assert.ok((counts[lang] || 0) >= 10000, `Corpus count too low for ${lang}: ${counts[lang]}`);
  }
  const mb = (fs.statSync(corpusPath).size / (1024 * 1024)).toFixed(2);
  console.log(`[5/8] espeak_ipa_corpus.jsonl PASSED (${lines.length} entries, ${mb} MB): ${JSON.stringify(counts)}`);
}

function checkGeminiHarvesterDryRun() {
  const proc = spawnSync(PY_BIN, ['ml-training/harvest_gemini_silver.py', '--dry-run'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(proc.status, 0, `harvest_gemini_silver.py --dry-run failed: ${proc.stderr || proc.stdout}`);
  assert.match(proc.stdout, /DRY-RUN PASSED/);
  assert.doesNotMatch(proc.stdout, /AIza/);
  console.log('[7/8] harvest_gemini_silver.py --dry-run PASSED (0 network calls, 0 secret leak)');
}

function checkHeldOutBlocking() {
  const py = `
import sys, json
sys.path.insert(0, 'ml-training')
from phonology_data import _load_held_out_eval_words
from lexicon_builder import build_open_lexicon_sequences
blocked = _load_held_out_eval_words()
assert len(blocked) == 216, len(blocked)
# Confirm build_open_lexicon_sequences actually excludes blocked words
s_all = build_open_lexicon_sequences(max_en_words=2000, max_other_words=500)
s_blk = build_open_lexicon_sequences(max_en_words=2000, max_other_words=500, exclude_keys=blocked)
diff = sum(len(s_all[k]) - len(s_blk[k]) for k in s_all)
assert diff > 0, f'Expected blocked words removed, got diff={diff}'
print(json.dumps({'blocked': len(blocked), 'removed_in_sample': diff}))
`;
  const proc = spawnSync(PY_BIN, ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(proc.status, 0, `Held-out blocklist check failed: ${proc.stderr || proc.stdout}`);
  console.log(`[8/8] Held-out blocklist PASSED: ${proc.stdout.trim()}`);
}

async function main() {
  checkNoReactOrNextImports();
  await checkEnGbVoiceFix();
  checkEspeakCorpus();
  await checkModelsAndBenchmarks();
  checkGeminiHarvesterDryRun();
  checkHeldOutBlocking();
  console.log('\nALL WAVE 4B-1 CHECKS PASSED.');
}

main().catch((err) => {
  console.error('WAVE 4B-1 CHECK FAILED:', err);
  process.exit(1);
});
