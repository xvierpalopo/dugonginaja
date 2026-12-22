import type {
  CefrLevel,
  CourseId,
  CurriculumUnit,
  LessonItem,
  LessonPhrase,
  MeaningQuizItem,
  OrderQuizItem,
} from '@/lib/types';
import { getCourse } from './registry';

/**
 * `[text, reading, meaning, tip?]`. Languages without spaces mark their tiles with `|`, and their
 * reading then has exactly one space-separated word per tile.
 */
export type PhraseSeed = readonly [text: string, reading: string, meaning: string, tip?: string];

export interface LessonSeed {
  slug: string;
  title: string;
  summary: string;
  phrases: readonly [PhraseSeed, PhraseSeed, PhraseSeed];
}

export interface UnitSeed {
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

/** Turns the compact lesson lists into full lessons with quizzes, the same way on every load. */
export function buildCourse(courseId: CourseId, seeds: readonly UnitSeed[]): CurriculumUnit[] {
  const course = getCourse(courseId);
  const lessons = seeds.flatMap((unit) => unit.lessons);
  // The Indonesian course compares registers, so its answers are the casual versions.
  const answerOf = (seed: PhraseSeed) => (courseId === 'id' ? seed[1] : seed[2]);

  const buildLesson = (unitId: string, level: CefrLevel, order: number, seed: LessonSeed): LessonItem => {
    const id = `${courseId}-${seed.slug}`;
    const offset = lessons.indexOf(seed);

    const phrases = seed.phrases.map(
      ([text, reading, meaning, tip], i): LessonPhrase => ({
        id: `${id}-${i + 1}`,
        text: text.replaceAll('|', ''),
        ...(text.includes('|') ? { words: text.split('|') } : {}),
        reading,
        meaning,
        ...(tip ? { tip } : {}),
      })
    );

    const meaningQuiz = [1, 0].map((pick): MeaningQuizItem => {
      const seedPhrase = seed.phrases[pick];
      const answer = answerOf(seedPhrase);
      const elsewhere = lessons[(offset + 1 + pick) % lessons.length].phrases[pick];
      const options = [answerOf(seed.phrases[2]), answerOf(elsewhere)];
      const correctIndex = hash(`${id}-${pick}`) % 3;
      options.splice(correctIndex, 0, answer);
      return {
        id: `${id}-arti-${pick + 1}`,
        prompt: phrases[pick].text,
        options,
        correctIndex,
        explanation: seedPhrase[3] ?? `${course.readingLabel}: “${trimPunctuation(seedPhrase[1])}”.`,
      };
    });

    const longest = seed.phrases.reduce((a, b) => (tokensOf(b).length > tokensOf(a).length ? b : a));
    const correctTokens = tokensOf(longest);
    const known = new Set(correctTokens.map((token) => token.toLowerCase()));
    const readings: Record<string, string> = {};
    for (const phrase of seed.phrases) {
      const words = phrase[1].split(/\s+/).map(trimPunctuation);
      const tokens = tokensOf(phrase);
      if (words.length === tokens.length) tokens.forEach((token, i) => (readings[token] = words[i]));
    }
    const distractor = seed.phrases
      .flatMap(tokensOf)
      .find((token) => !known.has(token.toLowerCase()));
    const needsReading = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(longest[0]);
    const orderQuiz: OrderQuizItem[] = [
      {
        id: `${id}-susun`,
        prompt: answerOf(longest),
        correctTokens,
        ...(distractor ? { distractorTokens: [distractor] } : {}),
        ...(needsReading ? { tokenReadings: readings } : {}),
        hint: `Mulai dengan “${correctTokens[0]}”.`,
      },
    ];

    return {
      id,
      courseId,
      unitId,
      order,
      level,
      title: seed.title,
      summary: seed.summary,
      estimatedMinutes: 4,
      xpReward: 40,
      phrases,
      meaningQuiz,
      orderQuiz,
    };
  };

  return seeds.map((unit, unitIndex) => {
    const unitId = `${courseId}-${unit.slug}`;
    return {
      id: unitId,
      order: unitIndex + 1,
      level: unit.level,
      title: unit.title,
      description: unit.description,
      lessons: unit.lessons.map((lesson, i) => buildLesson(unitId, unit.level, i + 1, lesson)),
    };
  });
}
