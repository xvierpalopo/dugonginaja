import type { ReactNode, SVGProps } from 'react';

/** Flat, filled colour icons (24-unit grid), drawn in the same style as Dugongin Inggris. */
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

export const BookIcon = icon(
  'Book',
  <>
    <path fill="#17A2B8" d="M1.5 5.2c0-.7.5-1.2 1.2-1.2H9c1.7 0 3 1.3 3 3v13.5c-.8-.9-1.9-1.3-3.2-1.3H2.7c-.7 0-1.2-.5-1.2-1.2Z" />
    <path fill="#0E7285" d="M22.5 5.2c0-.7-.5-1.2-1.2-1.2H15c-1.7 0-3 1.3-3 3v13.5c.8-.9 1.9-1.3 3.2-1.3h6.1c.7 0 1.2-.5 1.2-1.2Z" />
    <path fill="#F4FBFC" d="M3.5 5.8H9c.8 0 1.5.7 1.5 1.5v10.3c-.6-.2-1.2-.3-1.9-.3H3.5ZM20.5 5.8H15c-.8 0-1.5.7-1.5 1.5v10.3c.6-.2 1.2-.3 1.9-.3h5.1Z" />
    <path d="M5.3 9h3.4M5.3 12h3.4M15.3 9h3.4M15.3 12h3.4" stroke="#8CCBD6" strokeWidth="1.7" strokeLinecap="round" />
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

export const ProfileIcon = icon(
  'Profile',
  <>
    <path fill="#3B82C4" d="M12 13.5c5.2 0 8.8 2.7 8.8 6.3 0 .9-.7 1.7-1.7 1.7H4.9c-1 0-1.7-.8-1.7-1.7 0-3.6 3.6-6.3 8.8-6.3Z" />
    <circle cx="12" cy="8" r="5.5" fill="#FFC99B" />
    <path fill="#5B3A29" d="M12 1.8c3.5 0 6.1 2.5 6.1 5.7 0 .5-.7.7-1 .3-1-1.4-2.3-2-3.6-2-1.7 1.2-4 1.8-6.6 2-.5.1-1-.2-1-.7.2-3 2.7-5.3 6.1-5.3Z" />
  </>
);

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

export const TeleprompterIcon = icon(
  'Teleprompter',
  <>
    <path fill="#8A5A33" d="M10.6 16h2.8v5a1.4 1.4 0 0 1-2.8 0Z" />
    <path fill="#2F80C9" d="M4.4 2.5h15.2A2.4 2.4 0 0 1 22 4.9v9.2a2.4 2.4 0 0 1-2.4 2.4H4.4A2.4 2.4 0 0 1 2 14.1V4.9a2.4 2.4 0 0 1 2.4-2.4Z" />
    <path fill="#EAF6FF" d="M5 4.8h14c.5 0 .8.4.8.8v7.8c0 .5-.3.8-.8.8H5a.8.8 0 0 1-.8-.8V5.6c0-.4.4-.8.8-.8Z" />
    <path d="M7.2 7.4h9.6M7.2 11.5h5.4" stroke="#8FC1E8" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M7.2 9.45h9.6" stroke="#FF7A45" strokeWidth="2.2" strokeLinecap="round" />
  </>
);

export const SettingsIcon = icon(
  'Settings',
  <>
    <path fill="#64748B" d="M10.3 2h3.4l.6 2.6c.6.2 1.2.5 1.7.9l2.6-.8 1.7 3-2 1.8c.1.6.1 1.3 0 2l2 1.8-1.7 3-2.6-.8c-.5.4-1.1.7-1.7.9l-.6 2.6h-3.4l-.6-2.6c-.6-.2-1.2-.5-1.7-.9l-2.6.8-1.7-3 2-1.8c-.1-.7-.1-1.4 0-2l-2-1.8 1.7-3 2.6.8c.5-.4 1.1-.7 1.7-.9Z" transform="translate(0 1.5)" />
    <circle cx="12" cy="12" r="4.4" fill="#CBD5E1" />
    <circle cx="12" cy="12" r="2.1" fill="#0D9488" />
  </>
);
