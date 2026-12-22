import type { Metadata } from 'next';
import { InfoLink, InfoPage } from '@/components/InfoPage';

export const metadata: Metadata = { title: 'Privasi · DugonginBahasa' };

export default function PrivacyPage() {
  return (
    <InfoPage
      title="Privasi"
      intro="Tidak ada akun, dan kami tidak menyimpan progresmu di server."
      sections={[
        {
          title: 'Yang tersimpan di perangkatmu',
          body: (
            <p>
              Nama, XP, skor, frasa simpanan, liga, dan pengaturan disimpan di browser ini. Menghapus data situs akan menghapus semuanya. Unduh dulu <InfoLink href="/settings#progres">cadangan</InfoLink> kalau mau pindah perangkat.
            </p>
          ),
        },
        {
          title: 'Mikrofon',
          body: <p>Mikrofon hanya menyala saat kamu mengetuk tombol bicara. Suaramu diubah jadi teks oleh layanan browsermu, misalnya Google di Chrome atau Apple di Safari. Kami tidak menerima rekamannya. Kalau browsermu tidak bisa menilai ucapan, suaramu direkam di perangkat ini saja dan langsung hilang begitu kamu pindah soal.</p>,
        },
        {
          title: 'Suara pembaca',
          body: <p>Kalimat dibacakan oleh suara di perangkat atau browsermu. Beberapa suara berjalan lewat internet, jadi teks kalimatnya dikirim ke pembuat suara itu.</p>,
        },
        {
          title: 'Lagu kemenangan',
          body: (
            <p>
              Lagu di akhir pelajaran diputar dari YouTube lewat alamat tanpa cookie. YouTube tetap menerima alamat internetmu, seperti saat kamu membuka videonya. Kalau <InfoLink href="/settings">Lagu kemenangan</InfoLink> dimatikan, YouTube tidak dihubungi.
            </p>
          ),
        },
        {
          title: 'Tautan ke DugonginAja',
          body: <p>Saat kamu membuka DugonginAja dari sini, tautannya hanya membawa bahasa dan lagu yang dicari.</p>,
        },
      ]}
    />
  );
}
