// Minimal SVG DOM + world-space geometry for engine tests (no jsdom, no new packages).
// Parses normalized rig markup into elements the driver can query and write, then samples
// path/rect/ellipse outlines through every ancestor transform.

export type Pt = [number, number];
type Mat = [number, number, number, number, number, number];

export class El {
  readonly tag: string;
  readonly attrs = new Map<string, string>();
  readonly children: El[] = [];
  parent: El | null = null;
  constructor(tag: string) {
    this.tag = tag;
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }
  after(...nodes: El[]): void {
    this.place(nodes, 1);
  }
  before(...nodes: El[]): void {
    this.place(nodes, 0);
  }
  private place(nodes: El[], offset: 0 | 1): void {
    const home = this.parent!;
    for (const n of nodes) n.parent!.children.splice(n.parent!.children.indexOf(n), 1);
    home.children.splice(home.children.indexOf(this) + offset, 0, ...nodes);
    for (const n of nodes) n.parent = home;
  }
  querySelector(selector: string): El | null {
    const m = /^\[data-rig="([^"]+)"\]$/.exec(selector);
    if (!m) throw new Error(`unsupported selector ${selector}`);
    return find(this, (el) => el.attrs.get('data-rig') === m[1]);
  }
  /** Nearest descendant (or self) with this data-rig name. */
  rig(name: string): El {
    const el = this.querySelector(`[data-rig="${name}"]`);
    if (!el) throw new Error(`no ${name}`);
    return el;
  }
}

function find(el: El, pred: (e: El) => boolean): El | null {
  for (const c of el.children) {
    if (pred(c)) return c;
    const hit = find(c, pred);
    if (hit) return hit;
  }
  return null;
}

export function parseSvg(inner: string): El {
  const root = new El('svg');
  let cur = root;
  const re = /<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g;
  for (const m of inner.matchAll(re)) {
    const [, close, tag, rawAttrs, selfClose] = m;
    if (close) {
      cur = cur.parent ?? root;
      continue;
    }
    const el = new El(tag);
    for (const a of rawAttrs.matchAll(/([\w:-]+)="([^"]*)"/g)) el.attrs.set(a[1], a[2]);
    el.parent = cur;
    cur.children.push(el);
    if (!selfClose) cur = el;
  }
  return root;
}

const I: Mat = [1, 0, 0, 1, 0, 0];
function mul(m: Mat, n: Mat): Mat {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}
function parseTransform(v: string | null): Mat {
  if (!v) return I;
  const m = /^\s*matrix\(([^)]*)\)\s*$/.exec(v);
  if (!m) throw new Error(`unsupported transform ${v}`);
  const n = m[1].trim().split(/[\s,]+/).map(Number) as Mat;
  if (n.length !== 6 || !n.every(Number.isFinite)) throw new Error(`bad matrix ${v}`);
  return n;
}
const ap = (m: Mat, [x, y]: Pt): Pt => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** Product of the transforms of every ancestor of `el` (excluding el). */
export function ancestorMatrix(el: El): Mat {
  const chain: El[] = [];
  for (let p = el.parent; p; p = p.parent) chain.unshift(p);
  return chain.reduce((m, e) => mul(m, parseTransform(e.getAttribute('transform'))), I);
}

export function isVisible(el: El): boolean {
  for (let p: El | null = el; p; p = p.parent) if (p.getAttribute('display') === 'none') return false;
  return true;
}

function samplePath(d: string, steps: number): Pt[] {
  const toks = d.match(/[MLCQAZmlcqaz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const out: Pt[] = [];
  let i = 0;
  let cmd = '';
  let cur: Pt = [0, 0];
  let start: Pt = [0, 0];
  const num = () => Number(toks[i++]);
  while (i < toks.length) {
    if (/[A-Za-z]/.test(toks[i])) cmd = toks[i++];
    if (cmd !== cmd.toUpperCase()) throw new Error(`relative path command ${cmd}`);
    if (cmd === 'Z') {
      cur = start;
      continue;
    }
    if (cmd === 'M' || cmd === 'L') {
      cur = [num(), num()];
      if (cmd === 'M') {
        start = cur;
        cmd = 'L';
      }
      out.push(cur);
    } else if (cmd === 'C' || cmd === 'Q') {
      const pts: Pt[] = [cur];
      const n = cmd === 'C' ? 3 : 2;
      for (let k = 0; k < n; k += 1) pts.push([num(), num()]);
      for (let s = 1; s <= steps; s += 1) {
        const t = s / steps;
        const u = 1 - t;
        out.push(
          n === 3
            ? [
                u * u * u * pts[0][0] + 3 * u * u * t * pts[1][0] + 3 * u * t * t * pts[2][0] + t * t * t * pts[3][0],
                u * u * u * pts[0][1] + 3 * u * u * t * pts[1][1] + 3 * u * t * t * pts[2][1] + t * t * t * pts[3][1],
              ]
            : [
                u * u * pts[0][0] + 2 * u * t * pts[1][0] + t * t * pts[2][0],
                u * u * pts[0][1] + 2 * u * t * pts[1][1] + t * t * pts[2][1],
              ]
        );
      }
      cur = pts[n];
    } else if (cmd === 'A') {
      // Half circles only, the way the sleeves use them: the chord is a diameter.
      const r = num();
      i += 4;
      const end: Pt = [num(), num()];
      const mid: Pt = [(cur[0] + end[0]) / 2, (cur[1] + end[1]) / 2];
      if (Math.abs(Math.hypot(cur[0] - mid[0], cur[1] - mid[1]) - r) > 0.2) throw new Error('arc is not a half circle');
      const from = Math.atan2(cur[1] - mid[1], cur[0] - mid[0]);
      for (let s = 1; s <= steps; s += 1) out.push([mid[0] + r * Math.cos(from - (Math.PI * s) / steps), mid[1] + r * Math.sin(from - (Math.PI * s) / steps)]);
      cur = end;
    } else throw new Error(`path command ${cmd}`);
  }
  return out;
}

function localSamples(el: El, steps: number): Pt[] {
  const a = (k: string) => Number(el.getAttribute(k) ?? 0);
  switch (el.tag) {
    case 'path':
      return samplePath(el.getAttribute('d') ?? '', steps);
    case 'rect': {
      const [x, y, w, h] = [a('x'), a('y'), a('width'), a('height')];
      return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    }
    case 'ellipse':
    case 'circle': {
      const rx = el.tag === 'circle' ? a('r') : a('rx');
      const ry = el.tag === 'circle' ? a('r') : a('ry');
      return Array.from({ length: 32 }, (_, k) => {
        const t = (k / 32) * Math.PI * 2;
        return [a('cx') + rx * Math.cos(t), a('cy') + ry * Math.sin(t)] as Pt;
      });
    }
    default:
      return [];
  }
}

export interface Shape {
  el: El;
  pts: Pt[];
  /** Half the stroke width in world units (0 for fills). */
  pad: number;
  /** World bounds of the clip-paths applied above this shape (bbox approximation). */
  clip: Box | null;
}

function rootOf(el: El): El {
  let r = el;
  while (r.parent) r = r.parent;
  return r;
}

function clipBox(el: El, m: Mat): Box | null {
  const ref = /url\(#([^)]+)\)/.exec(el.getAttribute('clip-path') ?? '')?.[1];
  if (!ref) return null;
  const clip = find(rootOf(el), (e) => e.tag === 'clipPath' && e.getAttribute('id') === ref);
  if (!clip) return null;
  const pts: Pt[] = [];
  const walk = (e: El, mm: Mat) => {
    const m2 = mul(mm, parseTransform(e.getAttribute('transform')));
    for (const p of localSamples(e, 12)) pts.push(ap(m2, p));
    for (const c of e.children) walk(c, m2);
  };
  for (const c of clip.children) walk(c, m);
  if (pts.length === 0) return null;
  return {
    x0: Math.min(...pts.map((p) => p[0])),
    y0: Math.min(...pts.map((p) => p[1])),
    x1: Math.max(...pts.map((p) => p[0])),
    y1: Math.max(...pts.map((p) => p[1])),
  };
}

const intersect = (a: Box | null, b: Box | null): Box | null =>
  !a ? b : !b ? a : { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) };

/**
 * World-space outline samples of every shape under `el`. Hidden subtrees are skipped unless
 * `ignoreDisplay` (for checking hidden Solo variants); clip-path is ignored (conservative).
 */
export function shapes(el: El, opts: { ignoreDisplay?: boolean; steps?: number } = {}): Shape[] {
  const out: Shape[] = [];
  const steps = opts.steps ?? 12;
  if (!opts.ignoreDisplay && !isVisible(el)) return out;
  const walk = (e: El, m: Mat, stroke: number | null, clip: Box | null) => {
    if (e.tag === 'defs' || e.tag === 'clipPath') return;
    if (e !== el && !opts.ignoreDisplay && e.getAttribute('display') === 'none') return;
    const mm = mul(m, parseTransform(e.getAttribute('transform')));
    const c2 = intersect(clip, clipBox(e, mm));
    const sw = e.getAttribute('stroke') && e.getAttribute('stroke') !== 'none' ? Number(e.getAttribute('stroke-width') ?? 1) : stroke;
    const local = localSamples(e, steps);
    if (local.length > 0) {
      const scale = Math.sqrt(Math.abs(mm[0] * mm[3] - mm[1] * mm[2]));
      out.push({ el: e, pts: local.map((p) => ap(mm, p)), pad: sw ? (sw * scale) / 2 : 0, clip: c2 });
    }
    for (const c of e.children) walk(c, mm, sw, c2);
  };
  // Clips set on ancestors of `el` still apply.
  let inherited: Box | null = null;
  const chain: El[] = [];
  for (let p = el.parent; p; p = p.parent) chain.unshift(p);
  let acc = I;
  for (const p of chain) {
    acc = mul(acc, parseTransform(p.getAttribute('transform')));
    inherited = intersect(inherited, clipBox(p, acc));
  }
  walk(el, ancestorMatrix(el), null, inherited);
  return out;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function boxOf(list: Shape[]): Box {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const s of list) {
    const c = s.clip ?? { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
    if (c.x0 >= c.x1 || c.y0 >= c.y1) continue;
    for (const [x, y] of s.pts) {
      b.x0 = Math.min(b.x0, Math.max(c.x0, x - s.pad));
      b.y0 = Math.min(b.y0, Math.max(c.y0, y - s.pad));
      b.x1 = Math.max(b.x1, Math.min(c.x1, x + s.pad));
      b.y1 = Math.max(b.y1, Math.min(c.y1, y + s.pad));
    }
  }
  return b;
}

const clampPt = (p: Pt, c: Box | null): Pt =>
  c ? [Math.min(c.x1, Math.max(c.x0, p[0])), Math.min(c.y1, Math.max(c.y0, p[1]))] : p;

/** Smallest gap between two shape sets (negative = overlap of outlines incl. stroke). */
export function minGap(a: Shape[], b: Shape[]): number {
  let best = Infinity;
  for (const sa of a)
    for (const sb of b)
      for (const p0 of sa.pts) {
        const p = clampPt(p0, sa.clip);
        for (const q0 of sb.pts) {
          const q = clampPt(q0, sb.clip);
          best = Math.min(best, Math.hypot(p[0] - q[0], p[1] - q[1]) - sa.pad - sb.pad);
        }
      }
  return best;
}

/** Visible sample points (clamped into their clip) with their stroke pad. */
export function points(list: Shape[]): { p: Pt; pad: number }[] {
  return list.flatMap((s) => s.pts.map((p) => ({ p: clampPt(p, s.clip), pad: s.pad })));
}

export const worldPoint = (el: El, p: Pt): Pt =>
  ap(mul(ancestorMatrix(el), parseTransform(el.getAttribute('transform'))), p);

function inside([x, y]: Pt, poly: Pt[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** True when an outline point of one set lies inside a (filled, closed) shape of the other. */
export function overlaps(a: Shape[], b: Shape[]): boolean {
  const filled = (s: Shape) => s.el.tag !== 'path' || /Z\s*$/i.test(s.el.getAttribute('d') ?? '');
  for (const sa of a)
    for (const sb of b) {
      if (filled(sb) && sa.pts.some((p) => inside(p, sb.pts))) return true;
      if (filled(sa) && sb.pts.some((p) => inside(p, sa.pts))) return true;
    }
  return false;
}
