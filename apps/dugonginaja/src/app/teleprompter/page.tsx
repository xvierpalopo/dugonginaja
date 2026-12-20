import type { Metadata } from 'next';
import TeleprompterView from '@/components/TeleprompterView';

export const metadata: Metadata = { title: 'Teleprompter — DugonginAja' };

export default function TeleprompterPage() {
  return (
    <main className="relative z-10 w-full flex-1">
      <TeleprompterView />
    </main>
  );
}
