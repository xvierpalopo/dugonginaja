import type { Metadata } from 'next';
import { InfoLink, InfoPage } from '@/components/InfoPage';

export const metadata: Metadata = { title: 'Panduan · DugonginBahasa' };

export default function GuidePage() {
  return (
    <InfoPage
      title="Panduan"
      intro="Cara pakai dalam satu menit."
      sections={[
        {
          title: 'Satu pelajaran',
          body: (
            <p>
              Dengar kalimatnya, tirukan, lalu jawab beberapa soal. Ketuk kura-kura untuk suara pelan. Ketuk kata yang bergaris titik untuk melihat artinya. Soal yang salah muncul lagi di akhir.
            </p>
          ),
        },
        {
          title: 'Dari mana XP datang',
          body: (
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Tiap pelajaran memberi XP. Mengulang pelajaran memberi seperempatnya.</li>
              <li>Akurasi 90% dapat tambahan 3 XP, akurasi 100% dapat 5 XP.</li>
              <li>Tiga jawaban benar beruntun dapat 2 XP, lima beruntun dapat 5 XP.</li>
              <li>Belajar tiap hari menambah sampai 5 XP per pelajaran.</li>
            </ul>
          ),
        },
        {
          title: 'Misi dan liga',
          body: (
            <p>
              Tiga <InfoLink href="/quests">misi</InfoLink> berganti tiap tengah malam. Ketuk petinya kalau misinya selesai. <InfoLink href="/leaderboard">Liga</InfoLink> mulai lagi tiap Senin: 5 teratas naik, 4 terbawah turun.
            </p>
          ),
        },
        {
          title: 'Komitmen streak',
          body: (
            <p>
              Ketuk ikon api untuk berjanji belajar 7, 14, 30, atau 50 hari berturut-turut. Mode Apresiasi tidak punya risiko. Mode Taruhan XP mengunci sebagian XP-mu, dan XP itu hangus kalau streak putus. Satu Beku Streak menyelamatkan satu hari yang terlewat.
            </p>
          ),
        },
        {
          title: 'Hati',
          body: (
            <p>
              Jawaban salah mengurangi satu hati. Isi ulang dengan permata di <InfoLink href="/shop">Toko</InfoLink>. Pelajaran tetap bisa dibuka walau hatimu habis.
            </p>
          ),
        },
      ]}
    />
  );
}
