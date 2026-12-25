import type { UnitSeed } from './build';

/**
 * Readings are output of our own reading engine, American first; tests/readings.test.mjs checks them. Only the
 * lesson about long and short vowels writes the long one twice: “sit” and “siit” would otherwise look the same.
 */
export const EN_UNITS: readonly UnitSeed[] = [
  {
    id: 'en-baca',
    slug: 'baca',
    level: 'A1',
    title: 'Bunyi Dasar Inggris',
    description: 'Bunyi yang tidak ada di bahasamu.',
    lessons: [
      {
        slug: 'vokal',
        title: 'Vokal Pendek & Panjang',
        summary: 'Beda “ship” dan “sheep”.',
        xp: 40,
        phrases: [
          ['This ship is cheap.', 'Dis syip iz ciip.', 'Kapal ini murah.', '“Ship” pendek, “cheap” panjang dengan bibir ditarik ke samping.'],
          ['Sit in this seat.', 'Sit in dis siit.', 'Duduk di kursi ini.', '“Sit” dan “seat” hanya beda panjang vokalnya.'],
          ['The cat has a cup.', 'De ket hez e kap.', 'Kucing itu punya cangkir.', 'Untuk “cat”, mulut terbuka lebih lebar daripada “cup”.'],
        ],
      },
      {
        slug: 'bunyi-th',
        title: 'Bunyi TH',
        summary: 'Lidah di antara gigi.',
        xp: 40,
        phrases: [
          ['Thank you both.', ['Tengk yu bot.', 'Tengk yu bowt.'], 'Terima kasih, kalian berdua.', 'Ujung lidah di antara gigi, lalu tiup pelan.'],
          ['My father is there.', ['Mai fader iz der.', 'Mai fade iz de.'], 'Ayah saya ada di sana.', '“Th” di “father” bergetar, mirip “d” yang lembut.'],
          ['I think so too.', 'Ai tingk sow tu.', 'Saya pikir juga begitu.', '“Think” jangan sampai terdengar seperti “sink”.'],
        ],
      },
      {
        slug: 'r-l-v-w',
        title: 'R, L, V, dan W',
        summary: 'Empat huruf yang sering tertukar.',
        xp: 40,
        phrases: [
          ['The light is right.', 'De lait iz rait.', 'Lampunya sudah pas.', 'Untuk “l” lidah menyentuh gusi, untuk “r” lidah tidak menyentuh apa pun.'],
          ['We drive very well.', 'Wi draiv veri wel.', 'Kami menyetir dengan baik.', '“V”: gigi menyentuh bibir. “W”: bibir membulat.'],
          ['The river is really long.', ['De river iz rili long.', 'De rive iz rieli long.'], 'Sungai itu panjang sekali.'],
        ],
      },
      {
        slug: 'huruf-diam',
        title: 'Huruf yang Diam',
        summary: 'Ditulis, tapi tidak dibaca.',
        xp: 40,
        phrases: [
          ['I know the answer.', ['Ai now de enser.', 'Ai now di anse.'], 'Saya tahu jawabannya.', '“K” di “know” dan “w” di “answer” tidak dibaca.'],
          ['Listen for half an hour.', ['Lisen for hef an auwer.', 'Lisen fo haf an auwe.'], 'Dengarkan selama setengah jam.', 'Yang diam: “t” di “listen”, “l” di “half”, “h” di “hour”.'],
          ['It is a quiet night.', ['Id iz e kwayet nait.', 'It iz e kwayet nait.'], 'Malam ini tenang.', '“Gh” di “night” tidak dibaca.'],
        ],
      },
      {
        slug: 'akhiran',
        title: 'Akhiran -ED dan -S',
        summary: 'Satu ejaan, beberapa bunyi.',
        xp: 40,
        phrases: [
          ['I walked and talked.', 'Ai wokt end tokt.', 'Saya jalan sambil mengobrol.', '“-ed” di sini cukup dibaca “t”.'],
          ['She wanted two tickets.', 'Syi wontid tu tikits.', 'Dia ingin dua tiket.', 'Setelah “t” atau “d”, “-ed” dibaca “id”.'],
          ['He plays and she watches.', 'Hi pleiz end syi wociz.', 'Dia bermain, temannya menonton.', '“-s” berbunyi “z”, “-es” berbunyi “iz”.'],
        ],
      },
    ],
  },
  {
    id: 'unit-1-greetings',
    slug: 'salam',
    level: 'A1',
    title: 'Salam & Perkenalan',
    description: 'Sapaan dan perkenalan untuk obrolan pertama.',
    lessons: [
      {
        id: 'u1-salam-santai',
        slug: 'u1-salam-santai',
        title: 'Menyapa',
        summary: 'Sapaan akrab yang tidak kaku.',
        xp: 40,
        phrases: [
          ['How are you doing today?', ['Hau ar yu duing tudei?', 'How a yu duing tudei?'], 'Gimana kabarmu hari ini?', 'Huruf “r” di akhir “are” terdengar jelas.', { tipUk: '“Are” terdengar seperti “a” saja, tanpa “r”.', reply: 'I am doing great, thanks!' }],
          ['Could I get a glass of water?', ['Kud Ai get e glas ov woder?', 'Kud Ai get e glas ov wote?'], 'Boleh saya minta segelas air?', 'Huruf “t” di tengah “water” dibaca ringan seperti “d”.', { tipUk: 'Huruf “t” di “water” tetap terdengar jelas.', reply: 'Sure, right away.' }],
          ['Nice to meet you finally.', 'Nais tu mit yu faineli.', 'Senang akhirnya bisa ketemu kamu.', '“Meet you” sering diucapkan nyambung.', { tipUk: '“To” diucapkan pendek sekali, hampir “te”.', reply: 'Nice to meet you too!' }],
        ],
      },
      {
        id: 'u1-perkenalan-singkat',
        slug: 'u1-perkenalan-singkat',
        title: 'Kenalan',
        summary: 'Sebut nama dan kota asalmu.',
        xp: 45,
        phrases: [
          ['I am from Jakarta, Indonesia.', ['Ai em from Jakarta, Indonesia.', 'Ai am from Jakarta, Indonesia.'], 'Saya berasal dari Jakarta, Indonesia.', '“From” diucapkan cepat. Tekan nama kotanya.'],
          ['I better learn this phrase carefully.', ['Ai beder lern dis freiz kerfeli.', 'Ai bete len dis freiz kefeli.'], 'Sebaiknya saya latih frasa ini baik-baik.', 'Huruf “t” di tengah “better” dibaca ringan seperti “d”.', { tipUk: '“Learn” diucapkan tanpa “r”: “len”.' }],
          ['Please speak a little slower.', ['Pliz spik e litel sloer.', 'Pliz spik e litel sloe.'], 'Tolong bicara sedikit lebih pelan.', 'Huruf “t” di tengah “little” terdengar ringan.', { tipUk: '“Slower” berakhir seperti “sloe”, tanpa “r”.' }],
        ],
      },
      {
        id: 'u1-ucapan-terima-kasih',
        slug: 'u1-ucapan-terima-kasih',
        title: 'Terima Kasih & Permisi',
        summary: 'Izin, terima kasih, dan pamit.',
        xp: 40,
        phrases: [
          ['Thank you so much for waiting.', ['Tengk yu sow mach for weiting.', 'Tengk yu sow mac fo weiting.'], 'Terima kasih banyak sudah menunggu.', 'Untuk “th” di “thank”, ujung lidah menyentuh gigi atas.', { tipUk: '“For” diucapkan pendek: “fo”.' }],
          ['Excuse me, is this seat free?', ['Ekskyus mi, iz dis sit fri?', 'Ikskyus mi, iz dis sit fri?'], 'Permisi, kursi ini kosong?', 'Nada naik di kata “free”, karena ini pertanyaan.'],
          ['Never mind, see you later.', ['Never maind, si yu leiter.', 'Neve maind, si yu leite.'], 'Tidak apa-apa, sampai ketemu nanti.', 'Huruf “t” di tengah “later” terdengar ringan.', { tipUk: '“Never” dan “later” berakhir tanpa “r”.' }],
        ],
      },
      {
        slug: 'keluarga',
        title: 'Keluarga & Teman',
        summary: 'Kenalkan orang terdekatmu.',
        xp: 45,
        phrases: [
          ['This is my mother.', ['Dis iz mai mader.', 'Dis iz mai made.'], 'Ini ibu saya.'],
          ['I have one younger brother.', ['Ai hev wan yangger brader.', 'Ai hev won yangge brade.'], 'Saya punya satu adik laki-laki.', '“Younger” berarti lebih muda.'],
          ['We have been friends for years.', ['Wi hev bin frendz for yirz.', 'Wi hev bin frendz fo yiez.'], 'Kami sudah lama berteman.'],
        ],
      },
    ],
  },
  {
    id: 'unit-2-food-routine',
    slug: 'harian',
    level: 'A2',
    title: 'Percakapan & Kalimat Harian',
    description: 'Dari kafe sampai rapat.',
    lessons: [
      {
        id: 'u2-pesan-kopi',
        slug: 'u2-pesan-kopi',
        title: 'Di Kafe',
        summary: 'Pesan minum sampai minta tagihan.',
        xp: 50,
        phrases: [
          ['I would like an iced coffee.', 'Ai wud laik an aist kofi.', 'Saya mau pesan satu es kopi.', 'Di obrolan cepat, “I would” jadi “I’d”.'],
          ['No sugar, just a little milk.', ['No syuger, jas e litel milk.', 'Now syuge, jast e litel milk.'], 'Tanpa gula, cukup sedikit susu.', '“Sugar” dibaca “syuger”, bukan “suger”.', { tipUk: '“Sugar” dibaca “syuge”, tanpa “r” di akhir.' }],
          ['Could we have the bill please?', 'Kud wi hev de bil pliz?', 'Boleh kami minta tagihannya?', 'Banyak orang juga bilang “the check, please”.', { tipUk: '“Bill” kata yang paling umum di kafe dan restoran.' }],
        ],
      },
      {
        id: 'u2-rutinitas-pagi',
        slug: 'u2-rutinitas-pagi',
        title: 'Dari Pagi sampai Malam',
        summary: 'Kebiasaan dari pagi sampai malam.',
        xp: 50,
        phrases: [
          ['My brother wakes up very early.', ['Mai brader weiks ap veri erli.', 'Mai brade weiks ap veri eli.'], 'Kakak laki-laki saya bangun sangat pagi.', '“Early” diucapkan dengan “r” yang jelas.', { tipUk: '“Early” diucapkan “eli”, tanpa “r”.' }],
          ['We usually eat dinner together.', ['Wi yuzueli it diner tugeder.', 'Wi yuzueli it dine tugede.'], 'Kami biasanya makan malam bersama.', '“Usually” cukup diucapkan “yuzueli”.', { tipUk: '“Dinner” berakhir seperti “dine”, tanpa “r”.' }],
          ['My mother cooks rice every morning.', ['Mai mader kuks rais evri morning.', 'Mai made kuks rais evri moning.'], 'Ibu saya memasak nasi setiap pagi.', '“Every” cukup dua ketukan: “ev-ri”.', { tipUk: '“Morning” diucapkan panjang di awal: “moo-ning”.' }],
        ],
      },
      {
        id: 'u3-tanya-arah',
        slug: 'u3-tanya-arah',
        title: 'Tanya Arah',
        summary: 'Naik kereta dan tanya arah.',
        xp: 60,
        phrases: [
          ['How long does the train take?', ['Hau long daz de trein tek?', 'How long daz de trein teik?'], 'Perjalanan keretanya makan waktu berapa lama?', 'Tekan kata “long”, “train”, dan “take”.'],
          ['Turn left right after the station.', ['Tern left rait efter de steisyen.', 'Ten left rait afte de steisyen.'], 'Belok kiri tepat setelah stasiun.', '“Turn” diucapkan dengan “r” yang jelas.', { tipUk: '“Turn” terdengar seperti “ten”, tanpa “r”.' }],
          ['Where can I buy a return ticket?', ['Wer ken Ai bai e ritern tikit?', 'We ken Ai bai e riten tikit?'], 'Di mana saya bisa beli tiket pulang-pergi?', 'Banyak orang juga bilang “round-trip ticket”.', { tipUk: '“Return ticket” artinya tiket pulang-pergi.' }],
        ],
      },
      {
        id: 'u3-rapat-kampus',
        slug: 'u3-rapat-kampus',
        title: 'Kerja & Kuliah',
        summary: 'Atur jadwal dan kirim catatan.',
        xp: 65,
        phrases: [
          ['Can we move the meeting to tomorrow?', ['Ken wi muv de miting tu tumarow?', 'Ken wi muv de miting tu tumorow?'], 'Bisa kita geser rapatnya ke besok?', 'Huruf “t” di tengah “meeting” terdengar ringan.', { tipUk: 'Huruf “t” di “meeting” tetap terdengar jelas.' }],
          ['I will share the notes tonight.', ['Ai wil syer de nots tunait.', 'Ai wil sye de nots tunait.'], 'Saya akan bagikan catatannya malam ini.', '“I will” sering disingkat jadi “I’ll”.'],
          ['Let me know if you need help.', 'Lemi now if yu nid help.', 'Kabari saya kalau kamu butuh bantuan.', 'Huruf “k” di “know” tidak dibaca.'],
        ],
      },
      {
        id: 'u3-pendapat-sopan',
        slug: 'u3-pendapat-sopan',
        title: 'Kasih Pendapat',
        summary: 'Setuju, atau minta dijelaskan lagi.',
        xp: 60,
        phrases: [
          ['I think this plan works better.', ['Ai tingk dis plen werks beder.', 'Ai tingk dis plen weks bete.'], 'Menurut saya rencana ini lebih efektif.', 'Huruf “t” di tengah “better” dibaca ringan seperti “d”.', { tipUk: '“Better” berakhir seperti “bete”, tanpa “r”.' }],
          ['Could you explain that part again?', ['Kud yu eksplein det part egen?', 'Kud yu iksplein det pat agen?'], 'Bisa tolong jelaskan bagian itu lagi?', 'Nada naik sedikit di kata “again”.', { tipUk: '“Part” terdengar seperti “paat”, tanpa “r”.' }],
          ['Sounds good, I agree with you.', ['Sawndz gud, Ai egri wit yu.', 'Sawndz gud, Ai egri wid yu.'], 'Kedengarannya bagus, saya setuju dengan kamu.', '“Sounds good” diucapkan nyambung dan santai.'],
        ],
      },
    ],
  },
  {
    id: 'en-populer',
    slug: 'populer',
    level: 'A2',
    title: 'Ekspresi Populer & Lirik',
    description: 'Ungkapan yang kamu dengar di film dan lagu.',
    lessons: [
      {
        slug: 'reaksi',
        title: 'Reaksi Spontan',
        summary: 'Kagum, kaget, dan tidak percaya.',
        xp: 50,
        phrases: [
          ['That is so cool!', 'Det iz sow kul!', 'Keren banget!', '“Cool” dipakai untuk apa saja yang bikin kagum.'],
          ['Are you serious?', ['Ar yu siries?', 'A yu sieries?'], 'Serius?'],
          ['No way, that is crazy.', ['No wei, det iz kreizi.', 'Now wei, det iz kreizi.'], 'Nggak mungkin, gila banget.', '“No way” adalah reaksi saat tidak percaya.'],
        ],
      },
      {
        slug: 'semangat',
        title: 'Kasih Semangat',
        summary: 'Kalimat untuk teman yang lelah.',
        xp: 50,
        phrases: [
          ['You can do it!', 'Yu ken du it!', 'Kamu pasti bisa!'],
          ['Do not worry about it.', 'Du not wari abaut it.', 'Jangan khawatir soal itu.', 'Di obrolan, “do not” jadi “don’t”.'],
          ['Let us go together.', ['Let as gow tugeder.', 'Let as gow tugede.'], 'Ayo pergi bareng.', 'Di obrolan, “let us” jadi “let’s”.'],
        ],
      },
      {
        slug: 'lirik-rindu',
        title: 'Kata Lirik: Rindu',
        summary: 'Kata yang sering muncul di lagu.',
        xp: 55,
        phrases: [
          ['I miss you so much.', ['Ai mis yu sow mach.', 'Ai mis yu sow mac.'], 'Aku kangen banget.', '“Miss” di sini berarti rindu, bukan nona.'],
          ['I still think about you.', 'Ai stil tingk abaut yu.', 'Aku masih memikirkanmu.'],
          ['Stay here by my side.', ['Stei hir bai mai said.', 'Stei hia bai mai said.'], 'Tetaplah di sisiku.', '“By my side” sering muncul di lagu cinta.'],
        ],
      },
      {
        slug: 'lirik-malam',
        title: 'Kata Lirik: Malam',
        summary: 'Malam, mimpi, dan menari.',
        xp: 55,
        phrases: [
          ['Tonight feels like a dream.', 'Tunait filz laik e drim.', 'Malam ini seperti mimpi.'],
          ['Hold me close and dance.', ['Hold mi klos end dens.', 'Hold mi klos end dans.'], 'Peluk aku dan menarilah.', '“Close” di sini berarti dekat, dibaca dengan “s”.'],
          ['With you, everything is fine.', ['Wit yu, evriting iz fain.', 'Wid yu, evriting iz fain.'], 'Bersamamu, semua baik-baik saja.'],
        ],
      },
    ],
  },
];
