import type { PhraseSeed, UnitSeed } from './build';

/**
 * For learners who do not speak Indonesian. The spelling is the reading, and the sentence itself is the key
 * of its meaning in `messages/content.*.json`. `casual`: what people say to a friend.
 */
const spoken = (text: string, casual: string | null, tip?: string): PhraseSeed => [text, text, text, tip, casual ? { casual } : undefined];

export const ID_UNITS: readonly UnitSeed[] = [
  {
    slug: 'baca',
    level: 'A1',
    title: 'Bunyi & Ejaan',
    description: 'Baca persis seperti yang tertulis.',
    lessons: [
      {
        slug: 'vokal',
        title: 'Lima Vokal',
        summary: 'A, i, u, e, dan o.',
        phrases: [
          spoken('Apa ini?', null, 'Huruf “a” selalu berbunyi “a”, seperti di “apa”.'),
          spoken('Ibu saya di rumah.', null, '“I” dan “u” selalu pendek dan jelas.'),
          spoken('Satu, dua, tiga.', null),
        ],
      },
      {
        slug: 'c-j-y',
        title: 'C, J, dan Y',
        summary: 'Tiga huruf yang bunyinya tetap.',
        phrases: [
          spoken('Cuaca cerah.', null, '“C” selalu dibaca seperti di “cuaca”, tidak pernah “k” atau “s”.'),
          spoken('Jalan ini jauh.', null, '“J” dibaca dengan suara, seperti di “jalan”.'),
          spoken('Saya sangat yakin.', 'Aku yakin banget.'),
        ],
      },
      {
        slug: 'ng-ny-sy',
        title: 'NG, NY, dan SY',
        summary: 'Dua huruf, satu bunyi.',
        phrases: [
          spoken('Bunga ini wangi.', null, '“Ng” satu bunyi dari belakang mulut, tanpa “g”.'),
          spoken('Dia sedang menyanyi.', 'Dia lagi nyanyi.', '“Ny” satu bunyi, lidah menempel di langit-langit.'),
          spoken('Syarat ini penting.', null, '“Sy” dibaca seperti bisikan “sst” yang lembut.'),
        ],
      },
      {
        slug: 'dua-e',
        title: 'Dua Bunyi E',
        summary: 'Satu huruf, dua bunyi.',
        phrases: [
          spoken('Meja itu besar.', null, '“E” di “meja” jelas, “e” di “besar” hampir tidak terdengar.'),
          spoken('Enam ekor bebek.', null, '“E” di “enam” lemah, di “ekor” dan “bebek” jelas.'),
          spoken('Teman saya senang.', 'Temanku senang.'),
        ],
      },
      {
        slug: 'kata-ulang',
        title: 'Kata Ulang',
        summary: 'Diulang berarti banyak.',
        phrases: [
          spoken('Anak-anak bermain di luar.', 'Anak-anak main di luar.', 'Kata yang diulang biasanya berarti lebih dari satu.'),
          spoken('Kami berjalan pelan-pelan.', 'Kita jalan pelan-pelan.', 'Pengulangan juga bisa memperhalus cara.'),
          spoken('Mereka membeli buah-buahan.', 'Mereka beli buah.'),
        ],
      },
    ],
  },
  {
    slug: 'salam',
    level: 'A1',
    title: 'Salam & Perkenalan',
    description: 'Sapaan resmi dan sapaan ke teman.',
    lessons: [
      {
        slug: 'menyapa',
        title: 'Menyapa',
        summary: 'Dari rapat sampai tongkrongan.',
        phrases: [
          spoken('Selamat pagi, Bapak.', 'Pagi, Pak.', 'Ke teman, cukup “Pagi!”.'),
          spoken('Apa kabar Anda hari ini?', 'Gimana kabarnya hari ini?', '“Gimana” adalah versi pendek dari “bagaimana”.'),
          spoken('Sudah lama kita tidak bertemu.', 'Lama nggak ketemu, ya.', '“Nggak” dipakai di obrolan, “tidak” di tulisan resmi.'),
        ],
      },
      {
        slug: 'kenalan',
        title: 'Kenalan',
        summary: 'Nama, asal, dan pekerjaan.',
        phrases: [
          spoken('Nama saya Rani.', 'Aku Rani.', '“Saya” aman untuk siapa saja, “aku” untuk yang sudah akrab.'),
          spoken('Saya berasal dari Surabaya.', 'Aku dari Surabaya.'),
          spoken('Di mana Anda bekerja?', 'Kamu kerja di mana?', 'Di obrolan, kata tanyanya sering pindah ke belakang.'),
        ],
      },
      {
        slug: 'sopan-santun',
        title: 'Terima Kasih & Maaf',
        summary: 'Sopan tanpa terdengar kaku.',
        phrases: [
          spoken('Terima kasih atas bantuan Anda.', 'Makasih, ya, udah bantu.', '“Udah” adalah “sudah” yang diucapkan cepat.'),
          spoken('Mohon maaf atas keterlambatan saya.', 'Maaf, ya, aku telat.'),
          spoken('Permisi, bolehkah saya lewat?', 'Permisi, numpang lewat.'),
        ],
      },
      {
        slug: 'keluarga',
        title: 'Keluarga & Teman',
        summary: 'Kenalkan orang terdekatmu.',
        phrases: [
          spoken('Ini ibu saya.', 'Ini ibuku.'),
          spoken('Saya punya satu adik laki-laki.', 'Aku punya satu adik cowok.'),
          spoken('Kami berteman sejak kecil.', 'Kita temenan dari kecil.', '“Teman” artinya sahabat, “berteman” artinya saling bersahabat.'),
        ],
      },
    ],
  },
  {
    slug: 'harian',
    level: 'A2',
    title: 'Percakapan & Kalimat Harian',
    description: 'Di warung, di jalan, dan di kantor.',
    lessons: [
      {
        slug: 'pesan-makan',
        title: 'Pesan Makan',
        summary: 'Dari restoran sampai warung.',
        phrases: [
          spoken('Saya ingin memesan nasi goreng.', 'Mas, nasi gorengnya satu.', '“Mas” dan “Mbak” lazim untuk memanggil penjual.'),
          spoken('Apakah makanan ini pedas?', 'Ini pedas nggak?', '“Nggak” di akhir kalimat bisa menggantikan “apakah”.'),
          spoken('Tolong jangan terlalu manis.', 'Jangan manis-manis, ya.'),
        ],
      },
      {
        slug: 'keseharian',
        title: 'Hari Ini',
        summary: 'Kabar singkat ke teman.',
        phrases: [
          spoken('Apakah Anda sudah makan?', 'Udah makan belum?', 'Sering cuma sapaan, bukan ajakan makan.'),
          spoken('Saya sedang di perjalanan.', 'Aku lagi di jalan.', '“Lagi” di sini berarti “sedang”.'),
          spoken('Saya sangat lelah hari ini.', 'Capek banget hari ini.', '“Banget” artinya “sangat”, tapi letaknya di belakang.'),
        ],
      },
      {
        slug: 'tanya-arah',
        title: 'Tanya Arah & Harga',
        summary: 'Di halte, di pasar, di angkot.',
        phrases: [
          spoken('Di mana halte bus terdekat?', 'Halte bus yang deket di mana, ya?'),
          spoken('Berapa harga barang ini?', 'Ini berapaan?', '“Berapaan” dipakai saat menanyakan harga satuan.'),
          spoken('Tolong berhenti di depan.', 'Kiri depan, Bang.', '“Kiri” berarti minta menepi, karena angkot berhenti di sisi kiri.'),
        ],
      },
      {
        slug: 'kerja',
        title: 'Kerja & Kuliah',
        summary: 'Pesan resmi dan versi chat-nya.',
        phrases: [
          spoken('Mohon tunggu sebentar.', 'Bentar, ya.'),
          spoken('Bisakah rapatnya ditunda sebentar?', 'Rapatnya bisa diundur bentar nggak?'),
          spoken('Saya akan mengirimkan dokumennya besok.', 'Besok aku kirim, ya, filenya.'),
        ],
      },
      {
        slug: 'pendapat',
        title: 'Kasih Pendapat',
        summary: 'Setuju atau menolak dengan halus.',
        phrases: [
          spoken('Saya setuju dengan pendapat Anda.', 'Setuju banget.'),
          spoken('Menurut saya, ini kurang tepat.', 'Kayaknya ini kurang pas, deh.', '“Deh” di akhir membuat kalimat terdengar lebih lembut.'),
          spoken('Saya tidak mengetahui hal itu.', 'Wah, aku nggak tahu.'),
        ],
      },
    ],
  },
  {
    slug: 'populer',
    level: 'A2',
    title: 'Ekspresi Populer & Lirik',
    description: 'Ungkapan yang kamu dengar di film dan lagu.',
    lessons: [
      {
        slug: 'reaksi',
        title: 'Reaksi Spontan',
        summary: 'Kagum, kaget, dan tidak percaya.',
        phrases: [
          spoken('Keren sekali!', 'Keren banget!'),
          spoken('Apakah kamu serius?', 'Serius?'),
          spoken('Itu tidak mungkin.', 'Nggak mungkin!'),
        ],
      },
      {
        slug: 'semangat',
        title: 'Kasih Semangat',
        summary: 'Kalimat untuk teman yang lelah.',
        phrases: [
          spoken('Tetap semangat, ya!', 'Semangat!', '“Semangat” dipakai untuk menguatkan orang.'),
          spoken('Jangan khawatir.', 'Tenang aja.'),
          spoken('Ayo pergi bersama.', 'Yuk, bareng.'),
        ],
      },
      {
        slug: 'lirik-rindu',
        title: 'Kata Lirik: Rindu',
        summary: 'Kata yang sering muncul di lagu.',
        phrases: [
          spoken('Aku rindu kamu.', 'Aku kangen kamu.', '“Rindu” sering muncul di lagu, “kangen” di obrolan.'),
          spoken('Aku cinta kamu.', 'Aku sayang kamu.'),
          spoken('Tetaplah di sisiku.', 'Jangan ke mana-mana.'),
        ],
      },
      {
        slug: 'lirik-malam',
        title: 'Kata Lirik: Malam',
        summary: 'Malam, mimpi, dan rasa tenang.',
        phrases: [
          spoken('Malam ini indah.', 'Malam ini bagus banget.'),
          spoken('Aku bermimpi tentangmu.', 'Aku mimpiin kamu.'),
          spoken('Bersamamu, semua baik-baik saja.', 'Sama kamu, semuanya aman.'),
        ],
      },
    ],
  },
];
