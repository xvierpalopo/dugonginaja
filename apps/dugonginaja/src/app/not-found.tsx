import Link from 'next/link';
import { PRIMARY_BUTTON, SECONDARY_BUTTON, StatusScreen } from '@/components/StatusScreen';

export default function NotFound() {
  return (
    <StatusScreen
      mood="thinking"
      eyebrow="404"
      title="Halaman tidak ditemukan"
      description="Alamat yang kamu tuju tidak ada atau sudah dipindahkan. Yuk, lanjut nyanyi dari beranda."
    >
      <Link href="/" className={PRIMARY_BUTTON}>
        Kembali ke Beranda
      </Link>
      <Link href="/karaoke" className={SECONDARY_BUTTON}>
        Buka Karaoke
      </Link>
    </StatusScreen>
  );
}
