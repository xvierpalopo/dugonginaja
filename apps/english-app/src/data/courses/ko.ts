import type { UnitSeed } from './build';

export const KO_UNITS: readonly UnitSeed[] = [
  {
    slug: 'baca',
    level: 'A1',
    title: 'Cara Baca Hangul',
    description: 'Dari satu huruf sampai satu kalimat.',
    lessons: [
      {
        slug: 'vokal',
        title: 'Vokal Dasar',
        summary: 'ㅏ, ㅣ, ㅗ, ㅜ, dan ㅠ.',
        ask: 'reading',
        phrases: [
          ['아이', 'ai', 'Anak.', '“ㅏ” dibaca “a”, “ㅣ” dibaca “i”.'],
          ['오이', 'oi', 'Timun.', '“ㅗ” dibaca “o”. Huruf “ㅇ” di depan tidak berbunyi.'],
          ['우유 있어요?', 'uyu issoyo', 'Ada susu?', '“ㅜ” dibaca “u”, “ㅠ” dibaca “yu”.'],
        ],
      },
      {
        slug: 'konsonan',
        title: 'Konsonan Dasar',
        summary: 'ㄱ, ㄴ, ㄷ, ㄹ, ㅁ, ㅂ, dan ㅅ.',
        ask: 'reading',
        phrases: [
          ['나무', 'namu', 'Pohon.', '“ㄴ” berbunyi “n”, “ㅁ” berbunyi “m”.'],
          ['바다', 'bada', 'Laut.', '“ㅂ” berbunyi “b”, “ㄷ” berbunyi “d”.'],
          ['가수 노래', 'gasu nore', 'Lagu penyanyi.', '“ㄱ” berbunyi “g”, “ㅅ” berbunyi “s”, “ㄹ” berbunyi “r”.'],
        ],
      },
      {
        slug: 'huruf-bawah',
        title: 'Huruf di Bawah',
        summary: 'Konsonan yang menutup suku kata.',
        ask: 'reading',
        phrases: [
          ['한국', 'hanguk', 'Korea.', 'Huruf di bawah menutup suku kata: “han”, lalu “guk”.'],
          ['사랑', 'sarang', 'Cinta.', '“ㅇ” di bawah dibaca “ng”.'],
          ['밥 먹어요', 'bap mogoyo', 'Saya makan.', '“ㅂ” di bawah dibaca “p” dengan bibir menutup.'],
        ],
      },
      {
        slug: 'bunyi-kembar',
        title: 'Bunyi Tegang',
        summary: 'ㅋ, ㅍ, ㅃ, dan ㅉ.',
        ask: 'reading',
        phrases: [
          ['커피', 'kopi', 'Kopi.', '“ㅋ” dan “ㅍ” diucapkan dengan embusan napas.'],
          ['오빠', 'oppa', 'Kakak laki-laki.', '“ㅃ” ditekan tanpa embusan napas. Kata ini dipakai perempuan.'],
          ['진짜 예뻐요', 'jinca yeppoyo', 'Cantik sekali.', '“ㅉ” terdengar seperti “c” yang ditekan.'],
        ],
      },
      {
        slug: 'bunyi-sambung',
        title: 'Bunyi yang Menyambung',
        summary: 'Huruf bawah pindah ke depan.',
        ask: 'reading',
        phrases: [
          ['음악', 'eumak', 'Musik.', 'Huruf bawah pindah ke suku kata berikutnya: “eu-mak”.'],
          ['한국어', 'hangugo', 'Bahasa Korea.', '“Guk” dan “o” menyambung jadi “gu-go”.'],
          ['같이 가요', 'gachi gayo', 'Ayo pergi bareng.', '“ㅌ” sebelum “ㅣ” berubah jadi “ch”.'],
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
        summary: 'Halo dan tanya kabar.',
        phrases: [
          ['안녕하세요', 'annyonghaseyo', 'Halo.', 'Sopan, bisa dipakai pagi sampai malam.'],
          ['잘 지내요?', 'jal jineyo', 'Kabarmu baik?', 'Nada naik di akhir bikin kalimat ini jadi pertanyaan.'],
          ['만나서 반가워요', 'mannaso bangawoyo', 'Senang bertemu denganmu.'],
        ],
      },
      {
        slug: 'kenalan',
        title: 'Kenalan',
        summary: 'Sebut nama dan asalmu.',
        phrases: [
          ['이름이 뭐예요?', 'ireumi mwoyeyo', 'Siapa namamu?'],
          ['제 이름은 사라예요', 'je ireumeun sarayeyo', 'Nama saya Sara.', '“Yeyo” di akhir kira-kira berarti “adalah”.'],
          ['저는 인도네시아 사람이에요', 'joneun indonesia saramieyo', 'Saya orang Indonesia.'],
        ],
      },
      {
        slug: 'sopan-santun',
        title: 'Terima Kasih & Maaf',
        summary: 'Kata sopan yang paling sering dipakai.',
        phrases: [
          ['정말 감사합니다', 'jongmal gamsahamnida', 'Terima kasih banyak.'],
          ['괜찮아요', 'gwenchanayo', 'Tidak apa-apa.', 'Bisa juga berarti “tidak usah, terima kasih”.'],
          ['늦어서 죄송합니다', 'neujoso jwesonghamnida', 'Maaf, saya terlambat.'],
        ],
      },
      {
        slug: 'keluarga',
        title: 'Keluarga & Teman',
        summary: 'Kenalkan orang terdekatmu.',
        phrases: [
          ['이분은 저희 어머니예요', 'ibuneun johi omoniyeyo', 'Ini ibu saya.'],
          ['남동생이 한 명 있어요', 'namdongsengi han myong issoyo', 'Saya punya satu adik laki-laki.'],
          ['우리는 친구예요', 'urineun chinguyeyo', 'Kami berteman.', '“Chingu” artinya teman.'],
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
          ['물 좀 주세요', 'mul jom juseyo', 'Minta air, ya.', '“Juseyo” artinya “tolong beri saya”.'],
          ['아메리카노 한 잔 주세요', 'amerikano han jan juseyo', 'Minta satu gelas americano.'],
          ['계산해 주세요', 'gyesanhe juseyo', 'Minta tagihannya, ya.'],
        ],
      },
      {
        slug: 'keseharian',
        title: 'Hari Ini',
        summary: 'Cuaca, lapar, dan kebiasaan.',
        phrases: [
          ['지금 배가 고파요', 'jigeum bega gopayo', 'Sekarang saya lapar.'],
          ['오늘 날씨가 좋아요', 'oneul nalssiga joayo', 'Cuaca hari ini bagus.', '“Oneul” artinya hari ini.'],
          ['저는 매일 한국어를 공부해요', 'joneun meil hangugoreul gongbuheyo', 'Saya belajar bahasa Korea setiap hari.'],
        ],
      },
      {
        slug: 'tanya-arah',
        title: 'Tanya Arah & Harga',
        summary: 'Cari stasiun dan tanya harga.',
        phrases: [
          ['이거 얼마예요?', 'igo olmayeyo', 'Ini berapa harganya?'],
          ['지하철역이 어디예요?', 'jihachollyogi odiyeyo', 'Stasiun kereta bawah tanah di mana?', '“Odi” artinya di mana.'],
          ['여기에서 얼마나 걸려요?', 'yogieso olmana gollyoyo', 'Dari sini berapa lama?'],
        ],
      },
      {
        slug: 'bikin-janji',
        title: 'Bikin Janji',
        summary: 'Atur waktu ketemu.',
        phrases: [
          ['내일 시간 있어요?', 'neil sigan issoyo', 'Besok ada waktu?'],
          ['세 시에 만나요', 'se sie mannayo', 'Ketemu jam tiga, ya.'],
          ['조금 늦을 것 같아요', 'jogeum neujeul got gatayo', 'Kayaknya saya agak telat.'],
        ],
      },
      {
        slug: 'pendapat',
        title: 'Kasih Pendapat',
        summary: 'Setuju, suka, atau minta diulang.',
        phrases: [
          ['저도 그렇게 생각해요', 'jodo geuroke senggakeyo', 'Menurut saya juga begitu.'],
          ['천천히 말해 주세요', 'chonchonhi malhe juseyo', 'Tolong bicara pelan-pelan.'],
          ['이 노래 정말 좋아요', 'i nore jongmal joayo', 'Lagu ini bagus sekali.', '“Nore” artinya lagu.'],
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
          ['대박!', 'debak', 'Keren banget!', 'Dipakai saat kaget atau kagum.'],
          ['진짜요?', 'jincayo', 'Serius?'],
          ['말도 안 돼요', 'maldo an dweyo', 'Nggak mungkin.'],
        ],
      },
      {
        slug: 'semangat',
        title: 'Kasih Semangat',
        summary: 'Kalimat untuk teman yang lelah.',
        phrases: [
          ['파이팅!', 'paiting', 'Semangat!', 'Dari kata Inggris “fighting”.'],
          ['힘내세요', 'himneseyo', 'Yang kuat, ya.'],
          ['걱정하지 마세요', 'gokjonghaji maseyo', 'Jangan khawatir.'],
        ],
      },
      {
        slug: 'lirik-rindu',
        title: 'Kata Lirik: Rindu',
        summary: 'Kata yang sering muncul di lagu.',
        phrases: [
          ['보고 싶어요', 'bogo sipoyo', 'Aku kangen.', 'Sering muncul di lagu balada Korea.'],
          ['사랑해요', 'sarangheyo', 'Aku cinta kamu.'],
          ['내 곁에 있어 줘', 'ne gyote isso jwo', 'Tetaplah di sisiku.'],
        ],
      },
      {
        slug: 'lirik-malam',
        title: 'Kata Lirik: Malam',
        summary: 'Malam, mimpi, dan rasa tenang.',
        phrases: [
          ['오늘 밤', 'oneul bam', 'Malam ini.'],
          ['꿈을 꿔요', 'kumeul kwoyo', 'Aku bermimpi.', '“Kum” artinya mimpi.'],
          ['너와 함께라면 괜찮아', 'nowa hamkeramyon gwenchana', 'Bersamamu, semua baik-baik saja.'],
        ],
      },
    ],
  },
];
