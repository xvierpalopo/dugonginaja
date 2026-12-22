import type { UnitSeed } from './build';

export const JA_UNITS: readonly UnitSeed[] = [
  {
    slug: 'baca',
    level: 'A1',
    title: 'Hiragana & Katakana',
    description: 'Tiga jenis huruf, satu per satu.',
    lessons: [
      {
        slug: 'hiragana-vokal',
        title: 'Hiragana: Vokal',
        summary: 'あ, い, う, え, dan お.',
        ask: 'reading',
        phrases: [
          ['あお', 'ao', 'Biru.', '“あ” dibaca “a”, “お” dibaca “o”.'],
          ['いえ', 'ie', 'Rumah.', '“い” dibaca “i”, “え” dibaca “e”.'],
          ['いい|いえ', 'ii ie', 'Rumah yang bagus.', '“いい” dibaca panjang.'],
        ],
      },
      {
        slug: 'hiragana-konsonan',
        title: 'Hiragana: K, S, T',
        summary: 'く, さ, し, す, dan つ.',
        ask: 'reading',
        phrases: [
          ['すし', 'sushi', 'Sushi.', '“す” dibaca “su”, “し” dibaca “shi”.'],
          ['くつ', 'kutsu', 'Sepatu.', '“つ” dibaca “tsu”, bukan “tu”.'],
          ['あさ|の|そら', 'asa no sora', 'Langit pagi.', '“の” menghubungkan dua kata, seperti “milik”.'],
        ],
      },
      {
        slug: 'hiragana-kecil',
        title: 'Huruf Kecil & Bertanda',
        summary: 'っ, ゃ, dan tanda di pojok.',
        ask: 'reading',
        phrases: [
          ['がっこう', 'gakkoo', 'Sekolah.', '“っ” kecil berarti berhenti sebentar.'],
          ['でんしゃ', 'densha', 'Kereta.', '“ゃ” kecil menyatu dengan “し” jadi “sha”.'],
          ['きっぷ|を|ください', 'kippu o kudasai', 'Minta tiketnya, ya.', '“ぷ” dengan bulatan kecil dibaca “pu”.'],
        ],
      },
      {
        slug: 'katakana',
        title: 'Katakana Dasar',
        summary: 'Huruf untuk kata serapan.',
        ask: 'reading',
        phrases: [
          ['カメラ', 'kamera', 'Kamera.', 'Katakana dipakai untuk kata serapan.'],
          ['ケーキ', 'keeki', 'Kue.', 'Garis “ー” membuat vokal jadi panjang.'],
          ['アイス|を|ください', 'aisu o kudasai', 'Minta es krim, ya.'],
        ],
      },
      {
        slug: 'kanji',
        title: 'Kanji Pertama',
        summary: 'Satu huruf, satu arti.',
        ask: 'reading',
        phrases: [
          ['人', 'hito', 'Orang.', 'Bentuknya seperti orang yang berjalan.'],
          ['山', 'yama', 'Gunung.', 'Bentuknya tiga puncak gunung.'],
          ['日本|の|山', 'nihon no yama', 'Gunung di Jepang.', '“日” berarti matahari, “本” berarti asal.'],
        ],
      },
    ],
  },
  {
    slug: 'salam',
    level: 'A1',
    title: 'Salam & Perkenalan',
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
      {
        slug: 'keluarga',
        title: 'Keluarga & Teman',
        summary: 'Kenalkan orang terdekatmu.',
        phrases: [
          ['こちら|は|母|です', 'kochira wa haha desu', 'Ini ibu saya.', '“Haha” untuk ibu sendiri, “okaasan” untuk ibu orang lain.'],
          ['弟|が|一人|います', 'otooto ga hitori imasu', 'Saya punya satu adik laki-laki.'],
          ['私たち|は|友達|です', 'watashitachi wa tomodachi desu', 'Kami berteman.', '“Tomodachi” artinya teman.'],
        ],
      },
    ],
  },
  {
    slug: 'harian',
    level: 'A2',
    title: 'Percakapan & Kalimat Harian',
    description: 'Pesan minum, tanya arah, dan bikin janji.',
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
          ['すごい！', 'sugoi', 'Keren banget!', 'Bisa untuk kagum, bisa juga untuk kaget.'],
          ['本当|です|か', 'hontoo desu ka', 'Serius?'],
          ['まさか！', 'masaka', 'Nggak mungkin!'],
        ],
      },
      {
        slug: 'semangat',
        title: 'Kasih Semangat',
        summary: 'Kalimat untuk teman yang lelah.',
        phrases: [
          ['頑張って！', 'ganbatte', 'Semangat!'],
          ['大丈夫|だ|よ', 'daijoobu da yo', 'Nggak apa-apa, kok.'],
          ['一緒|に|行こう', 'issho ni ikoo', 'Ayo pergi bareng.'],
        ],
      },
      {
        slug: 'lirik-rindu',
        title: 'Kata Lirik: Rindu',
        summary: 'Kata yang sering muncul di lagu.',
        phrases: [
          ['会いたい', 'aitai', 'Aku kangen.', 'Arti harfiahnya “ingin bertemu”.'],
          ['大好き|だ|よ', 'daisuki da yo', 'Aku suka banget sama kamu.'],
          ['ずっと|そば|に|いて', 'zutto soba ni ite', 'Tetaplah di sisiku.'],
        ],
      },
      {
        slug: 'lirik-malam',
        title: 'Kata Lirik: Malam',
        summary: 'Malam, mimpi, dan rasa tenang.',
        phrases: [
          ['今夜', 'konya', 'Malam ini.'],
          ['夢|を|見て|いる', 'yume o mite iru', 'Aku sedang bermimpi.', '“Yume” artinya mimpi.'],
          ['君|と|なら|大丈夫', 'kimi to nara daijoobu', 'Bersamamu, semua baik-baik saja.'],
        ],
      },
    ],
  },
];
