import type { MascotId } from '@dugongin/mascot';

export type Gender = 'female' | 'male';
interface VoiceProfile {
  gender: Gender;
  pitch: number;
  rate: number;
  /** Which voice of that gender: two characters of one gender get two voices when the device has them. */
  place: number;
}

export const CHARACTER_VOICES: Readonly<Record<MascotId, VoiceProfile>> = {
  nath: { gender: 'female', pitch: 1.08, rate: 1, place: 0 },
  jejes: { gender: 'female', pitch: 1, rate: 1.02, place: 1 },
  vanvan: { gender: 'male', pitch: 0.94, rate: 0.97, place: 0 },
  zazam: { gender: 'male', pitch: 0.87, rate: 0.92, place: 1 },
  dugong: { gender: 'female', pitch: 1.14, rate: 0.98, place: 2 },
};
/** The slow button, on top of the character's own tempo. */
export const SLOW = 0.65;
/** The only voice on the device has the other gender: pitch has to tell the characters apart. */
const CROSS_PITCH: Readonly<Record<MascotId, number>> = { nath: 1.35, jejes: 1.22, vanvan: 0.76, zazam: 0.66, dugong: 1.42 };

/**
 * The Web Speech API does not say whether a voice is female or male, so names decide.
 * Voices of macOS, iOS, Windows, Edge, Chrome and Android for the 16 course languages; names and
 * genders follow the public Readium Speech lists (docs/CHARACTER_VOICE_BIBLE.md §6).
 */
const NAMES: Readonly<Record<string, readonly [female: string, male: string]>> = {
  en: [
    'samantha ava allison susan zoe nora joelle kate serena stephanie martha tessa karen moira fiona catherine nicky aria jenny michelle ana emma sonia libby maisie zira hazel heera natasha clara emily molly google-us-english',
    'alex aaron daniel fred tom nathan evan oliver arthur gordon rishi lee guy davis christopher eric roger steffan andrew brian ryan thomas george david mark james william liam connor',
  ],
  ko: ['yuna sora suhyun jian sunhi heami google-한국의', 'minsu injoon hyunsu'],
  ja: ['kyoko o-ren nanami ayumi haruka sayaka google-日本語', 'otoya hattori keita ichiro'],
  id: ['damayanti gadis google-bahasa-indonesia', 'ardi andika'],
  fr: ['amélie audrey aurélie marie aude chantal denise eloise vivienne hortense julie caroline google-français', 'thomas nicolas jacques daniel henri remy paul claude guillaume'],
  es: ['mónica marisol paulina angelica elvira ximena dalia helena laura sabina google-español', 'jorge juan diego carlos alvaro pablo raul'],
  de: ['anna petra helena katja amala seraphina hedda google-deutsch', 'markus viktor yannick martin conrad killian florian stefan'],
  zh: ['tingting lili lilian shanshan xiaoxiao xiaoyi huihui yaoyao yunxia meijia google-普通话', 'bobo haohao binbin yunjian yunxi yunyang kangkang li-mu'],
  it: ['alice federica emma paola elsa isabella google-italiano', 'luca cosimo diego giuseppe'],
  ar: ['laila mariam zariyah amany hoda salma fatima', 'majed tarik hamed naayf shakir hamdan'],
  ru: ['milena katya svetlana ekaterina irina google-русский', 'yuri dmitry pavel'],
  th: ['kanya narisa premwadee', 'niwat pattara'],
  pt: ['luciana fernanda joana catarina francisca thalita maria raquel google-português', 'felipe joaquim antonio duarte daniel'],
  nl: ['ellen claire colette fenna hanna', 'xander frank maarten google-nederlands'],
  vi: ['linh hoaimy', 'an nam namminh'],
  fil: ['rosa blessica', 'angelo'],
};
/** Apple voices that speak many languages: “Flo (German (Germany))”. */
const SHARED: readonly [string, string] = ['flo sandy shelley grandma', 'eddy reed rocko grandpa'];
/** Joke voices and very old ones that nobody should learn from. */
const SKIP = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|junior|kathy|organ|superstar|ralph|trinoids|whisper|wobble|zarvox)\b/i;
const LAST = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|fred)\b/i;

interface VoiceLike {
  name: string;
  lang: string;
}
const tagOf = (voice: { lang: string }) => voice.lang.toLowerCase().replace('_', '-');
const baseOf = (tag: string) => ({ in: 'id', tl: 'fil', cmn: 'zh' })[tag.split('-')[0]] ?? tag.split('-')[0];
const words = (name: string) => ` ${name.toLowerCase().replace(/multilingual|neural/g, '').replace(/[^\p{L}\p{M}]+/gu, ' ').trim()} `;
const has = (name: string, list: string) => list.split(' ').some((n) => words(name).includes(` ${n.replace(/-/g, ' ')} `));

export function genderOf(voice: VoiceLike): Gender | null {
  if (/\bfemale\b|woman/i.test(voice.name)) return 'female';
  if (/\bmale\b/i.test(voice.name)) return 'male';
  const [female, male] = NAMES[baseOf(tagOf(voice))] ?? ['', ''];
  if ((female && has(voice.name, female)) || has(voice.name, SHARED[0])) return 'female';
  if ((male && has(voice.name, male)) || has(voice.name, SHARED[1])) return 'male';
  return null;
}

/** Voices for a language: the exact region first, joke voices never, character voices of Apple last. */
export function voicesFor<V extends { lang: string; name?: string }>(voices: readonly V[], locale: string): V[] {
  const target = locale.toLowerCase();
  const rank = (v: V) => (tagOf(v) === target ? 0 : 2) + (LAST.test(v.name ?? '') ? 1 : 0);
  return voices
    .filter((v) => baseOf(tagOf(v)) === baseOf(target) && tagOf(v) !== 'zh-hk' && !SKIP.test(v.name ?? ''))
    .map((v, i) => ({ v, i }))
    .sort((a, b) => rank(a.v) - rank(b.v) || a.i - b.i)
    .map(({ v }) => v);
}

export interface CharacterSpeech<V> {
  voice: V | null;
  pitch: number;
  rate: number;
}

/** The voice, pitch and tempo of a character in a language, from what this device has. */
export function characterSpeech<V extends VoiceLike>(voices: readonly V[], locale: string, id: MascotId, slow = false): CharacterSpeech<V> {
  const { gender, pitch, rate, place } = CHARACTER_VOICES[id];
  const all = voicesFor(voices, locale);
  // The regional voice is the one the lesson teaches; other regions only when it has no such gender.
  const own = all.filter((v) => genderOf(v) === gender);
  const exact = own.filter((v) => tagOf(v) === locale.toLowerCase());
  const pool = exact.length > 0 ? exact : own;
  const tempo = rate * (slow ? SLOW : 1);
  if (pool.length > 0) return { voice: pool[Math.min(place, pool.length - 1)], pitch, rate: tempo };
  const voice = all[0] ?? null;
  const other = voice ? genderOf(voice) : null;
  return { voice, pitch: other && other !== gender ? CROSS_PITCH[id] : pitch, rate: tempo };
}
