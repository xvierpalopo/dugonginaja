import { SONG_LESSONS, type SongLessonRef } from '@dugongin/bridge';
import { t, uiLocale } from '@/lib/i18n';
import type { LessonStep } from '@/lib/lesson-steps';
import { readingIn } from '@/lib/reading-script';
import type { CourseId, GapQuizItem, LessonItem, LessonPhrase, MeaningQuizItem } from '@/lib/types';
import { orderItem, phraseOf, type PhraseSeed } from './courses/build';

type Reading = PhraseSeed[1];
type Span = readonly [from: number, to: number];
/**
 * `heard`: the lines of the song, in seconds, in which the word is sung. The sentences are our own; nothing
 * of the lyrics is in here. `[…]` marks the word inside its sentence.
 */
interface WordSeed {
  word: string;
  reading: Reading;
  meaning: string;
  sentence: readonly [text: string, reading: Reading, meaning: string];
  heard: readonly Span[];
}
type Six<T> = readonly [T, T, T, T, T, T];

export const SONG_WORDS: Readonly<Record<string, Six<WordSeed>>> = {
  'ko-blueming': [
    { word: '글자', reading: 'geulja', meaning: 'huruf', sentence: ['[글자]가 너무 작아요.', 'geuljaga nomu jagayo', 'Hurufnya terlalu kecil.'], heard: [[8.7, 11.3]] },
    { word: '마음', reading: 'maeum', meaning: 'perasaan', sentence: ['[마음]이 편해요.', 'maeumi pyonheyo', 'Perasaan saya tenang.'], heard: [[11.3, 18.1], [167.2, 172.3]] },
    { word: '지금', reading: 'jigeum', meaning: 'sekarang', sentence: ['[지금] 뭐 해요?', 'jigeum mwo heyo', 'Sekarang sedang apa?'], heard: [[36.4, 40.6], [97.7, 103.6]] },
    { word: '사람', reading: 'saram', meaning: 'orang', sentence: ['저 [사람]은 제 친구예요.', 'jo sarameun je chinguyeyo', 'Orang itu teman saya.'], heard: [[36.4, 40.6]] },
    { word: '장미', reading: 'jangmi', meaning: 'mawar', sentence: ['[장미] 한 송이 주세요.', 'jangmi han songi juseyo', 'Tolong beri saya setangkai mawar.'], heard: [[49.3, 54.2], [162.7, 167.2], [180.6, 185.4]] },
    { word: '향기', reading: 'hyanggi', meaning: 'aroma', sentence: ['커피 [향기]가 좋아요.', 'kopi hyanggiga joayo', 'Aroma kopinya enak.'], heard: [[54.2, 58.5], [185.4, 189.7]] },
  ],
  'ja-lemon': [
    { word: '夢', reading: 'yume', meaning: 'mimpi', sentence: ['いい|[夢]|を|見ました', 'ii yume o mimashita', 'Saya bermimpi indah.'], heard: [[0.8, 11.9]] },
    { word: 'あなた', reading: 'anata', meaning: 'kamu', sentence: ['これ|は|[あなた]|の|傘|です|か', 'kore wa anata no kasa desu ka', 'Ini payungmu?'], heard: [[6.6, 11.9], [31, 36.7], [42.4, 47.9], [63.9, 69.6], [80.8, 88.8], [97.4, 102.9], [130.1, 132.9], [152.7, 169.1], [215.6, 221.3], [238, 243]] },
    { word: '匂い', reading: 'nioi', meaning: 'aroma', sentence: ['パン|の|[匂い]|が|します', 'pan no nioi ga shimasu', 'Tercium aroma roti.'], heard: [[69.6, 75.1], [221.3, 227]] },
    { word: '雨', reading: 'ame', meaning: 'hujan', sentence: ['今日|は|[雨]|です', 'kyoo wa ame desu', 'Hari ini hujan.'], heard: [[75.1, 80.8], [227, 232.5]] },
    { word: '今', reading: 'ima', meaning: 'sekarang', sentence: ['[今]|駅|に|います', 'ima eki ni imasu', 'Sekarang saya di stasiun.'], heard: [[80.8, 88.8], [130.1, 132.9], [152.7, 160.7], [238, 243]] },
    { word: '光', reading: 'hikari', meaning: 'cahaya', sentence: ['朝|の|[光]|が|きれい|です', 'asa no hikari ga kirei desu', 'Cahaya pagi ini indah.'], heard: [[80.8, 88.8], [152.7, 160.7], [238, 243]] },
  ],
  'en-yellow': [
    { word: 'stars', reading: ['starz', 'staz'], meaning: 'bintang', sentence: ['I can see five [stars].', ['Ai ken si faiv starz.', 'Ai ken si faiv staz.'], 'Saya bisa lihat lima bintang.'], heard: [[33.4, 36.2], [249, 251.7]] },
    { word: 'shine', reading: 'syain', meaning: 'bersinar', sentence: ['My new shoes [shine].', ['Mai nu syuz syain.', 'Mai nyu syuz syain.'], 'Sepatu baru saya mengilap.'], heard: [[36.2, 41.8], [218.2, 249], [251.7, 257.2]] },
    { word: 'yellow', reading: 'yelow', meaning: 'kuning', sentence: ['She has a [yellow] bag.', ['Syi hez e yelow beg.', 'Syi hez e yelow bag.'], 'Dia punya tas kuning.'], heard: [[47, 50.2], [63.6, 66.9], [80.5, 84.5], [146.6, 149.7], [163.4, 167.2]] },
    { word: 'song', reading: 'song', meaning: 'lagu', sentence: ['This [song] is short.', ['Dis song iz syort.', 'Dis song iz syot.'], 'Lagu ini pendek.'], heard: [[53, 58.1]] },
    { word: 'skin', reading: 'skin', meaning: 'kulit', sentence: ['The sun burns my [skin].', ['De san bernz mai skin.', 'De san benz mai skin.'], 'Matahari membakar kulit saya.'], heard: [[88.4, 93.1], [171.2, 176.9]] },
    { word: 'beautiful', reading: ['byutiful', 'byutifel'], meaning: 'indah', sentence: ['What a [beautiful] view!', ['Wat e byutiful vyu!', 'Wot e byutifel vyu!'], 'Pemandangannya indah sekali!'], heard: [[93.1, 99.4], [176.9, 182.5]] },
  ],
};

export interface SongWord {
  /** Kept in the review deck, so it never changes. */
  id: string;
  /** The word on its own, as something to say and hear. */
  word: LessonPhrase;
  sentence: LessonPhrase;
  /** The sentence around the word. */
  before: string;
  after: string;
  heard: readonly Span[];
}
export interface SongLesson {
  ref: SongLessonRef;
  courseId: CourseId;
  words: readonly SongWord[];
  lesson: LessonItem;
  steps: LessonStep[];
}

const courseOf = ({ sourceLang }: SongLessonRef): CourseId => (sourceLang === 'en-us' ? 'en' : sourceLang);
const seedOf = ([text, reading, meaning]: WordSeed['sentence']): PhraseSeed => [text.replace(/[[\]]/g, ''), reading, meaning];

function wordsOfSong(ref: SongLessonRef): SongWord[] {
  const courseId = courseOf(ref);
  return SONG_WORDS[ref.id].map((seed, i): SongWord => {
    const id = `${ref.id}-${i + 1}`;
    const [before, after] = seed.sentence[0].replaceAll('|', '').split(/\[.*\]/);
    return {
      id,
      word: phraseOf(courseId, `${id}-kata`, [seed.word, seed.reading, seed.meaning]),
      sentence: phraseOf(courseId, `${id}-kalimat`, seedOf(seed.sentence)),
      before,
      after,
      heard: seed.heard,
    };
  });
}

/** Three answers out of one song, in the same order on every visit. */
function pickThree(words: readonly SongWord[], at: number, textOf: (word: SongWord) => string): { options: string[]; correctIndex: number } {
  const correctIndex = (at * 2 + 1) % 3;
  const options = [words[(at + 2) % words.length], words[(at + 4) % words.length]].map(textOf);
  options.splice(correctIndex, 0, textOf(words[at]));
  return { options, correctIndex };
}

/** What a word or a sentence means, answered by ear or by eye. */
function meaningOf(words: readonly SongWord[], at: number, what: 'word' | 'sentence', idEnd: string): MeaningQuizItem {
  const { id, [what]: phrase } = words[at];
  return {
    id: `${id}-${idEnd}`,
    prompt: phrase.text,
    ask: 'meaning',
    ...pickThree(words, at, (word) => word[what].meaning),
    explanation: t('quiz.readAs', { reading: phrase.reading }),
  };
}

function gapOf(words: readonly SongWord[], at: number, idEnd: string): GapQuizItem {
  const { id, word, before, after, sentence } = words[at];
  const { options, correctIndex } = pickThree(words, at, (other) => other.word.text);
  const readingOf = (text: string) => words.find((other) => other.word.text === text)!.word.reading;
  return { id: `${id}-${idEnd}`, prompt: sentence.meaning, before, after, options, readings: options.map(readingOf), correctIndex, answer: word.text };
}

const built = new Map<string, SongLesson>();

/** Meet six words, hear them, catch them in the song, use them. Speaking joins at the end, where it can. */
export function getSongLesson(songId: string): SongLesson | null {
  const ref = SONG_LESSONS.find(({ id }) => id === songId);
  if (!ref) return null;
  const key = `${uiLocale()}:${songId}`;
  const known = built.get(key);
  if (known) return known;

  const courseId = courseOf(ref);
  const words = wordsOfSong(ref);
  const seeds = SONG_WORDS[ref.id].map(({ sentence }) => seedOf(sentence));
  const say = (reading: string) => readingIn(uiLocale(), courseId, reading);
  const listen = (at: number, what: 'word' | 'sentence'): LessonStep => ({ id: `${words[at].id}-dengar`, kind: 'listen', quiz: meaningOf(words, at, what, 'dengar'), phrase: words[at][what], wordId: words[at].id });
  const order = (at: number): LessonStep => ({ id: `${words[at].id}-susun`, kind: 'order', quiz: orderItem(`${words[at].id}-susun`, seeds[at], seeds, say), wordId: words[at].id });
  const gap = (at: number): LessonStep => ({ id: `${words[at].id}-isi`, kind: 'gap', quiz: gapOf(words, at, 'isi'), phrase: words[at].sentence, wordId: words[at].id });

  const id = `lagu-${ref.id}`;
  const song: SongLesson = {
    ref,
    courseId,
    words,
    lesson: {
      id, courseId, unitId: 'lagu', order: 0, level: 'A1', title: ref.title, summary: '', estimatedMinutes: 5, xpReward: 0,
      // The sentence to say at the end.
      phrases: [words[2].sentence], meaningQuiz: [], listenQuiz: [], orderQuiz: [],
    },
    steps: [
      ...words.map((word): LessonStep => ({ id: `${word.id}-kenal`, kind: 'word', word })),
      listen(1, 'word'), listen(5, 'word'), listen(3, 'sentence'),
      { id: `${id}-tangkap`, kind: 'catch', ref, words },
      order(0), gap(2), order(4), gap(5),
    ],
  };
  built.set(key, song);
  return song;
}

/** Songs somebody who uses the app in this language can learn from. */
export const songsFor = (courseId?: CourseId): readonly SongLessonRef[] =>
  SONG_LESSONS.filter((ref) => courseOf(ref) !== uiLocale() && (courseId === undefined || courseOf(ref) === courseId));
export const songCourse = courseOf;

/** One question for every word that is due. The reading stays hidden until somebody asks for it. */
export function reviewSteps(cards: readonly { wordId: string; box: number }[]): LessonStep[] {
  return cards.flatMap(({ wordId, box }): LessonStep[] => {
    const ref = SONG_LESSONS.find(({ id }) => wordId.startsWith(`${id}-`));
    if (!ref) return [];
    const { words } = getSongLesson(ref.id)!;
    const at = words.findIndex(({ id }) => id === wordId);
    if (at < 0) return [];
    // The sentence first, then the bare word, in turns.
    return [
      box % 2 === 0
        ? { id: `${wordId}-ulang-isi`, kind: 'gap', quiz: gapOf(words, at, 'ulang-isi'), phrase: words[at].sentence, wordId, hideReading: true }
        : { id: `${wordId}-ulang-arti`, kind: 'meaning', quiz: meaningOf(words, at, 'word', 'ulang-arti'), phrase: words[at].word, wordId, hideReading: true },
    ];
  });
}
export const courseOfWord = (wordId: string): CourseId | null => {
  const ref = SONG_LESSONS.find(({ id }) => wordId.startsWith(`${id}-`));
  return ref ? courseOf(ref) : null;
};

/** How a word or sentence from a song sounds, for the mascot's mouth. */
export function songSoundOf(courseId: CourseId, text: string): LessonPhrase | undefined {
  for (const ref of SONG_LESSONS) {
    if (courseOf(ref) !== courseId) continue;
    for (const { word, sentence } of getSongLesson(ref.id)!.words) for (const phrase of [word, sentence]) if (phrase.text === text) return phrase;
  }
  return undefined;
}

/** Every Indonesian text the other app languages have to translate. */
export const songTexts = (courseId: CourseId): string[] =>
  SONG_LESSONS.filter((ref) => courseOf(ref) === courseId).flatMap(({ id }) => SONG_WORDS[id].flatMap(({ meaning, sentence }) => [meaning, sentence[2]]));
