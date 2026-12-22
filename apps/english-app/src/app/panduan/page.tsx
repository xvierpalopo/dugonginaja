import type { Metadata } from 'next';
import { InfoContent } from '@/components/InfoContent';

export const metadata: Metadata = { title: 'Panduan · DugonginBahasa' };

export default function GuidePage() {
  return <InfoContent page="guide" />;
}
