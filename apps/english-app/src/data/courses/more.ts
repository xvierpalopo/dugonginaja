import type { CourseId } from '@/lib/types';
import type { LessonSeed, PhraseSeed, UnitSeed } from './build';

type Three = readonly [PhraseSeed, PhraseSeed, PhraseSeed];

/** Starter pack: one unit with three lessons that build on each other. */
function starterPack(greet: Three, polite: Three, ask: Three): readonly UnitSeed[] {
  const lessons: readonly LessonSeed[] = [
    { slug: 'menyapa', title: 'Menyapa', summary: 'Halo, kabar, dan nama.', phrases: greet },
    { slug: 'sopan-santun', title: 'Sopan Santun', summary: 'Terima kasih, maaf, dan tolong.', phrases: polite },
    { slug: 'bertanya', title: 'Pesan & Tanya', summary: 'Pesan kopi, tanya harga dan tempat.', phrases: ask },
  ];
  return [
    {
      slug: 'awal',
      level: 'A1',
      title: 'Paket Awal',
      description: 'Sembilan kalimat untuk hari pertama.',
      lessons,
    },
  ];
}

/** French, Spanish, German and Italian readings match the reading engine (tests/readings.test.mjs). */
export const MORE_UNITS: Record<Exclude<CourseId, 'en' | 'ko' | 'ja' | 'id'>, readonly UnitSeed[]> = {
  fr: starterPack(
    [
      ['Bonjour, ça va ?', 'bongzur sa va', 'Halo, apa kabar?', 'Huruf “ç” dibaca seperti “s”.'],
      ["Je m'appelle Sara.", 'ze mapel sara', 'Nama saya Sara.'],
      ['Enchanté de vous connaître.', 'angsyangte de vu konetr', 'Senang berkenalan dengan Anda.'],
    ],
    [
      ['Merci beaucoup.', 'mersi boku', 'Terima kasih banyak.', 'Huruf “p” di akhir “beaucoup” tidak dibaca.'],
      ['Excusez-moi, monsieur.', 'ekskyuze mwa mesyeu', 'Permisi, Pak.'],
      ["Parlez plus lentement, s'il vous plaît.", 'parle plyu langtmang sil vu ple', 'Tolong bicara lebih pelan.'],
    ],
    [
      ['Je voudrais un café.', 'ze vudrez eng kafe', 'Saya mau satu kopi.'],
      ["C'est combien ?", 'se kongbyeng', 'Berapa harganya?'],
      ['Où est la gare ?', 'u e la gar', 'Stasiun di mana?', 'Huruf di akhir “est” tidak dibaca.'],
    ]
  ),
  es: starterPack(
    [
      ['Hola, ¿cómo estás?', 'ola komo estas', 'Halo, apa kabar?', 'Huruf “h” di awal kata tidak dibaca.'],
      ['Me llamo Sara.', 'me lyamo sara', 'Nama saya Sara.', 'Huruf “ll” dibaca seperti “ly”.'],
      ['Mucho gusto en conocerte.', 'muco gusto en konoserte', 'Senang berkenalan denganmu.'],
    ],
    [
      ['Muchas gracias.', 'mucas grasias', 'Terima kasih banyak.'],
      ['Perdón, no entiendo.', 'perdon no entiendo', 'Maaf, saya tidak mengerti.'],
      ['Más despacio, por favor.', 'mas despasio por fabor', 'Tolong lebih pelan.'],
    ],
    [
      ['Quiero un café, por favor.', 'kiero un kafe por fabor', 'Saya mau satu kopi.', 'Huruf “qu” dibaca seperti “k”.'],
      ['¿Cuánto cuesta esto?', 'kuanto kuesta esto', 'Ini berapa harganya?'],
      ['¿Dónde está el baño?', 'donde esta el banyo', 'Toilet di mana?', 'Huruf “ñ” dibaca seperti “ny”.'],
    ]
  ),
  de: starterPack(
    [
      ["Hallo, wie geht's?", 'halo vi gets', 'Halo, apa kabar?', 'Huruf “w” dibaca seperti “v”.'],
      ['Ich heiße Sara.', 'ikh haise zara', 'Nama saya Sara.', 'Huruf “ß” dibaca seperti “s”.'],
      ['Freut mich, Sie kennenzulernen.', 'froit mikh zi kenentsulernen', 'Senang berkenalan dengan Anda.'],
    ],
    [
      ['Vielen Dank.', 'filen dangk', 'Terima kasih banyak.', 'Huruf “v” di sini dibaca seperti “f”.'],
      ['Entschuldigung, darf ich vorbei?', 'entsyuldigung darf ikh forbai', 'Permisi, boleh saya lewat?'],
      ['Bitte sprechen Sie langsam.', 'bite syprekhen zi langzam', 'Tolong bicara pelan-pelan.'],
    ],
    [
      ['Ich möchte einen Kaffee.', 'ikh meukhte ainen kafe', 'Saya mau satu kopi.'],
      ['Was kostet das?', 'vas kostet das', 'Berapa harganya?'],
      ['Wo ist der Bahnhof?', 'vo ist der banhof', 'Stasiun di mana?'],
    ]
  ),
  zh: starterPack(
    [
      ['你好', 'nihau', 'Halo.', 'Nada “ni” naik, lalu “hau” turun dan naik lagi.'],
      ['你|好|吗？', 'ni hau ma', 'Apa kabar?', 'Tambahan “ma” di akhir membuat kalimat jadi pertanyaan.'],
      ['我|叫|莎拉', 'wo jyau syala', 'Nama saya Sara.'],
    ],
    [
      ['谢谢|你', 'syesye ni', 'Terima kasih.'],
      ['对不起', 'dweibuchi', 'Maaf.'],
      ['请|说|慢|一点', 'ching sywo man yidyan', 'Tolong bicara lebih pelan.', '“Man” artinya pelan.'],
    ],
    [
      ['我|要|一杯|咖啡', 'wo yau yibei kafei', 'Saya mau satu kopi.'],
      ['这个|多少|钱？', 'jege dwosyau chyan', 'Ini berapa harganya?', '“Chyan” artinya uang.'],
      ['车站|在|哪里？', 'chejan zai nali', 'Stasiun di mana?'],
    ]
  ),
  it: starterPack(
    [
      ['Ciao, come stai?', 'cao kome stai', 'Halo, apa kabar?', '“Ciao” bisa berarti halo, bisa juga dadah.'],
      ['Mi chiamo Sara.', 'mi kyamo sara', 'Nama saya Sara.', 'Huruf “ch” dibaca seperti “k”.'],
      ['Piacere di conoscerti.', 'pyacere di konosyerti', 'Senang berkenalan denganmu.'],
    ],
    [
      ['Grazie mille.', 'gratsye mille', 'Terima kasih banyak.'],
      ['Scusi, non capisco.', 'skuzi non kapisko', 'Maaf, saya tidak mengerti.'],
      ['Può parlare più piano?', 'puo parlare pyu pyano', 'Bisa bicara lebih pelan?'],
    ],
    [
      ['Vorrei un caffè, per favore.', 'vorrei un kaffe per favore', 'Saya mau satu kopi.'],
      ['Quanto costa questo?', 'kwanto kosta kwesto', 'Ini berapa harganya?'],
      ["Dov'è la stazione?", 'dove la statsione', 'Stasiun di mana?'],
    ]
  ),
  ar: starterPack(
    [
      ['مرحبًا', 'marhaban', 'Halo.', 'Tulisan Arab dibaca dari kanan ke kiri.'],
      ['كيف حالك؟', 'kaifa haluk', 'Apa kabar?'],
      ['اسمي سارة', 'ismi sara', 'Nama saya Sara.'],
    ],
    [
      ['شكرًا جزيلًا', 'syukran jazilan', 'Terima kasih banyak.'],
      ['عفوًا، لا أفهم', 'afwan la afham', 'Maaf, saya tidak mengerti.', '“La” artinya tidak.'],
      ['تكلم ببطء من فضلك', 'takallam bibut min fadlik', 'Tolong bicara pelan-pelan.'],
    ],
    [
      ['أريد قهوة من فضلك', 'urid qahwa min fadlik', 'Saya mau kopi.', '“Qahwa” artinya kopi. Huruf “q”-nya keluar dari pangkal lidah.'],
      ['بكم هذا؟', 'bikam hadza', 'Ini berapa harganya?'],
      ['أين المحطة؟', 'aina al-mahattah', 'Stasiun di mana?'],
    ]
  ),
  ru: starterPack(
    [
      ['Привет, как дела?', 'privyet kak dila', 'Halo, apa kabar?', 'Dipakai ke teman, bukan ke atasan.'],
      ['Меня зовут Сара.', 'minya zavut sara', 'Nama saya Sara.'],
      ['Очень приятно.', 'ochin priyatna', 'Senang berkenalan.'],
    ],
    [
      ['Большое спасибо.', 'balsyoye spasiba', 'Terima kasih banyak.', 'Huruf “o” yang tidak ditekan terdengar seperti “a”.'],
      ['Извините, я не понимаю.', 'izvinite ya ni panimayu', 'Maaf, saya tidak mengerti.'],
      ['Говорите медленнее, пожалуйста.', 'gavarite myedlineye pazyalusta', 'Tolong bicara lebih pelan.'],
    ],
    [
      ['Один кофе, пожалуйста.', 'adin kofye pazyalusta', 'Minta satu kopi, ya.'],
      ['Сколько это стоит?', 'skolka eta stoit', 'Ini berapa harganya?'],
      ['Где здесь метро?', 'gdye zdyes mitro', 'Stasiun metro di mana?', '“Gdye” artinya di mana.'],
    ]
  ),
  th: starterPack(
    [
      ['สวัสดี|ค่ะ', 'sawatdi kha', 'Halo.', 'Perempuan menutup kalimat dengan “kha”, laki-laki dengan “khrap”.'],
      ['สบายดี|ไหม', 'sabaidi mai', 'Apa kabar?', '“Mai” di akhir membuat kalimat jadi pertanyaan.'],
      ['ฉัน|ชื่อ|ซาร่า', 'chan cheu sara', 'Nama saya Sara.'],
    ],
    [
      ['ขอบคุณ|มาก|ค่ะ', 'khopkhun mak kha', 'Terima kasih banyak.'],
      ['ขอโทษ|ค่ะ', 'khothot kha', 'Maaf.'],
      ['พูด|ช้าๆ|หน่อย', 'phut chacha noi', 'Tolong bicara pelan-pelan.', '“Cha” artinya pelan, diulang supaya lebih halus.'],
    ],
    [
      ['ขอ|กาแฟ|หนึ่ง|แก้ว', 'kho kafae neung kaeo', 'Minta satu gelas kopi.'],
      ['อันนี้|เท่าไหร่', 'anni thaorai', 'Ini berapa harganya?'],
      ['ห้องน้ำ|อยู่|ที่ไหน', 'hongnam yu thinai', 'Toilet di mana?', '“Thinai” artinya di mana.'],
    ]
  ),
  pt: starterPack(
    [
      ['Oi, tudo bem?', 'oi tudu beng', 'Halo, apa kabar?', 'Huruf “o” di akhir kata sering terdengar seperti “u”.'],
      ['Meu nome é Sara.', 'meu nomi e sara', 'Nama saya Sara.'],
      ['Prazer em conhecer você.', 'prazer eng konyeser vose', 'Senang berkenalan denganmu.'],
    ],
    [
      ['Muito obrigado.', 'muintu obrigadu', 'Terima kasih banyak.', 'Perempuan bilang “obrigada”.'],
      ['Desculpe, não entendi.', 'deskuwpi naung entenji', 'Maaf, saya tidak mengerti.'],
      ['Fale mais devagar, por favor.', 'fali mais devagar por favor', 'Tolong bicara lebih pelan.'],
    ],
    [
      ['Eu queria um café.', 'eu keria ung kafe', 'Saya mau satu kopi.'],
      ['Quanto custa isso?', 'kuantu kusta isu', 'Ini berapa harganya?'],
      ['Onde fica o banheiro?', 'onji fika u banyeiru', 'Toilet di mana?', 'Huruf “nh” dibaca seperti “ny”.'],
    ]
  ),
  nl: starterPack(
    [
      ['Hallo, hoe gaat het?', 'halo hu khat het', 'Halo, apa kabar?', 'Huruf “g” dibaca seperti “kh”.'],
      ['Ik heet Sara.', 'ik het sara', 'Nama saya Sara.'],
      ['Leuk je te ontmoeten.', 'leuk ye te ontmuten', 'Senang bertemu denganmu.', 'Huruf “j” dibaca seperti “y”.'],
    ],
    [
      ['Dank je wel.', 'dangk ye wel', 'Terima kasih.'],
      ['Sorry, ik begrijp het niet.', 'sori ik bekhreip het nit', 'Maaf, saya tidak mengerti.'],
      ['Kun je langzamer praten?', 'keun ye langzamer praten', 'Bisa bicara lebih pelan?'],
    ],
    [
      ['Ik wil graag een koffie.', 'ik wil khrakh en kofi', 'Saya mau satu kopi.', '“Graag” membuat permintaan terdengar sopan.'],
      ['Hoeveel kost dit?', 'hufel kost dit', 'Ini berapa harganya?', 'Huruf “oe” dibaca seperti “u”.'],
      ['Waar is het station?', 'war is het stasyon', 'Stasiun di mana?'],
    ]
  ),
  vi: starterPack(
    [
      ['Xin chào!', 'sin cau', 'Halo!', 'Huruf “x” dibaca seperti “s”.'],
      ['Bạn khỏe không?', 'ban khwe khong', 'Apa kabar?', '“Khong” di akhir membuat kalimat jadi pertanyaan.'],
      ['Tôi tên là Sara.', 'toi ten la sara', 'Nama saya Sara.'],
    ],
    [
      ['Cảm ơn bạn nhiều.', 'kam en ban nyieu', 'Terima kasih banyak.'],
      ['Xin lỗi, tôi không hiểu.', 'sin loi toi khong hieu', 'Maaf, saya tidak mengerti.'],
      ['Làm ơn nói chậm lại.', 'lam en noi cem lai', 'Tolong bicara lebih pelan.', '“Cem” artinya pelan.'],
    ],
    [
      ['Cho tôi một ly cà phê.', 'co toi mot li ka fe', 'Minta satu gelas kopi.'],
      ['Cái này bao nhiêu tiền?', 'kai nai bau nyieu tien', 'Ini berapa harganya?', '“Tien” artinya uang.'],
      ['Nhà ga ở đâu?', 'nya ga e deu', 'Stasiun di mana?'],
    ]
  ),
  tl: starterPack(
    [
      ['Kumusta ka?', 'kumusta ka', 'Apa kabar?', 'Ke orang yang lebih tua, pakai “Kumusta po kayo?”.'],
      ['Ako si Sara.', 'ako si sara', 'Saya Sara.', '“Ako” mirip “aku”, dan artinya sama.'],
      ['Ikinagagalak kitang makilala.', 'ikinagagalak kitang makilala', 'Senang berkenalan denganmu.'],
    ],
    [
      ['Maraming salamat po.', 'maraming salamat po', 'Terima kasih banyak.', 'Kata “po” membuat kalimat jadi sopan.'],
      ['Pasensya na po.', 'pasensya na po', 'Mohon maaf.'],
      ['Pakibagalan po ang pagsasalita.', 'pakibagalan po ang pagsasalita', 'Tolong bicara lebih pelan.'],
    ],
    [
      ['Isang kape nga po.', 'isang kape nga po', 'Minta satu kopi, ya.'],
      ['Magkano po ito?', 'magkano po ito', 'Ini berapa harganya?'],
      ['Nasaan ang istasyon?', 'nasaan ang istasyon', 'Stasiun di mana?', '“Nasaan” artinya di mana.'],
    ]
  ),
};
