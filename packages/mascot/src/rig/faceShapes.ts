/**
 * Mouth and eye Solo shapes (MOTION_SPEC_V1_2 §4.1, §4.2, §9.3), harvested from MASKOT/rive/nath/scene.rml.
 * Templates are authored relative to nath's mouth anchor (256,159) / sclera centre and placed per character
 * by a static `transform` on each variant group. Pure strings: no DOM, no imports.
 */

export type MouthShape =
  | 'Idle_Smile'
  | 'Happy_Open'
  | 'Speak_A'
  | 'Speak_E'
  | 'Speak_O'
  | 'Speak_MBP'
  | 'Speak_FV'
  | 'Encourage_Warm'
  | 'Retry_Hmm'
  | 'Wow_O'
  | 'Focus_Press'
  | 'Smirk'
  | 'Oops';

export type EyeShape = 'Open' | 'Happy_Arc';

/** Every injected variant; Idle_Smile is the character's own Mouth path. */
export const MOUTH_VARIANTS: readonly Exclude<MouthShape, 'Idle_Smile'>[] = [
  'Happy_Open',
  'Speak_A',
  'Speak_E',
  'Speak_O',
  'Speak_MBP',
  'Speak_FV',
  'Encourage_Warm',
  'Retry_Hmm',
  'Wow_O',
  'Focus_Press',
  'Smirk',
  'Oops',
];

/** Width and opening of each shape, 1 = the big laugh. A swap starts from the size of the old shape. */
export const MOUTH_SIZE: Readonly<Record<MouthShape, readonly [wide: number, open: number]>> = {
  Idle_Smile: [0.8, 0.3],
  Encourage_Warm: [0.9, 0.35],
  Smirk: [0.75, 0.3],
  Focus_Press: [0.55, 0.2],
  Retry_Hmm: [0.75, 0.35],
  Oops: [0.4, 0.6],
  Wow_O: [0.65, 1],
  Happy_Open: [1, 1],
  Speak_MBP: [0.6, 0.2],
  Speak_FV: [0.6, 0.4],
  Speak_E: [0.7, 0.5],
  Speak_O: [0.4, 0.75],
  Speak_A: [0.6, 0.85],
};

/** How one character opens its mouth (v1.6 §2). */
interface MouthStyle {
  /** Factors for width and depth of open mouths. */
  w: number;
  d: number;
  /** One corner of the laugh sits higher, in units. */
  lift: number;
}
const STYLES: Readonly<Record<string, MouthStyle>> = {
  nath: { w: 1.08, d: 1.04, lift: 0 },
  jejes: { w: 1, d: 1.04, lift: 0 },
  vanvan: { w: 1.02, d: 0.86, lift: 2.4 },
  // The goatee leaves 13 units below the lip line; the jaw drop adds the rest.
  zazam: { w: 1.02, d: 0.92, lift: 0 },
};
const PLAIN: MouthStyle = { w: 1, d: 0.92, lift: 0 };

const CAVITY = '#5C2320';
const TONGUE = '#E97C7C';
const TEETH = '#FFFFFF';

/** Lip line read from the character's Mouth path. */
export interface MouthLip {
  /** Chord midpoint of the original smile (user units). */
  ax: number;
  ay: number;
  /** Chord tilt in degrees (jejes smirk: -14.6). */
  tilt: number;
  /** Chord length (nath: 26). */
  chord: number;
  stroke: string;
  width: number;
}

interface Placement {
  rot: number;
  k: number;
}

const NATH_CHORD = 26;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** §9.3: stroke shapes keep the full tilt and chord ratio; open cavities tilt 40% and stay 0.9–1.1×. */
export function mouthPlacement(lip: MouthLip, kind: 'stroke' | 'open'): Placement {
  const ratio = lip.chord / NATH_CHORD;
  return kind === 'stroke'
    ? { rot: lip.tilt, k: ratio }
    : { rot: lip.tilt * 0.4, k: Math.min(1.1, Math.max(0.9, ratio)) };
}

function placement(lip: MouthLip, p: Placement): string {
  const rad = (p.rot * Math.PI) / 180;
  const c = p.k * Math.cos(rad);
  const s = p.k * Math.sin(rad);
  return `matrix(${r3(c)} ${r3(s)} ${r3(-s)} ${r3(c)} ${r3(lip.ax)} ${r3(lip.ay)})`;
}

const KIND: Record<Exclude<MouthShape, 'Idle_Smile'>, 'stroke' | 'open'> = {
  Happy_Open: 'open',
  Speak_A: 'open',
  Speak_E: 'open',
  Speak_O: 'open',
  Speak_FV: 'open',
  Speak_MBP: 'stroke',
  Encourage_Warm: 'stroke',
  Retry_Hmm: 'stroke',
  Focus_Press: 'stroke',
  Smirk: 'stroke',
  Wow_O: 'open',
  Oops: 'open',
};

function strokePath(d: string, lip: MouthLip, k: number, factor: number): string {
  return `<path d="${d}" fill="none" stroke="${lip.stroke}" stroke-width="${r3((lip.width * factor) / k)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** Inner markup of one variant in template space; `clip` is a scoped clipPath id for teeth/tongue. */
function variantBody(shape: Exclude<MouthShape, 'Idle_Smile'>, lip: MouthLip, k: number, clip: string, style: MouthStyle): {
  body: string;
  def?: string;
} {
  const { w: W, d: D, lift } = style;
  const n = (v: number) => String(r3(v));
  // The cavity is drawn with a round stroke of its own colour, so its corners are soft.
  const cavity = (d: string) =>
    `<path d="${d}" fill="${CAVITY}" stroke="${CAVITY}" stroke-width="2" stroke-linejoin="round"/>`;
  const clipped = (outline: string, inner: string) => ({
    def: `<clipPath id="${clip}">${outline.replace(/ (?:fill|stroke[a-z-]*)="[^"]*"/g, '')}</clipPath>`,
    body: `${outline}<g clip-path="url(#${clip})">${inner}</g>`,
  });
  const teeth = (x: number, y: number, w: number, h: number) =>
    `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${TEETH}"/>`;
  const tongue = (cx: number, cy: number, rx: number, ry: number) =>
    `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${TONGUE}"/>`;
  switch (shape) {
    case 'Happy_Open': {
      const w = 16 * W;
      const d = 11 * D;
      const top = -3 - lift;
      return clipped(
        cavity(
          `M${n(-w)} -3C${n(-w * 0.45)} -0.6 ${n(w * 0.45)} ${n(-0.6 - lift * 0.4)} ${n(w)} ${n(top)}` +
            `C${n(w)} ${n(d * 0.6)} ${n(w * 0.56)} ${n(d)} 0 ${n(d)}C${n(-w * 0.56)} ${n(d)} ${n(-w)} ${n(d * 0.6)} ${n(-w)} -3Z`
        ),
        `<path d="M${n(-w)} -5C${n(-w * 0.45)} -2 ${n(w * 0.45)} ${n(-2 - lift * 0.4)} ${n(w)} ${n(top - 2)}L${n(w)} ${n(top + 4.6)}C${n(w * 0.5)} ${n(3.6 - lift * 0.4)} ${n(-w * 0.5)} 3.6 ${n(-w)} 1.6Z" fill="${TEETH}"/>` +
          tongue(lift ? -2 : 0, d + 0.6, w * 0.52, d * 0.44)
      );
    }
    case 'Wow_O':
      return clipped(
        `<ellipse cx="0" cy="${n(3.2 * D)}" rx="${n(8.8 * W)}" ry="${n(8.8 * D)}" fill="${CAVITY}"/>`,
        tongue(0, 11 * D, 6.2 * W, 4.6 * D)
      );
    case 'Speak_A':
      return clipped(
        cavity(`M${n(-8.4 * W)} -1.6C-4 -3 4 -3 ${n(8.4 * W)} -1.6C${n(8.8 * W)} ${n(5.6 * D)} ${n(5 * W)} ${n(9.8 * D)} 0 ${n(9.8 * D)}C${n(-5 * W)} ${n(9.8 * D)} ${n(-8.8 * W)} ${n(5.6 * D)} ${n(-8.4 * W)} -1.6Z`),
        teeth(-9, -4, 18, 3.8) + tongue(0, 10 * D, 5.6 * W, 3.6 * D)
      );
    case 'Speak_O':
      return {
        body: `<ellipse cx="0" cy="${n(3 * D)}" rx="5" ry="${n(6 * D)}" fill="${CAVITY}" stroke="${lip.stroke}" stroke-width="3"/>`,
      };
    case 'Speak_E':
      return clipped(
        `<rect x="${n(-11.5 * W)}" y="-2.2" width="${n(23 * W)}" height="${n(8.4 * D)}" rx="${n(4.1 * D)}" fill="${CAVITY}"/>`,
        teeth(-12 * W, -3, 24 * W, 4) + tongue(0, 6.8 * D, 6.5 * W, 2.2)
      );
    case 'Speak_FV': {
      const c = clipped(
        `<rect x="-9.5" y="-2" width="19" height="6" rx="3" fill="${CAVITY}"/>`,
        teeth(-8.5, -2.4, 17, 4.4)
      );
      return { def: c.def, body: c.body + strokePath('M-8.5 4C-3 6 3 6 8.5 4', lip, k, 1) };
    }
    case 'Speak_MBP':
      return { body: strokePath('M-8.5 1.4C-4 2.6 4 2.6 8.5 1.4', lip, k, 1.6) };
    case 'Encourage_Warm':
      return {
        body:
          strokePath('M-15 -2.5C-7.5 7.6 7.5 7.6 15 -2.5', lip, k, 1.1) +
          strokePath('M-17.6 -2.2C-16.8 -4 -15 -4.8 -13.4 -4.6M17.6 -2.2C16.8 -4 15 -4.8 13.4 -4.6', lip, k, 0.7),
      };
    case 'Retry_Hmm':
      return { body: strokePath('M-13 3.4C-10.5 -2.4 -6.5 -2.4 -4 1.6C-1.8 5.4 2 5.4 4.2 1.4C6.4 -2.6 10.4 -2.8 13 1', lip, k, 1.1) };
    case 'Focus_Press':
      return {
        body: strokePath('M-8 3.4C-3 2.2 3 0.8 8.6 -1.4', lip, k, 0.95) + strokePath('M-2.6 7.4C-0.6 8 1.8 7.6 3.6 6.4', lip, k, 0.6),
      };
    case 'Smirk':
      return {
        body: strokePath('M-11.5 2C-4.5 6.8 5.5 5.4 12 -3.6', lip, k, 1.1) + strokePath('M10.4 -6.2C13 -6 14.8 -4.2 14.9 -1.6', lip, k, 0.75),
      };
    case 'Oops': {
      const d = 8.4 * D;
      return { body: cavity(`M-2.6 ${n(d * 0.45)}C-3.4 -0.6 1.6 -3 5.4 -1C9 1 7 ${n(d)} 2.4 ${n(d)}C-0.6 ${n(d)} -2.2 ${n(d * 0.8)} -2.6 ${n(d * 0.45)}Z`) };
    }
  }
}

/**
 * Hidden variant groups for Mouth_Solo plus the clipPaths they need.
 * `scope` is the id prefix token (normalizeSvg's RIG_SCOPE_TOKEN).
 */
export function mouthVariants(lip: MouthLip, scope: string, character?: string): { groups: string; defs: string[] } {
  const defs: string[] = [];
  let groups = '';
  for (const shape of MOUTH_VARIANTS) {
    const p = mouthPlacement(lip, KIND[shape]);
    const v = variantBody(shape, lip, p.k, `${scope}clip-${shape}`, STYLES[character ?? ''] ?? PLAIN);
    if (v.def) defs.push(v.def);
    groups += `<g data-rig="Mouth_${shape}" display="none" transform="${placement(lip, p)}">${v.body}</g>`;
  }
  return { groups, defs };
}

/** Sclera box → happy arc (§4.2). `maxHalfWidth` comes from nearby marks such as Mole_L. */
export function happyArc(
  side: 'L' | 'R',
  sclera: { x0: number; y0: number; x1: number; y1: number },
  ink: string,
  maxHalfWidth = Infinity
): { group: string; halfWidth: number } {
  const cx = (sclera.x0 + sclera.x1) / 2;
  const cy = (sclera.y0 + sclera.y1) / 2;
  const hw = Math.min(0.733 * ((sclera.x1 - sclera.x0) / 2), maxHalfWidth);
  const k = hw / 11;
  const group =
    `<g data-rig="Eye_${side}_Happy" display="none" transform="matrix(${r3(k)} 0 0 ${r3(k)} ${r3(cx)} ${r3(cy)})">` +
    `<path d="M-11 5.3C-6.46 -3.61 6.48 -3.62 11 5.3" fill="none" stroke="${ink}" stroke-width="4.2" stroke-linecap="round"/>` +
    '</g>';
  return { group, halfWidth: hw };
}

/** Half-width limit so the arc (round cap = 2.1k) stays `gap` units clear of a mark box beside the eye. */
export function arcLimitFromMark(
  sclera: { x0: number; y0: number; x1: number; y1: number },
  mark: { x0: number; y0: number; x1: number; y1: number },
  gap = 0.9
): number {
  const cx = (sclera.x0 + sclera.x1) / 2;
  const overlapsY = mark.y0 < sclera.y1 + 4 && mark.y1 > sclera.y0;
  if (!overlapsY) return Infinity;
  const room = mark.x0 > cx ? mark.x0 - gap - cx : mark.x1 < cx ? cx - mark.x1 - gap : -1;
  // hw + 2.1·hw/11 <= room
  return room > 0 ? room / (1 + 2.1 / 11) : Infinity;
}
