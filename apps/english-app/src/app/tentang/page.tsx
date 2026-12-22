import type { Metadata } from 'next';
import { InfoLink, InfoPage } from '@/components/InfoPage';
import { COURSES } from '@/data/courses/registry';

export const metadata: Metadata = { title: 'Tentang · DugonginBahasa' };

export default function AboutPage() {
  return (
    <InfoPage
      title="Tentang"
      intro="DugonginBahasa menemani kamu belajar ngomong bahasa asing, mulai dari kalimat yang benar-benar dipakai."
      sections={[
        {
          title: 'Isinya',
          body: (
            <p>
              Ada {COURSES.length} bahasa. Tiap kalimat punya cara baca dengan ejaan Indonesia, jadi kamu bisa langsung menirukan. Setelah itu ada soal arti, soal susun kata, dan latihan bicara.
            </p>
          ),
        },
        {
          title: 'Teman belajarnya',
          body: (
            <p>
              Nath, Jejes, Vanvan, Zazam, dan Dugong punya sifat dan suara sendiri. Pilih yang cocok di <InfoLink href="/settings">Pengaturan</InfoLink>.
            </p>
          ),
        },
        {
          title: 'Saudaranya, DugonginAja',
          body: <p>DugonginAja memutar lagu dengan lirik dan cara baca. Lagu yang kamu suka jadi bahan latihan juga.</p>,
        },
      ]}
    />
  );
}
