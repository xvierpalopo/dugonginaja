import type { ReactNode } from 'react';
import KaraokeRoute from '@/components/routes/KaraokeRoute';

/**
 * Both Karaoke routes render the same KaraokeView, which picks Home / Results / Stage from the URL.
 * Living in the layout (not in each page) means it is not remounted when opening or closing the stage.
 * The pages only declare the routes; `children` is intentionally empty.
 */
export default function KaraokeLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <KaraokeRoute />
      {children}
    </>
  );
}
