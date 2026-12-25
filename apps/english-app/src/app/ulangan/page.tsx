import type { Metadata } from 'next';
import { ReviewView } from '@/components/SongLessonView';

export const metadata: Metadata = { title: 'Ulangan kata · DugonginBahasa' };

export default function ReviewPage() {
  return <ReviewView />;
}
