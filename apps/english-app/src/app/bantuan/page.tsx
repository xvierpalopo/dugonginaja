import type { Metadata } from 'next';
import { InfoLink, InfoPage } from '@/components/InfoPage';

export const metadata: Metadata = { title: 'Bantuan · DugonginBahasa' };

export default function HelpPage() {
  return (
    <InfoPage
      title="Bantuan"
      intro="Jawaban untuk masalah yang paling sering muncul."
      sections={[
        {
          title: 'Suaranya tidak keluar',
          body: (
            <p>
              Cek volume dan mode senyap ponselmu. Kalau tulisannya “suara belum ada”, pasang suara untuk bahasa itu di pengaturan perangkat, bagian pengucapan teks. Setelah itu muat ulang halaman ini.
            </p>
          ),
        },
        {
          title: 'Semua teman terdengar mirip',
          body: <p>Tiap teman memakai suara yang ada di perangkatmu. Kalau bahasa itu cuma punya satu suara, kami membedakannya lewat tinggi nada dan tempo. Di Edge, tinggi nadanya bisa sama.</p>,
        },
        {
          title: 'Mikrofon tidak mendengar',
          body: <p>Izinkan mikrofon untuk situs ini di browser. Kalau browsermu belum bisa menilai ucapan, kamu tetap bisa merekam suaramu dan membandingkannya dengan contoh. Penilaian otomatis jalan di Chrome dan Safari.</p>,
        },
        {
          title: 'Ganti ponsel',
          body: (
            <p>
              Buka <InfoLink href="/settings#progres">Pengaturan</InfoLink>, unduh cadangan, lalu pulihkan di ponsel baru. XP, streak, dan liga ikut pindah.
            </p>
          ),
        },
      ]}
    />
  );
}
