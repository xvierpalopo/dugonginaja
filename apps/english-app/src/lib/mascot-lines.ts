import { DIALOGUE, sayLine, type DialogueContext } from '@dugongin/mascot/dialogue';
import type { MascotId } from '@dugongin/mascot/types';
import { courseName, getCourse } from '@/data/courses/registry';
import { tr, uiLocale } from './i18n';
import { readingIn } from './reading-script';
import type { CourseId } from './types';

/** Moments in the app; the words come from the dialogue bank that both apps share. */
export type MascotLineTrigger = 'tap' | 'quirk' | 'dark' | 'light' | DialogueContext;

export interface MascotLine {
  text: string;
  /** Adds a DugonginAja link, when there are songs in the language being learned. */
  karaoke?: boolean;
}

/** Answers to the theme switch: only this app has one with a mascot next to it. */
export const THEME: Record<MascotId, Record<'dark' | 'light', string>> = {
  nath: { dark: 'Lampunya redup. Serasa konser akustik.', light: 'Terang! Enaknya lagu yang semangat.' },
  jejes: { dark: 'Gelap boleh. Ketiduran jangan.', light: 'Terang. Sekarang nggak ada alasan ngantuk.' },
  vanvan: { dark: 'Nah, mataku berterima kasih.', light: 'Silau. Kacamataku bukan yang hitam.' },
  zazam: { dark: 'Begini lebih tenang.', light: 'Hurufnya jadi lebih jelas.' },
  dugong: { dark: 'Kayak di laut dalam. Nyaman!', light: 'Aduh, silau! Eh, hangat juga.' },
};

/** A word worth saying today in each language: as written, as read, and what it means. */
const WORDS: Record<CourseId, readonly [text: string, reading: string, meaning: string]> = {
  en: ['Nice', 'nais', 'bagus'],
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

const ABOUT_WORD: Record<MascotId, string> = {
  nath: '“{text}”, bacanya “{reading}”. Enak dinyanyiin!',
  jejes: '“{text}” artinya {meaning}. Ingat yang ini.',
  vanvan: '“{text}” dibaca “{reading}”. Kayaknya. Eh, iya, benar.',
  zazam: 'Coba pelan: “{reading}”. Itu “{text}”.',
  dugong: '“{text}”! Artinya {meaning}. Aku baru belajar tadi.',
};
/** What the character says about the word of the day of a language. */
export function aboutWord(id: MascotId, courseId: CourseId): string {
  const [text, reading, meaning] = WORDS[courseId];
  return tr(ABOUT_WORD[id])
    .replace('{text}', text)
    .replace('{reading}', readingIn(uiLocale(), courseId, reading))
    .replace('{meaning}', tr(meaning));
}
/** An invitation to sing in a language of the course. */
export const inviteLine = (id: MascotId, context: DialogueContext, count: number, courseId: CourseId): string =>
  tr(sayLine(id, context, count, '{bahasa}')).replaceAll('{bahasa}', courseName(courseId));

/** Page greeting, by how far the learner is. */
export const GREETINGS: Record<MascotId, Record<'start' | 'progress' | 'done', MascotLine>> = {
  nath: {
    start: { text: 'Mulai dari sini, yuk. Yang pendek dulu.' },
    progress: { text: 'Kamu sudah sampai sini! Lanjut?' },
    done: { text: 'Semua selesai! Ulang yang paling kamu suka.' },
  },
  jejes: {
    start: { text: 'Tekan Mulai. Sisanya gampang.' },
    progress: { text: 'Sudah jalan. Jangan berhenti di sini.' },
    done: { text: 'Semua beres. Ulang yang skornya rendah.' },
  },
  vanvan: {
    start: { text: 'Mulai dari cara bacanya. Aku juga masih suka salah.' },
    progress: { text: 'Pelan-pelan aja. Aku juga ngos-ngosan.' },
    done: { text: 'Lho, habis? Ulang satu, temani aku.' },
  },
  zazam: {
    start: { text: 'Satu kalimat dulu. Dengarkan baik-baik.' },
    progress: { text: 'Kamu sudah sejauh ini. Kita sambung, ya.' },
    done: { text: 'Selesai. Coba lagi tanpa melihat teksnya.' },
  },
  dugong: {
    start: { text: 'Selamat datang! Bagian ini masih dangkal, kok.' },
    progress: { text: 'Kamu berenang jauh juga! Terus, yuk.' },
    done: { text: 'Sampai laut lepas! Tos sirip.' },
  },
};

/** How they introduce themselves in the picker, and in the voice preview. */
export const MASCOT_INTRO: Record<MascotId, string> = {
  nath: 'Belajar sama aku, yuk. Sambil nyanyi juga boleh.',
  jejes: 'Aku ingatkan, kamu kerjakan. Sepakat?',
  vanvan: 'Aku juga masih belajar. Jadi kita impas.',
  zazam: 'Kita dengar satu per satu. Nggak usah buru-buru.',
  dugong: 'Halo! Aku jago tahan napas, bukan tata bahasa.',
};

/** Every fixed Indonesian line of the app, for the translations and the recordings. */
export const ownLines = (id: MascotId): string[] => [...Object.values(THEME[id]), MASCOT_INTRO[id], ...Object.values(GREETINGS[id]).map(({ text }) => text)];
export const wordTexts = (): string[] => [...Object.values(ABOUT_WORD), ...Object.values(WORDS).map(([, , meaning]) => meaning)];

const cursor = new Map<string, number>();
const turn = (key: string) => {
  const index = cursor.get(key) ?? 0;
  cursor.set(key, index + 1);
  return index;
};

/** Next line in rotation, so nobody hears the same sentence twice in a row. */
export function nextMascotLine(id: MascotId, trigger: MascotLineTrigger, courseId: CourseId): MascotLine {
  if (trigger === 'dark' || trigger === 'light') return { text: tr(THEME[id][trigger]) };
  const course = getCourse(courseId);
  const index = turn(`${id}:${trigger}:${courseId}`);
  const say = (context: DialogueContext, count: number): MascotLine => ({
    text: inviteLine(id, context, count, courseId),
    ...(context === 'karaoke_invite' ? { karaoke: true } : {}),
  });
  if (trigger === 'tap') {
    // The word of the language first, then the character's own remarks.
    const round = index % (DIALOGUE[id].tap_idle.length + 1);
    return round === 0 ? { text: aboutWord(id, courseId) } : say('tap_idle', round - 1);
  }
  if (trigger === 'quirk') return say(index % 2 === 1 && course.karaokeQuery ? 'karaoke_invite' : 'loading_tip', index >> 1);
  if (trigger === 'karaoke_invite' && !course.karaokeQuery) return say('tap_idle', index);
  return say(trigger, index);
}
