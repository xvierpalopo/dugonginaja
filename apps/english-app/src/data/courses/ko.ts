import type { UnitSeed } from './build';

export const KO_UNITS: readonly UnitSeed[] = [
  {
    slug: 'salam',
    level: 'A1',
    title: 'Salam & Kenalan',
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
];
