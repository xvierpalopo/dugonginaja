/**
 * Sterile Held-Out v2 Benchmark across all 16 languages (17 language tracks, 386 lyric items).
 *
 * Rules:
 * - Never copy items from eval_heldout_v2_sterile.json into training data, overrides, or rules.
 * - Evaluates every item through the real full reading pipeline (`readAloud`) with entity protection.
 * - For languages not yet supported by the engine (baseline before Tugas 3: ar/ru/pt/nl/vi),
 *   runs through `auto` detection (just like a user pasting lyrics into DugonginAja).
 * - Reports per-language Exact Match (EM), Character Error Rate (CER), overall, 12-existing-lang,
 *   5-weak-lang (ar/ru/pt/nl/vi), and latency stats (avg & p95 ms).
 *
 * Usage:
 *   node --import ./scripts/ts-hooks.mjs ml-training/eval_heldout_v2.mjs [--show] [--json]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { readAloud } from '../scripts/node-engine.mjs';
import { SOURCE_LANGUAGE_CODES } from '../packages/phonetic-engine/src/language-profiles.ts';

const DATASET_URL = new URL('./datasets/eval_heldout_v2_sterile.json', import.meta.url);
const rawText = fs.readFileSync(DATASET_URL, 'utf8');
const datasetSha256 = crypto.createHash('sha256').update(rawText).digest('hex');
const rows = JSON.parse(rawText);

const SUPPORTED = new Set(SOURCE_LANGUAGE_CODES);
const SPACE_SENSITIVE = new Set(['en-us', 'en-gb', 'fr-fr', 'de', 'es', 'it', 'id', 'pt', 'nl', 'vi', 'ru']);
const WEAK_5 = new Set(['ar', 'ru', 'pt', 'nl', 'vi']);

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

export function normalizeReading(text, lang) {
  // Keep diacritics so an unread accented/non-Latin character is penalized honestly.
  const clean = text
    .toLowerCase()
    .normalize('NFC')
    .replace(/['’`-]/g, ' ')
    .replace(/[^\p{L}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (SPACE_SENSITIVE.has(lang)) return clean;
  const joined = clean.replace(/\s+/g, '');
  if (lang === 'ko') return joined.replace(/eu/g, 'u').replace(/(.)\1+/gu, '$1');
  if (lang === 'ar') return joined;
  return joined.replace(/(.)\1+/gu, '$1');
}

export async function runHeldOutV2() {
  const stats = {};
  const latenciesMs = [];
  // Warm up the reading engine once on a short unrelated string
  await readAloud('hello', 'en-us');

  for (const { lang, text, targets } of rows) {
    const reqLang = SUPPORTED.has(lang) ? lang : 'auto';
    const t0 = performance.now();
    const rawRead = await readAloud(text, reqLang);
    latenciesMs.push(performance.now() - t0);

    const read = normalizeReading(rawRead, lang);
    const goals = targets.map((t) => normalizeReading(t, lang));
    const best = goals.reduce((a, b) => (levenshtein(read, b) < levenshtein(read, a) ? b : a));
    const dist = levenshtein(read, best);

    const st = (stats[lang] ??= {
      n: 0,
      ok: 0,
      err: 0,
      ref: 0,
      supported: SUPPORTED.has(lang),
      misses: [],
    });
    st.n += 1;
    if (read === best) st.ok += 1;
    else st.misses.push({ text, got: rawRead, normGot: read, want: best });
    st.err += dist;
    st.ref += Math.max(best.length, 1);
  }

  latenciesMs.sort((a, b) => a - b);
  const avgMs = latenciesMs.reduce((a, b) => a + b, 0) / Math.max(latenciesMs.length, 1);
  const p95Ms = latenciesMs[Math.min(latenciesMs.length - 1, Math.floor(latenciesMs.length * 0.95))] ?? 0;

  let totalOk = 0, totalN = 0, totalErr = 0, totalRef = 0;
  let core12Ok = 0, core12N = 0, core12Err = 0, core12Ref = 0;
  let weak5Ok = 0, weak5N = 0, weak5Err = 0, weak5Ref = 0;

  for (const [lang, st] of Object.entries(stats)) {
    totalOk += st.ok; totalN += st.n; totalErr += st.err; totalRef += st.ref;
    if (WEAK_5.has(lang)) {
      weak5Ok += st.ok; weak5N += st.n; weak5Err += st.err; weak5Ref += st.ref;
    } else {
      core12Ok += st.ok; core12N += st.n; core12Err += st.err; core12Ref += st.ref;
    }
  }

  return {
    sha256: datasetSha256,
    total: { ok: totalOk, n: totalN, emPct: Number(((totalOk / totalN) * 100).toFixed(1)), cerPct: Number(((totalErr / totalRef) * 100).toFixed(1)) },
    core12: { ok: core12Ok, n: core12N, emPct: Number(((core12Ok / core12N) * 100).toFixed(1)), cerPct: Number(((core12Err / core12Ref) * 100).toFixed(1)) },
    weak5: { ok: weak5Ok, n: weak5N, emPct: Number(((weak5Ok / weak5N) * 100).toFixed(1)), cerPct: Number(((weak5Err / weak5Ref) * 100).toFixed(1)) },
    latency: { avgMs: Number(avgMs.toFixed(2)), p95Ms: Number(p95Ms.toFixed(2)) },
    perLang: stats,
  };
}

if (process.argv[1]?.endsWith('eval_heldout_v2.mjs')) {
  const res = await runHeldOutV2();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log(`Held-Out v2 Sterile (SHA-256: ${res.sha256.slice(0, 16)}...)`);
    for (const [lang, st] of Object.entries(res.perLang)) {
      const em = ((st.ok / st.n) * 100).toFixed(1).padStart(5);
      const cer = ((st.err / st.ref) * 100).toFixed(1).padStart(5);
      const tag = st.supported ? '' : ' [unsupported->auto]';
      console.log(`  ${lang.padEnd(6)} EM ${String(st.ok).padStart(2)}/${st.n} (${em}%)  CER ${cer}%${tag}`);
      if (process.argv.includes('--show')) {
        for (const m of st.misses.slice(0, 10)) {
          console.log(`     "${m.text}" -> "${m.got}" (want: "${m.want}")`);
        }
      }
    }
    console.log(`Core 12 tracks: EM ${res.core12.ok}/${res.core12.n} (${res.core12.emPct}%) | CER ${res.core12.cerPct}%`);
    console.log(`Weak 5 langs:   EM ${res.weak5.ok}/${res.weak5.n} (${res.weak5.emPct}%) | CER ${res.weak5.cerPct}%`);
    console.log(`TOTAL 16 langs: EM ${res.total.ok}/${res.total.n} (${res.total.emPct}%) | CER ${res.total.cerPct}%`);
    console.log(`Latency/item:   avg=${res.latency.avgMs} ms, p95=${res.latency.p95Ms} ms`);
  }
}
