/** Japanese, Chinese and Thai write without spaces, so they are compared per character. */
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
/** Korean has spaces, but listeners put them somewhere else. */
const LOOSE_SPACES = /\p{Script=Hangul}/u;
const SHORT_FORMS: Readonly<Record<string, string>> = { "'m": ' am', "'re": ' are', "'ll": ' will', "'ve": ' have', "'d": ' would' };
/** Words this long may differ in one letter: colour and color, or a listener's slip. */
const FORGIVING_FROM = 5;

function clean(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\b(i|you|we|they|he|she|it)('(?:m|re|ll|ve|d))\b/g, (_, who: string, tail: string) => who + SHORT_FORMS[tail])
    // Arabic vowel signs are optional in writing, and speech recognition leaves them out.
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}'\s]/gu, ' ');
}
const unitsOf = (text: string, perCharacter: boolean): string[] =>
  perCharacter ? [...clean(text).replace(/\s+/g, '')] : clean(text).split(/\s+/).filter(Boolean);

/** One letter more, less or different. */
function nearly(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < FORGIVING_FROM || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  const [x, y] = a.length === b.length ? [1, 1] : a.length > b.length ? [1, 0] : [0, 1];
  return a.slice(i + x) === b.slice(i + y);
}

/** Takes every heard unit once, so “the … the” needs two of them. */
function cover(wanted: readonly string[], heard: readonly string[]): boolean[] {
  const left = [...heard];
  return wanted.map((unit) => {
    const at = left.findIndex((other) => nearly(unit, other));
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  });
}

/** Which words of the sentence were heard, for lighting them up one by one. */
export function matchWords(words: readonly string[], spoken: string): boolean[] {
  const sentence = words.join('');
  if (NO_SPACES.test(sentence) || LOOSE_SPACES.test(sentence)) {
    let rest = clean(spoken).replace(/\s+/g, '');
    return words.map((word) => {
      const bare = clean(word).replace(/\s+/g, '');
      const at = bare ? rest.indexOf(bare) : 0;
      if (bare && at >= 0) rest = rest.slice(0, at) + rest.slice(at + bare.length);
      return at >= 0;
    });
  }
  // “I would” may be one word on screen and two in the air.
  const parts = words.map((word) => unitsOf(word, false));
  const hits = cover(parts.flat(), unitsOf(spoken, false));
  return parts.map((units) => hits.splice(0, units.length).every(Boolean));
}

export function computeWordMatchScore(target: string, spoken: string): { percent: number; missedWords: string[] } {
  const perCharacter = NO_SPACES.test(target);
  const wanted = unitsOf(target, perCharacter);
  if (wanted.length === 0) return { percent: 0, missedWords: [] };
  const hits = LOOSE_SPACES.test(target) ? matchWords(wanted, spoken) : cover(wanted, unitsOf(spoken, perCharacter));
  return {
    percent: Math.round((hits.filter(Boolean).length / wanted.length) * 100),
    missedWords: perCharacter ? [] : wanted.filter((_, i) => !hits[i]),
  };
}

/** Joins what a listener delivers in pieces. Some phones repeat the sentence so far in every piece. */
export function joinHeard(pieces: readonly string[]): string {
  return pieces
    .map((piece) => piece.trim())
    .filter(Boolean)
    .reduce<string[]>((out, piece) => {
      const last = out[out.length - 1];
      if (last !== undefined && piece.toLowerCase().startsWith(last.toLowerCase())) out[out.length - 1] = piece;
      else out.push(piece);
      return out;
    }, [])
    .join(' ');
}
