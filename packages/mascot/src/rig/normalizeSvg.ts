/**
 * Pure string transforms that turn a deployed FigCraft mascot SVG into rig-ready inline markup.
 * No DOM (only pure sibling modules), so it runs on server, client and under `node --test`.
 *
 * - Every `id` becomes `data-rig` (CSS rig hooks never touch global ids).
 * - Ids that are actually referenced (`url(#…)`, `href="#…"`) keep an id, prefixed with
 *   RIG_SCOPE_TOKEN; scopeRigMarkup() swaps the token for a per-instance useId() prefix.
 * - Character_Root children after Ground_Shadow are wrapped in `<g data-rig="Body">` so the body
 *   can jump while the shadow stays on the ground.
 * - Pupil_L/R get a clip-path cloned from Sclera_L/R plus an inner `<g data-rig="Pupil_*_Look">`
 *   that moves inside the static clip.
 * - Each eye gets a skin-coloured lid (`<g data-rig="Lid_*">`, fill read from Face_Base), parked
 *   just above the sclera; blink slides it down. Its clip is the sclera grown 1 unit per side, so
 *   the closed lid also hides the white anti-alias fringe (outside the sclera it is skin on skin).
 *   `data-lid` on Eye_* holds the travel (sclera height + 2) and the lash line rides the lid edge.
 * - v1.2 (MOTION_SPEC_V1_2): Shoe_L/R move out of Leg_L/R (same z-order) so feet can plant while
 *   legs scale; Mouth and Eye_L/R become Solo groups with hidden variants (faceShapes.ts);
 *   `data-box` carries measured bounds for face parts; Mole_L/R draw above the eyes (a blinking
 *   lash passes under, never over the mole); the viewBox gains jump headroom (runtime only, the
 *   SVG files stay 0 0 512 512). Every step is skipped when its layers are missing.
 * - The rig engine writes the SVG `transform` attribute on these groups; no CSS transforms.
 */

import { sleevePath, sleeveRings } from './engine/arm';
import { PANT_POINTS, creasePath, pantPath } from './engine/leg';
import { arcLimitFromMark, happyArc, mouthVariants, type MouthLip } from './faceShapes';

export const RIG_SCOPE_TOKEN = '__mscope__';

/**
 * Extra user units above the artwork (and half of it on each side). The happy jump (32 up plus the
 * 1.03 takeoff stretch) lifts the hair about 42 units; vanvan peaks at y ≈ -13, 6.9 below this edge
 * (test/engine.test.ts keeps it ≥ 2 for all four).
 */
export const RIG_HEADROOM = 20;

export interface NormalizedRigSvg {
  /** Render viewBox: source plus RIG_HEADROOM (square stays square, bottom edge unchanged). */
  viewBox: string;
  sourceViewBox: string;
  inner: string;
}

const T = RIG_SCOPE_TOKEN;

function sanitize(markup: string): string {
  return markup
    .replace(/<(script|style|foreignObject)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|style|foreignObject)\b[^>]*\/>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/\s+(?:xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, '');
}

function collectReferencedIds(markup: string): Set<string> {
  const ids = new Set<string>();
  for (const m of markup.matchAll(/url\(\s*['"]?#([^'")\s]+)/g)) ids.add(m[1]);
  for (const m of markup.matchAll(/href\s*=\s*["']#([^"']+)["']/g)) ids.add(m[1]);
  return ids;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Locates `<g … data-rig="name" …>` and the index of its matching `</g>`. */
function findGroup(
  markup: string,
  name: string
): { start: number; openEnd: number; close: number } | null {
  const open = new RegExp(`<g\\b[^>]*\\sdata-rig="${escapeRe(name)}"[^>]*>`).exec(markup);
  if (!open || open[0].endsWith('/>')) return null;
  const tag = /<g\b[^>]*?(\/)?>|<\/g>/g;
  tag.lastIndex = open.index;
  let depth = 0;
  for (let m = tag.exec(markup); m; m = tag.exec(markup)) {
    if (m[0] === '</g>') {
      depth -= 1;
      if (depth === 0) {
        return { start: open.index, openEnd: open.index + open[0].length, close: m.index };
      }
    } else if (!m[1]) {
      depth += 1;
    }
  }
  return null;
}

function wrapBody(markup: string): string {
  const root = findGroup(markup, 'Character_Root');
  if (!root) return markup;
  const shadow = findGroup(markup, 'Ground_Shadow');
  const bodyStart =
    shadow && shadow.start > root.start && shadow.close < root.close
      ? shadow.close + '</g>'.length
      : root.openEnd;
  return (
    markup.slice(0, bodyStart) +
    '<g data-rig="Body">' +
    markup.slice(bodyStart, root.close) +
    '</g>' +
    markup.slice(root.close)
  );
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Exact bounds of the cubic Bezier p0..p3 on one axis (endpoints + derivative roots). */
function cubicRange(p0: number, p1: number, p2: number, p3: number): [number, number] {
  const a = -p0 + 3 * p1 - 3 * p2 + p3;
  const b = 2 * (p0 - 2 * p1 + p2);
  const c = p1 - p0;
  const ts: number[] = [];
  if (Math.abs(a) < 1e-9) {
    if (Math.abs(b) > 1e-9) ts.push(-c / b);
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) ts.push((-b + Math.sqrt(disc)) / (2 * a), (-b - Math.sqrt(disc)) / (2 * a));
  }
  let lo = Math.min(p0, p3);
  let hi = Math.max(p0, p3);
  for (const t of ts) {
    if (t <= 0 || t >= 1) continue;
    const u = 1 - t;
    const v = u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  return [lo, hi];
}

type Affine = [number, number, number, number, number, number];

function parseMatrix(attrs: string): Affine | null {
  const m = /\stransform="([^"]*)"/.exec(attrs)?.[1];
  if (!m) return [1, 0, 0, 1, 0, 0];
  const n = /^matrix\(([^)]*)\)$/.exec(m.trim())?.[1].split(/[\s,]+/).map(Number);
  return n && n.length === 6 && n.every(Number.isFinite) ? (n as Affine) : null;
}

/**
 * Bounds of `<path transform="matrix(a b c d e f)" d="…">` shapes using absolute M/L/C/Q/Z only (the
 * FigCraft export format; Q is raised to a cubic). Control points are mapped first, so rotated paths stay exact. Anything
 * else returns null so the caller can skip the feature.
 */
function shapesBox(shapes: string): Box | null {
  const box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const paths = [...shapes.matchAll(/<path\b([^>]*)>/g)];
  if (paths.length === 0) return null;
  for (const [, attrs] of paths) {
    const d = /\sd="([^"]*)"/.exec(attrs)?.[1];
    if (!d || /[^MLCQZ0-9eE.,\s-]/.test(d)) return null;
    const mt = parseMatrix(attrs);
    if (!mt) return null;
    const [a, b, c, dd, e, f] = mt;
    const X = (x: number, y: number) => a * x + c * y + e;
    const Y = (x: number, y: number) => b * x + dd * y + f;
    const tokens = d.match(/[MLCQZ]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) ?? [];
    let cmd = '';
    let x = 0;
    let y = 0;
    const add = (px: number, py: number) => {
      box.x0 = Math.min(box.x0, px);
      box.x1 = Math.max(box.x1, px);
      box.y0 = Math.min(box.y0, py);
      box.y1 = Math.max(box.y1, py);
    };
    for (let i = 0; i < tokens.length; ) {
      if (/^[MLCQZ]$/i.test(tokens[i])) {
        cmd = tokens[i].toUpperCase();
        i += 1;
        if (cmd === 'Z') continue;
      }
      const num = (k: number) => Number(tokens[i + k]);
      if (cmd === 'M' || cmd === 'L') {
        x = num(0);
        y = num(1);
        add(X(x, y), Y(x, y));
        i += 2;
      } else if (cmd === 'C' || cmd === 'Q') {
        const q = cmd === 'Q';
        const [ex, ey] = q ? [num(2), num(3)] : [num(4), num(5)];
        const pts = q
          ? [
              [x, y],
              [x + (2 / 3) * (num(0) - x), y + (2 / 3) * (num(1) - y)],
              [ex + (2 / 3) * (num(0) - ex), ey + (2 / 3) * (num(1) - ey)],
              [ex, ey],
            ]
          : [
              [x, y],
              [num(0), num(1)],
              [num(2), num(3)],
              [ex, ey],
            ];
        const px = pts.map(([u, v]) => X(u, v));
        const py = pts.map(([u, v]) => Y(u, v));
        const [xa, xb] = cubicRange(px[0], px[1], px[2], px[3]);
        const [ya, yb] = cubicRange(py[0], py[1], py[2], py[3]);
        add(xa, ya);
        add(xb, yb);
        x = ex;
        y = ey;
        i += q ? 4 : 6;
      } else {
        return null;
      }
      if ([x, y].some(Number.isNaN)) return null;
    }
  }
  return Number.isFinite(box.x0) ? box : null;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Sclera shapes scaled about the bbox centre so each side grows by `grow` units. */
function growShapes(shapes: string, box: Box, grow: number): string {
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  const sx = (w + 2 * grow) / w;
  const sy = (h + 2 * grow) / h;
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  return shapes.replace(/<path\b([^>]*)>/g, (_m, attrs: string) => {
    const n = /\stransform="matrix\(([^)]*)\)"/.exec(attrs)?.[1].split(/[\s,]+/).map(Number);
    const tx = n?.[4] ?? 0;
    const ty = n?.[5] ?? 0;
    const matrix = `matrix(${sx.toFixed(4)} 0 0 ${sy.toFixed(4)} ${round(sx * tx + (1 - sx) * cx)} ${round(sy * ty + (1 - sy) * cy)})`;
    const rest = attrs.replace(/\stransform="[^"]*"/, '');
    return `<path transform="${matrix}"${rest}>`;
  });
}

/** Skin-coloured lid, parked above the eye opening (blink slides it down over the sclera). */
function addLid(markup: string, side: 'L' | 'R', clipId: string, box: Box, skin: string): string {
  const eye = findGroup(markup, `Eye_${side}`);
  if (!eye) return markup;
  const travel = round(box.y1 - box.y0 + 2);
  const lid =
    `<g clip-path="url(#${clipId})"><g data-rig="Lid_${side}">` +
    `<rect x="${round(box.x0 - 1)}" y="${round(box.y0 - 1 - travel)}" width="${round(box.x1 - box.x0 + 2)}" height="${travel}" fill="${skin}"/>` +
    '</g></g>';
  const lash = findGroup(markup, `Eyelid_${side}`);
  const at = lash && lash.start > eye.start && lash.close < eye.close ? lash.start : eye.close;
  const openTag = markup
    .slice(eye.start, eye.openEnd)
    .replace(/>$/, ` data-lid="${travel}">`);
  return (
    markup.slice(0, eye.start) +
    openTag +
    markup.slice(eye.openEnd, at) +
    lid +
    markup.slice(at)
  );
}

function faceFill(markup: string): string | null {
  const face = findGroup(markup, 'Face_Base');
  if (!face) return null;
  return /\sfill="(#[0-9A-Fa-f]{3,8})"/.exec(markup.slice(face.openEnd, face.close))?.[1] ?? null;
}

function clipPupil(markup: string, side: 'L' | 'R', defs: string[], skin: string | null): string {
  const sclera = findGroup(markup, `Sclera_${side}`);
  if (!sclera) return markup;
  const shapes = markup
    .slice(sclera.openEnd, sclera.close)
    .replace(/<\/?g\b[^>]*>/g, '')
    .replace(/\s(?:data-rig|id)="[^"]*"/g, '');
  const pupil = findGroup(markup, `Pupil_${side}`);
  if (!pupil || !shapes.includes('<')) return markup;
  const clipId = `${T}clip-Sclera_${side}`;
  defs.push(`<clipPath id="${clipId}">${shapes}</clipPath>`);
  const openTag = markup.slice(pupil.start, pupil.openEnd).replace(/>$/, ` clip-path="url(#${clipId})">`);
  const out =
    markup.slice(0, pupil.start) +
    openTag +
    `<g data-rig="Pupil_${side}_Look">` +
    markup.slice(pupil.openEnd, pupil.close) +
    '</g>' +
    markup.slice(pupil.close);
  const box = shapesBox(shapes);
  if (!skin || !box) return out;
  const lidClipId = `${T}clip-Lid_${side}`;
  defs.push(`<clipPath id="${lidClipId}">${growShapes(shapes, box, 1)}</clipPath>`);
  return addLid(out, side, lidClipId, box, skin);
}

/** Measured bounds the engine reads for face pivots, pupil range and breathing lift. */
const BOX_LAYERS = [
  'Face_Base',
  'Torso',
  'Sclera_L',
  'Sclera_R',
  'Pupil_L',
  'Pupil_R',
  'Eyebrow_L',
  'Eyebrow_R',
  'Blush_L',
  'Blush_R',
  'Nose',
  'Mole_L',
  'Chin_Goatee',
  'Glasses',
] as const;

function groupBox(markup: string, name: string): Box | null {
  const g = findGroup(markup, name);
  return g ? shapesBox(markup.slice(g.openEnd, g.close)) : null;
}

function annotateBoxes(markup: string): string {
  let out = markup;
  for (const name of BOX_LAYERS) {
    const g = findGroup(out, name);
    const box = g && shapesBox(out.slice(g.openEnd, g.close));
    if (!g || !box) continue;
    const tag = out
      .slice(g.start, g.openEnd)
      .replace(/>$/, ` data-box="${round(box.x0)} ${round(box.y0)} ${round(box.x1)} ${round(box.y1)}">`);
    out = out.slice(0, g.start) + tag + out.slice(g.openEnd);
  }
  return out;
}

/** Shoe_X is the last child of Leg_X in the export: re-parent it right after the leg (same paint order). */
function liftShoe(markup: string, side: 'L' | 'R'): string {
  const leg = findGroup(markup, `Leg_${side}`);
  const shoe = findGroup(markup, `Shoe_${side}`);
  if (!leg || !shoe || shoe.start < leg.openEnd || shoe.close > leg.close) return markup;
  const shoeEnd = shoe.close + '</g>'.length;
  if (markup.slice(shoeEnd, leg.close).trim() !== '') return markup;
  const legEnd = leg.close + '</g>'.length;
  return (
    markup.slice(0, shoe.start) +
    markup.slice(shoeEnd, legEnd) +
    markup.slice(shoe.start, shoeEnd) +
    markup.slice(legEnd)
  );
}

/**
 * Skin marks (Mole_L/R) move from Details to just above the eye Solo groups: a blinking lash sweeps
 * down past the outer eye corner where the mole sits, and must pass under it, never over it.
 * Only when Details is a plain group (no transform, clip or opacity to lose).
 */
function liftMarks(markup: string): string {
  let out = markup;
  for (const name of ['Mole_L', 'Mole_R']) {
    const details = findGroup(out, 'Details');
    const mark = findGroup(out, name);
    const eyes = ['Eye_L_Solo', 'Eye_R_Solo'].map((n) => findGroup(out, n)).filter((g) => g !== null);
    if (!details || !mark || eyes.length === 0) continue;
    if (out.slice(details.start, details.openEnd) !== '<g data-rig="Details">') continue;
    if (mark.start < details.openEnd || mark.close > details.close) continue;
    const last = eyes.reduce((a, b) => (a.close > b.close ? a : b));
    if (last.start > details.close) {
      const markEnd = mark.close + '</g>'.length;
      const eyeEnd = last.close + '</g>'.length;
      out = out.slice(0, mark.start) + out.slice(markEnd, eyeEnd) + out.slice(mark.start, markEnd) + out.slice(eyeEnd);
    }
  }
  return out;
}

/** Lip line of the single stroked Mouth path (chord between its first and last point). */
function mouthLip(markup: string): MouthLip | null {
  const g = findGroup(markup, 'Mouth');
  if (!g) return null;
  const paths = [...markup.slice(g.openEnd, g.close).matchAll(/<path\b([^>]*)>/g)];
  if (paths.length !== 1) return null;
  const attrs = paths[0][1];
  const d = /\sd="([^"]*)"/.exec(attrs)?.[1];
  const stroke = /\sstroke="(#[0-9A-Fa-f]{3,8})"/.exec(attrs)?.[1];
  const width = Number(/\sstroke-width="([\d.]+)"/.exec(attrs)?.[1]);
  const mt = parseMatrix(attrs);
  if (!d || !stroke || !(width > 0) || !mt || /[^MLCZ0-9eE.,\s-]/.test(d)) return null;
  const n = (d.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) ?? []).map(Number);
  if (n.length < 4) return null;
  const [a, b, c, dd, e, f] = mt;
  const map = (x: number, y: number) => [a * x + c * y + e, b * x + dd * y + f];
  let [x0, y0] = map(n[0], n[1]);
  let [x1, y1] = map(n[n.length - 2], n[n.length - 1]);
  if (x1 < x0) [x0, y0, x1, y1] = [x1, y1, x0, y0];
  const chord = Math.hypot(x1 - x0, y1 - y0);
  if (!(chord > 1)) return null;
  return {
    ax: (x0 + x1) / 2,
    ay: (y0 + y1) / 2,
    tilt: (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI,
    chord,
    stroke,
    width,
  };
}

/** Mouth → `<g data-rig="Mouth_Solo">` holding the original (Idle_Smile) plus hidden variants. */
function injectMouthSolo(markup: string, defs: string[], character?: string): string {
  const lip = mouthLip(markup);
  const g = findGroup(markup, 'Mouth');
  if (!lip || !g) return markup;
  const variants = mouthVariants(lip, T, character);
  defs.push(...variants.defs);
  const end = g.close + '</g>'.length;
  return (
    markup.slice(0, g.start) +
    // The jaw stretches around the lip line, the Solo keeps its place on the face.
    `<g data-rig="Mouth_Jaw"><g data-rig="Mouth_Solo" data-pivot="${round(lip.ax)} ${round(lip.ay)}">` +
    markup.slice(g.start, end) +
    variants.groups +
    '</g></g>' +
    markup.slice(end)
  );
}

/** Eye_X → `<g data-rig="Eye_X_Solo">` holding the open eye plus a hidden happy arc. */
function injectEyeSolo(markup: string, side: 'L' | 'R'): string {
  const eye = findGroup(markup, `Eye_${side}`);
  const sclera = groupBox(markup, `Sclera_${side}`);
  if (!eye || !sclera) return markup;
  const lash = findGroup(markup, `Eyelid_${side}`);
  const ink =
    (lash && /\sfill="(#[0-9A-Fa-f]{3,8})"/.exec(markup.slice(lash.openEnd, lash.close))?.[1]) || '#3B241C';
  let limit = Infinity;
  for (const mark of ['Mole_L', 'Mole_R']) {
    const box = groupBox(markup, mark);
    if (box) limit = Math.min(limit, arcLimitFromMark(sclera, box));
  }
  const arc = happyArc(side, sclera, ink, limit);
  const end = eye.close + '</g>'.length;
  const cx = round((sclera.x0 + sclera.x1) / 2);
  const cy = round((sclera.y0 + sclera.y1) / 2);
  return (
    markup.slice(0, eye.start) +
    `<g data-rig="Eye_${side}_Solo" data-pivot="${cx} ${cy}">` +
    markup.slice(eye.start, end) +
    arc.group +
    '</g>' +
    markup.slice(end)
  );
}

/** Points of a FigCraft limb capsule (`M C C L …`), in the coordinates of the figure. */
function limbPoints(markup: string, name: string): { at: (i: number) => [number, number]; count: number; fill: string } | null {
  const g = findGroup(markup, name);
  const paths = g ? [...markup.slice(g.openEnd, g.close).matchAll(/<path\b([^>]*)>/g)] : [];
  if (paths.length !== 1) return null;
  const attrs = paths[0][1];
  const d = /\sd="([^"]*)"/.exec(attrs)?.[1] ?? '';
  const fill = /\sfill="(#[0-9A-Fa-f]{3,8})"/.exec(attrs)?.[1];
  const mt = parseMatrix(attrs);
  const shape = d.replace(/[^A-Za-z]/g, '');
  if (!mt || !fill || (shape !== 'MCCLCCLZ' && shape !== 'MCCLCLCLZ')) return null;
  const nums = (d.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) ?? []).map(Number);
  const [a, b, c, dd, e, f] = mt;
  return {
    at: (i) => [a * nums[2 * i] + c * nums[2 * i + 1] + e, b * nums[2 * i] + dd * nums[2 * i + 1] + f],
    count: nums.length / 2,
    fill,
  };
}

/**
 * Upper_Arm + Forearm → one flexible `Sleeve_*` (engine/arm.ts), measured from the two capsules.
 * `Arm_Shade_*` is a soft edge on the jacket for when the forearm crosses it, clipped to the torso.
 */
function bendArms(markup: string, defs: string[]): string {
  let out = markup;
  const jacket = ['Jacket_Back', 'Inner_Shirt', 'Jacket_Front_L', 'Jacket_Front_R']
    .map((name) => findGroup(out, name))
    .flatMap((g) => (g ? [...out.slice(g.openEnd, g.close).matchAll(/<path\b[^>]*fill="#[^>]*>/g)].map((m) => m[0]) : []))
    .join('');
  const clipId = `${T}clip-Jacket`;
  for (const side of ['L', 'R'] as const) {
    const upper = limbPoints(out, `Upper_Arm_${side}`);
    const fore = limbPoints(out, `Forearm_${side}`);
    const arm = findGroup(out, `Arm_${side}`);
    if (!upper || !fore || !arm || upper.count !== 15 || fore.count !== 16) continue;
    const mid = (p: [number, number], q: [number, number]): [number, number] => [round((p[0] + q[0]) / 2), round((p[1] + q[1]) / 2)];
    const half = (p: [number, number], q: [number, number]) => round(Math.hypot(p[0] - q[0], p[1] - q[1]) / 2);
    const radii = [half(upper.at(0), upper.at(6)), half(fore.at(0), fore.at(6)), half(fore.at(7), fore.at(14))] as const;
    const cuff = mid(fore.at(10), fore.at(11));
    const d = sleevePath(sleeveRings(mid(upper.at(0), upper.at(6)), mid(fore.at(0), fore.at(6)), cuff, radii));
    const from = findGroup(out, `Upper_Arm_${side}`)!;
    const to = findGroup(out, `Forearm_${side}`)!;
    if (out.slice(from.close + 4, to.start).trim() !== '') continue;
    const sleeve = `<path data-rig="Sleeve_${side}" data-arm="${radii.join(' ')} ${cuff.join(' ')}" d="${d}" fill="${upper.fill}"/>`;
    const shade = jacket
      ? `<g data-rig="Arm_Shade_${side}" clip-path="url(#${clipId})" display="none"><path data-rig="Arm_Shade_Line_${side}" d="${d}" fill="none" stroke="#1B1300" stroke-width="6"/></g>`
      : '';
    out = out.slice(0, arm.start) + shade + out.slice(arm.start, from.start) + sleeve + out.slice(to.close + 4);
  }
  if (jacket && out.includes('data-rig="Arm_Shade_')) defs.push(`<clipPath id="${clipId}">${jacket}</clipPath>`);
  return out;
}

/** Leg_Pant_* → a path the driver can bend at the knee (engine/leg.ts), with a fold that shows when it does. */
function bendLegs(markup: string): string {
  let out = markup;
  for (const side of ['L', 'R'] as const) {
    const g = findGroup(out, `Leg_Pant_${side}`);
    const paths = g ? [...out.slice(g.openEnd, g.close).matchAll(/<path\b([^>]*)>/g)] : [];
    if (!g || paths.length !== 1) continue;
    const attrs = paths[0][1];
    const d = /\sd="([^"]*)"/.exec(attrs)?.[1] ?? '';
    const fill = /\sfill="(#[0-9A-Fa-f]{3,8})"/.exec(attrs)?.[1];
    const mt = parseMatrix(attrs);
    if (!mt || !fill || d.replace(/[^A-Za-z]/g, '') !== 'MCLCLCLZ') continue;
    const nums = (d.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) ?? []).map(Number);
    if (nums.length !== PANT_POINTS * 2) continue;
    const [a, b, c, dd, e, f] = mt;
    const points = Array.from({ length: PANT_POINTS }, (_, i): [number, number] => {
      const [x, y] = [nums[2 * i], nums[2 * i + 1]];
      return [round(a * x + c * y + e), round(b * x + dd * y + f)];
    });
    out =
      out.slice(0, g.openEnd) +
      `<path data-rig="Pant_${side}" data-pant="${points.flat().join(' ')}" d="${pantPath(points, 0)}" fill="${fill}"/>` +
      `<path data-rig="Knee_Fold_${side}" display="none" d="${creasePath(points, 0)}" fill="none" stroke="#0F1D27" stroke-width="3" stroke-linecap="round"/>` +
      out.slice(g.close);
  }
  return out;
}

/** Small music note beside the head; a quirk floats it up (v1.3 §4). */
const NOTE =
  '<g data-rig="FX_Note" display="none">' +
  '<path d="M356 92L388 84L388 96L362 102.5L362 132L356 132Z" fill="#F59E0B"/><path d="M382 90L388 88L388 124L382 124Z" fill="#F59E0B"/>' +
  '<ellipse cx="353" cy="132" rx="9" ry="7" fill="#F59E0B"/><ellipse cx="379" cy="124" rx="9" ry="7" fill="#F59E0B"/></g>';

/** Open book seen from behind, held at the chest (v1.5 §2). */
const BOOK =
  '<g data-rig="Prop_Book" display="none">' +
  '<path d="M256 250L204 237Q200 236 200 240L200 293Q200 296 204 297L256 309L308 297Q312 296 312 293L312 240Q312 236 308 237Z" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2"/>' +
  '<path d="M256 257L207 245Q203 244 203 248L203 299Q203 302 207 303L253 314Q256 315 259 314L305 303Q309 302 309 299L309 248Q309 244 305 245Z" fill="#7C5CE0"/>' +
  '<path d="M256 257L309 246L309 299Q309 302 305 303L259 314Q256 315 256 314Z" fill="#6D4BD1"/>' +
  '<path d="M253 257L259 257L259 314L253 314Z" fill="#5B3CBB"/>' +
  '<path d="M271 268L296 262.5L296 272L271 277.5Z" fill="#FDCB00"/></g>';

/** Air bubbles beside the snout of the dugong. */
const BUBBLES = [[418, 176, 9], [434, 190, 6], [410, 196, 5]]
  .map(
    ([x, y, r], i) =>
      `<g data-rig="FX_Bubble_${i + 1}" display="none"><circle cx="${x}" cy="${y}" r="${r}" fill="#BAE6FD" fill-opacity="0.55" stroke="#38BDF8" stroke-width="2.5"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${round(r * 0.24)}" fill="#FFFFFF"/></g>`
  )
  .join('');

/** Heart that grows between the hands in the victory dance (v1.8). `x`, `y`: its middle. */
const heart = (x: number, y: number, k: number) => {
  const p = (dx: number, dy: number) => `${round(x + dx * k)} ${round(y + dy * k)}`;
  return (
    `<g data-rig="FX_Heart" data-pivot="${x} ${y}" display="none">` +
    `<path d="M${p(0, 26)}C${p(-10, 17)} ${p(-31, 3)} ${p(-31, -12)}C${p(-31, -24)} ${p(-22, -30)} ${p(-14, -30)}C${p(-7, -30)} ${p(-2, -26)} ${p(0, -20)}C${p(2, -26)} ${p(7, -30)} ${p(14, -30)}C${p(22, -30)} ${p(31, -24)} ${p(31, -12)}C${p(31, 3)} ${p(10, 17)} ${p(0, 26)}Z" fill="#F43F5E"/>` +
    `<path d="M${p(-23, -12)}C${p(-23, -19)} ${p(-18, -23)} ${p(-13, -23)}" fill="none" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="${round(4.5 * k)}" stroke-linecap="round"/></g>`
  );
};

/** Hidden decorations that activities, quirks and taps switch on. */
function injectFx(markup: string): string {
  const swimmer = findGroup(markup, 'Body_Group');
  if (swimmer) {
    markup = markup.slice(0, swimmer.close) + heart(300, 282, 1.2) + markup.slice(swimmer.close);
    const at = findGroup(markup, 'Body_Group')!.close + '</g>'.length;
    return markup.slice(0, at) + BUBBLES + markup.slice(at);
  }
  const head = findGroup(markup, 'Head_Group');
  const body = findGroup(markup, 'Body');
  if (!head || !body) return markup;
  const glasses = groupBox(markup, 'Glasses');
  let glint = '';
  if (glasses) {
    const x = round(glasses.x1 - 13);
    const y = round(glasses.y0 + 7);
    const p = (dx: number, dy: number) => `${round(x + dx)} ${round(y + dy)}`;
    const star = `M${p(0, -15)}Q${p(2, -2)} ${p(15, 0)}Q${p(2, 2)} ${p(0, 15)}Q${p(-2, 2)} ${p(-15, 0)}Q${p(-2, -2)} ${p(0, -15)}Z`;
    glint = `<g data-rig="FX_Glint" data-pivot="${x} ${y}" display="none"><path d="${star}" fill="#FFFFFF"/></g>`;
  }
  const at = body.close + '</g>'.length;
  return markup.slice(0, head.close) + glint + markup.slice(head.close, body.close) + BOOK + heart(256, 230, 1.25) + markup.slice(body.close, at) + NOTE + markup.slice(at);
}

function withHeadroom(viewBox: string): string {
  const n = viewBox.trim().split(/[\s,]+/).map(Number);
  if (n.length !== 4 || !n.every(Number.isFinite) || n[2] <= 0 || n[3] <= 0) return viewBox;
  const [x, y, w, h] = n;
  const pad = (RIG_HEADROOM * h) / 512;
  return `${round(x - pad / 2)} ${round(y - pad)} ${round(w + pad)} ${round(h + pad)}`;
}

/** `character` picks how the mouth opens; without it the shapes are neutral. */
export function normalizeRigSvg(source: string, character?: string): NormalizedRigSvg | null {
  const root = /<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/i.exec(source.trim());
  if (!root) return null;
  const attrs = root[1];
  const viewBox =
    /\sviewBox="([^"]+)"/.exec(attrs)?.[1] ??
    (() => {
      const w = /\swidth="(\d+(?:\.\d+)?)"/.exec(attrs)?.[1];
      const h = /\sheight="(\d+(?:\.\d+)?)"/.exec(attrs)?.[1];
      return w && h ? `0 0 ${w} ${h}` : '0 0 512 512';
    })();

  let inner = sanitize(root[2]);
  const referenced = collectReferencedIds(inner);

  inner = inner
    .replace(/\sid=(["'])(.*?)\1/g, (_m, _q, id: string) =>
      referenced.has(id) ? ` id="${T}${id}" data-rig="${id}"` : ` data-rig="${id}"`
    )
    .replace(/url\(\s*(['"]?)#([^'")\s]+)\1\s*\)/g, (m, _q, id: string) =>
      referenced.has(id) ? `url(#${T}${id})` : m
    )
    .replace(/((?:xlink:)?href\s*=\s*)(["'])#([^"']+)\2/g, (m, attr: string, q: string, id: string) =>
      referenced.has(id) ? `${attr}${q}#${T}${id}${q}` : m
    );

  inner = annotateBoxes(wrapBody(inner));
  inner = liftShoe(liftShoe(inner, 'L'), 'R');
  const defs: string[] = [];
  const skin = faceFill(inner);
  inner = clipPupil(inner, 'L', defs, skin);
  inner = clipPupil(inner, 'R', defs, skin);
  inner = injectEyeSolo(injectEyeSolo(inner, 'L'), 'R');
  inner = liftMarks(inner);
  inner = bendLegs(inner);
  inner = bendArms(injectFx(injectMouthSolo(inner, defs, character)), defs);
  if (defs.length > 0) inner = `<defs>${defs.join('')}</defs>${inner}`;

  return { viewBox: withHeadroom(viewBox), sourceViewBox: viewBox, inner };
}

/** Swaps the scope token for a per-instance prefix (from toScopePrefix(useId())). */
export function scopeRigMarkup(inner: string, prefix: string): string {
  return inner.split(T).join(prefix);
}

/** React useId() output (`:r1:`, `«r1»`, `_r_1_`) → id/url()-safe prefix. */
export function toScopePrefix(reactId: string): string {
  return `m${reactId.replace(/[^A-Za-z0-9_-]/g, '')}-`;
}
