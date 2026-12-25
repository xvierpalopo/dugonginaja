import type {
  CefrLevel,
  CourseId,
  CurriculumUnit,
  LessonItem,
  LessonPhrase,
  MeaningQuizItem,
  OrderQuizItem,
} from '@/lib/types';
import { t, tr, uiLocale } from '@/lib/i18n';
import { readingIn } from '@/lib/reading-script';

export interface PhraseExtras {
  /** English only: `tip` is for the American accent, this one for the British. */
  tipUk?: string;
  reply?: string;
  casual?: string;
}
/**
 * `[text, reading, meaning, tip?, extras?]`, in Indonesian; other app languages look the texts up in
 * `messages/content.*.json`. Languages without spaces mark their tiles with `|`, and their reading then has
 * exactly one space-separated word per tile. English has a reading per accent: `[American, British]`.
 */
export type PhraseSeed = readonly [
  text: string,
  reading: string | readonly [us: string, uk: string],
  meaning: string,
  tip?: string,
  extras?: PhraseExtras,
];

/**
 * Saved progress points at lesson and unit ids. They are made of course and slug, so a slug never changes;
 * the English ones are older than that rule and carry their own `id`.
 */
export interface LessonSeed {
  id?: string;
  slug: string;
  title: string;
  summary: string;
  xp?: number;
  /** `reading`: ask how the words are read instead of what they mean. */
  ask?: 'reading';
  phrases: readonly [PhraseSeed, PhraseSeed, PhraseSeed];
}

export interface UnitSeed {
  id?: string;
  slug: string;
  level: CefrLevel;
  title: string;
  description: string;
  lessons: readonly LessonSeed[];
}

const EDGE_PUNCTUATION = /^[\s.,!?¿¡;:"“”。、？！؟،…]+|[\s.,!?¿¡;:"“”。、？！؟،…]+$/g;

function trimPunctuation(word: string): string {
  return word.replace(EDGE_PUNCTUATION, '');
}

function tokensOf(seed: PhraseSeed): string[] {
  return seed[0]
    .split(seed[0].includes('|') ? '|' : /\s+/)
    .map(trimPunctuation)
    .filter(Boolean);
}

function hash(value: string): number {
  let h = 7;
  for (const ch of value) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return h;
}

const readingOf = ([, reading]: PhraseSeed, uk = false): string => (typeof reading === 'string' ? reading : reading[uk ? 1 : 0]);

/** A sentence in the language of the app. */
export function phraseOf(courseId: CourseId, id: string, phrase: PhraseSeed): LessonPhrase {
  const say = (reading: string) => readingIn(uiLocale(), courseId, reading);
  const [text, , meaning, tip, extras] = phrase;
  const [us, uk] = [readingOf(phrase), readingOf(phrase, true)];
  return {
    id,
    text: text.replaceAll('|', ''),
    ...(text.includes('|') ? { words: text.split('|') } : {}),
    reading: say(us),
    ...(uk !== us ? { readingUk: say(uk) } : {}),
    sound: us,
    meaning: tr(meaning),
    ...(tip ? { tip: tr(tip) } : {}),
    ...(extras?.tipUk ? { tipUk: tr(extras.tipUk) } : {}),
    ...(extras?.reply ? { exampleReply: extras.reply } : {}),
    ...(extras?.casual ? { casual: extras.casual } : {}),
  };
}

/** The sentence in tiles, with one word too many taken from the sentences around it. */
export function orderItem(id: string, phrase: PhraseSeed, around: readonly PhraseSeed[], say: (reading: string) => string): OrderQuizItem {
  const correctTokens = tokensOf(phrase);
  const known = new Set(correctTokens.map((token) => token.toLowerCase()));
  const readings: Record<string, string> = {};
  for (const other of around) {
    const words = say(readingOf(other)).split(/\s+/).map(trimPunctuation);
    const tokens = tokensOf(other);
    if (words.length === tokens.length) tokens.forEach((token, i) => (readings[token] = words[i]));
  }
  const distractor = around.flatMap(tokensOf).find((token) => !known.has(token.toLowerCase()));
  const needsReading = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(phrase[0]);
  return {
    id,
    prompt: tr(phrase[2]),
    correctTokens,
    ...(distractor ? { distractorTokens: [distractor] } : {}),
    ...(needsReading ? { tokenReadings: readings } : {}),
    hint: t('quiz.startWith', { word: correctTokens[0] }),
  };
}

/** Turns the compact lesson lists into full lessons with quizzes, in the language of the app, the same way on every load. */
export function buildCourse(courseId: CourseId, seeds: readonly UnitSeed[]): CurriculumUnit[] {
  const lessons = seeds.flatMap((unit) => unit.lessons);
  const say = (reading: string) => readingIn(uiLocale(), courseId, reading);
  const answerOf = (seed: PhraseSeed, ask: MeaningQuizItem['ask']) => (ask === 'reading' ? say(readingOf(seed)) : tr(seed[2]));

  const buildLesson = (unitId: string, level: CefrLevel, order: number, seed: LessonSeed): LessonItem => {
    const id = seed.id ?? `${courseId}-${seed.slug}`;
    const offset = lessons.indexOf(seed);
    const ask = seed.ask ?? 'meaning';

    const phrases = seed.phrases.map((phrase, i) => phraseOf(courseId, `${id}-${i + 1}`, phrase));

    const choose = (pick: 0 | 1 | 2, near: 0 | 2, ask: MeaningQuizItem['ask'], idEnd: string): MeaningQuizItem => {
      const answer = answerOf(seed.phrases[pick], ask);
      // Wrong options come from this lesson and from later ones; two sentences may mean the same.
      const others = [seed.phrases[near], ...Array.from({ length: lessons.length - 1 }, (_, i) => lessons[(offset + 1 + pick + i) % lessons.length].phrases[pick])]
        .map((phrase) => answerOf(phrase, ask))
        .filter((option, i, all) => option !== answer && all.indexOf(option) === i);
      const options = others.slice(0, 2);
      const correctIndex = hash(`${id}-${pick}`) % 3;
      options.splice(correctIndex, 0, answer);
      const { tip, reading, text, meaning } = phrases[pick];
      return {
        id: `${id}-${idEnd}`,
        prompt: phrases[pick].text,
        ask,
        options,
        correctIndex,
        // Indonesian reads as it is written, so there the meaning says more.
        explanation: tip ?? (reading === text ? `“${trimPunctuation(text)}”: ${meaning}` : t('quiz.readAs', { reading: trimPunctuation(reading) })),
      };
    };
    const meaningQuiz = ([1, 0] as const).map((pick) => choose(pick, 2, ask, `arti-${pick + 1}`));
    // The third sentence, which no other question is sure to ask.
    const listenQuiz = [choose(2, 0, 'meaning', 'dengar-3')];

    const longest = seed.phrases.reduce((a, b) => (tokensOf(b).length > tokensOf(a).length ? b : a));
    const orderQuiz = [orderItem(`${id}-susun`, longest, seed.phrases, say)];

    return {
      id,
      courseId,
      unitId,
      order,
      level,
      title: tr(seed.title),
      summary: tr(seed.summary),
      estimatedMinutes: 4,
      xpReward: seed.xp ?? 40,
      phrases,
      meaningQuiz,
      listenQuiz,
      orderQuiz,
    };
  };

  return seeds.map((unit, unitIndex) => {
    const unitId = unit.id ?? `${courseId}-${unit.slug}`;
    return {
      id: unitId,
      order: unitIndex + 1,
      level: unit.level,
      title: tr(unit.title),
      description: tr(unit.description),
      lessons: unit.lessons.map((lesson, i) => buildLesson(unitId, unit.level, i + 1, lesson)),
    };
  });
}

/** Every Indonesian text of a course that the other app languages have to translate. */
export function textsOf(seeds: readonly UnitSeed[]): string[] {
  return seeds.flatMap((unit) => [
    unit.title,
    unit.description,
    ...unit.lessons.flatMap((lesson) => [
      lesson.title,
      lesson.summary,
      ...lesson.phrases.flatMap(([, , meaning, tip, extras]) => [meaning, tip, extras?.tipUk].filter((text) => text !== undefined)),
    ]),
  ]);
}
