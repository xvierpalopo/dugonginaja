/**
 * Pure string transforms that turn a deployed FigCraft mascot SVG into rig-ready inline markup.
 * No DOM and no imports, so it runs on server, client and under `node --test`.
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
 *   `--mr-lid` on Eye_* holds the travel (sclera height + 2) and the lash line rides the lid edge.
 * - Layers that carry both a pose and a loop are split: `<g data-rig-pose="X"><g data-rig="X">`.
 *   Pose (individual rotate/translate/scale + transition) lives on the outer group, `transform`
 *   keyframes on the inner one. On a single element Chrome drops the pose at paint time.
 */

export const RIG_SCOPE_TOKEN = '__mscope__';

export interface NormalizedRigSvg {
  viewBox: string;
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

/** Must match the pose selectors in MascotRig.module.css. */
export const POSE_LOOP_LAYERS = [
  'Hair_Back',
  'Torso',
  'Arm_L',
  'Arm_R',
  'Forearm_L',
  'Hand_Mitten_L',
  'Forearm_R',
  'Hand_Mitten_R',
  'Head_Group',
  'Mouth',
] as const;

function wrapPose(markup: string, name: string): string {
  const g = findGroup(markup, name);
  if (!g) return markup;
  const end = g.close + '</g>'.length;
  return (
    markup.slice(0, g.start) +
    `<g data-rig-pose="${name}">` +
    markup.slice(g.start, end) +
    '</g>' +
    markup.slice(end)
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

/**
 * Bounds of `<path transform="matrix(1 0 0 1 tx ty)" d="…">` shapes using absolute M/L/C/Z only
 * (the FigCraft export format). Anything else returns null so the caller can skip the feature.
 */
function shapesBox(shapes: string): Box | null {
  const box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const paths = [...shapes.matchAll(/<path\b([^>]*)>/g)];
  if (paths.length === 0) return null;
  for (const [, attrs] of paths) {
    const d = /\sd="([^"]*)"/.exec(attrs)?.[1];
    if (!d || /[^MLCZ0-9eE.,\s-]/.test(d)) return null;
    const m = /\stransform="([^"]*)"/.exec(attrs)?.[1];
    let tx = 0;
    let ty = 0;
    if (m) {
      const n = /^matrix\(([^)]*)\)$/.exec(m.trim())?.[1].split(/[\s,]+/).map(Number);
      if (!n || n.length !== 6 || n[0] !== 1 || n[1] !== 0 || n[2] !== 0 || n[3] !== 1) return null;
      tx = n[4];
      ty = n[5];
    }
    const tokens = d.match(/[MLCZ]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) ?? [];
    let cmd = '';
    let x = 0;
    let y = 0;
    const add = (px: number, py: number) => {
      box.x0 = Math.min(box.x0, px + tx);
      box.x1 = Math.max(box.x1, px + tx);
      box.y0 = Math.min(box.y0, py + ty);
      box.y1 = Math.max(box.y1, py + ty);
    };
    for (let i = 0; i < tokens.length; ) {
      if (/^[MLCZ]$/i.test(tokens[i])) {
        cmd = tokens[i].toUpperCase();
        i += 1;
        if (cmd === 'Z') continue;
      }
      const num = (k: number) => Number(tokens[i + k]);
      if (cmd === 'M' || cmd === 'L') {
        x = num(0);
        y = num(1);
        add(x, y);
        i += 2;
      } else if (cmd === 'C') {
        const [xa, xb] = cubicRange(x, num(0), num(2), num(4));
        const [ya, yb] = cubicRange(y, num(1), num(3), num(5));
        add(xa, ya);
        add(xb, yb);
        x = num(4);
        y = num(5);
        i += 6;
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
    .replace(/>$/, ` style="--mr-lid:${travel}px">`);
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

export function normalizeRigSvg(source: string): NormalizedRigSvg | null {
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

  inner = wrapBody(inner);
  const defs: string[] = [];
  const skin = faceFill(inner);
  inner = clipPupil(inner, 'L', defs, skin);
  inner = clipPupil(inner, 'R', defs, skin);
  for (const name of POSE_LOOP_LAYERS) inner = wrapPose(inner, name);
  if (defs.length > 0) inner = `<defs>${defs.join('')}</defs>${inner}`;

  return { viewBox, inner };
}

/** Swaps the scope token for a per-instance prefix (from toScopePrefix(useId())). */
export function scopeRigMarkup(inner: string, prefix: string): string {
  return inner.split(T).join(prefix);
}

/** React useId() output (`:r1:`, `«r1»`, `_r_1_`) → id/url()-safe prefix. */
export function toScopePrefix(reactId: string): string {
  return `m${reactId.replace(/[^A-Za-z0-9_-]/g, '')}-`;
}
