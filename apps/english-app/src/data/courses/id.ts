import type { UnitSeed } from './build';

/** Text is the standard form, reading is what people actually say, meaning is when to use it. */
export const ID_UNITS: readonly UnitSeed[] = [
  {
    slug: 'salam',
    level: 'A1',
    title: 'Salam & Kenalan',
    description: 'Bedakan sapaan resmi dan sapaan ke teman.',
    lessons: [
      {
        slug: 'menyapa',
        title: 'Menyapa',
        summary: 'Dari rapat sampai tongkrongan.',
        phrases: [
          ['Selamat pagi, Bapak.', 'Pagi, Pak.', 'Menyapa orang yang lebih tua.', 'Ke teman, cukup “Pagi!”.'],
          ['Apa kabar Anda hari ini?', 'Gimana kabarnya hari ini?', 'Menanyakan kabar.', '“Gimana” adalah versi pendek dari “bagaimana”.'],
          ['Sudah lama kita tidak bertemu.', 'Lama nggak ketemu, ya.', 'Bertemu teman lama.', '“Nggak” dipakai di obrolan, “tidak” di tulisan resmi.'],
        ],
      },
      {
        slug: 'kenalan',
        title: 'Kenalan',
        summary: 'Nama, asal, dan pekerjaan.',
        phrases: [
          ['Nama saya Rani.', 'Aku Rani.', 'Memperkenalkan diri.', '“Saya” aman untuk siapa saja, “aku” untuk yang sudah akrab.'],
          ['Saya berasal dari Surabaya.', 'Aku dari Surabaya.', 'Menyebut kota asal.'],
          ['Di mana Anda bekerja?', 'Kamu kerja di mana?', 'Menanyakan pekerjaan.', 'Di obrolan, kata tanyanya sering pindah ke belakang.'],
        ],
      },
      {
        slug: 'sopan-santun',
        title: 'Terima Kasih & Maaf',
        summary: 'Sopan tanpa terdengar kaku.',
        phrases: [
          ['Terima kasih atas bantuan Anda.', 'Makasih, ya, udah bantu.', 'Setelah ditolong orang.', '“Udah” adalah “sudah” yang diucapkan cepat.'],
          ['Mohon maaf atas keterlambatan saya.', 'Maaf, ya, aku telat.', 'Datang terlambat.'],
          ['Permisi, bolehkah saya lewat?', 'Permisi, numpang lewat.', 'Melewati orang yang sedang duduk atau berdiri.'],
        ],
      },
    ],
  },
  {
    slug: 'harian',
    level: 'A1',
    title: 'Makan & Keseharian',
    description: 'Kalimat di warung, di rumah, dan di jalan.',
    lessons: [
      {
        slug: 'pesan-makan',
        title: 'Pesan Makan',
        summary: 'Dari restoran sampai warung.',
        phrases: [
          ['Saya ingin memesan nasi goreng.', 'Mas, nasi gorengnya satu.', 'Memesan makanan.', '“Mas” dan “Mbak” lazim untuk memanggil penjual.'],
          ['Apakah makanan ini pedas?', 'Ini pedas nggak?', 'Bertanya sebelum memesan.', '“Nggak” di akhir kalimat bisa menggantikan “apakah”.'],
          ['Tolong jangan terlalu manis.', 'Jangan manis-manis, ya.', 'Memesan minuman.'],
        ],
      },
      {
        slug: 'keseharian',
        title: 'Hari Ini',
        summary: 'Kabar singkat ke teman.',
        phrases: [
          ['Apakah Anda sudah makan?', 'Udah makan belum?', 'Basa-basi yang ramah.', 'Sering cuma sapaan, bukan ajakan makan.'],
          ['Saya sedang di perjalanan.', 'Aku lagi di jalan.', 'Memberi kabar posisi.', '“Lagi” di sini berarti “sedang”.'],
          ['Saya sangat lelah hari ini.', 'Capek banget hari ini.', 'Bercerita setelah beraktivitas.', '“Banget” artinya “sangat”, tapi letaknya di belakang.'],
        ],
      },
    ],
  },
  {
    slug: 'jalan-kerja',
    level: 'A2',
    title: 'Jalan-Jalan & Kerja',
    description: 'Tanya arah, atur rapat, dan beri pendapat.',
    lessons: [
      {
        slug: 'tanya-arah',
        title: 'Tanya Arah & Harga',
        summary: 'Di halte, di pasar, di angkot.',
        phrases: [
          ['Di mana halte bus terdekat?', 'Halte bus yang deket di mana, ya?', 'Mencari halte.'],
          ['Berapa harga barang ini?', 'Ini berapaan?', 'Belanja di pasar.', '“Berapaan” dipakai saat menanyakan harga satuan.'],
          ['Tolong berhenti di depan.', 'Kiri depan, Bang.', 'Turun dari angkot.', '“Kiri” berarti minta menepi, karena angkot berhenti di sisi kiri.'],
        ],
      },
      {
        slug: 'kerja',
        title: 'Kerja & Kuliah',
        summary: 'Pesan resmi dan versi chat-nya.',
        phrases: [
          ['Mohon tunggu sebentar.', 'Bentar, ya.', 'Meminta orang menunggu.'],
          ['Bisakah rapatnya ditunda sebentar?', 'Rapatnya bisa diundur bentar nggak?', 'Mengatur ulang jadwal.'],
          ['Saya akan mengirimkan dokumennya besok.', 'Besok aku kirim, ya, filenya.', 'Menjanjikan kiriman.'],
        ],
      },
      {
        slug: 'pendapat',
        title: 'Kasih Pendapat',
        summary: 'Setuju atau menolak dengan halus.',
        phrases: [
          ['Saya setuju dengan pendapat Anda.', 'Setuju banget.', 'Mendukung ide orang.'],
          ['Menurut saya, ini kurang tepat.', 'Kayaknya ini kurang pas, deh.', 'Tidak setuju dengan halus.', '“Deh” di akhir membuat kalimat terdengar lebih lembut.'],
          ['Saya tidak mengetahui hal itu.', 'Wah, aku nggak tahu.', 'Mengaku belum tahu.'],
        ],
      },
    ],
  },
];
