import type { Metadata } from 'next';
import { InfoContent } from '@/components/InfoContent';

export const metadata: Metadata = { title: 'Bantuan · DugonginBahasa' };

export default function HelpPage() {
  return <InfoContent page="help" />;
}
