import type { Metadata } from 'next';
import { LeaderboardView } from '@/components/league/LeaderboardView';

export const metadata: Metadata = { title: 'Liga mingguan · DugonginBahasa' };

export default function LeaderboardPage() {
  return <LeaderboardView />;
}
