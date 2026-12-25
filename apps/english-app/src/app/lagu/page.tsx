import type { Metadata } from 'next';
import { SongLessonsView } from '@/components/SongLessonsView';

export const metadata: Metadata = { title: 'Belajar dari lagu · DugonginBahasa' };

export default function SongsPage() {
  return <SongLessonsView />;
}
