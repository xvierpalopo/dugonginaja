'use client';

import { Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { useSpeechControls } from '@/hooks/useSpeechControls';
import KaraokeView from '../KaraokeView';

function KaraokeRouteInner() {
  const router = useRouter();
  const { speakWord } = useSpeechControls();
  return (
    <main className="w-full flex-1">
      <KaraokeView onSpeakWord={speakWord} onSwitchToTeleprompter={() => router.push('/teleprompter')} />
    </main>
  );
}

/**
 * Hosts KaraokeView for `/karaoke` (Home & Search, `?q=`) and `/karaoke/[videoId]` (Stage 3).
 * It is mounted from `app/karaoke/layout.tsx`, so moving between those two routes keeps the view's
 * local state (search results, tabs) instead of remounting it. `useSearchParams` needs the Suspense boundary.
 */
export default function KaraokeRoute() {
  return (
    <Suspense fallback={<main className="min-h-[calc(100dvh-76px)] w-full flex-1" />}>
      <KaraokeRouteInner />
    </Suspense>
  );
}
