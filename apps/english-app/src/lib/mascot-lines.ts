import { DIALOGUE, sayLine, type DialogueContext, type MascotId } from '@dugongin/mascot';
import { getCourse } from '@/data/courses/registry';
import type { CourseId } from './types';

/** Moments in the app; the words come from the dialogue bank that both apps share. */
export type MascotLineTrigger = 'tap' | 'quirk' | 'dark' | 'light' | DialogueContext;

export interface MascotLine {
  text: string;
  /** Adds a DugonginAja link, when there are songs in the language being learned. */
  karaoke?: boolean;
}

/** Answers to the theme switch: only this app has one with a mascot next to it. */
const THEME: Record<MascotId, Record<'dark' | 'light', string>> = {
  nath: { dark: 'Lampunya redup. Serasa konser akustik.', light: 'Terang! Enaknya lagu yang semangat.' },
  jejes: { dark: 'Gelap boleh. Ketiduran jangan.', light: 'Terang. Sekarang nggak ada alasan ngantuk.' },
  vanvan: { dark: 'Nah, mataku berterima kasih.', light: 'Silau. Kacamataku bukan yang hitam.' },
  zazam: { dark: 'Begini lebih tenang.', light: 'Hurufnya jadi lebih jelas.' },
  dugong: { dark: 'Kayak di laut dalam. Nyaman!', light: 'Aduh, silau! Eh, hangat juga.' },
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
  jejes: (text, _reading, meaning) => `“${text}” artinya ${meaning}. Ingat yang ini.`,
  vanvan: (text, reading) => `“${text}” dibaca “${reading}”. Kayaknya. Eh, iya, benar.`,
  zazam: (text, reading) => `Coba pelan: “${reading}”. Itu “${text}”.`,
  dugong: (text, _reading, meaning) => `“${text}”! Artinya ${meaning}. Aku baru belajar tadi.`,
};

/** How they introduce themselves in the picker, and in the voice preview. */
export const MASCOT_INTRO: Record<MascotId, string> = {
  nath: 'Belajar sama aku, yuk. Sambil nyanyi juga boleh.',
  jejes: 'Aku ingatkan, kamu kerjakan. Sepakat?',
  vanvan: 'Aku juga masih belajar. Jadi kita impas.',
  zazam: 'Kita dengar satu per satu. Nggak usah buru-buru.',
  dugong: 'Halo! Aku jago tahan napas, bukan tata bahasa.',
};

const cursor = new Map<string, number>();
const turn = (key: string) => {
  const index = cursor.get(key) ?? 0;
  cursor.set(key, index + 1);
  return index;
};

/** Next line in rotation, so nobody hears the same sentence twice in a row. */
export function nextMascotLine(id: MascotId, trigger: MascotLineTrigger, courseId: CourseId): MascotLine {
  if (trigger === 'dark' || trigger === 'light') return { text: THEME[id][trigger] };
  const course = getCourse(courseId);
  const index = turn(`${id}:${trigger}:${courseId}`);
  const say = (context: DialogueContext, count: number): MascotLine => ({
    text: sayLine(id, context, count, course.name),
    ...(context === 'karaoke_invite' ? { karaoke: true } : {}),
  });
  if (trigger === 'tap') {
    // The word of the language first, then the character's own remarks.
    const round = index % (DIALOGUE[id].tap_idle.length + 1);
    return round === 0 ? { text: ABOUT_WORD[id](...WORDS[courseId]) } : say('tap_idle', round - 1);
  }
  if (trigger === 'quirk') return say(index % 2 === 1 && course.karaokeQuery ? 'karaoke_invite' : 'loading_tip', index >> 1);
  if (trigger === 'karaoke_invite' && !course.karaokeQuery) return say('tap_idle', index);
  return say(trigger, index);
}
