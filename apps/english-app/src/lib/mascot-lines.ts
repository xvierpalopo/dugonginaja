import type { MascotExpression, MascotId } from '@dugongin/mascot';

export type MascotLineTrigger =
  | 'tap'
  | 'enter'
  | 'quirk'
  | 'dark'
  | 'light'
  | 'milestone'
  | 'landing';

export interface MascotLine {
  text: string;
  /** Adds a DugonginAja link with this search query. */
  karaoke?: string;
}

const sing = (text: string, karaoke = 'english'): MascotLine => ({ text, karaoke });
const say = (...lines: string[]): MascotLine[] => lines.map((text) => ({ text }));

/** One voice per character. Every reading quoted here comes from the app's own phonetic engine. */
const LINES: Record<MascotId, Record<MascotLineTrigger, MascotLine[]>> = {
  nath: {
    tap: [
      sing('Udah pemanasan? Satu lagu dulu, yuk.'),
      ...say('Aku hafal bahasa Inggris dari reff, lho.'),
      sing('Kata susah jadi gampang kalau ada nadanya.'),
      ...say('Fals nggak apa-apa. Yang penting bunyinya keluar.', 'Ikuti ketukannya: pelan, pelan, cepat.'),
    ],
    enter: say('Balik lagi! Lagu apa yang nempel hari ini?', 'Cek suara: satu, dua. Oke, mulai.', 'Pemanasan dulu, baru yang susah.'),
    quirk: [
      sing('Karaoke sebentar? Satu lagu aja.'),
      ...say('Duh, reff itu nggak mau keluar dari kepala.'),
      sing('Lirik juga latihan ngomong, lho.'),
    ],
    dark: say('Lampu panggung mati. Pas buat lagu galau.'),
    light: say('Terang lagi! Lagu pagi, dong.'),
    milestone: say('Nada tingginya kena. Mulus!', 'Encore! Eh, maksudku lanjut.', 'Tepuk tangan buat kamu.'),
    landing: [sing('Habis latihan, nyanyi di DugonginAja, yuk.')],
  },
  jejes: {
    tap: say(
      'Satu frasa, lalu istirahat. Jalan?',
      'Salah itu biasa. Ulang sekali.',
      'Fokus ke satu kalimat dulu.',
      'Notifikasinya nanti. Ini sebentar.',
      'Aku percaya kamu. Buktikan.'
    ),
    enter: say('Datang tepat waktu. Bagus.', 'Pilih satu, kerjakan sampai selesai.', 'Kemarin sudah. Hari ini juga.'),
    quirk: say('Masih di sini? Bagus.', 'Duduk tegak. Suaramu jadi lebih jelas.', 'Satu soal lagi, baru buka chat.'),
    dark: say('Gelap boleh. Ketiduran jangan.'),
    light: say('Terang. Nggak ada alasan ngantuk.'),
    milestone: say('Rapi. Lanjut selagi panas.', 'Nah, bisa, kan?', 'Selesai. Aku catat.'),
    landing: say('Beberapa menit sehari. Segitu dulu.'),
  },
  vanvan: {
    tap: say(
      'Di US, “water” dibaca “woder”. Kok bisa, ya?',
      'Santai, aku juga sering kebolak-balik.',
      'Tebak artinya dulu, baru intip.',
      'Orang UK bilang “schedule” jadi “syejul”. Lucu.',
      'Eh, mau bahas satu kata bareng?'
    ),
    enter: say('Hai! Tadi aku nemu kata aneh.', 'Belajar bareng, yuk. Aku temenin.', 'Mulai dari yang bikin kamu penasaran.'),
    quirk: say('Kacamataku burem, atau ini memang susah?', 'Kira-kira kenapa bahasa Inggris banyak huruf bisu?', '“Dance” di UK dibaca “dans”. Baru tahu aku.'),
    dark: say('Mode begadang. Aku bikin teh dulu.'),
    light: say('Wah, silau! Kacamataku mana?'),
    milestone: say('Lho, kok kamu cepat banget?', 'Seru! Aku ikut seneng.', 'Oh, begitu caranya. Aku catat, ya.'),
    landing: say('“Water” kok dibaca “woder”? Cari tahu, yuk.'),
  },
  zazam: {
    tap: say(
      'Coba bedain pelafalannya pelan-pelan.',
      'Dengar dulu. Bicara belakangan.',
      'Bunyi di akhir kata sering hilang. Jaga itu.',
      'Ulang dalam hati, lalu ucapkan.',
      'Satu kata yang pas sudah cukup.'
    ),
    enter: say('Tarik napas. Lalu mulai.', 'Tidak usah buru-buru.', 'Ingat satu kata dari kemarin?'),
    quirk: say('Hmm… bunyi “th” itu soal lidah, bukan suara.', 'Diam sebentar juga latihan mendengar.', 'Kata yang sulit biasanya cuma belum akrab.'),
    dark: say('Lebih tenang begini.'),
    light: say('Pagi yang jernih. Mari mulai.'),
    milestone: say('Pelan, tapi sampai.', 'Dengar bedanya sekarang?', 'Kerja yang tenang. Bagus.'),
    landing: say('Coba ucapkan pelan. Dengar bedanya.'),
  },
  dugong: {
    tap: say(
      'Aku berenang pelan. Belajarmu juga boleh pelan.',
      'Tadi latihan bilang “water”. Malah kebanyakan minum.',
      'Geli! Oke, sekali lagi boleh.',
      'Aku nggak punya kaki, jadi nggak pernah salah langkah.',
      'Sudah makan? Aku barusan lamun sepiring.'
    ),
    enter: say('Masuk, masuk! Airnya lagi enak.', 'Halo lagi. Kursimu masih hangat.', 'Tuan rumah siap. Kamu gimana?'),
    quirk: say('Blub. Itu tadi bahasa dugong.', 'Kalau bosan, goyangin ekor. Aku sih begitu.', 'Jangan lupa ambil napas. Aku tiap lima menit.'),
    dark: say('Serasa di laut dalam. Nyaman.'),
    light: say('Aduh, silau! Eh, hangat juga.'),
    milestone: say('Hebat! Aku salto. Pelan, tapi salto.', 'Ini baru tamu kebanggaan.', 'Tos sirip!'),
    landing: say('Halo, aku Dugong. Anggap rumah sendiri, ya.'),
  },
};

/** How each character answers a tap, in rotation. */
export const TAP_REACTIONS: Record<MascotId, readonly MascotExpression[]> = {
  nath: ['happy', 'speaking', 'encourage'],
  jejes: ['encourage', 'speaking', 'happy'],
  vanvan: ['thinking', 'happy', 'oops'],
  zazam: ['thinking', 'encourage', 'happy'],
  dugong: ['happy', 'oops', 'encourage'],
};

const cursor = new Map<string, number>();

/** Next line in rotation, so nobody hears the same sentence twice in a row. */
export function nextMascotLine(id: MascotId, trigger: MascotLineTrigger): MascotLine {
  const pool = LINES[id][trigger];
  const key = `${id}:${trigger}`;
  const index = cursor.get(key) ?? 0;
  cursor.set(key, index + 1);
  return pool[index % pool.length];
}
