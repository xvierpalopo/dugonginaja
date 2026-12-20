import React from 'react';

interface SpotifyIconProps {
  className?: string;
  size?: number;
}

/** Official Spotify mark on a 168x168 viewBox; colors are fixed so it looks identical in every theme. */
export const SpotifyIcon: React.FC<SpotifyIconProps> = ({ className = '', size = 20 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 168 168"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 aspect-square overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <circle cx="84" cy="84" r="84" fill="#1DB954" />
      <path
        d="M120.2 121.8c-1.5 2.5-4.8 3.3-7.3 1.8-20-12.2-45.2-15-74.9-8.2-2.9.7-5.7-1.1-6.4-4-.7-2.9 1.1-5.7 4-6.4 32.5-7.4 60.3-4.2 82.8 9.5 2.5 1.5 3.3 4.8 1.8 7.3zm10-22.3c-1.9 3.1-6 4-9.1 2.2-22.9-14.1-57.8-18.2-84.9-9.9-3.5 1.1-7.2-.9-8.3-4.4-1.1-3.5.9-7.2 4.4-8.3 31-9.4 69.4-4.8 95.7 11.3 3.1 1.9 4 6 2.2 9.1zm.9-23.2C103.7 60 56.6 58.4 29.3 66.7c-4.2 1.3-8.6-1.1-9.9-5.3-1.3-4.2 1.1-8.6 5.3-9.9 31.4-9.5 83.4-7.7 115.4 11.3 3.8 2.2 5 7.2 2.7 11-2.2 3.8-7.2 5-11.7 2.5z"
        fill="#FFFFFF"
      />
    </svg>
  );
};

export default SpotifyIcon;
