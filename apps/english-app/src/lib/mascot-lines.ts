import type { MascotExpression, MascotId } from '@dugongin/mascot';
import type { CourseId } from './types';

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
  /** Adds a DugonginAja link, when there are songs in the language being learned. */
  karaoke?: boolean;
}

const sing = (text: string): MascotLine => ({ text, karaoke: true });
const say = (...lines: string[]): MascotLine[] => lines.map((text) => ({ text }));

/** One voice per character. These lines fit every language. */
const LINES: Record<MascotId, Record<MascotLineTrigger, MascotLine[]>> = {
  nath: {
    tap: [
      sing('Udah pemanasan? Satu lagu dulu, yuk.'),
      ...say('Aku hafal kata baru dari reff, lho.'),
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
      'Satu kalimat, lalu istirahat. Jalan?',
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
      'Santai, aku juga sering kebolak-balik.',
      'Tebak artinya dulu, baru intip.',
      'Kata ini lucu bunyinya. Coba, deh.',
      'Eh, mau bahas satu kata bareng?'
    ),
    enter: say('Hai! Tadi aku nemu kata aneh.', 'Belajar bareng, yuk. Aku temenin.', 'Mulai dari yang bikin kamu penasaran.'),
    quirk: say('Kacamataku burem, atau ini memang susah?', 'Kira-kira siapa yang bikin kata ini, ya?', 'Aku nyatet terus, bacanya kapan?'),
    dark: say('Mode begadang. Aku bikin teh dulu.'),
    light: say('Wah, silau! Kacamataku mana?'),
    milestone: say('Lho, kok kamu cepat banget?', 'Seru! Aku ikut seneng.', 'Oh, begitu caranya. Aku catat, ya.'),
    landing: say('Bahasa mana dulu, ya? Aku bingung.'),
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
    quirk: say('Mulut boleh salah. Telinga pelan-pelan belajar.', 'Diam sebentar juga latihan mendengar.', 'Kata yang sulit biasanya cuma belum akrab.'),
    dark: say('Lebih tenang begini.'),
    light: say('Pagi yang jernih. Mari mulai.'),
    milestone: say('Pelan, tapi sampai.', 'Dengar bedanya sekarang?', 'Kerja yang tenang. Bagus.'),
    landing: say('Coba ucapkan pelan. Dengar bedanya.'),
  },
  dugong: {
    tap: say(
      'Aku berenang pelan. Belajarmu juga boleh pelan.',
      'Tadi aku latihan pesan minum. Jadi haus.',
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

/** A word worth saying today in each language: as written, as read, and what it means. */
const WORDS: Record<CourseId, readonly [text: string, reading: string, meaning: string]> = {
  en: ['Nice!', 'nais', 'bagus'],
  ko: ['좋아요', 'joayo', 'suka'],
  ja: ['すごい', 'sugoi', 'hebat'],
  id: ['Mantap', 'mantep', 'bagus sekali'],
  fr: ['Bravo', 'bravo', 'hebat'],
  es: ['Vamos', 'bamos', 'ayo'],
  de: ['Super', 'zuper', 'hebat'],
  zh: ['加油', 'jyayou', 'semangat'],
  it: ['Bravo', 'bravo', 'hebat'],
  ar: ['يلا', 'yalla', 'ayo'],
  ru: ['Давай', 'davai', 'ayo'],
  th: ['ดีมาก', 'di mak', 'bagus sekali'],
  pt: ['Vamos', 'vamus', 'ayo'],
  nl: ['Goed zo', 'khut zo', 'bagus'],
  vi: ['Tốt lắm', 'tot lam', 'bagus sekali'],
  tl: ['Tara', 'tara', 'ayo'],
};

const ABOUT_WORD: Record<MascotId, (text: string, reading: string, meaning: string) => string> = {
  nath: (text, reading) => `“${text}”, bacanya “${reading}”. Enak dinyanyiin!`,
  jejes: (text, _reading, meaning) => `“${text}” artinya ${meaning}. Hafalkan satu itu.`,
  vanvan: (text, reading) => `“${text}” dibaca “${reading}”, kan? Kan?`,
  zazam: (text, reading) => `Coba pelan: “${reading}”. Itu “${text}”.`,
  dugong: (text, _reading, meaning) => `“${text}”! Itu “${meaning}” versi sini.`,
};

/** The same character, talking about the language being learned. */
function courseLine(id: MascotId, courseId: CourseId): MascotLine {
  return { text: ABOUT_WORD[id](...WORDS[courseId]) };
}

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
export function nextMascotLine(id: MascotId, trigger: MascotLineTrigger, courseId: CourseId): MascotLine {
  const pool = trigger === 'tap' ? [courseLine(id, courseId), ...LINES[id].tap] : LINES[id][trigger];
  const key = `${id}:${trigger}:${courseId}`;
  const index = cursor.get(key) ?? 0;
  cursor.set(key, index + 1);
  return pool[index % pool.length];
}
