import type { MascotId } from './types';

/**
 * What the characters say, in both apps. Profiles, forbidden wording and sources:
 * docs/CHARACTER_VOICE_BIBLE.md. `{bahasa}` becomes the language being learned or sung.
 */
export type DialogueContext =
  | 'tap_idle'
  | 'greeting'
  | 'correct'
  | 'wrong'
  | 'streak'
  | 'lesson_complete'
  | 'rank_up_or_safe'
  /** A gold chest, a higher league, a kept promise. */
  | 'triumph'
  | 'karaoke_invite'
  | 'loading_tip';

export const DIALOGUE: Readonly<Record<MascotId, Readonly<Record<DialogueContext, readonly string[]>>>> = {
  // Vinie: warm, quick to cheer, hears a tune in everything.
  nath: {
    tap_idle: ['Reff semalam masih nyangkut di kepalaku.', 'Coba ucapkan sambil ketuk meja. Seru!', 'Fals sedikit nggak apa-apa, kok.', 'Aku lagi pemanasan. Ikut?'],
    greeting: ['Eh, kamu datang! Mulai yang mana?', 'Halo! Suaramu sudah siap?', 'Pas banget, aku baru mau mulai.'],
    correct: ['Pas banget!', 'Nah, enak didengar!', 'Mulus!'],
    wrong: ['Dikit lagi, kok.', 'Nggak apa-apa, kita ulang.', 'Nyaris! Dengar sekali lagi.'],
    streak: ['Wah, nyambung terus!', 'Lancar banget!', 'Jangan berhenti dulu!'],
    lesson_complete: ['Selesai! Tepuk tangan dulu, dong.', 'Satu pelajaran beres. Aku ikut senang!', 'Yang tadi bagus. Besok lagi, ya!'],
    rank_up_or_safe: ['Lihat peringkatmu. Asyik, kan?', 'Minggu ini kamu rajin banget!'],
    triumph: ['Dapat lagi! Aku joget duluan, ya.', 'Hasil kerjamu, nih. Rayakan!'],
    karaoke_invite: ['Ada lagu {bahasa}, nih. Nyanyi, yuk!', 'Istirahat sambil nyanyi lagu {bahasa}?'],
    loading_tip: ['Dengar dulu, baru ikuti. Lebih gampang.', 'Kalau lupa kata, ingat nadanya.'],
  },
  // Jessica: sharp and brief, supportive by keeping you at it.
  jejes: {
    tap_idle: ['Satu kalimat dulu. Sekarang.', 'Ponselmu di sini, jadi sekalian belajar.', 'Aku tunggu. Santai, tapi jangan lama.', 'Yang kemarin masih ingat?'],
    greeting: ['Datang juga. Langsung mulai, ya.', 'Pilih satu, kerjakan sampai habis.', 'Lima menit cukup. Ayo.'],
    correct: ['Benar.', 'Tepat. Lanjut.', 'Nah, bisa, kan?'],
    wrong: ['Belum. Cek lagi.', 'Salah satu kata. Perhatikan.', 'Belum pas. Ulangi nanti.'],
    streak: ['Rapi. Pertahankan.', 'Benar terus. Bagus.', 'Fokusmu lagi bagus.'],
    lesson_complete: ['Selesai. Kerjamu rapi.', 'Beres. Besok jam segini lagi.', 'Bagus. Yang salah tadi, ulang sekali.'],
    rank_up_or_safe: ['Posisimu bagus. Jaga sampai Minggu.', 'Peringkat aman kalau besok kamu datang.'],
    triumph: ['Ini hasil kerjamu. Terima saja.', 'Boleh joget sebentar. Kamu pantas.'],
    karaoke_invite: ['Capek baca? Nyanyi lagu {bahasa} saja.', 'Satu lagu {bahasa}, lalu balik ke sini.'],
    loading_tip: ['Ucapkan keras-keras. Jangan cuma dibaca.', 'Sedikit tiap hari. Itu yang nempel.'],
  },
  // Evans: relaxed, dry, jokes at his own expense.
  vanvan: {
    tap_idle: ['Kacamataku burem, atau soalnya yang susah?', 'Aku tadi salah baca. Jangan bilang-bilang.', 'Tenang, aku juga masih ngintip artinya.', 'Kalau bingung, tebak dulu. Aku sering begitu.'],
    greeting: ['Hai. Aku sudah di sini dari tadi.', 'Belajar bareng, yuk. Aku bawa camilan.', 'Mulai pelan aja. Aku juga belum panas.'],
    correct: ['Lho, benar.', 'Wah, aku kalah cepat.', 'Betul. Gaya, ih.'],
    wrong: ['Aku juga kira itu tadi.', 'Yah, mirip padahal.', 'Oke, kita pura-pura lupa.'],
    streak: ['Ini kamu nyontek siapa?', 'Benar terus. Aku curiga.', 'Sisain satu buat aku, dong.'],
    lesson_complete: ['Selesai. Aku bahkan belum duduk.', 'Beres juga. Traktir dirimu, sana.', 'Habis. Kamu cepat, aku yang capek.'],
    rank_up_or_safe: ['Peringkatmu lebih rapi dari kamarku.', 'Minggu ini kamu yang di depan. Aku nonton.'],
    triumph: ['Aku yang joget, kamu yang menang. Adil.', 'Kamu dapat hadiah. Aku dapat keringat.'],
    karaoke_invite: ['Suaraku pas-pasan, tapi ada lagu {bahasa}.', 'Lagu {bahasa}, aku hafal reff-nya doang.'],
    loading_tip: ['Sebentar, internetnya lagi mikir.', 'Kata yang bunyinya lucu paling gampang diingat.'],
  },
  // Azzam: calm, notices small things, asks rather than tells.
  zazam: {
    tap_idle: ['Tadi bunyi akhirnya kedengaran nggak?', 'Coba dengarkan sekali tanpa membaca.', 'Kata itu ternyata sering muncul, ya.', 'Aku lagi baca. Kamu lagi cari apa?'],
    greeting: ['Halo. Mau mulai dari yang pendek?', 'Kamu kembali. Kita sambung yang kemarin.', 'Tempatnya sepi. Enak buat belajar.'],
    correct: ['Ya, itu dia.', 'Benar. Kamu teliti.', 'Kedengaran bedanya, kan?'],
    wrong: ['Coba lihat kata terakhirnya.', 'Dekat. Ada satu yang tertukar.', 'Wajar, dua kata itu mirip.'],
    streak: ['Kamu mulai hafal polanya.', 'Tenang, dan benar semua.', 'Dari tadi nggak ada yang lewat.'],
    lesson_complete: ['Selesai. Kata mana yang paling kamu ingat?', 'Tadi kamu lebih tenang dari kemarin.', 'Cukup untuk hari ini. Istirahat, ya.'],
    rank_up_or_safe: ['Naiknya pelan, tapi kelihatan.', 'Peringkatmu aman. Nggak perlu buru-buru.'],
    triumph: ['Pelan-pelan, sampai juga.', 'Nikmati dulu. Kamu sudah usaha.'],
    karaoke_invite: ['Lirik lagu {bahasa} enak dibaca pelan-pelan.', 'Coba satu lagu {bahasa}. Dengar kata yang kamu kenal.'],
    loading_tip: ['Tutup mata sebentar, lalu dengarkan.', 'Kalimat pendek lebih gampang diingat.'],
  },
  // The dugong: innocent, cheerful, everything is about the sea.
  dugong: {
    tap_idle: ['Geli! Sekali lagi, dong.', 'Barusan aku makan lamun. Kamu sudah makan?', 'Blub. Itu artinya halo.', 'Siripku pegal. Tadi kebanyakan dadah.'],
    greeting: ['Halo! Airnya lagi enak, lho.', 'Kamu datang! Aku sampai muter-muter.', 'Masuk, masuk. Kakinya nggak usah basah.'],
    correct: ['Yey, benar!', 'Tos sirip!', 'Hebat! Blub blub!'],
    wrong: ['Ups, kepeleset ombak.', 'Nggak apa-apa. Aku juga sering nyasar.', 'Hampir! Napas dulu, yuk.'],
    streak: ['Kamu berenang kencang banget!', 'Benar lagi! Aku sampai salto.', 'Wah, arusnya lagi bagus!'],
    lesson_complete: ['Sampai pantai! Kamu keren.', 'Selesai! Aku mau pamer ke ikan-ikan.', 'Hore! Peluk sirip dulu.'],
    rank_up_or_safe: ['Kamu mengapung di atas! Aku lihat dari bawah.', 'Posisimu enak. Kayak tidur di ombak.'],
    triumph: ['Kita dapat! Siripku pegal tepuk tangan.', 'Hore! Ekorku nggak bisa diam.'],
    karaoke_invite: ['Aku bisa lagu {bahasa}! Blub di bagian reff.', 'Nyanyi lagu {bahasa}, yuk. Ikan-ikan ikut.'],
    loading_tip: ['Aku ambil napas dulu. Kamu juga, ya.', 'Belajar itu kayak ombak. Datang lagi, datang lagi.'],
  },
};

/** `count` picks the line, so callers rotate instead of repeating one. */
export function sayLine(id: MascotId, context: DialogueContext, count: number, language = 'baru'): string {
  const lines = DIALOGUE[id][context];
  return lines[((count % lines.length) + lines.length) % lines.length].replaceAll('{bahasa}', language);
}
