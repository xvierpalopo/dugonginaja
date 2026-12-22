import type { ReactNode } from 'react';
import type { CourseId, LearningAccent } from '@/lib/types';

const stripes = (...colors: string[]) =>
  colors.map((fill, i) => (
    <rect key={i} y={(16 / colors.length) * i} width="24" height={16 / colors.length + 0.05} fill={fill} />
  ));
const bars = (...colors: string[]) =>
  colors.map((fill, i) => <rect key={i} x={8 * i} width="8.05" height="16" fill={fill} />);

/** Five-pointed star centred on 0,0 with radius 1. */
const STAR = 'M0-1 .225-.309.951-.309.363.118.588.809 0 .382-.588.809-.363.118-.951-.309-.225-.309Z';

const US = (
  <>
    <rect width="24" height="16" fill="#fff" />
    {[0, 1, 2, 3, 4, 5, 6].map((i) => (
      <rect key={i} y={i * 2.46} width="24" height="1.24" fill="#C8202F" />
    ))}
    <rect width="10.6" height="8.6" fill="#25356B" />
    {[0, 1, 2, 3].flatMap((x) =>
      [0, 1, 2].map((y) => (
        <circle key={`${x}${y}`} cx={1.6 + x * 2.45} cy={1.7 + y * 2.6} r="0.62" fill="#fff" />
      ))
    )}
  </>
);

const UK = (
  <>
    <rect width="24" height="16" fill="#1F3A83" />
    <path d="M0 0 24 16M24 0 0 16" stroke="#fff" strokeWidth="3.2" />
    <path d="M0 0 24 16M24 0 0 16" stroke="#CF1B2B" strokeWidth="1.3" />
    <path d="M12 0V16M0 8H24" stroke="#fff" strokeWidth="5" />
    <path d="M12 0V16M0 8H24" stroke="#CF1B2B" strokeWidth="2.8" />
  </>
);

const FLAGS: Record<Exclude<CourseId, 'en'>, ReactNode> = {
  ko: (
    <>
      <rect width="24" height="16" fill="#fff" />
      <g transform="rotate(33.7 12 8)">
        <circle cx="12" cy="8" r="4" fill="#0F4C9A" />
        <path d="M8 8A4 4 0 0 1 16 8 2 2 0 0 1 12 8 2 2 0 0 0 8 8Z" fill="#CD2E3A" />
      </g>
      <g stroke="#1B1B1B" strokeWidth="0.75">
        <path d="m3.2 5.2 1.9-2.8M4.1 5.8 6 3M5 6.4l1.9-2.8" />
        <path d="m17.1 12.4 1.9-2.8M18 13l1.9-2.8M18.9 13.6l1.9-2.8" />
        <path d="m17.1 3.6 1.9 2.8M18 3l1.9 2.8M18.9 2.4l1.9 2.8" />
        <path d="m3.2 10.8 1.9 2.8M4.1 10.2 6 13M5 9.6l1.9 2.8" />
      </g>
    </>
  ),
  ja: (
    <>
      <rect width="24" height="16" fill="#fff" />
      <circle cx="12" cy="8" r="4.7" fill="#C8102E" />
    </>
  ),
  id: stripes('#D7263D', '#FFFFFF'),
  fr: bars('#1F3D8F', '#FFFFFF', '#DB2A3C'),
  es: (
    <>
      <rect width="24" height="16" fill="#C4182C" />
      <rect y="4" width="24" height="8" fill="#FBC51E" />
      <path d="M5.4 6h3.4v2.6a1.7 1.7 0 0 1-3.4 0Z" fill="#A6182A" />
      <rect x="5.7" y="4.9" width="2.8" height="0.9" rx="0.3" fill="#8C6A12" />
    </>
  ),
  de: stripes('#1B1B1B', '#D3202F', '#F7C52B'),
  zh: (
    <>
      <rect width="24" height="16" fill="#DB2B20" />
      <path d={STAR} transform="translate(4.8 4.9) scale(2.6)" fill="#FFDB1F" />
      {[
        [9.2, 1.9],
        [10.9, 3.7],
        [10.9, 6.2],
        [9.2, 8],
      ].map(([x, y]) => (
        <path key={`${x}${y}`} d={STAR} transform={`translate(${x} ${y}) scale(0.9)`} fill="#FFDB1F" />
      ))}
    </>
  ),
  it: bars('#159447', '#FFFFFF', '#CF2B37'),
  // Arabic belongs to many countries; the shared pan-Arab colours stand in for all of them.
  ar: (
    <>
      {stripes('#11854A', '#FFFFFF', '#1B1B1B')}
      <rect width="6" height="16" fill="#CE1C2C" />
    </>
  ),
  ru: stripes('#FFFFFF', '#1C4AA8', '#D32B22'),
  th: (
    <>
      <rect width="24" height="16" fill="#A8182F" />
      <rect y="2.67" width="24" height="10.66" fill="#fff" />
      <rect y="5.33" width="24" height="5.34" fill="#2C2F5E" />
    </>
  ),
  pt: (
    <>
      <rect width="24" height="16" fill="#12964B" />
      <path d="M12 1.8 21.6 8 12 14.2 2.4 8Z" fill="#FFD91A" />
      <circle cx="12" cy="8" r="3.4" fill="#1B3B84" />
      <path d="M8.8 7.1c2.3-.4 4.7.2 6.4 1.9" stroke="#fff" strokeWidth="0.8" fill="none" />
    </>
  ),
  nl: stripes('#B32234', '#FFFFFF', '#23478F'),
  vi: (
    <>
      <rect width="24" height="16" fill="#D8251F" />
      <path d={STAR} transform="translate(12 8.4) scale(4.4)" fill="#FFE11A" />
    </>
  ),
  tl: (
    <>
      {stripes('#1A46A6', '#CB1B2D')}
      <path d="M0 0 13 8 0 16Z" fill="#fff" />
      <circle cx="4.4" cy="8" r="1.9" fill="#FBCB1F" />
    </>
  ),
};

/** Multicolour flag for a language. English follows the accent chosen in Pengaturan. */
export function CourseFlag({
  courseId,
  accent = 'en-us',
  className = 'h-5 w-7.5',
}: {
  courseId: CourseId;
  accent?: LearningAccent;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 16"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      data-flag={courseId === 'en' ? accent : courseId}
      className={`shrink-0 overflow-hidden rounded-[22%/33%] shadow-[0_0_0_1px_rgba(7,27,43,0.14)] ${className}`}
    >
      {courseId === 'en' ? (accent === 'en-gb' ? UK : US) : FLAGS[courseId]}
    </svg>
  );
}
