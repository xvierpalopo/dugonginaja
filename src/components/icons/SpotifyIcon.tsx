interface SpotifyIconProps {
  className?: string;
}

/**
 * Standalone Spotify mark: official #1DB954 disc with three dark sound arcs.
 * Colors are hard-coded (not currentColor) so it renders identically in every theme and parent.
 */
export function SpotifyIcon({ className = 'h-5 w-5' }: SpotifyIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      role="img"
      aria-label="Spotify"
      className={`shrink-0 ${className}`}
    >
      <circle cx="12" cy="12" r="11" fill="#1DB954" />
      <path
        d="M16.92 16.06a.82.82 0 0 1-1.13.27c-3.1-1.89-7-2.32-11.6-1.27a.82.82 0 1 1-.37-1.6c5.03-1.15 9.34-.65 12.83 1.48.39.24.51.74.27 1.12Zm1.31-2.92a1.03 1.03 0 0 1-1.42.34c-3.55-2.18-8.96-2.81-13.16-1.54a1.03 1.03 0 1 1-.6-1.97c4.8-1.46 10.76-.75 14.84 1.76.48.29.63.93.34 1.41Zm.11-3.04C14.08 7.57 7.06 7.34 3 8.57a1.24 1.24 0 0 1-.72-2.37c4.66-1.42 12.41-1.14 17.32 1.77a1.24 1.24 0 0 1-1.26 2.13Z"
        fill="#090A0F"
      />
    </svg>
  );
}

export default SpotifyIcon;
