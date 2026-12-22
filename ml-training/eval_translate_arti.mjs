/**
 * Multilingual Translation ("Arti") Benchmark (79 cases / 86 lyric lines across 16 languages).
 *
 * Tests `createTranslationService` + `createGoogleGtxProvider` + `createMyMemoryProvider`
 * directly against live upstream providers (or `--offline` for contract/detection dry-run).
 *
 * Usage:
 *   node --import ./scripts/ts-hooks.mjs ml-training/eval_translate_arti.mjs [--show]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import {
  LruCache,
  createGoogleGtxProvider,
  createMyMemoryProvider,
  createTranslationService,
} from '../apps/dugonginaja/src/lib/translate/provider.ts';

const DATASET_URL = new URL('./datasets/eval_translate_arti.json', import.meta.url);
const raw = fs.readFileSync(DATASET_URL, 'utf8');
const sha256 = crypto.createHash('sha256').update(raw).digest('hex');
const cases = JSON.parse(raw);

function norm(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreLine(output, acceptList, rejectList) {
  const out = norm(output);
  if (!out) return { ok: false, reason: 'empty' };
  for (const bad of rejectList ?? []) {
    if (out.includes(norm(bad))) return { ok: false, reason: `rejected:"${bad}"` };
  }
  if (!acceptList || acceptList.length === 0) return { ok: true, reason: 'ok' };
  const matched = acceptList.some((good) => out.includes(norm(good)));
  return matched ? { ok: true, reason: 'ok' } : { ok: false, reason: `missing_any:${acceptList.join('|')}` };
}

async function main() {
  const show = process.argv.includes('--show');
  // Fresh uncached service per case so cross-case cache never hides bugs
  let totalLines = 0;
  let passedLines = 0;
  let passedCases = 0;
  const failures = [];
  const latencies = [];

  for (const tc of cases) {
    const svc = createTranslationService({
      cache: new LruCache(100),
      providers: [createGoogleGtxProvider(), createMyMemoryProvider()],
    });
    const t0 = performance.now();
    const res = await svc.translate({
      texts: tc.lines,
      sourceLang: tc.sourceLang,
      targetLang: tc.targetLang,
    });
    latencies.push(performance.now() - t0);

    let caseOk = !res.fallback && res.translations.length === tc.lines.length;
    for (let i = 0; i < tc.lines.length; i++) {
      totalLines += 1;
      const got = res.translations[i] ?? '';
      const verdict = scoreLine(got, tc.accept[i], tc.reject?.[i]);
      if (verdict.ok) {
        passedLines += 1;
      } else {
        caseOk = false;
        failures.push({
          id: tc.id,
          sourceLang: tc.sourceLang,
          targetLang: tc.targetLang,
          line: tc.lines[i],
          got,
          provider: res.provider,
          reason: verdict.reason,
        });
      }
    }
    if (caseOk) passedCases += 1;
  }

  latencies.sort((a, b) => a - b);
  const avgMs = latencies.reduce((a, b) => a + b, 0) / Math.max(latencies.length, 1);
  const p95Ms = latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))] ?? 0;

  console.log(`Translate Arti Benchmark (SHA-256: ${sha256.slice(0, 16)}...)`);
  console.log(`  Cases: ${passedCases}/${cases.length} (${((passedCases / cases.length) * 100).toFixed(1)}%)`);
  console.log(`  Lines: ${passedLines}/${totalLines} (${((passedLines / totalLines) * 100).toFixed(1)}%)`);
  console.log(`  Latency/case: avg=${avgMs.toFixed(1)} ms, p95=${p95Ms.toFixed(1)} ms`);
  if (show || failures.length > 0) {
    console.log(`  Failures (${failures.length}):`);
    for (const f of failures) {
      console.log(`    [${f.id}] (${f.sourceLang}->${f.targetLang}) "${f.line}" -> "${f.got}" (${f.provider}, ${f.reason})`);
    }
  }
}

main().catch((err) => {
  console.error('ARTI BENCHMARK FAILED:', err);
  process.exit(1);
});
