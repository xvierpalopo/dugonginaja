import type { CurriculumUnit, LessonItem } from '@/lib/types';

export const CURRICULUM_UNITS: CurriculumUnit[] = [
  {
    id: 'unit-1-greetings',
    order: 1,
    level: 'A1',
    title: 'Salam & Obrolan Harian',
    description: 'Kalimat pembuka santai, perkenalan diri, dan respons singkat untuk ngobrol pertama kali.',
    lessons: [
      {
        id: 'u1-salam-santai',
        unitId: 'unit-1-greetings',
        order: 1,
        level: 'A1',
        title: 'Menyapa & Menanyakan Kabar',
        summary: 'Latih intonasi sapaan akrab agar tidak terdengar kaku seperti buku teks.',
        estimatedMinutes: 4,
        xpReward: 40,
        phrases: [
          {
            id: 'p1-1',
            english: 'How are you doing today?',
            indonesian: 'Gimana kabarmu hari ini?',
            usNote: 'Bunyi “r” di akhir “are” terdengar jelas dan “doing” mengalir cepat.',
            ukNote: 'Bunyi “r” di “are” melemah halus; nada akhir biasanya sedikit naik-turun.',
            exampleReply: 'I am doing great, thanks!',
          },
          {
            id: 'p1-2',
            english: 'Could I get a glass of water?',
            indonesian: 'Boleh saya minta segelas air?',
            usNote: 'Huruf “t” di “water” terdengar seperti ketukan lembut mirip “d” (woder).',
            ukNote: 'Huruf “t” di “water” lebih tegas dan vokal awal lebih bulat (wo-te).',
            exampleReply: 'Sure, right away.',
          },
          {
            id: 'p1-3',
            english: 'Nice to meet you finally.',
            indonesian: 'Senang akhirnya bisa ketemu kamu.',
            usNote: '“to” melemah menjadi “te” dan “meet you” sering menyatu ringan.',
            ukNote: 'Pengucapan “finally” terdengar renyah dengan “t” tetap jelas di “meet”.',
            exampleReply: 'Nice to meet you too!',
          },
        ],
        meaningQuiz: [
          {
            id: 'mq1-1',
            promptEnglish: 'Could I get a glass of water?',
            options: [
              'Boleh saya minta segelas air?',
              'Di mana gelas saya sekarang?',
              'Air ini terasa terlalu dingin.',
            ],
            correctIndex: 0,
            explanation: '“Could I get ...?” adalah cara sopan untuk memesan atau meminta sesuatu.',
          },
          {
            id: 'mq1-2',
            promptEnglish: 'How are you doing today?',
            options: [
              'Mau pergi ke mana besok?',
              'Gimana kabarmu hari ini?',
              'Kamu kerja apa sekarang?',
            ],
            correctIndex: 1,
            explanation: 'Dalam obrolan santai, “How are you doing?” berarti menanyakan kabar.',
          },
        ],
        orderQuiz: [
          {
            id: 'oq1-1',
            promptIndonesian: 'Senang akhirnya bisa ketemu kamu.',
            correctTokens: ['Nice', 'to', 'meet', 'you', 'finally'],
            distractorTokens: ['thanks'],
            hint: 'Mulai dengan kata sifat “Nice”.',
          },
        ],
      },
      {
        id: 'u1-perkenalan-singkat',
        unitId: 'unit-1-greetings',
        order: 2,
        level: 'A1',
        title: 'Perkenalan & Asal Daerah',
        summary: 'Sebutkan nama, kota asal, dan bahasa yang biasa kamu pakai dengan percaya diri.',
        estimatedMinutes: 5,
        xpReward: 45,
        phrases: [
          {
            id: 'p1-4',
            english: 'I am from Jakarta, Indonesia.',
            indonesian: 'Saya berasal dari Jakarta, Indonesia.',
            usNote: '“from” meluncur cepat dan tekanan utama jatuh pada “Jar-” di Jakarta.',
            ukNote: 'Ritme suku kata lebih rata, huruf akhir “r” di nama tempat tidak ditekan.',
          },
          {
            id: 'p1-5',
            english: 'I better learn this phrase carefully.',
            indonesian: 'Sebaiknya saya latih frasa ini baik-baik.',
            usNote: '“better” memakai ketukan “t” lembut mirip “d” dan “r” akhir jelas.',
            ukNote: '“better” diucapkan lebih tajam pada “t” dan vokal akhir ringan tanpa “r”.',
          },
          {
            id: 'p1-6',
            english: 'Please speak a little slower.',
            indonesian: 'Tolong bicara sedikit lebih pelan.',
            usNote: '“little” terdengar ringan dengan “tt” melunak; “slower” berakhir “r” jelas.',
            ukNote: '“little” menjaga konsonan “t” tegas dan akhiran “-er” terasa pendek.',
          },
        ],
        meaningQuiz: [
          {
            id: 'mq1-3',
            promptEnglish: 'Please speak a little slower.',
            options: [
              'Tolong ulangi namanya sekali lagi.',
              'Tolong bicara sedikit lebih pelan.',
              'Suara musiknya terlalu pelan.',
            ],
            correctIndex: 1,
            explanation: '“a little slower” dipakai saat lawan bicara terlalu cepat.',
          },
          {
            id: 'mq1-4',
            promptEnglish: 'I am from Jakarta, Indonesia.',
            options: [
              'Saya tinggal dekat stasiun Jakarta.',
              'Saya berasal dari Jakarta, Indonesia.',
              'Saya mau terbang ke Jakarta.',
            ],
            correctIndex: 1,
            explanation: '“I am from ...” menyatakan asal daerah atau negara.',
          },
        ],
        orderQuiz: [
          {
            id: 'oq1-2',
            promptIndonesian: 'Tolong bicara sedikit lebih pelan.',
            correctTokens: ['Please', 'speak', 'a', 'little', 'slower'],
            distractorTokens: ['faster'],
            hint: 'Awali dengan kata sopan “Please”.',
          },
        ],
      },
      {
        id: 'u1-ucapan-terima-kasih',
        unitId: 'unit-1-greetings',
        order: 3,
        level: 'A1',
        title: 'Terima Kasih & Permisi',
        summary: 'Ungkapan sopan untuk meminta izin, mengucapkan terima kasih, dan pamit.',
        estimatedMinutes: 4,
        xpReward: 40,
        phrases: [
          {
            id: 'p1-7',
            english: 'Thank you so much for waiting.',
            indonesian: 'Terima kasih banyak sudah menunggu.',
            usNote: 'Ujung lidah menyentuh gigi atas untuk bunyi “th” di “thank”.',
            ukNote: 'Bunyi “th” sama, sementara “for” menyambung halus sebelum “waiting”.',
          },
          {
            id: 'p1-8',
            english: 'Excuse me, is this seat free?',
            indonesian: 'Permisi, kursi ini kosong?',
            usNote: 'Tekanan ada di “-cuse” dan intonasi naik di kata “free”.',
            ukNote: 'Tekanan serupa dengan pengucapan “s” yang rapi di akhir “this”.',
          },
          {
            id: 'p1-9',
            english: 'Never mind, see you later.',
            indonesian: 'Tidak apa-apa, sampai ketemu nanti.',
            usNote: '“never” dan “later” memperjelas “r” akhir; “t” di “later” lembut.',
            ukNote: '“never” dan “later” tanpa “r” akhir yang keras; “t” lebih jelas.',
          },
        ],
        meaningQuiz: [
          {
            id: 'mq1-5',
            promptEnglish: 'Excuse me, is this seat free?',
            options: [
              'Permisi, boleh saya pesan menu ini?',
              'Permisi, kursi ini kosong?',
              'Maaf, pintu keluar di sebelah mana?',
            ],
            correctIndex: 1,
            explanation: '“free” pada konteks kursi atau jadwal berarti tersedia / kosong.',
          },
          {
            id: 'mq1-6',
            promptEnglish: 'Never mind, see you later.',
            options: [
              'Tidak apa-apa, sampai ketemu nanti.',
              'Jangan lupa bawa kuncinya besok.',
              'Saya sudah selesai makan siang.',
            ],
            correctIndex: 0,
            explanation: '“Never mind” dipakai untuk menenangkan bahwa sesuatu tidak masalah.',
          },
        ],
        orderQuiz: [
          {
            id: 'oq1-3',
            promptIndonesian: 'Tidak apa-apa, sampai ketemu nanti.',
            correctTokens: ['Never', 'mind', 'see', 'you', 'later'],
            distractorTokens: ['today'],
            hint: 'Pasangan kata pertama adalah “Never mind”.',
          },
        ],
      },
    ],
  },
  {
    id: 'unit-2-food-routine',
    order: 2,
    level: 'A1',
    title: 'Aktivitas & Makanan',
    description: 'Pesan kopi, ceritakan rutinitas harian, dan tanyakan pilihan menu tanpa ragu.',
    lessons: [
      {
        id: 'u2-pesan-kopi',
        unitId: 'unit-2-food-routine',
        order: 1,
        level: 'A1',
        title: 'Memesan di Kafe & Restoran',
        summary: 'Dari pesan minuman sampai minta tagihan dengan sopan.',
        estimatedMinutes: 5,
        xpReward: 50,
        phrases: [
          {
            id: 'p2-1',
            english: 'I would like an iced coffee.',
            indonesian: 'Saya mau pesan satu es kopi.',
            usNote: '“would” sering diringkas jadi bunyi “d” pendek: “I’d like”.',
            ukNote: 'Vokal pada “coffee” terdengar sedikit lebih pendek dan bulat.',
          },
          {
            id: 'p2-2',
            english: 'No sugar, just a little milk.',
            indonesian: 'Tanpa gula, cukup sedikit susu.',
            usNote: '“sugar” berakhir dengan “r” ringan; “little” terdengar lembut di tengah.',
            ukNote: '“sugar” berakhir vokal netral pendek tanpa getaran “r”.',
          },
          {
            id: 'p2-3',
            english: 'Could we have the bill please?',
            indonesian: 'Boleh kami minta tagihannya?',
            usNote: 'Di Amerika kata “check” juga sering dipakai menggantikan “bill”.',
            ukNote: 'Di Inggris kata “bill” adalah pilihan paling umum di kafe dan restoran.',
          },
        ],
        meaningQuiz: [
          {
            id: 'mq2-1',
            promptEnglish: 'No sugar, just a little milk.',
            options: [
              'Tambahkan banyak gula dan madu.',
              'Tanpa gula, cukup sedikit susu.',
              'Es kopinya terlalu pahit.',
            ],
            correctIndex: 1,
            explanation: '“just a little” berarti secukupnya atau sedikit saja.',
          },
          {
            id: 'mq2-2',
            promptEnglish: 'Could we have the bill please?',
            options: [
              'Boleh kami minta tagihannya?',
              'Boleh kami lihat dapurnya?',
              'Restorannya tutup jam berapa?',
            ],
            correctIndex: 0,
            explanation: '“bill” atau “check” merujuk pada struk tagihan makanan.',
          },
        ],
        orderQuiz: [
          {
            id: 'oq2-1',
            promptIndonesian: 'Saya mau pesan satu es kopi.',
            correctTokens: ['I', 'would', 'like', 'an', 'iced', 'coffee'],
            distractorTokens: ['tea'],
            hint: 'Pakai pola sopan “I would like ...”.',
          },
        ],
      },
      {
        id: 'u2-rutinitas-pagi',
        unitId: 'unit-2-food-routine',
        order: 2,
        level: 'A1',
        title: 'Rutinitas Pagi sampai Malam',
        summary: 'Ceritakan kebiasaan harian memakai kata kerja sederhana yang mudah diingat.',
        estimatedMinutes: 5,
        xpReward: 50,
        phrases: [
          {
            id: 'p2-4',
            english: 'My brother wakes up very early.',
            indonesian: 'Kakak laki-laki saya bangun sangat pagi.',
            usNote: '“brother” jelas memakai “r” di akhir dan “early” terdengar bulat-rhotic.',
            ukNote: '“brother” berakhir vokal pendek; “early” tanpa “r” yang diucapkan.',
          },
          {
            id: 'p2-5',
            english: 'We usually eat dinner together.',
            indonesian: 'Kami biasanya makan malam bersama.',
            usNote: '“dinner” dan “together” berakhir bunyi “er” rhotic.',
            ukNote: '“dinner” dan “together” melemah lembut di suku kata terakhir.',
          },
          {
            id: 'p2-6',
            english: 'My mother cooks rice every morning.',
            indonesian: 'Ibu saya memasak nasi setiap pagi.',
            usNote: '“mother” menonjolkan bunyi “th” lembut diikuti “r” akhir.',
            ukNote: 'Vokal awal “morning” sedikit lebih panjang dan tidak berakhir “r”.',
          },
        ],
        meaningQuiz: [
          {
            id: 'mq2-3',
            promptEnglish: 'We usually eat dinner together.',
            options: [
              'Kami selalu memasak sarapan sendiri.',
              'Kami biasanya makan malam bersama.',
              'Mereka jarang pulang tepat waktu.',
            ],
            correctIndex: 1,
            explanation: '“usually” menandakan kebiasaan yang paling sering terjadi.',
          },
          {
            id: 'mq2-4',
            promptEnglish: 'My brother wakes up very early.',
            options: [
              'Kakak laki-laki saya tidur larut malam.',
              'Kakak laki-laki saya bangun sangat pagi.',
              'Adik saya suka olahraga sore.',
            ],
            correctIndex: 1,
            explanation: '“wakes up very early” artinya bangun sangat pagi.',
          },
        ],
        orderQuiz: [
          {
            id: 'oq2-2',
            promptIndonesian: 'Kami biasanya makan malam bersama.',
            correctTokens: ['We', 'usually', 'eat', 'dinner', 'together'],
            distractorTokens: ['breakfast'],
            hint: 'Letakkan kata keterangan “usually” sebelum kata kerja.',
          },
        ],
      },
    ],
  },
  {
    id: 'unit-3-travel-work',
    order: 3,
    level: 'A2',
    title: 'Jalan-Jalan & Kerja/Kuliah',
    description: 'Kalimat siap pakai saat bertanya arah, menjadwalkan rapat, dan diskusi singkat.',
    lessons: [
      {
        id: 'u3-tanya-arah',
        unitId: 'unit-3-travel-work',
        order: 1,
        level: 'A2',
        title: 'Navigasi & Transportasi Kota',
        summary: 'Tanyakan stasiun terdekat, jadwal kereta, dan arah jalan dengan ringkas.',
        estimatedMinutes: 6,
        xpReward: 60,
        phrases: [
          {
            id: 'p3-1',
            english: 'How long does the train take?',
            indonesian: 'Perjalanan keretanya makan waktu berapa lama?',
            usNote: 'Tekanan ada di “long”, “train”, dan “take” sebagai kata kunci.',
            ukNote: 'Pola tekanan serupa dengan vokal “a” di “train” terdengar rapi.',
          },
          {
            id: 'p3-2',
            english: 'Turn left right after the station.',
            indonesian: 'Belok kiri tepat setelah stasiun.',
            usNote: '“after” diakhiri “r” jelas; “right” meluncur pendek.',
            ukNote: '“after” memakai vokal panjang “a” dan tidak menekankan “r” akhir.',
          },
          {
            id: 'p3-3',
            english: 'Where can I buy a return ticket?',
            indonesian: 'Di mana saya bisa beli tiket pulang-pergi?',
            usNote: 'Di Amerika frasa “round-trip ticket” juga sangat lazim.',
            ukNote: 'Di Inggris “return ticket” langsung dipahami sebagai pulang-pergi.',
          },
        ],
        meaningQuiz: [
          {
            id: 'mq3-1',
            promptEnglish: 'Turn left right after the station.',
            options: [
              'Berhenti di depan lampu merah pertama.',
              'Belok kiri tepat setelah stasiun.',
              'Stasiunnya ada di sisi kanan.',
            ],
            correctIndex: 1,
            explanation: '“right after” bermakna tepat setelah melewati titik tersebut.',
          },
          {
            id: 'mq3-2',
            promptEnglish: 'How long does the train take?',
            options: [
              'Berapa harga tiket keretanya?',
              'Perjalanan keretanya makan waktu berapa lama?',
              'Dari peron mana kereta berangkat?',
            ],
            correctIndex: 1,
            explanation: '“How long ... take?” menanyakan durasi perjalanan.',
          },
        ],
        orderQuiz: [
          {
            id: 'oq3-1',
            promptIndonesian: 'Belok kiri tepat setelah stasiun.',
            correctTokens: ['Turn', 'left', 'right', 'after', 'the', 'station'],
            distractorTokens: ['before'],
            hint: 'Mulai dengan kata perintah “Turn left”.',
          },
        ],
      },
      {
        id: 'u3-rapat-kampus',
        unitId: 'unit-3-travel-work',
        order: 2,
        level: 'A2',
        title: 'Koordinasi Kerja & Kuliah',
        summary: 'Minta waktu diskusi, konfirmasi jadwal, dan sampaikan progres dengan jelas.',
        estimatedMinutes: 6,
        xpReward: 65,
        phrases: [
          {
            id: 'p3-4',
            english: 'Can we move the meeting to tomorrow?',
            indonesian: 'Bisa kita geser rapatnya ke besok?',
            usNote: '“meeting” terdengar cepat; “tomorrow” punya aksen jelas di “-mor-”.',
            ukNote: '“t” di “meeting” lebih tegas dan vokal di “tomorrow” lebih bulat.',
          },
          {
            id: 'p3-5',
            english: 'I will share the notes tonight.',
            indonesian: 'Saya akan bagikan catatannya malam ini.',
            usNote: 'Dalam obrolan cepat, “I will” sering disingkat menjadi “I’ll”.',
            ukNote: 'Sama-sama lazim disingkat, dengan “t” akhir “tonight” terdengar jelas.',
          },
          {
            id: 'p3-6',
            english: 'Let me know if you need help.',
            indonesian: 'Kabari saya kalau kamu butuh bantuan.',
            usNote: '“let me” sering menyatu ringan dan bunyi “k” pada “know” tidak dibaca.',
            ukNote: 'Huruf “k” tetap bisu pada “know”; “help” terdengar renyah di akhir.',
          },
        ],
        meaningQuiz: [
          {
            id: 'mq3-3',
            promptEnglish: 'Can we move the meeting to tomorrow?',
            options: [
              'Bisa kita batalkan tugas minggu ini?',
              'Bisa kita geser rapatnya ke besok?',
              'Ruang rapatnya sudah penuh hari ini.',
            ],
            correctIndex: 1,
            explanation: '“move ... to tomorrow” berarti menjadwalkan ulang ke esok hari.',
          },
          {
            id: 'mq3-4',
            promptEnglish: 'Let me know if you need help.',
            options: [
              'Tolong kerjakan bagian ini dulu.',
              'Kabari saya kalau kamu butuh bantuan.',
              'Saya belum membaca catatannya.',
            ],
            correctIndex: 1,
            explanation: '“Let me know” adalah ungkapan natural untuk meminta kabar balik.',
          },
        ],
        orderQuiz: [
          {
            id: 'oq3-2',
            promptIndonesian: 'Kabari saya kalau kamu butuh bantuan.',
            correctTokens: ['Let', 'me', 'know', 'if', 'you', 'need', 'help'],
            distractorTokens: ['later'],
            hint: 'Mulai dengan ungkapan “Let me know”.',
          },
        ],
      },
      {
        id: 'u3-pendapat-sopan',
        unitId: 'unit-3-travel-work',
        order: 3,
        level: 'A2',
        title: 'Menyampaikan Pendapat Sederhana',
        summary: 'Berbagi ide, setuju sebagian, atau minta klarifikasi tanpa terdengar kaku.',
        estimatedMinutes: 5,
        xpReward: 60,
        phrases: [
          {
            id: 'p3-7',
            english: 'I think this plan works better.',
            indonesian: 'Menurut saya rencana ini lebih efektif.',
            usNote: '“better” memakai ketukan “t” lembut; “works” tegas di “r” dan “ks”.',
            ukNote: '“better” menjaga bunyi “t” jelas tanpa menekankan “r” di akhir.',
          },
          {
            id: 'p3-8',
            english: 'Could you explain that part again?',
            indonesian: 'Bisa tolong jelaskan bagian itu lagi?',
            usNote: '“that part” dibaca pendek; nada akhir pertanyaan naik ringan.',
            ukNote: '“part” memakai vokal “a” lebih panjang tanpa “r” keras.',
          },
          {
            id: 'p3-9',
            english: 'Sounds good, I agree with you.',
            indonesian: 'Kedengarannya bagus, saya setuju dengan kamu.',
            usNote: '“sounds good” meluncur santai; “with” berujung bunyi “th” lembut.',
            ukNote: 'Pengucapan “good” pendek dan vokal “agree” terdengar panjang rapi.',
          },
        ],
        meaningQuiz: [
          {
            id: 'mq3-5',
            promptEnglish: 'Could you explain that part again?',
            options: [
              'Bisa tolong jelaskan bagian itu lagi?',
              'Bagian itu sudah selesai dicetak.',
              'Saya suka ide presentasi kamu.',
            ],
            correctIndex: 0,
            explanation: 'Gunakan frasa ini saat butuh penjelasan ulang dalam diskusi.',
          },
          {
            id: 'mq3-6',
            promptEnglish: 'I think this plan works better.',
            options: [
              'Rencana ini butuh waktu lebih lama.',
              'Menurut saya rencana ini lebih efektif.',
              'Kita tidak perlu membuat rencana baru.',
            ],
            correctIndex: 1,
            explanation: '“works better” bermakna bekerja atau berjalan lebih baik.',
          },
        ],
        orderQuiz: [
          {
            id: 'oq3-3',
            promptIndonesian: 'Kedengarannya bagus, saya setuju dengan kamu.',
            correctTokens: ['Sounds', 'good', 'I', 'agree', 'with', 'you'],
            distractorTokens: ['maybe'],
            hint: 'Awali dengan respons singkat “Sounds good”.',
          },
        ],
      },
    ],
  },
];

export const ALL_LESSONS: LessonItem[] = CURRICULUM_UNITS.flatMap((unit) => unit.lessons);

export function getLessonById(lessonId: string): {
  unit: CurriculumUnit;
  lesson: LessonItem;
  nextLesson: LessonItem | null;
} | null {
  for (const unit of CURRICULUM_UNITS) {
    const lesson = unit.lessons.find((item) => item.id === lessonId);
    if (!lesson) continue;
    const flatIndex = ALL_LESSONS.findIndex((item) => item.id === lesson.id);
    return {
      unit,
      lesson,
      nextLesson: flatIndex >= 0 && flatIndex + 1 < ALL_LESSONS.length ? ALL_LESSONS[flatIndex + 1] : null,
    };
  }
  return null;
}
