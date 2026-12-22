// Shared helpers for the v1.3 rig tests: real SVGs, fake DOM, manual clock.
import './resolveTs.ts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { MascotExpression, MascotId } from '../../src/types.ts';
import type { DriverOptions, Quirk } from '../../src/rig/engine/types.ts';
import type { El } from './fakeSvg.ts';

const { normalizeRigSvg } = await import('../../src/rig/normalizeSvg.ts');
const { createRigDriver } = await import('../../src/rig/engine/driver.ts');
const { RIG_PROFILES } = await import('../../src/rig/pivots.ts');
export const F = await import('./fakeSvg.ts');
export { RIG_PROFILES };

export const IDS: MascotId[] = ['nath', 'jejes', 'vanvan', 'zazam', 'dugong'];
export const STATES: MascotExpression[] = ['idle', 'listening', 'speaking', 'happy', 'encourage', 'retry', 'thinking', 'oops', 'streak', 'victory-dance', 'victory-sway'];
const dir = fileURLToPath(new URL('../../../../apps/english-app/public/mascot/svg/', import.meta.url));
export const source = (id: MascotId) => readFileSync(`${dir}${id}.svg`, 'utf8');
export const normalized = Object.fromEntries(IDS.map((id) => [id, normalizeRigSvg(source(id), id)!])) as Record<
  MascotId,
  NonNullable<ReturnType<typeof normalizeRigSvg>>
>;

export function mount(id: MascotId, opts: DriverOptions & { quirk?: Quirk } = {}) {
  const root = F.parseSvg(normalized[id].inner);
  const clock = { now: 0 };
  const { quirk, ...rest } = opts;
  const base = RIG_PROFILES[id];
  const rig = quirk ? { ...base, motion: { ...base.motion!, quirks: { every: [1, 2] as const, pool: [quirk] } } } : base;
  const d = createRigDriver(root, rig, { clock: () => clock.now, schedule: false, size: 200, seed: 7, ...rest });
  const run = (ms: number, step = 1000 / 60, each?: () => void) => {
    for (let i = Math.round(ms / step); i > 0; i -= 1) {
      d.tick((clock.now += step));
      each?.();
    }
  };
  return { root, d, clock, run };
}

export const matrix = (el: El) => (el.getAttribute('transform') ?? 'matrix(1 0 0 1 0 0)').slice(7, -1).split(' ').map(Number);
export const rotationOf = (el: El) => {
  const m = matrix(el);
  return (Math.atan2(m[1], m[0]) * 180) / Math.PI;
};
export const box = (root: El, name: string) => F.boxOf(F.shapes(root.rig(name)));
export const snapshot = (root: El) => {
  const out: string[] = [];
  const walk = (e: El) => {
    const r = e.getAttribute('data-rig');
    if (r) out.push(`${r}|${e.getAttribute('transform') ?? ''}|${e.getAttribute('display') ?? ''}`);
    e.children.forEach(walk);
  };
  walk(root);
  return out.join('\n');
};
