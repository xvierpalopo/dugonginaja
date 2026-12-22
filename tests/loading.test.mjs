import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSource } from './helpers.mjs';
import { COURSES } from '../apps/english-app/src/data/courses/registry.ts';
import { loadingLine } from '../apps/english-app/src/lib/loading-lines.ts';

test('every course has its own short loading line', () => {
  const lines = COURSES.map(({ id }) => loadingLine(id));
  assert.equal(new Set(lines).size, COURSES.length);
  for (const line of lines) assert.ok(line && line.length <= 60, line);
  assert.ok(loadingLine(null));
});

test('loading screens wait 150 ms and only fade, in both apps', () => {
  for (const app of ['english-app', 'dugonginaja']) {
    const css = readSource(`apps/${app}/src/app/globals.css`);
    assert.match(css, /\.load-in \{\s*animation: load-in 240ms [^;]*\) 150ms backwards;/);
    const frames = css.match(/@keyframes load-in \{[\s\S]*?\n\}/)[0];
    assert.doesNotMatch(frames, /transform|scale|translate/);
  }
});

test('both apps share one copy of the pending-page hook logic', () => {
  const hook = (app) => readSource(`apps/${app}/src/hooks/usePendingPath.ts`);
  assert.equal(hook('english-app'), hook('dugonginaja'));
});
