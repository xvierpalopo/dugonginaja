import { StatusScreen } from '@/components/StatusScreen';

export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="flex flex-1 flex-col">
      <StatusScreen title="Menyiapkan..." description="Sebentar ya, halaman sedang dimuat." />
    </div>
  );
}
