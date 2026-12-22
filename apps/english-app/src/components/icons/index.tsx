import type { ReactNode, SVGProps } from 'react';

/**
 * Flat, filled icon set for DugonginBahasa (24-unit grid, no outlines, no gradients).
 *
 * - Colour icons carry their own palette and read on both the ivory and the obsidian theme.
 * - Ink icons are duotone on `currentColor`, for buttons and chips that already have a colour.
 */
type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'>;

function icon(name: string, art: ReactNode) {
  function Icon({ className = 'h-5 w-5', ...rest }: IconProps) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        focusable="false"
        data-icon={name}
        className={`shrink-0 ${className}`}
        {...rest}
      >
        {art}
      </svg>
    );
  }
  Icon.displayName = `${name}Icon`;
  return Icon;
}

/* ---------- Brand ---------- */

/** Dugong head, simplified from the mascot rig so it stays legible at 24 px. */
export function DugongLogo({ className = 'h-9 w-9', ...rest }: IconProps) {
  return (
    <svg
      viewBox="164 28 244 214"
      fill="none"
      aria-hidden="true"
      focusable="false"
      data-icon="DugongLogo"
      className={`shrink-0 ${className}`}
      {...rest}
    >
      <path
        fill="#5B8FB9"
        d="M285 38C348 36 400 82 403 146C405 190 378 218 334 227C302 233 260 232 230 218C192 201 166 178 168 139C172 82 222 40 285 38Z"
      />
      <path
        fill="#7EB2DD"
        d="M285 38C222 40 172 82 168 139C168 147 169 153 171 160C176 103 228 54 287 50C336 47 374 69 395 104C377 61 334 36 285 38Z"
      />
      <path
        fill="#3E6D96"
        d="M240 220C272 233 306 233 334 227C356 222 374 212 387 197C364 210 332 216 304 215C280 214 258 212 240 220Z"
      />
      <ellipse cx="229" cy="165" rx="17" ry="10" fill="#F4978E" />
      <ellipse cx="388" cy="152" rx="10" ry="9" fill="#F4978E" />
      <ellipse cx="258" cy="116" rx="32" ry="36" fill="#071B2B" />
      <ellipse cx="260" cy="118" rx="25" ry="29" fill="#FFFFFF" />
      <ellipse cx="266" cy="121" rx="18.5" ry="23" fill="#071B2B" />
      <circle cx="259" cy="110" r="7.5" fill="#FFFFFF" />
      <ellipse cx="359" cy="114" rx="25" ry="33" fill="#071B2B" />
      <ellipse cx="358" cy="116" rx="19" ry="27" fill="#FFFFFF" />
      <ellipse cx="356" cy="119" rx="14" ry="21" fill="#071B2B" />
      <circle cx="351" cy="109" r="6.2" fill="#FFFFFF" />
      <path
        fill="#3E6D96"
        d="M258 189C256 162 284 137 320 136C359 135 392 159 392 190C392 215 372 228 349 225C340 224 334 219 330 214C323 224 310 230 294 229C273 228 259 213 258 189Z"
      />
      <path
        fill="#7EB2DD"
        d="M258 183C256 156 284 131 320 130C359 129 392 153 392 184C392 209 372 221 349 218C340 217 334 212 330 207C323 217 310 223 294 222C273 221 259 207 258 183Z"
      />
      <ellipse cx="303" cy="161" rx="8" ry="6.5" fill="#244F76" />
      <ellipse cx="345" cy="159" rx="7.5" ry="6.5" fill="#244F76" />
      <path d="M330 184V206" stroke="#3E6D96" strokeWidth="8" strokeLinecap="round" />
    </svg>
  );
}

/* ---------- Navigation ---------- */

export const LearnIcon = icon(
  'Learn',
  <>
    <path fill="#8A5A33" d="M10.7 9h2.6v12.2a1.3 1.3 0 0 1-2.6 0z" />
    <path fill="#17A2B8" d="M4.2 3h12.3c.5 0 .9.2 1.2.6l2.3 2.7c.3.4.3 1 0 1.4l-2.3 2.7c-.3.4-.7.6-1.2.6H4.2A1.2 1.2 0 0 1 3 9.8V4.2C3 3.5 3.5 3 4.2 3Z" />
    <path fill="#5FD0E0" d="M4.2 3h12.3c.5 0 .9.2 1.2.6L19 5.2H3v-1C3 3.5 3.5 3 4.2 3Z" />
    <path fill="#FFB020" d="M19.8 12H9.3c-.4 0-.8.2-1 .5l-1.9 2.2c-.3.3-.3.8 0 1.1l1.9 2.2c.2.3.6.5 1 .5h10.5c.7 0 1.2-.5 1.2-1.2v-4.1c0-.7-.5-1.2-1.2-1.2Z" />
    <path fill="#FFD166" d="M19.8 12H9.3c-.4 0-.8.2-1 .5L7.2 13.8H21v-.6c0-.7-.5-1.2-1.2-1.2Z" />
  </>
);

export const PracticeIcon = icon(
  'Practice',
  <>
    <path fill="#2F9E62" d="M20.6 9.5h-7.9a1.9 1.9 0 0 0-1.9 1.9v5.2c0 1 .9 1.9 1.9 1.9h4.5l2.7 2.5c.4.4 1.1.1 1.1-.5v-2.1c.9-.2 1.5-.9 1.5-1.8v-5.2a1.9 1.9 0 0 0-1.9-1.9Z" />
    <path fill="#4CC583" d="M4.2 2.8h11.3a2.7 2.7 0 0 1 2.7 2.7v6.3a2.7 2.7 0 0 1-2.7 2.7H9.3L5.7 17.8c-.5.4-1.2.1-1.2-.5v-2.8h-.3a2.7 2.7 0 0 1-2.7-2.7V5.5a2.7 2.7 0 0 1 2.7-2.7Z" />
    <path fill="#8BE3B2" d="M4.2 2.8h11.3a2.7 2.7 0 0 1 2.7 2.7v.4H1.5v-.4a2.7 2.7 0 0 1 2.7-2.7Z" />
    <circle cx="6" cy="9.4" r="1.25" fill="#0F3D26" />
    <circle cx="9.9" cy="9.4" r="1.25" fill="#0F3D26" />
    <circle cx="13.8" cy="9.4" r="1.25" fill="#0F3D26" />
  </>
);

export const QuestIcon = icon(
  'Quest',
  <>
    <circle cx="11" cy="13" r="9.2" fill="#EF4B5F" />
    <circle cx="11" cy="13" r="6.3" fill="#FFF3F0" />
    <circle cx="11" cy="13" r="3.5" fill="#EF4B5F" />
    <path d="M11 13 18 6" stroke="#8A5A33" strokeWidth="2" strokeLinecap="round" />
    <path fill="#FFB020" d="m16.3 5.1 3-3c.4-.4 1-.2 1.1.3l.3 1.5 1.4.3c.6.1.8.8.4 1.2l-3 3c-.2.2-.5.3-.8.2l-1.5-.3c-.3-.1-.5-.3-.6-.6l-.4-1.8c-.1-.3 0-.6.1-.8Z" />
  </>
);

export const ShopIcon = icon(
  'Shop',
  <>
    <path fill="#F3DFC1" d="M4 10h16v9.5c0 .8-.7 1.5-1.5 1.5h-13c-.8 0-1.5-.7-1.5-1.5Z" />
    <path fill="#8A5A33" d="M13.2 14h4.3c.4 0 .7.3.7.7V21h-5.7v-6.3c0-.4.3-.7.7-.7Z" />
    <path fill="#5FC6E8" d="M6.3 14h3.5c.4 0 .7.3.7.7v2.6c0 .4-.3.7-.7.7H6.3a.7.7 0 0 1-.7-.7v-2.6c0-.4.3-.7.7-.7Z" />
    <path fill="#FF7A45" d="M4.6 3h14.8c.5 0 .9.3 1.1.7L22 8.3v.9a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0v-.9l1.5-4.6c.2-.4.6-.7 1.1-.7Z" />
    <path fill="#FFE9DC" d="M8.3 3h3.7v6.2a2.5 2.5 0 0 1-5 0v-.9ZM15.7 3h3.7c.5 0 .9.3 1.1.7L22 8.3v.9a2.5 2.5 0 0 1-5 0v-.9Z" />
  </>
);

export const ProfileIcon = icon(
  'Profile',
  <>
    <path fill="#3B82C4" d="M12 13.5c5.2 0 8.8 2.7 8.8 6.3 0 .9-.7 1.7-1.7 1.7H4.9c-1 0-1.7-.8-1.7-1.7 0-3.6 3.6-6.3 8.8-6.3Z" />
    <circle cx="12" cy="8" r="5.5" fill="#FFC99B" />
    <path fill="#5B3A29" d="M12 1.8c3.5 0 6.1 2.5 6.1 5.7 0 .5-.7.7-1 .3-1-1.4-2.3-2-3.6-2-1.7 1.2-4 1.8-6.6 2-.5.1-1-.2-1-.7.2-3 2.7-5.3 6.1-5.3Z" />
  </>
);

/* ---------- Stats & rewards ---------- */

export const FlameIcon = icon(
  'Flame',
  <>
    <path fill="#FF7A1A" d="M12.5 1.7c.4 3 2.1 4.5 3.8 6.3 1.7 1.8 3.2 3.9 3.2 6.9a7.5 7.5 0 0 1-15 0c0-2.7 1.2-4.7 2.7-6.3.4 1.3 1.1 2 2 2.3-.3-3.8.8-7 3.3-9.2Z" />
    <path fill="#FFC93C" d="M12.3 11.4c.3 1.5 1.2 2.2 2 3.1.7.8 1.2 1.7 1.2 2.8a3.5 3.5 0 0 1-7 0c0-2.3 1.9-3.6 3.8-5.9Z" />
  </>
);

export const BoltIcon = icon(
  'Bolt',
  <>
    <path fill="#FFB800" d="M13.9 1.7 4.3 13c-.6.7-.1 1.8.8 1.8h4.7L8.5 21.3c-.2 1 1 1.6 1.7.8L19.8 11c.6-.7.1-1.8-.8-1.8h-4.5l1.2-6.7c.2-1-1.1-1.6-1.8-.8Z" />
    <path fill="#FFE27A" d="M13.9 1.7 4.3 13c-.3.4-.3.8-.2 1.2L15.4 3.9l.3-1.4c.2-1-1.1-1.6-1.8-.8Z" />
  </>
);

export const HeartIcon = icon(
  'Heart',
  <>
    <path fill="#F43F5E" d="M12 21.3c-.4 0-.8-.1-1.1-.4C6 17 2 13.3 2 8.9c0-3.2 2.5-5.6 5.5-5.6 1.8 0 3.4.9 4.5 2.2 1.1-1.3 2.7-2.2 4.5-2.2 3 0 5.5 2.4 5.5 5.6 0 4.4-4 8.1-8.9 12-.3.3-.7.4-1.1.4Z" />
    <path fill="#C81E45" d="M20.7 5.2c.8 1 1.3 2.3 1.3 3.7 0 4.4-4 8.1-8.9 12a1.7 1.7 0 0 1-2.2 0l-1.6-1.3c6.5-1.6 11.2-6.9 11.4-14.4Z" />
    <ellipse cx="7" cy="7.7" rx="2.3" ry="1.5" transform="rotate(-38 7 7.7)" fill="#FFB3C1" />
  </>
);

export const GemIcon = icon(
  'Gem',
  <>
    <path fill="#38BDF8" stroke="#38BDF8" strokeWidth="1.6" strokeLinejoin="round" d="M6.7 3.6h10.6l4 5.6L12 20.6 2.7 9.2Z" />
    <path fill="#8FE3FF" d="M8.8 3.6h6.4l1.4 5.6H7.4Z" />
    <path fill="#5CCFFB" d="M7.4 9.2h9.2L12 20.6Z" />
    <path fill="#1590D4" d="M16.6 9.2h4.7L12 20.6Z" />
    <path fill="#D6F5FF" d="M8.8 3.6h3.1L7.4 9.2Z" />
  </>
);

export const TargetIcon = icon(
  'Target',
  <>
    <circle cx="12" cy="12" r="10" fill="#EF4B5F" />
    <circle cx="12" cy="12" r="7" fill="#FFF3F0" />
    <circle cx="12" cy="12" r="4.2" fill="#EF4B5F" />
    <circle cx="12" cy="12" r="1.6" fill="#FFF3F0" />
  </>
);

export const MedalIcon = icon(
  'Medal',
  <>
    <path fill="#2F80C9" d="M6.2 2h4.2l3.2 7.5-4.3 1.8L5.3 3.3C5 2.7 5.5 2 6.2 2Z" />
    <path fill="#EF4B5F" d="M17.8 2h-4.2l-3.2 7.5 4.3 1.8 4-8c.3-.6-.2-1.3-.9-1.3Z" />
    <circle cx="12" cy="15.3" r="6.9" fill="#FFB800" />
    <circle cx="12" cy="15.3" r="4.9" fill="#FFDB66" />
    <path fill="#E08600" d="m12 11.8 1.05 2.15 2.35.35-1.7 1.65.4 2.35-2.1-1.1-2.1 1.1.4-2.35-1.7-1.65 2.35-.35Z" />
  </>
);

export const ChestIcon = icon(
  'Chest',
  <>
    <path fill="#B45F1E" d="M2.5 10.5h19v8.3c0 1.2-.9 2.2-2.2 2.2H4.7a2.2 2.2 0 0 1-2.2-2.2Z" />
    <path fill="#E58A33" d="M7 3h10a4.5 4.5 0 0 1 4.5 4.5v4h-19v-4A4.5 4.5 0 0 1 7 3Z" />
    <path fill="#F7AE5D" d="M7 3h10a4.5 4.5 0 0 1 4.3 3.2H2.7A4.5 4.5 0 0 1 7 3Z" />
    <path fill="#FFD34D" d="M2.5 10.2h19v2.6h-19ZM5.4 3.3 7.6 3v18H5.4ZM16.4 3l2.2.3V21h-2.2Z" />
    <path fill="#FFEFB0" d="M10.3 9h3.4c.6 0 1 .4 1 1v3.2a2.7 2.7 0 0 1-5.4 0V10c0-.6.4-1 1-1Z" />
    <circle cx="12" cy="12" r="1.2" fill="#8A4513" />
  </>
);

export const ClockIcon = icon(
  'Clock',
  <>
    <circle cx="12" cy="12" r="10" fill="#F59E0B" />
    <circle cx="12" cy="12" r="7.3" fill="#FFF8E6" />
    <path d="M12 7.6V12l2.9 1.9" stroke="#7A3E06" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
  </>
);

/** Streak Freeze: a flame-shaped ice cube shield. */
export const FreezeIcon = icon(
  'Freeze',
  <>
    <path fill="#38BDF8" d="M12 1.8c.3 0 .6.1.8.2l7 3c.7.3 1.2 1 1.2 1.8v4.7c0 5-3.4 9-8.4 10.6-.4.1-.8.1-1.2 0C6.4 20.5 3 16.5 3 11.5V6.8C3 6 3.5 5.3 4.2 5l7-3c.2-.1.5-.2.8-.2Z" />
    <path fill="#0E86C7" d="M12 1.8c.3 0 .6.1.8.2l7 3c.7.3 1.2 1 1.2 1.8v4.7c0 5-3.4 9-8.4 10.6-.2.1-.4.1-.6.1Z" />
    <path d="M12 6.7v10.6M7.4 9.35l9.2 5.3M16.6 9.35l-9.2 5.3" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
  </>
);

/** Lencana Semangat. */
export const CheerIcon = icon(
  'Cheer',
  <>
    <path fill="#F59E0B" d="m12 1.5 2.7 2 3.3-.2 1 3.2 2.8 1.9-1.1 3.1 1.1 3.1-2.8 1.9-1 3.2-3.3-.2-2.7 2-2.7-2-3.3.2-1-3.2-2.8-1.9 1.1-3.1-1.1-3.1L5 6.5l1-3.2 3.3.2Z" />
    <circle cx="12" cy="11.5" r="6.3" fill="#FFE27A" />
    <path fill="#7A3E06" d="M8.4 12.5h7.2c.3 0 .5.3.4.6a4.1 4.1 0 0 1-8 0c-.1-.3.1-.6.4-.6Z" />
    <circle cx="9.7" cy="9.9" r="1.2" fill="#7A3E06" />
    <circle cx="14.3" cy="9.9" r="1.2" fill="#7A3E06" />
  </>
);

/* ---------- Learning ---------- */

export const BookIcon = icon(
  'Book',
  <>
    <path fill="#17A2B8" d="M1.5 5.2c0-.7.5-1.2 1.2-1.2H9c1.7 0 3 1.3 3 3v13.5c-.8-.9-1.9-1.3-3.2-1.3H2.7c-.7 0-1.2-.5-1.2-1.2Z" />
    <path fill="#0E7285" d="M22.5 5.2c0-.7-.5-1.2-1.2-1.2H15c-1.7 0-3 1.3-3 3v13.5c.8-.9 1.9-1.3 3.2-1.3h6.1c.7 0 1.2-.5 1.2-1.2Z" />
    <path fill="#F4FBFC" d="M3.5 5.8H9c.8 0 1.5.7 1.5 1.5v10.3c-.6-.2-1.2-.3-1.9-.3H3.5ZM20.5 5.8H15c-.8 0-1.5.7-1.5 1.5v10.3c.6-.2 1.2-.3 1.9-.3h5.1Z" />
    <path d="M5.3 9h3.4M5.3 12h3.4M15.3 9h3.4M15.3 12h3.4" stroke="#8CCBD6" strokeWidth="1.7" strokeLinecap="round" />
  </>
);

export const HeadphonesIcon = icon(
  'Headphones',
  <>
    <path fill="#FFB020" d="M12 2.5a9.5 9.5 0 0 0-9.5 9.5v4h3v-4a6.5 6.5 0 0 1 13 0v4h3v-4A9.5 9.5 0 0 0 12 2.5Z" />
    <path fill="#EF4B5F" d="M4 13h2.3c1 0 1.7.8 1.7 1.7v4.6c0 1-.8 1.7-1.7 1.7H5.2A3.2 3.2 0 0 1 2 17.8V15c0-1.1.9-2 2-2ZM20 13h-2.3c-1 0-1.7.8-1.7 1.7v4.6c0 1 .8 1.7 1.7 1.7h1.1a3.2 3.2 0 0 0 3.2-3.2V15c0-1.1-.9-2-2-2Z" />
  </>
);

export const SavedIcon = icon(
  'Saved',
  <>
    <path fill="#2F80C9" d="M6.7 2h10.6C18.8 2 20 3.2 20 4.7v15.6c0 1.1-1.2 1.7-2.1 1.1L12 17.3l-5.9 4.1c-.9.6-2.1 0-2.1-1.1V4.7C4 3.2 5.2 2 6.7 2Z" />
    <path fill="#6BB1EA" d="M6.7 2h10.6C18.8 2 20 3.2 20 4.7v.8H4v-.8C4 3.2 5.2 2 6.7 2Z" />
    <path fill="#FFD34D" d="m12 7.3 1.2 2.4 2.6.4-1.9 1.9.5 2.6-2.4-1.2-2.4 1.2.5-2.6-1.9-1.9 2.6-.4Z" />
  </>
);

export const ReviewIcon = icon(
  'Review',
  <>
    <rect x="3" y="2" width="15" height="19" rx="2.6" fill="#F6C28B" />
    <rect x="5" y="4.5" width="11" height="14.5" rx="1.2" fill="#FFFBF4" />
    <path d="M7.3 8h6.4M7.3 11.2h3.8" stroke="#D9A066" strokeWidth="1.7" strokeLinecap="round" />
    <circle cx="16.3" cy="16.3" r="5.9" fill="#F9732A" />
    <path d="M13.7 16.3a2.7 2.7 0 1 1 .9 2" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
    <path fill="#FFFFFF" d="M12.5 14.7h3l-1.8 2.5Z" />
  </>
);

export const KaraokeIcon = icon(
  'Karaoke',
  <>
    <path d="m11.3 12.7-7 7" stroke="#1D3B57" strokeWidth="4.2" strokeLinecap="round" />
    <path d="m11 12-6.2 6.2" stroke="#4F86B5" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="15.7" cy="8.3" r="6.2" fill="#FFB020" />
    <path fill="#E08600" d="m9.9 6.2 7.9 7.9a6.2 6.2 0 0 1-3.3.3L9.6 9.5c-.2-1.1-.1-2.3.3-3.3Z" />
    <path d="M12.7 4.6 19.4 11.3M15.7 3.6l4.7 4.7" stroke="#FFE27A" strokeWidth="1.4" strokeLinecap="round" />
  </>
);

/** "Cara baca": letters over a sound wave. */
export const ReadingIcon = icon(
  'Reading',
  <>
    <rect x="1.5" y="3" width="21" height="18" rx="4.5" fill="#4CC583" />
    <path fill="#2F9E62" d="M1.5 14.5h21v2a4.5 4.5 0 0 1-4.5 4.5H6a4.5 4.5 0 0 1-4.5-4.5Z" />
    <path fill="#FFFFFF" d="M7.8 5.4c.5 0 .9.3 1.1.7l2.2 5.9a1.15 1.15 0 0 1-2.1.8l-.2-.6H6.7l-.2.6a1.15 1.15 0 0 1-2.1-.8l2.3-5.9c.1-.4.6-.7 1.1-.7Zm0 3.2-.6 1.7H8.4ZM16.3 7.6c.4 0 .8.1 1.1.3.2-.2.5-.3.8-.3.6 0 1.1.5 1.1 1.1v3.5a1.1 1.1 0 0 1-1.9.8c-.3.2-.7.3-1.1.3-1.6 0-2.8-1.3-2.8-2.85 0-1.6 1.2-2.85 2.8-2.85Zm.2 2.1a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Z" />
    <path d="M5 17.7c1.2-1.7 2.3-1.7 3.5 0s2.3 1.7 3.5 0 2.3-1.7 3.5 0 2.3 1.7 3.5 0" stroke="#D6F7E4" strokeWidth="1.7" strokeLinecap="round" />
  </>
);

export const OfflineIcon = icon(
  'Offline',
  <>
    <path fill="#2F80C9" d="M7 1.5h10c1.4 0 2.5 1.1 2.5 2.5v16c0 1.4-1.1 2.5-2.5 2.5H7A2.5 2.5 0 0 1 4.5 20V4c0-1.4 1.1-2.5 2.5-2.5Z" />
    <rect x="6.5" y="4" width="11" height="14" rx="1.3" fill="#EAF6FF" />
    <circle cx="12" cy="20.2" r="1.1" fill="#BFE0F8" />
    <path d="M12 6.8v5.4" stroke="#2F9E62" strokeWidth="2.4" strokeLinecap="round" />
    <path fill="#2F9E62" d="M8.9 11h6.2c.6 0 .9.7.5 1.1l-3.1 3.3c-.3.3-.7.3-1 0l-3.1-3.3c-.4-.4-.1-1.1.5-1.1Z" />
  </>
);

/* ---------- Theme ---------- */

export const SunIcon = icon(
  'Sun',
  <>
    <path d="M12 1.9v2.2M12 19.9v2.2M1.9 12h2.2M19.9 12h2.2M4.86 4.86l1.55 1.55M17.59 17.59l1.55 1.55M4.86 19.14l1.55-1.55M17.59 6.41l1.55-1.55" stroke="#FFB020" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="12" cy="12" r="5.6" fill="#FFC93C" />
    <path fill="#FFE27A" d="M12 6.4A5.6 5.6 0 0 0 6.4 12c4 0 7.3-2 8.2-5A5.6 5.6 0 0 0 12 6.4Z" />
  </>
);

export const MoonIcon = icon(
  'Moon',
  <>
    <path fill="#F5B93A" d="M20.9 14.9A9.5 9.5 0 0 1 9.1 3.1c.3-.8-.4-1.5-1.2-1.2a10.5 10.5 0 1 0 14.2 14.2c.3-.8-.4-1.5-1.2-1.2Z" />
    <path fill="#FFDB66" d="M7.9 1.9A10.5 10.5 0 0 0 4 19C2.8 11.8 5 6.5 9 3.7c0-.2.1-.4.1-.6.3-.8-.4-1.5-1.2-1.2Z" />
    <path fill="#8FC9F5" d="m17 3.2.9 1.9 1.9.9-1.9.9L17 8.8l-.9-1.9-1.9-.9 1.9-.9Z" />
  </>
);

/* ---------- Ink icons (duotone on currentColor) ---------- */

export const PlayIcon = icon(
  'Play',
  <path fill="currentColor" d="M6 4.3v15.4c0 1.5 1.6 2.4 2.9 1.6l12-7.7a1.9 1.9 0 0 0 0-3.2l-12-7.7C7.6 1.9 6 2.8 6 4.3Z" />
);

export const CheckIcon = icon(
  'Check',
  <path d="m5 12.8 4.7 4.7L19.2 7.2" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
);

export const CrossIcon = icon(
  'Cross',
  <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
);

export const GuideIcon = icon(
  'Guide',
  <>
    <rect x="4" y="2" width="16" height="20" rx="3.4" fill="currentColor" />
    <path d="M8.2 7.6h7.6M8.2 12h7.6M8.2 16.4h4.2" stroke="var(--guide-lip, var(--bg))" strokeWidth="2.2" strokeLinecap="round" />
  </>
);

export const LockIcon = icon(
  'Lock',
  <>
    <path d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3" stroke="currentColor" strokeOpacity="0.55" strokeWidth="2.8" strokeLinecap="round" />
    <rect x="4" y="10" width="16" height="12" rx="3.2" fill="currentColor" />
    <circle cx="12" cy="16" r="1.9" fill="var(--node-locked-bg)" />
  </>
);

export const SpeakerIcon = icon(
  'Speaker',
  <>
    <path fill="currentColor" d="M3.7 8.5h3.2l4.6-4.3c.9-.8 2.3-.2 2.3 1v13.6c0 1.2-1.4 1.8-2.3 1l-4.6-4.3H3.7A1.7 1.7 0 0 1 2 13.8v-3.6c0-.9.8-1.7 1.7-1.7Z" />
    <path d="M17 9a4.3 4.3 0 0 1 0 6M19.7 6.2a8.2 8.2 0 0 1 0 11.6" stroke="currentColor" strokeOpacity="0.55" strokeWidth="2.5" strokeLinecap="round" />
  </>
);

export const TurtleIcon = icon(
  'Turtle',
  <>
    <path fill="currentColor" fillOpacity="0.55" d="M18.2 9.3a3 3 0 0 1 4.3 2.7c0 2-1.5 3.5-3.5 3.5h-1.3v2.7c0 .7-.6 1.3-1.3 1.3h-1.3c-.7 0-1.3-.6-1.3-1.3v-2h-5v2c0 .7-.6 1.3-1.3 1.3H6.2c-.7 0-1.3-.6-1.3-1.3v-2.7h-2c-.7 0-1.2-.7-.8-1.3Z" />
    <path fill="currentColor" d="M10.5 5.5c4.3 0 7.6 3 8 7.4.1.7-.5 1.3-1.2 1.3H3.7c-.7 0-1.3-.6-1.2-1.3.4-4.4 3.7-7.4 8-7.4Z" />
    <circle cx="19.7" cy="11.7" r="0.9" fill="currentColor" />
  </>
);

export const MicIcon = icon(
  'Mic',
  <>
    <rect x="8" y="1.7" width="8" height="13" rx="4" fill="currentColor" />
    <path d="M4.8 11.3a7.2 7.2 0 0 0 14.4 0M12 18.5v3" stroke="currentColor" strokeOpacity="0.55" strokeWidth="2.5" strokeLinecap="round" />
  </>
);

export const StopIcon = icon(
  'Stop',
  <rect x="5" y="5" width="14" height="14" rx="3.5" fill="currentColor" />
);

export const BookmarkIcon = icon(
  'Bookmark',
  <path fill="currentColor" d="M7 2h10c1.7 0 3 1.3 3 3v15.2c0 1.2-1.3 1.9-2.3 1.2L12 17.4l-5.7 4c-1 .7-2.3 0-2.3-1.2V5c0-1.7 1.3-3 3-3Z" />
);

export const NoteIcon = icon(
  'Note',
  <>
    <path fill="currentColor" fillOpacity="0.55" d="M9 5.3 20 3v4.3L9 9.6Z" />
    <path fill="currentColor" d="M19 2.2 9.3 4.3c-.8.2-1.3.8-1.3 1.6v9.3a3.7 3.7 0 1 0 2.5 3.5V9.3l8-1.7v5.7a3.7 3.7 0 1 0 2.5 3.5v-13c0-1-1-1.8-2-1.6Z" />
  </>
);

export const SettingsIcon = icon(
  'Settings',
  <>
    <path
      fill="#5B8FB9"
      d="M10.2 1.8h3.6l.6 2.7 1.9.8 2.4-1.5 2.5 2.5-1.5 2.4.8 1.9 2.7.6v3.6l-2.7.6-.8 1.9 1.5 2.4-2.5 2.5-2.4-1.5-1.9.8-.6 2.7h-3.6l-.6-2.7-1.9-.8-2.4 1.5-2.5-2.5 1.5-2.4-.8-1.9-2.7-.6v-3.6l2.7-.6.8-1.9-1.5-2.4 2.5-2.5 2.4 1.5 1.9-.8Z"
      transform="translate(1.2 .7) scale(.9)"
    />
    <circle cx="12" cy="12" r="4.6" fill="#D7E9F7" />
    <circle cx="12" cy="12" r="2.3" fill="#F2A33A" />
  </>
);

/** League shield, in the same flat style as the other navigation icons. */
export const LeagueIcon = icon(
  'League',
  <>
    <path d="M4 3.6C9 3.6 10.6 2.9 12 2C13.4 2.9 15 3.6 20 3.6V11.6C20 16.6 16.6 20 12 22C7.4 20 4 16.6 4 11.6Z" fill="#E09B12" />
    <path d="M5.8 5.3C9.2 5.2 10.8 4.6 12 4C13.2 4.6 14.8 5.2 18.2 5.3V11.6C18.2 15.5 15.7 18.2 12 20C8.3 18.2 5.8 15.5 5.8 11.6Z" fill="#FBC62F" />
    <path d="M12 4C13.2 4.6 14.8 5.2 18.2 5.3V8L8.4 17.3C6.7 15.8 5.8 14 5.8 11.6V11.2Z" fill="#FDDC75" />
    <path d="M12 7.6L13.4 10.4L16.5 10.8L14.3 13L14.8 16.1L12 14.6L9.2 16.1L9.7 13L7.5 10.8L10.6 10.4Z" fill="#C67F0A" />
  </>
);
