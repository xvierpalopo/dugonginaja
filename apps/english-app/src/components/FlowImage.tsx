/** Illustrations drawn in Google Flow, cut out and stored in public/assets/flow. */
const RATIO = {
  'dugong-karaoke': 368 / 440,
  petir: 111 / 160,
  target: 154 / 160,
  api: 124 / 160,
  hati: 181 / 160,
  'hati-patah': 184 / 160,
  piala: 155 / 160,
  liga: 256 / 288,
  peti: 266 / 224,
  'peti-buka': 201 / 224,
} as const;

export type FlowName =
  | Exclude<keyof typeof RATIO, 'liga' | 'peti' | 'peti-buka'>
  | `liga-${string}`
  | `peti-${string}`;

export const flowSrc = (name: FlowName) => `/assets/flow/${name}.webp`;

export function FlowImage({ name, height, className = '', alt = '' }: { name: FlowName; height: number; className?: string; alt?: string }) {
  const kind = name.startsWith('liga-') ? 'liga' : name.endsWith('-buka') ? 'peti-buka' : name.startsWith('peti-') ? 'peti' : (name as keyof typeof RATIO);
  return (
    <img
      src={flowSrc(name)}
      alt={alt}
      width={Math.round(height * RATIO[kind])}
      height={height}
      draggable={false}
      decoding="async"
      className={`shrink-0 select-none ${className}`}
    />
  );
}
