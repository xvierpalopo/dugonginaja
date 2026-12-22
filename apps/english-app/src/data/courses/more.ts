import type { CourseId } from '@/lib/types';
import type { LessonSeed, PhraseSeed, UnitSeed } from './build';

type Three = readonly [PhraseSeed, PhraseSeed, PhraseSeed];

interface ReadUnit {
  title: string;
  description: string;
  /** For scripts that have to be learned first: the questions ask how a word is read. */
  ask?: 'reading';
  lessons: readonly (readonly [slug: string, title: string, summary: string, phrases: Three])[];
}

/** Two units: how the language is read, then the sentences to get by with. */
function starterPack(read: ReadUnit, greet: Three, polite: Three, ask: Three, help: Three): readonly UnitSeed[] {
  const lessons: readonly LessonSeed[] = [
    { slug: 'menyapa', title: 'Menyapa', summary: 'Halo, kabar, dan nama.', phrases: greet },
    { slug: 'sopan-santun', title: 'Sopan Santun', summary: 'Terima kasih, maaf, dan tolong.', phrases: polite },
    { slug: 'bertanya', title: 'Pesan & Tanya', summary: 'Pesan kopi, tanya harga dan tempat.', phrases: ask },
    { slug: 'penting', title: 'Saat Butuh Bantuan', summary: 'Minta tolong, tersesat, dan cari dokter.', phrases: help },
  ];
  return [
    {
      slug: 'baca',
      level: 'A1',
      title: read.title,
      description: read.description,
      lessons: read.lessons.map(([slug, title, summary, phrases]) => ({ slug, title, summary, phrases, ...(read.ask ? { ask: read.ask } : {}) })),
    },
    {
      slug: 'awal',
      level: 'A1',
      title: 'Frasa Bertahan Hidup',
      description: 'Kalimat yang paling kamu butuhkan di hari pertama.',
      lessons,
    },
  ];
}

/** French, Spanish, German and Italian readings match the reading engine (tests/readings.test.mjs). */
export const MORE_UNITS: Record<Exclude<CourseId, 'en' | 'ko' | 'ja' | 'id'>, readonly UnitSeed[]> = {
  fr: starterPack(
    {
      title: 'Cara Baca & Bunyi Dasar',
      description: 'Kenali bunyinya dulu, baru kalimatnya.',
      lessons: [
        ['aksen', 'Huruf Beraksen', 'é, è, ê, dan ç.', [
          ['Le café est prêt.', 'le kafe e pre', 'Kopinya sudah siap.', '“É” dibaca seperti “e” di “sate”, “ê” sedikit lebih terbuka.'],
          ['Ça me plaît.', 'sa me ple', 'Saya suka ini.', 'Huruf “ç” dibaca seperti “s”.'],
          ['Où est ma clé ?', 'u e ma kle', 'Di mana kunci saya?', '“Ou” dibaca “u”.'],
        ]],
        ['sengau', 'Vokal Sengau', 'Bunyi yang keluar lewat hidung.', [
          ['Un bon pain.', 'eng bong peng', 'Roti yang enak.', '“On” dan “ain” keluar lewat hidung, “n”-nya tidak dibaca.'],
          ['Mon enfant chante.', 'mongn angfang syangt', 'Anak saya bernyanyi.', '“En” dan “an” sama-sama terdengar “ang”.'],
          ['Cinq ans.', 'sengk ang', 'Lima tahun.'],
        ]],
        ['huruf-diam', 'Huruf yang Diam', 'Akhir kata yang tidak dibaca.', [
          ['Deux petits chats.', 'deu peti sya', 'Dua kucing kecil.', 'Huruf terakhir biasanya tidak dibaca.'],
          ['Il fait chaud.', 'il fe syo', 'Cuacanya panas.', '“Ch” dibaca “sy”, “au” dibaca “o”.'],
          ['Les amis arrivent.', 'le zami ariv', 'Teman-teman datang.', '“S” di “les” terdengar karena “amis” diawali vokal.'],
        ]],
      ],
    },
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
    ],
    [
      ['Aidez-moi, s\'il vous plaît.', 'ede mwa sil vu ple', 'Tolong bantu saya.'],
      ['Je suis perdu.', 'ze syui perdyu', 'Saya tersesat.', 'Perempuan menulis “perdue”, bunyinya sama.'],
      ['J\'ai besoin d\'un médecin.', 'ze bezweng deng medeseng', 'Saya butuh dokter.'],
    ]
  ),
  es: starterPack(
    {
      title: 'Cara Baca & Bunyi Dasar',
      description: 'Kenali bunyinya dulu, baru kalimatnya.',
      lessons: [
        ['vokal', 'Lima Vokal & Aksen', 'Vokal pendek, tekanan jelas.', [
          ['La casa azul.', 'la kasa asul', 'Rumah biru itu.', 'Vokalnya selalu pendek dan jelas.'],
          ['El té está frío.', 'el te esta frio', 'Tehnya dingin.', 'Tanda aksen menunjukkan suku kata yang ditekan.'],
          ['Mi mamá canta.', 'mi mama kanta', 'Ibu saya bernyanyi.'],
        ]],
        ['j-ll-n', 'J, LL, dan Ñ', 'Tiga huruf khas Spanyol.', [
          ['El niño juega.', 'el ninyo huega', 'Anak itu bermain.', '“J” dibaca seperti “h” yang berat.'],
          ['Me llamo José.', 'me lyamo hose', 'Nama saya José.', '“Ll” dibaca seperti “ly”.'],
          ['Mañana llueve.', 'manyana lyuebe', 'Besok hujan.', '“Ñ” dibaca seperti “ny”.'],
        ]],
        ['r-h', 'RR dan H', 'Yang bergetar dan yang diam.', [
          ['El perro corre.', 'el pero kore', 'Anjing itu berlari.', '“Rr” digetarkan lebih lama daripada “r”.'],
          ['Hoy hace calor.', 'oi ase kalor', 'Hari ini panas.', 'Huruf “h” tidak pernah dibaca.'],
          ['Pero es caro.', 'pero es karo', 'Tapi mahal.', 'Satu “r” di tengah kata cukup sekali getar.'],
        ]],
      ],
    },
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
    ],
    [
      ['Ayúdeme, por favor.', 'ayudeme por fabor', 'Tolong bantu saya.'],
      ['Estoy perdido.', 'estoi perdido', 'Saya tersesat.', 'Perempuan bilang “perdida”.'],
      ['Necesito un médico.', 'nesesito un mediko', 'Saya butuh dokter.'],
    ]
  ),
  de: starterPack(
    {
      title: 'Cara Baca & Bunyi Dasar',
      description: 'Kenali bunyinya dulu, baru kalimatnya.',
      lessons: [
        ['umlaut', 'Ä, Ö, dan Ü', 'Vokal dengan dua titik.', [
          ['Das Mädchen hört Musik.', 'das metkhen heurt muzik', 'Gadis itu mendengarkan musik.', '“Ä” dibaca “e”, “ö” dibaca “e” dengan bibir bulat.'],
          ['Fünf schöne Tage.', 'fyunf syeune tage', 'Lima hari yang indah.', '“Ü” dibaca “i” dengan bibir bulat.'],
          ['Die Tür ist grün.', 'di tyur ist gryun', 'Pintunya hijau.'],
        ]],
        ['ch-sch', 'CH, SCH, dan ST', 'Bunyi desis khas Jerman.', [
          ['Ich auch.', 'ikh aukh', 'Saya juga.', '“Ch” setelah “i” halus, setelah “au” lebih serak.'],
          ['Das Schiff ist schnell.', 'das syif ist synel', 'Kapal itu cepat.', '“Sch” dibaca “sy”.'],
          ['Sieben Straßen.', 'ziben sytrasen', 'Tujuh jalan.', '“St” di awal kata dibaca “syt”.'],
        ]],
        ['w-v-z', 'W, V, dan Z', 'Ditulis sama, dibaca lain.', [
          ['Wir wohnen hier.', 'vir vonen hir', 'Kami tinggal di sini.', '“W” dibaca “v”.'],
          ['Vier Vögel singen.', 'fir veugel zingen', 'Empat burung bernyanyi.', '“V” dibaca “f”.'],
          ['Zwei kleine Zimmer.', 'tsvai klaine tsimer', 'Dua kamar kecil.', '“Z” dibaca “ts”, “ei” dibaca “ai”.'],
        ]],
      ],
    },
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
    ],
    [
      ['Helfen Sie mir, bitte.', 'helfen zi mir bite', 'Tolong bantu saya.'],
      ['Ich habe mich verlaufen.', 'ikh habe mikh ferlaufen', 'Saya tersesat.'],
      ['Ich brauche einen Arzt.', 'ikh braukhe ainen artst', 'Saya butuh dokter.'],
    ]
  ),
  zh: starterPack(
    {
      title: 'Pinyin & Nada',
      description: 'Nada mengubah arti, jadi mulai dari sini.',
      ask: 'reading',
      lessons: [
        ['nada', 'Empat Nada', 'Datar, naik, turun-naik, dan turun.', [
          ['妈妈', 'mama', 'Ibu.', 'Nada pertama datar dan tinggi. Nada menentukan arti kata.'],
          ['茶', 'cha', 'Teh.', 'Nada kedua naik, seperti sedang bertanya.'],
          ['我|不|喝|茶', 'wo bu he cha', 'Saya tidak minum teh.', '“Wo” turun lalu naik, “bu” turun tegas.'],
        ]],
        ['zh-ch-sh', 'ZH, CH, dan SH', 'Lidah ditarik ke belakang.', [
          ['中国', 'jonggwo', 'Tiongkok.', '“Zh” dibaca seperti “j” dengan lidah ditarik ke belakang.'],
          ['老师', 'lausyi', 'Guru.', '“Sh” dibaca seperti “sy” dengan lidah ditarik ke belakang.'],
          ['他|是|老师', 'ta syi lausyi', 'Dia guru.'],
        ]],
        ['j-q-x', 'J, Q, dan X', 'Lidah di belakang gigi bawah.', [
          ['七', 'chi', 'Tujuh.', '“Q” dibaca seperti “c” yang diembuskan.'],
          ['小|猫', 'syau mau', 'Kucing kecil.', '“X” dibaca seperti “sy” yang halus.'],
          ['现在|几|点？', 'syanzai ji dyan', 'Sekarang jam berapa?'],
        ]],
      ],
    },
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
    ],
    [
      ['请|帮|我', 'ching bang wo', 'Tolong bantu saya.'],
      ['我|迷路|了', 'wo milu le', 'Saya tersesat.'],
      ['我|需要|医生', 'wo syuyau yisyeng', 'Saya butuh dokter.'],
    ]
  ),
  it: starterPack(
    {
      title: 'Cara Baca & Bunyi Dasar',
      description: 'Kenali bunyinya dulu, baru kalimatnya.',
      lessons: [
        ['c-g', 'C dan G', 'Bunyinya ikut vokal di belakangnya.', [
          ['Una cena calda.', 'una cena kalda', 'Makan malam yang hangat.', '“C” sebelum “e” dibaca “c”, sebelum “a” dibaca “k”.'],
          ['Il gelato è buono.', 'il jelato e buono', 'Es krimnya enak.', '“G” sebelum “e” dibaca “j”.'],
          ['Che ora è?', 'ke ora e', 'Jam berapa sekarang?', '“Ch” dibaca “k”.'],
        ]],
        ['huruf-ganda', 'Huruf Ganda', 'Ditahan sebentar.', [
          ['La palla è rossa.', 'la palla e rossa', 'Bolanya merah.', 'Huruf ganda ditahan sebentar.'],
          ['Nove nonni.', 'nove nonni', 'Sembilan kakek.'],
          ['Mamma mangia la pizza.', 'mamma manja la pizza', 'Ibu makan piza.'],
        ]],
        ['gli-gn-sc', 'GLI, GN, dan SC', 'Tiga gabungan huruf khas Italia.', [
          ['La famiglia dorme.', 'la familya dorme', 'Keluarga itu tidur.', '“Gli” dibaca “lyi”.'],
          ['Ogni giorno.', 'onyi jorno', 'Setiap hari.', '“Gn” dibaca “ny”.'],
          ['Il pesce è fresco.', 'il pesye e fresko', 'Ikannya segar.', '“Sc” sebelum “e” dibaca “sy”.'],
        ]],
      ],
    },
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
    ],
    [
      ['Mi aiuti, per favore.', 'mi ayuti per favore', 'Tolong bantu saya.'],
      ['Mi sono perso.', 'mi sono perso', 'Saya tersesat.', 'Perempuan bilang “persa”.'],
      ['Ho bisogno di un medico.', 'o bizonyo di un mediko', 'Saya butuh dokter.'],
    ]
  ),
  ar: starterPack(
    {
      title: 'Huruf Arab',
      description: 'Dari kanan ke kiri, huruf demi huruf.',
      ask: 'reading',
      lessons: [
        ['huruf-pertama', 'Huruf Pertama', 'Huruf yang saling menyambung.', [
          ['باب', 'bab', 'Pintu.', '“ب” berbunyi “b”, “ا” membuat “a” jadi panjang.'],
          ['بيت', 'bait', 'Rumah.', 'Bentuk huruf berubah saat disambung.'],
          ['باب البيت', 'bab al-bait', 'Pintu rumah.', '“ال” di depan kata berarti benda yang sudah jelas.'],
        ]],
        ['vokal-panjang', 'Vokal Panjang', 'ا, و, dan ي.', [
          ['نور', 'nur', 'Cahaya.', '“و” membuat “u” jadi panjang.'],
          ['كبير', 'kabir', 'Besar.', '“ي” membuat “i” jadi panjang.'],
          ['كتاب كبير', 'kitab kabir', 'Buku besar.'],
        ]],
        ['tenggorokan', 'Bunyi Tenggorokan', 'ح, ع, dan خ.', [
          ['حب', 'hubb', 'Cinta.', '“ح” seperti “h” yang diembuskan kuat.'],
          ['عين', 'ain', 'Mata.', '“ع” keluar dari tengah tenggorokan.'],
          ['صباح الخير', 'sabah al-khair', 'Selamat pagi.', '“خ” dibaca “kh”.'],
        ]],
      ],
    },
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
    ],
    [
      ['ساعدني من فضلك', 'saidni min fadlik', 'Tolong bantu saya.'],
      ['أنا تائه', 'ana taih', 'Saya tersesat.'],
      ['أحتاج إلى طبيب', 'ahtaj ila tabib', 'Saya butuh dokter.'],
    ]
  ),
  ru: starterPack(
    {
      title: 'Huruf Kiril',
      description: 'Banyak yang mirip, beberapa menipu.',
      ask: 'reading',
      lessons: [
        ['huruf-menipu', 'Huruf yang Menipu', 'н, с, р, dan в.', [
          ['нос', 'nos', 'Hidung.', '“Н” berbunyi “n”, “с” berbunyi “s”.'],
          ['ресторан', 'ristaran', 'Restoran.', '“Р” berbunyi “r”, bukan “p”.'],
          ['вот ресторан', 'vot ristaran', 'Ini restorannya.', '“В” berbunyi “v”, bukan “b”.'],
        ]],
        ['huruf-baru', 'Huruf Baru', 'ч, ж, й, dan щ.', [
          ['чай', 'chai', 'Teh.', '“Ч” dibaca “ch”, “й” dibaca “y” pendek.'],
          ['журнал', 'zyurnal', 'Majalah.', '“Ж” dibaca seperti “sy” yang bergetar.'],
          ['ещё чай', 'yisyo chai', 'Teh lagi.', '“Щ” dibaca “sy” yang panjang.'],
        ]],
        ['vokal-lunak', 'Vokal & Tanda Lunak', 'ы, ь, ю, dan я.', [
          ['мы', 'mi', 'Kami.', '“Ы” dibaca “i” dengan lidah ditarik ke belakang.'],
          ['мать', 'mat', 'Ibu.', '“Ь” tidak berbunyi, tapi melunakkan “т”.'],
          ['я люблю тебя', 'ya lyublyu tibya', 'Aku cinta kamu.', '“Ю” dibaca “yu”, “я” dibaca “ya”.'],
        ]],
      ],
    },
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
    ],
    [
      ['Помогите, пожалуйста.', 'pamagite pazyalusta', 'Tolong bantu saya.'],
      ['Я заблудился.', 'ya zabludilsya', 'Saya tersesat.', 'Perempuan bilang “заблудилась”.'],
      ['Мне нужен врач.', 'mnye nuzyen vrach', 'Saya butuh dokter.'],
    ]
  ),
  th: starterPack(
    {
      title: 'Huruf & Nada Thailand',
      description: 'Vokal bisa berdiri di segala arah.',
      ask: 'reading',
      lessons: [
        ['konsonan', 'Konsonan Awal', 'ก, ม, dan vokal “า”.', [
          ['กา', 'ka', 'Gagak.', '“ก” berbunyi di antara “k” dan “g”.'],
          ['มา', 'ma', 'Datang.', '“ม” berbunyi “m”, “า” berbunyi “a” panjang.'],
          ['กา|มา|แล้ว', 'ka ma laeo', 'Gagaknya sudah datang.'],
        ]],
        ['vokal', 'Vokal di Segala Arah', 'Di depan, di atas, dan di bawah.', [
          ['เท', 'the', 'Tuang.', '“เ” ditulis di depan, tapi dibaca belakangan.'],
          ['ปู', 'pu', 'Kepiting.', 'Vokal “u” ditulis di bawah huruf.'],
          ['ปู|ดี', 'pu di', 'Kepiting yang bagus.', 'Vokal “i” ditulis di atas huruf.'],
        ]],
        ['nada', 'Lima Nada', 'Tanda kecil di atas huruf.', [
          ['ไม่', 'mai', 'Tidak.', 'Tanda kecil di atas huruf mengubah nadanya.'],
          ['ข้าว', 'khao', 'Nasi.', 'Nada turun: mulai tinggi, lalu jatuh.'],
          ['กิน|ข้าว|ไหม', 'kin khao mai', 'Mau makan?'],
        ]],
      ],
    },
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
    ],
    [
      ['ช่วย|ด้วย|ค่ะ', 'chuai duai kha', 'Tolong bantu saya.'],
      ['ฉัน|หลงทาง', 'chan longthang', 'Saya tersesat.'],
      ['ฉัน|ต้องการ|หมอ', 'chan tongkan mo', 'Saya butuh dokter.'],
    ]
  ),
  pt: starterPack(
    {
      title: 'Cara Baca & Bunyi Dasar',
      description: 'Kenali bunyinya dulu, baru kalimatnya.',
      lessons: [
        ['sengau', 'Vokal Sengau', 'ão, ã, dan em.', [
          ['Pão com manteiga.', 'paung kong manteiga', 'Roti dengan mentega.', '“Ão” dibaca “aung” lewat hidung.'],
          ['A maçã é boa.', 'a masang e boa', 'Apelnya enak.', '“Ç” dibaca “s”.'],
          ['Minha irmã chegou.', 'minya irmang syego', 'Saudara perempuan saya sudah datang.', '“Nh” dibaca “ny”.'],
        ]],
        ['lh-ch-x', 'LH, CH, dan X', 'Tiga bunyi yang lembut.', [
          ['Meu filho dorme.', 'meu filyu dormi', 'Anak saya tidur.', '“Lh” dibaca “ly”.'],
          ['A chave é minha.', 'a syavi e minya', 'Kuncinya punya saya.', '“Ch” dibaca “sy”.'],
          ['Um peixe grande.', 'ung peisyi grangji', 'Ikan yang besar.', '“X” di sini dibaca “sy”.'],
        ]],
        ['r-t-d', 'R, T, dan D', 'Berubah di awal dan akhir kata.', [
          ['O rio é lindo.', 'u hiu e lindu', 'Sungainya indah.', '“R” di awal kata dibaca seperti “h”.'],
          ['Boa noite.', 'boa noici', 'Selamat malam.', '“Te” di akhir kata dibaca “ci”.'],
          ['Bom dia.', 'bong jia', 'Selamat pagi.', '“Di” dibaca “ji”.'],
        ]],
      ],
    },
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
    ],
    [
      ['Me ajude, por favor.', 'mi azyuji por favor', 'Tolong bantu saya.'],
      ['Estou perdido.', 'istou perjidu', 'Saya tersesat.', 'Perempuan bilang “perdida”.'],
      ['Preciso de um médico.', 'presizu ji ung mejiku', 'Saya butuh dokter.'],
    ]
  ),
  nl: starterPack(
    {
      title: 'Cara Baca & Bunyi Dasar',
      description: 'Kenali bunyinya dulu, baru kalimatnya.',
      lessons: [
        ['g-sch', 'G dan SCH', 'Bunyi serak khas Belanda.', [
          ['Goedemorgen allemaal.', 'khudemorkhen alemal', 'Selamat pagi, semuanya.', '“G” dibaca “kh”.'],
          ['Een groot schip.', 'en khrot skhip', 'Kapal yang besar.', '“Sch” dibaca “skh”.'],
          ['Ik zie de school.', 'ik zi de skhol', 'Saya melihat sekolah itu.'],
        ]],
        ['ij-ui-oe', 'IJ, UI, dan OE', 'Dua huruf, satu bunyi.', [
          ['Mijn huis is klein.', 'mein heuis is klein', 'Rumah saya kecil.', '“Ij” dibaca “ei”, “ui” dibaca “eui”.'],
          ['Een goed boek.', 'en khut buk', 'Buku yang bagus.', '“Oe” dibaca “u”.'],
          ['Vijf koekjes.', 'feif kukyes', 'Lima kue kering.'],
        ]],
        ['panjang-pendek', 'Vokal Panjang & Pendek', 'Satu huruf atau dua.', [
          ['De man eet brood.', 'de man et brot', 'Pria itu makan roti.', '“A” di “man” pendek, “ee” di “eet” panjang.'],
          ['Twee manen.', 'twe manen', 'Dua bulan di langit.', '“A” di akhir suku kata dibaca panjang.'],
          ['Het raam is open.', 'het ram is open', 'Jendelanya terbuka.'],
        ]],
      ],
    },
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
    ],
    [
      ['Help me, alstublieft.', 'help me alstublift', 'Tolong bantu saya.'],
      ['Ik ben verdwaald.', 'ik ben ferdwalt', 'Saya tersesat.'],
      ['Ik heb een dokter nodig.', 'ik hep en dokter nodikh', 'Saya butuh dokter.'],
    ]
  ),
  vi: starterPack(
    {
      title: 'Nada & Huruf Bertanda',
      description: 'Tanda kecil, arti besar.',
      lessons: [
        ['nada', 'Enam Nada', 'Tanda di atas dan di bawah huruf.', [
          ['Má mua cá.', 'ma mua ka', 'Ibu membeli ikan.', 'Tanda di “á” berarti nadanya naik.'],
          ['Mẹ đẹp quá!', 'me dep kwa', 'Ibu cantik sekali!', 'Titik di bawah huruf berarti nada pendek dan berat.'],
          ['Nhà to.', 'nya to', 'Rumahnya besar.', 'Tanda di “à” berarti nadanya turun pelan.'],
        ]],
        ['vokal-bertopi', 'Vokal Bertopi', 'ơ, ư, ô, dan ê.', [
          ['Cơm ngon.', 'kem ngon', 'Nasinya enak.', '“Ơ” dibaca seperti “e” di “besar”.'],
          ['Tôi ăn phở.', 'toi an fe', 'Saya makan pho.', '“Ph” dibaca “f”.'],
          ['Trời mưa rồi.', 'cei meua roi', 'Sudah hujan.', '“Ư” dibaca “u” dengan bibir ditarik ke samping.'],
        ]],
        ['d-nh-ng', 'Đ, NH, dan NG', 'Konsonan yang perlu dibedakan.', [
          ['Đi đâu?', 'di deu', 'Mau ke mana?', '“Đ” dibaca “d”. Tanpa garis, “d” dibaca “z”.'],
          ['Năm người bạn.', 'nam ngei ban', 'Lima orang teman.', '“Ng” bisa muncul di awal kata.'],
          ['Nhanh lên!', 'nyan len', 'Ayo cepat!', '“Nh” dibaca “ny”.'],
        ]],
      ],
    },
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
    ],
    [
      ['Giúp tôi với!', 'zup toi vei', 'Tolong bantu saya!'],
      ['Tôi bị lạc đường.', 'toi bi lak deung', 'Saya tersesat.'],
      ['Tôi cần bác sĩ.', 'toi ken bak si', 'Saya butuh dokter.'],
    ]
  ),
  tl: starterPack(
    {
      title: 'Cara Baca & Bunyi Dasar',
      description: 'Kenali bunyinya dulu, baru kalimatnya.',
      lessons: [
        ['bunyi-dasar', 'NG dan MGA', 'Dua kata kecil yang sering menipu.', [
          ['Ang bata.', 'ang bata', 'Anak itu.', 'Hampir semua huruf dibaca seperti yang tertulis.'],
          ['Ang mga bata.', 'ang manga bata', 'Anak-anak itu.', '“Mga” dibaca “manga”. Artinya lebih dari satu.'],
          ['Maganda ang kulay ng langit.', 'maganda ang kulai nang langit', 'Warna langitnya indah.', '“Ng” sebagai kata dibaca “nang”.'],
        ]],
        ['tekanan', 'Tekanan Kata', 'Tekanan mengubah arti.', [
          ['Gabi na.', 'gabi na', 'Sudah malam.', 'Tekan suku kata terakhir: ga-BI.'],
          ['Basa ang damit.', 'basa ang damit', 'Bajunya basah.', 'Ditekan di akhir berarti basah, di awal berarti membaca.'],
          ['Bukas ng umaga.', 'bukas nang umaga', 'Besok pagi.'],
        ]],
        ['kata-kerja', 'Suku Kata Berulang', 'Diulang berarti sedang terjadi.', [
          ['Kumakain ako.', 'kumakain ako', 'Saya sedang makan.', '“Ka” diulang karena kegiatannya masih berlangsung.'],
          ['Umiinom siya ng tubig.', 'umiinom sya nang tubig', 'Dia sedang minum air.'],
          ['Tumatawa ang lola.', 'tumatawa ang lola', 'Nenek sedang tertawa.'],
        ]],
      ],
    },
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
    ],
    [
      ['Tulungan po ninyo ako.', 'tulungan po ninyo ako', 'Tolong bantu saya.'],
      ['Naliligaw po ako.', 'naliligaw po ako', 'Saya tersesat.'],
      ['Kailangan ko ng doktor.', 'kailangan ko nang doktor', 'Saya butuh dokter.'],
    ]
  ),
};
