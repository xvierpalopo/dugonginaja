/**
 * Lets Node run the apps' TypeScript directly: `node --import ./scripts/ts-hooks.mjs …`.
 * Resolves `@/…` to the app the importing file lives in, and adds the extensions a bundler would.
 */
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SUFFIXES = ['', '.ts', '.tsx', '.json', '/index.ts', '/index.tsx'];

function findFile(base) {
  for (const suffix of SUFFIXES) {
    const file = base + suffix;
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    const parent = context.parentURL?.startsWith('file:') ? fileURLToPath(context.parentURL) : null;
    let base = null;
    if (specifier.startsWith('@/') && parent) {
      const app = path.relative(ROOT, parent).split(path.sep).slice(0, 2);
      base = path.join(ROOT, ...app, 'src', specifier.slice(2));
    } else if (specifier.startsWith('.') && parent && !parent.includes('node_modules')) {
      base = path.resolve(path.dirname(parent), specifier);
    }
    const file = base ? findFile(base) : null;
    return file ? { url: pathToFileURL(file).href, shortCircuit: true } : nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.startsWith('file:') || url.includes('/node_modules/')) return nextLoad(url, context);
    const file = fileURLToPath(url);
    if (/\.tsx?$/.test(file)) {
      const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        fileName: file,
        compilerOptions: {
          module: ts.ModuleKind.ES2022,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
        },
      });
      return { format: 'module', source: outputText, shortCircuit: true };
    }
    if (file.endsWith('.json')) {
      return { format: 'module', source: `export default ${fs.readFileSync(file, 'utf8')}`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
