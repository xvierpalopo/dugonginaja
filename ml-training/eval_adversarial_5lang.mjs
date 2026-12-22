/**
 * Adversarial Real-World 5-Language Benchmark (100 items: 20 each for ar, ru, pt, nl, vi).
 *
 * Stress-tests hard real-world phenomena outside sterile v2 and course tables:
 *   - ar: unvocalized Arabic ("Arab gundul") without harakat, sun-letter assimilation, prepositional prefixes
 *   - ru: unstressed vowel reduction (akanie/ikanie), voicing assimilation, genitive -ого/-его, silent clusters, -ться/-тся
 *   - pt: Brazilian Portuguese nasals (-ões/-ão/-ãe/-em/-am), t/d palatalization, coda -l vocalization, qu/gu/lh/nh/ex-
 *   - nl: diphthongs (ij/ei/ui/eu/oe/au/ou/ooi/oei/eeuw/ieuw), final devoicing, -lijk/-ig/-isch/-tje, closed vs open u
 *   - vi: all 5 tone diacritics, vowel-quality letters (ă/â/ê/ô/ơ/ư/đ), Northern onsets, triphthongs (ươi/ươu/uyê/iêu)
 *
 * Usage:
 *   node --import ./scripts/ts-hooks.mjs ml-training/eval_adversarial_5lang.mjs [--show] [--json]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { readAloud } from '../scripts/node-engine.mjs';

const DATASET_URL = new URL('./datasets/eval_adversarial_5lang.json', import.meta.url);
const rawText = fs.readFileSync(DATASET_URL, 'utf8');
const sha256 = crypto.createHash('sha256').update(rawText).digest('hex');
const rows = JSON.parse(rawText);

function levenshtein(a, b) {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return dp[b.length];
}

export function normalizeAdversarial(text, lang) {
  const clean = text
    .toLowerCase()
    .normalize('NFC')
    .replace(/['’`-]/g, lang === 'ar' ? '' : ' ')
    .replace(/[^\p{L}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean;
}

export async function runAdversarial5Lang() {
  const stats = {};
  const latenciesMs = [];
  await readAloud('hello', 'en-us');

  for (const { lang, text, targets, tags } of rows) {
    const t0 = performance.now();
    const rawRead = await readAloud(text, lang);
    latenciesMs.push(performance.now() - t0);

    const read = normalizeAdversarial(rawRead, lang);
    const goals = targets.map((t) => normalizeAdversarial(t, lang));
    const best = goals.reduce((a, b) => (levenshtein(read, b) < levenshtein(read, a) ? b : a));
    const dist = levenshtein(read, best);

    const st = (stats[lang] ??= { n: 0, ok: 0, err: 0, ref: 0, misses: [] });
    st.n += 1;
    if (read === best) st.ok += 1;
    else st.misses.push({ text, got: rawRead, normGot: read, want: best, tags });
    st.err += dist;
    st.ref += Math.max(best.length, 1);
  }

  let totalOk = 0, totalN = 0, totalErr = 0, totalRef = 0;
  for (const st of Object.values(stats)) {
    totalOk += st.ok;
    totalN += st.n;
    totalErr += st.err;
    totalRef += st.ref;
  }
  latenciesMs.sort((a, b) => a - b);
  return {
    sha256,
    total: {
      ok: totalOk,
      n: totalN,
      emPct: Number(((totalOk / totalN) * 100).toFixed(1)),
      cerPct: Number(((totalErr / totalRef) * 100).toFixed(1)),
    },
    latency: {
      avgMs: Number((latenciesMs.reduce((a, b) => a + b, 0) / latenciesMs.length).toFixed(2)),
      p95Ms: Number((latenciesMs[Math.floor(latenciesMs.length * 0.95)] ?? 0).toFixed(2)),
    },
    perLang: stats,
  };
}

if (process.argv[1]?.endsWith('eval_adversarial_5lang.mjs')) {
  const res = await runAdversarial5Lang();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(`Adversarial 5-Lang Benchmark (SHA-256: ${res.sha256.slice(0, 16)}..., ${res.total.n} items)`);
    for (const [lang, st] of Object.entries(res.perLang)) {
      const em = ((st.ok / st.n) * 100).toFixed(1).padStart(5);
      const cer = ((st.err / st.ref) * 100).toFixed(1).padStart(5);
      console.log(`  ${lang.padEnd(4)} EM ${String(st.ok).padStart(2)}/${st.n} (${em}%)  CER ${cer}%`);
      if (process.argv.includes('--show')) {
        for (const m of st.misses) {
          console.log(`     "${m.text}" -> "${m.got}" (want: "${m.want}") [${m.tags.join(',')}]`);
        }
      }
    }
    console.log(`TOTAL: EM ${res.total.ok}/${res.total.n} (${res.total.emPct}%) | CER ${res.total.cerPct}% | avg=${res.latency.avgMs} ms`);
  }
}
