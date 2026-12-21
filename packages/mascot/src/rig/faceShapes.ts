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
  | 'Retry_Hmm';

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
];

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
};

function strokePath(d: string, lip: MouthLip, k: number, factor: number): string {
  return `<path d="${d}" fill="none" stroke="${lip.stroke}" stroke-width="${r3((lip.width * factor) / k)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** Inner markup of one variant in template space; `clip` is a scoped clipPath id for teeth/tongue. */
function variantBody(shape: Exclude<MouthShape, 'Idle_Smile'>, lip: MouthLip, k: number, clip: string): {
  body: string;
  def?: string;
} {
  const clipped = (cavity: string, inner: string) => ({
    def: `<clipPath id="${clip}">${cavity.replace(/ fill="[^"]*"/, '')}</clipPath>`,
    body: `${cavity}<g clip-path="url(#${clip})">${inner}</g>`,
  });
  switch (shape) {
    case 'Happy_Open':
      return clipped(
        `<path d="M-14 -1C-5.06 0.08 5.07 0.09 14 -1C10.97 15.73 -10.94 15.72 -14 -1Z" fill="${CAVITY}"/>`,
        `<rect x="-13" y="-0.9" width="26" height="4.6" rx="1.5" fill="${TEETH}"/>` +
          `<ellipse cx="0" cy="9.6" rx="7.5" ry="4.5" fill="${TONGUE}"/>`
      );
    case 'Speak_A':
      return clipped(
        `<ellipse cx="0" cy="4" rx="7.5" ry="6.5" fill="${CAVITY}"/>`,
        `<rect x="-7" y="-3.2" width="14" height="3.6" fill="${TEETH}"/>` +
          `<ellipse cx="0" cy="9" rx="5" ry="3" fill="${TONGUE}"/>`
      );
    case 'Speak_O':
      return { body: `<ellipse cx="0" cy="3.5" rx="5" ry="5.5" fill="${CAVITY}"/>` };
    case 'Speak_E':
      return clipped(
        `<rect x="-11" y="-1.75" width="22" height="7.5" rx="3.75" fill="${CAVITY}"/>`,
        `<rect x="-10" y="-2.1" width="20" height="3" fill="${TEETH}"/>`
      );
    case 'Speak_FV': {
      const c = clipped(
        `<rect x="-9" y="-1.6" width="18" height="5" rx="2.5" fill="${CAVITY}"/>`,
        `<rect x="-8" y="-1.9" width="16" height="3.2" rx="1" fill="${TEETH}"/>`
      );
      return { def: c.def, body: c.body + strokePath('M-8.5 3.4C-3 5.4 3 5.4 8.5 3.4', lip, k, 0.9) };
    }
    case 'Speak_MBP':
      return { body: strokePath('M-10 1.2C-4 2 4 2 10 1.2', lip, k, 1.25) };
    case 'Encourage_Warm':
      return { body: strokePath('M-15 -2C-6.64 6.61 6.65 6.62 15 -2', lip, k, 1.1) };
    case 'Retry_Hmm':
      return { body: strokePath('M-9 3C-1.95 0.43 3.53 2.57 11 0', lip, k, 1) };
  }
}

/**
 * Hidden variant groups for Mouth_Solo plus the clipPaths they need.
 * `scope` is the id prefix token (normalizeSvg's RIG_SCOPE_TOKEN).
 */
export function mouthVariants(lip: MouthLip, scope: string): { groups: string; defs: string[] } {
  const defs: string[] = [];
  let groups = '';
  for (const shape of MOUTH_VARIANTS) {
    const p = mouthPlacement(lip, KIND[shape]);
    const v = variantBody(shape, lip, p.k, `${scope}clip-${shape}`);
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
