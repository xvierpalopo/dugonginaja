import type { Metadata } from 'next';
import { InfoContent } from '@/components/InfoContent';

export const metadata: Metadata = { title: 'Privasi · DugonginBahasa' };

export default function PrivacyPage() {
  return <InfoContent page="privacy" />;
}
