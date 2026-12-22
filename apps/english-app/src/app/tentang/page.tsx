import type { Metadata } from 'next';
import { InfoContent } from '@/components/InfoContent';

export const metadata: Metadata = { title: 'Tentang · DugonginBahasa' };

export default function AboutPage() {
  return <InfoContent page="about" />;
}
