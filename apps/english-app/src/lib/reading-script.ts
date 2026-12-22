import type { UiLocale } from './i18n';
import type { CourseId } from './types';

/**
 * Readings are stored in Indonesian spelling, which writes nearly every sound with one fixed letter.
 * That makes it a good source for the other three: respelled for English, Katakana for Japanese,
 * Hangul for Korean. An approximation for beginners, like the original.
 */
const ONSETS = ['ngg', 'ng', 'ny', 'sy', 'sh', 'kh', 'ch', 'ts', 'dz', 'gh', 'th', 'ph', 'p', 'b', 't', 'd', 'k', 'g', 'c', 'j', 's', 'z', 'h', 'f', 'v', 'm', 'n', 'r', 'l', 'q', 'x'] as const;
const SAME: Readonly<Record<string, string>> = { sh: 'sy', ch: 'c', th: 't', ph: 'p', gh: 'g', q: 'k', dz: 'z', x: 'ks' };
const VOWEL = /^(eu|[aiueo])/;

interface Syllable {
  onset: string;
  glide: '' | 'y' | 'w';
  /** Missing after a consonant that closes a syllable or stands alone. */
  vowel?: string;
}

function split(word: string): Syllable[] {
  const out: Syllable[] = [];
  let rest = word.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  while (rest) {
    let onset = ONSETS.find((c) => rest.startsWith(c)) ?? '';
    rest = rest.slice(onset.length);
    let glide: Syllable['glide'] = '';
    if (/^[yw]/.test(rest)) {
      glide = rest[0] as 'y' | 'w';
      rest = rest.slice(1);
    }
    const vowel = VOWEL.exec(rest)?.[0];
    if (vowel) rest = rest.slice(vowel.length);
    if (!onset && !glide && !vowel) {
      rest = rest.slice(1);
      continue;
    }
    if (onset === 'ngg') {
      out.push({ onset: 'ng', glide: '' });
      onset = 'g';
    }
    out.push({ onset: SAME[onset] ?? onset, glide, ...(vowel ? { vowel } : {}) });
  }
  return out;
}

/* ---------- Katakana ---------- */

const ROWS: Readonly<Record<string, string>> = {
  '': 'ア イ ウ エ オ', k: 'カ キ ク ケ コ', g: 'ガ ギ グ ゲ ゴ', s: 'サ スィ ス セ ソ', z: 'ザ ズィ ズ ゼ ゾ', t: 'タ ティ トゥ テ ト', d: 'ダ ディ ドゥ デ ド',
  n: 'ナ ニ ヌ ネ ノ', h: 'ハ ヒ フ ヘ ホ', kh: 'ハ ヒ フ ヘ ホ', b: 'バ ビ ブ ベ ボ', p: 'パ ピ プ ペ ポ', m: 'マ ミ ム メ モ', r: 'ラ リ ル レ ロ', l: 'ラ リ ル レ ロ',
  f: 'ファ フィ フ フェ フォ', v: 'ヴァ ヴィ ヴ ヴェ ヴォ', c: 'チャ チ チュ チェ チョ', j: 'ジャ ジ ジュ ジェ ジョ', sy: 'シャ シ シュ シェ ショ', ny: 'ニャ ニ ニュ ニェ ニョ',
  ts: 'ツァ ツィ ツ ツェ ツォ', y: 'ヤ イ ユ イェ ヨ', w: 'ワ ウィ ウ ウェ ウォ', ng: 'ンガ ンギ ング ンゲ ンゴ', ks: 'クサ クシ クス クセ クソ',
};
const ALONE: Readonly<Record<string, string>> = {
  n: 'ン', m: 'ム', ng: 'ング', t: 'ト', d: 'ド', h: '', sy: 'シュ', ny: 'ニュ', c: 'チ', j: 'ジ', ts: 'ツ', '': '',
};
const COLUMN = 'aiueo';
const cell = (row: string, vowel: string) => ROWS[row].split(' ')[COLUMN.indexOf(vowel === 'eu' ? 'u' : vowel)];

function toKatakana(word: string): string {
  let last = '';
  return split(word)
    .map(({ onset, glide, vowel }, i, all) => {
      const before = last;
      last = vowel ?? '';
      if (!vowel) {
        const next = all[i + 1]?.onset ?? '';
        if (glide) return (onset ? cell(onset, 'u') : '') + (glide === 'w' ? 'ウ' : 'イ');
        if (onset === 'm' && /^[pbm]/.test(next)) return 'ン';
        if (onset === 'ng' && next) return 'ン';
        // “ikh”, “aukh”: the rough h takes the colour of the vowel before it.
        if (onset === 'kh') return cell('h', before || 'u');
        // The same consonant twice is a held one: “gakkoo”.
        if (onset && onset === next && !/^[nmlr]/.test(onset)) return 'ッ';
        return ALONE[onset] ?? cell(onset, 'u');
      }
      if (!onset && !glide && before === vowel) return 'ー';
      if (!glide) return cell(onset, vowel);
      if (!onset) return cell(glide, vowel);
      if (glide === 'w') return cell(onset, 'u') + cell('w', vowel);
      const small = { a: 'ャ', u: 'ュ', eu: 'ュ', o: 'ョ', e: 'ェ', i: '' }[vowel] ?? '';
      return cell(onset, 'i') + small;
    })
    .join('');
}

/* ---------- Hangul ---------- */

const LEADS = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const VOWELS = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
const TAILS = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
const LEAD_OF: Readonly<Record<string, string>> = {
  '': 'ㅇ', p: 'ㅍ', b: 'ㅂ', t: 'ㅌ', d: 'ㄷ', k: 'ㅋ', g: 'ㄱ', c: 'ㅊ', j: 'ㅈ', s: 'ㅅ', z: 'ㅈ', sy: 'ㅅ', h: 'ㅎ', kh: 'ㅎ', f: 'ㅍ', v: 'ㅂ', m: 'ㅁ', n: 'ㄴ', ny: 'ㄴ', r: 'ㄹ', l: 'ㄹ', ng: 'ㅇ', ts: 'ㅊ', ks: 'ㅅ',
};
const PLAIN: Readonly<Record<string, string>> = { a: 'ㅏ', i: 'ㅣ', u: 'ㅜ', e: 'ㅔ', o: 'ㅗ', eu: 'ㅡ' };
const WITH_Y: Readonly<Record<string, string>> = { a: 'ㅑ', i: 'ㅣ', u: 'ㅠ', e: 'ㅖ', o: 'ㅛ', eu: 'ㅠ' };
const WITH_W: Readonly<Record<string, string>> = { a: 'ㅘ', i: 'ㅟ', u: 'ㅜ', e: 'ㅞ', o: 'ㅝ', eu: 'ㅜ' };
const TAIL_OF: Readonly<Record<string, string>> = { n: 'ㄴ', m: 'ㅁ', ng: 'ㅇ', p: 'ㅂ', b: 'ㅂ', k: 'ㄱ', g: 'ㄱ', t: 'ㅅ', l: 'ㄹ' };
/** At the end of a word these stay a short syllable of their own. */
const OPEN_TAIL = new Set(['b', 'g']);
const block = (lead: string, vowel: string, tail = '') =>
  String.fromCodePoint(0xac00 + (LEADS.indexOf(lead) * 21 + VOWELS.indexOf(vowel)) * 28 + TAILS.indexOf(tail));

function toHangul(word: string, japanese: boolean): string {
  const blocks: { lead: string; vowel: string; tail: string }[] = [];
  const all = split(word);
  all.forEach(({ onset, glide, vowel }, i) => {
    const last = blocks[blocks.length - 1];
    if (vowel) {
      const soft = onset === 'sy' || onset === 'ny';
      // A nasal before a vowel closes the syllable in front of it; “l” is written on both sides.
      if (last && !last.tail && (onset === 'ng' || onset === 'l')) last.tail = onset === 'ng' ? 'ㅇ' : 'ㄹ';
      const vowels = glide === 'w' ? WITH_W : glide === 'y' || soft ? WITH_Y : PLAIN;
      // “desu” and “tsu” are written with ㅡ.
      const flat = japanese && vowel === 'u' && !glide && /^(s|z|ts)$/.test(onset);
      blocks.push({ lead: LEAD_OF[onset], vowel: flat ? 'ㅡ' : vowels[vowel], tail: '' });
      return;
    }
    if (glide) {
      blocks.push({ lead: LEAD_OF[onset], vowel: glide === 'w' ? 'ㅜ' : 'ㅣ', tail: '' });
      return;
    }
    if (onset === 'h') return;
    const closes = last && !last.tail && TAIL_OF[onset] && !(OPEN_TAIL.has(onset) && i === all.length - 1);
    if (closes) last.tail = TAIL_OF[onset];
    else blocks.push({ lead: LEAD_OF[onset], vowel: /^(sy|c|j|ny|ts)$/.test(onset) ? 'ㅣ' : 'ㅡ', tail: '' });
  });
  return blocks.map(({ lead, vowel, tail }) => block(lead, vowel, tail)).join('');
}

/* ---------- */

/** English readers say “ch” for our “c” and “sh” for our “sy”. */
const toEnglish = (word: string) => word.replace(/sy/g, 'sh').replace(/Sy/g, 'Sh').replace(/c(?!h)/g, 'ch').replace(/C(?!h)/g, 'Ch');

/** In Thai and Vietnamese “kh” is a k with a puff of air, elsewhere a rough h. */
const PUFFED: ReadonlySet<CourseId> = new Set<CourseId>(['th', 'vi']);

export function readingIn(locale: UiLocale, course: CourseId, reading: string): string {
  if (locale === 'id') return reading;
  const convert = (word: string) => {
    if (locale === 'en') return toEnglish(word);
    const plain = PUFFED.has(course) ? word.replace(/kh/gi, 'k') : word;
    return locale === 'ja' ? toKatakana(plain) : toHangul(plain, course === 'ja');
  };
  return reading.replace(/[\p{L}\p{M}]+/gu, convert);
}
