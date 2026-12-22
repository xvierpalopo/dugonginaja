import type { UnitSeed } from './build';

export const JA_UNITS: readonly UnitSeed[] = [
  {
    slug: 'salam',
    level: 'A1',
    title: 'Salam & Kenalan',
    description: 'Sapaan sopan untuk obrolan pertama.',
    lessons: [
      {
        slug: 'menyapa',
        title: 'Menyapa',
        summary: 'Salam dan tanya kabar.',
        phrases: [
          ['こんにちは', 'konnichiwa', 'Halo.', 'Dipakai dari siang sampai sore.'],
          ['おはよう|ございます', 'ohayoo gozaimasu', 'Selamat pagi.', 'Huruf “o” di akhir “ohayoo” dibaca agak panjang.'],
          ['お元気|です|か', 'ogenki desu ka', 'Apa kabar?', '“Desu” sering terdengar seperti “des”.'],
        ],
      },
      {
        slug: 'kenalan',
        title: 'Kenalan',
        summary: 'Sebut nama dan asalmu.',
        phrases: [
          ['お名前|は|何|です|か', 'onamae wa nan desu ka', 'Siapa namamu?'],
          ['私|は|サラ|です', 'watashi wa sara desu', 'Saya Sara.', 'Huruf は di sini dibaca “wa”, bukan “ha”.'],
          ['インドネシア|から|来ました', 'indoneshia kara kimashita', 'Saya datang dari Indonesia.'],
        ],
      },
      {
        slug: 'sopan-santun',
        title: 'Terima Kasih & Maaf',
        summary: 'Kata sopan yang paling sering dipakai.',
        phrases: [
          ['ありがとう|ございます', 'arigatoo gozaimasu', 'Terima kasih.'],
          ['すみません', 'sumimasen', 'Permisi.', 'Bisa juga dipakai untuk minta maaf.'],
          ['遅れて|ごめんなさい', 'okurete gomennasai', 'Maaf, saya telat.'],
        ],
      },
    ],
  },
  {
    slug: 'harian',
    level: 'A1',
    title: 'Makan & Keseharian',
    description: 'Pesan minum dan cerita soal harimu.',
    lessons: [
      {
        slug: 'di-kafe',
        title: 'Di Kafe',
        summary: 'Pesan sampai minta tagihan.',
        phrases: [
          ['水|を|ください', 'mizu o kudasai', 'Minta air, ya.', '“Kudasai” artinya “tolong beri saya”.'],
          ['コーヒー|を|一つ|お願いします', 'koohii o hitotsu onegaishimasu', 'Kopi satu, ya.'],
          ['お会計|を|お願いします', 'okaikee o onegaishimasu', 'Minta tagihannya, ya.'],
        ],
      },
      {
        slug: 'keseharian',
        title: 'Hari Ini',
        summary: 'Cuaca, lapar, dan kebiasaan.',
        phrases: [
          ['お腹|が|すきました', 'onaka ga sukimashita', 'Saya lapar.'],
          ['今日|は|暑い|です|ね', 'kyoo wa atsui desu ne', 'Hari ini panas, ya.', '“Ne” di akhir mirip “ya?” dalam bahasa kita.'],
          ['毎日|日本語|を|勉強します', 'mainichi nihongo o benkyooshimasu', 'Saya belajar bahasa Jepang setiap hari.'],
        ],
      },
    ],
  },
  {
    slug: 'jalan-jalan',
    level: 'A2',
    title: 'Jalan-Jalan & Ngobrol',
    description: 'Tanya arah, bikin janji, dan beri pendapat.',
    lessons: [
      {
        slug: 'tanya-arah',
        title: 'Tanya Arah & Harga',
        summary: 'Cari stasiun dan tanya harga.',
        phrases: [
          ['駅|は|どこ|です|か', 'eki wa doko desu ka', 'Stasiun di mana?', '“Doko” artinya di mana.'],
          ['これ|は|いくら|です|か', 'kore wa ikura desu ka', 'Ini berapa harganya?'],
          ['右|に|曲がって|ください', 'migi ni magatte kudasai', 'Tolong belok kanan.'],
        ],
      },
      {
        slug: 'bikin-janji',
        title: 'Bikin Janji',
        summary: 'Atur waktu ketemu.',
        phrases: [
          ['明日|時間|が|あります|か', 'ashita jikan ga arimasu ka', 'Besok ada waktu?'],
          ['三時|に|会いましょう', 'sanji ni aimashoo', 'Ketemu jam tiga, yuk.'],
          ['少し|遅れます', 'sukoshi okuremasu', 'Saya agak telat.', '“Sukoshi” sering terdengar seperti “skoshi”.'],
        ],
      },
      {
        slug: 'pendapat',
        title: 'Kasih Pendapat',
        summary: 'Setuju, suka, atau minta diulang.',
        phrases: [
          ['私|も|そう|思います', 'watashi mo soo omoimasu', 'Menurut saya juga begitu.'],
          ['ゆっくり|話して|ください', 'yukkuri hanashite kudasai', 'Tolong bicara pelan-pelan.'],
          ['この|歌|が|好き|です', 'kono uta ga suki desu', 'Saya suka lagu ini.', '“Uta” artinya lagu.'],
        ],
      },
    ],
  },
];
