/**
 * Words that went wrong in a song lesson come back after 1, 3, 7, 14 and 30 days. A miss starts over, today.
 * Kept on this device, for all languages together, and part of the backup file.
 */
export const REVIEW_STORAGE_KEY = 'belajar-ulangan-v1';
export const REVIEW_DAYS = [1, 3, 7, 14, 30] as const;
const MOST_CARDS = 200;

export interface ReviewCard {
  wordId: string;
  /** How many reviews in a row were right. */
  box: number;
  /** First day on which it is asked again, as `YYYY-MM-DD` in local time. */
  due: string;
}
export type ReviewDeck = readonly ReviewCard[];

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const inDays = (now: Date, days: number) => isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));

/** A wrong answer: due again today. */
export function missWord(deck: ReviewDeck, wordId: string, now: Date = new Date()): ReviewDeck {
  return [{ wordId, box: 0, due: isoDay(now) }, ...deck.filter((card) => card.wordId !== wordId)].slice(0, MOST_CARDS);
}

/** A right answer to a card that was due: one step further away. After the last step the word is learned. */
export function passWord(deck: ReviewDeck, wordId: string, now: Date = new Date()): ReviewDeck {
  const card = deck.find((c) => c.wordId === wordId);
  if (!card || card.due > isoDay(now)) return deck;
  if (card.box >= REVIEW_DAYS.length) return deck.filter((c) => c !== card);
  return deck.map((c) => (c === card ? { wordId, box: card.box + 1, due: inDays(now, REVIEW_DAYS[card.box]) } : c));
}

export const dueCards = (deck: ReviewDeck, now: Date = new Date()): ReviewCard[] => deck.filter((card) => card.due <= isoDay(now));
/** The day the next card comes up, when none is due. */
export const nextDue = (deck: ReviewDeck): string | null => deck.reduce<string | null>((first, { due }) => (first === null || due < first ? due : first), null);

export function sanitizeDeck(raw: unknown): ReviewDeck {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw
    .filter((c): c is ReviewCard => {
      if (!c || typeof c !== 'object' || typeof c.wordId !== 'string' || seen.has(c.wordId)) return false;
      if (!Number.isInteger(c.box) || c.box < 0 || c.box > REVIEW_DAYS.length || !/^\d{4}-\d{2}-\d{2}$/.test(String(c.due))) return false;
      seen.add(c.wordId);
      return true;
    })
    .map(({ wordId, box, due }) => ({ wordId, box, due }))
    .slice(0, MOST_CARDS);
}
