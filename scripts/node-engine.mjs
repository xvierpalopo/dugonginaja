/** Runs the real reading engine in Node against `apps/dugonginaja/public`. Load `ts-hooks.mjs` first. */
import fs from 'node:fs/promises';
import fsCallbacks from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'apps', 'dugonginaja', 'public');

globalThis.self ??= globalThis;
Object.defineProperty(globalThis, 'location', {
  value: { origin: pathToFileURL(PUBLIC_DIR).href, href: `${pathToFileURL(PUBLIC_DIR).href}/` },
  configurable: true,
});
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input?.url ?? input);
  if (!url.startsWith('file:') && !url.startsWith('/')) return realFetch(input, init);
  const file = url.startsWith('file:') ? fileURLToPath(url) : path.join(PUBLIC_DIR, url);
  return new Response(await fs.readFile(file));
};

// In Node, Kuromoji reads its dictionary with fs.readFile and gets the site path ("/dict/…") or a file: URL.
const realReadFile = fsCallbacks.readFile;
fsCallbacks.readFile = (file, ...rest) => {
  const name = String(file);
  const dict = name.match(/\/dict\/[\w.]+\.dat\.gz$/)?.[0];
  return realReadFile(dict ? path.join(PUBLIC_DIR, dict) : file, ...rest);
};

const { runPhoneticPipeline } = await import('../packages/phonetic-engine/src/pipeline.ts');

export async function readAloud(text, lang) {
  const result = await runPhoneticPipeline(text, lang, {
    readingStyle: 'santai',
    targetScript: 'id',
    protectEntities: true,
  });
  return result.paragraphs
    .map((p) => p.tokens.map((t) => (t.kind === 'word' ? t.word.readingText : t.text)).join(''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
