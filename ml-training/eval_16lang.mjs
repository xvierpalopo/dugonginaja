/**
 * Lyric-line benchmark through the full reading path the apps use (entity protection included).
 * Targets were written before the engine was run on these lines; do not copy these lines into rules or data.
 *
 * Spaces, case and doubled letters are ignored for Korean, Japanese, Mandarin, Thai and
 * Filipino, because the engine writes those one syllable at a time.
 *
 * Usage: node --import ./scripts/ts-hooks.mjs ml-training/eval_16lang.mjs [--show]
 */
import fs from 'node:fs';
import { readAloud } from '../scripts/node-engine.mjs';

const LATIN = new Set(['en-us', 'en-gb', 'fr-fr', 'de', 'es', 'it', 'id']);
const rows = JSON.parse(fs.readFileSync(new URL('./datasets/eval_16lang_lines.json', import.meta.url), 'utf8'));

function distance(a, b) {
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

export function normalize(text, lang) {
  // Accents stay: a leftover “é” means the word was never read.
  const letters = text.toLowerCase().normalize('NFC').replace(/[^\p{L}\s]/gu, '').replace(/\s+/g, ' ').trim();
  if (LATIN.has(lang)) return letters;
  const joined = letters.replace(/\s/g, '');
  // The Korean vowel ㅡ is written “eu” now, and was “u” in the karaoke before. Both count, so old scores compare.
  return (lang === 'ko' ? joined.replace(/eu/g, 'u') : joined).replace(/(.)\1+/gu, '$1');
}

export async function scoreLines() {
  const stats = {};
  for (const { lang, text, targets } of rows) {
    const read = normalize(await readAloud(text, lang), lang);
    const goals = targets.map((t) => normalize(t, lang));
    const best = goals.reduce((a, b) => (distance(read, b) < distance(read, a) ? b : a));
    const s = (stats[lang] ??= { lines: 0, linesOk: 0, words: 0, wordsOk: 0, err: 0, ref: 0, misses: [] });
    s.lines += 1;
    s.linesOk += read === best ? 1 : 0;
    s.err += distance(read, best);
    s.ref += best.length;
    if (LATIN.has(lang)) {
      const got = read.split(' ');
      const want = best.split(' ');
      s.words += want.length;
      s.wordsOk += want.filter((w, i) => w === got[i]).length;
    }
    if (read !== best) s.misses.push(`${text} -> ${read} (${best})`);
  }
  return stats;
}

if (process.argv[1]?.endsWith('eval_16lang.mjs')) {
  const stats = await scoreLines();
  let ok = 0;
  let n = 0;
  for (const [lang, s] of Object.entries(stats)) {
    ok += s.linesOk;
    n += s.lines;
    const words = s.words ? `kata ${s.wordsOk}/${s.words}` : '';
    console.log(`${lang.padEnd(6)} baris ${s.linesOk}/${s.lines}  CER ${((s.err / s.ref) * 100).toFixed(1)}%  ${words}`);
    if (process.argv.includes('--show')) for (const m of s.misses) console.log(`   ${m}`);
  }
  console.log(`total  baris ${ok}/${n}`);
}
