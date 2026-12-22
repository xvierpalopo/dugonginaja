import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSource } from './helpers.mjs';
import { COURSES } from '../apps/english-app/src/data/courses/registry.ts';
import { CHARACTER_VOICES, SLOW, characterSpeech, genderOf, voicesFor } from '../apps/english-app/src/lib/character-voice.ts';
import { DIALOGUE, sayLine } from '../packages/mascot/src/dialogue.ts';

const IDS = ['nath', 'jejes', 'vanvan', 'zazam', 'dugong'];
const v = (lang, ...names) => names.map((name) => ({ name, lang }));

const DEVICES = {
  mac: v('en-US', 'Albert', 'Bad News', 'Eddy (English (US))', 'Flo (English (US))', 'Fred', 'Samantha', 'Ava (Premium)', 'Evan (Enhanced)', 'Nathan (Enhanced)').concat(v('en-GB', 'Daniel', 'Kate')),
  windows: v('en-US', 'Microsoft David - English (United States)', 'Microsoft Zira - English (United States)', 'Microsoft Mark - English (United States)'),
  edge: v('en-US', 'Microsoft AvaMultilingual Online (Natural) - English (United States)', 'Microsoft Jenny Online (Natural) - English (United States)', 'Microsoft Guy Online (Natural) - English (United States)', 'Microsoft Eric Online (Natural) - English (United States)'),
  chrome: v('en-GB', 'Google UK English Female', 'Google UK English Male').concat(v('en-US', 'Google US English')),
};

test('women sound like women and men like men wherever the device has both', () => {
  for (const [device, voices] of Object.entries(DEVICES)) {
    for (const id of IDS) {
      const { voice } = characterSpeech(voices, device === 'chrome' ? 'en-GB' : 'en-US', id);
      assert.equal(genderOf(voice), CHARACTER_VOICES[id].gender, `${device} ${id}: ${voice.name}`);
    }
  }
  const pick = (id) => characterSpeech(DEVICES.mac, 'en-US', id).voice.name;
  assert.notEqual(pick('nath'), pick('jejes'));
  assert.notEqual(pick('vanvan'), pick('zazam'));
});

test('pitch and tempo stay in the range of each character, and the slow button multiplies by 0.65', () => {
  const range = { nath: [1.06, 1.1, 1], jejes: [0.98, 1.02, 1.02], vanvan: [0.92, 0.96, 0.97], zazam: [0.84, 0.9, 0.92], dugong: [1.12, 1.16, 0.98] };
  assert.equal(SLOW, 0.65);
  for (const id of IDS) {
    const [lo, hi, rate] = range[id];
    const normal = characterSpeech(DEVICES.mac, 'en-US', id);
    assert.ok(normal.pitch >= lo && normal.pitch <= hi, id);
    assert.equal(normal.rate, rate);
    assert.ok(Math.abs(characterSpeech(DEVICES.mac, 'en-US', id, true).rate - rate * 0.65) < 1e-9);
  }
});

test('one voice on the device: pitch alone keeps five characters apart', () => {
  for (const [lang, name] of [['id-ID', 'Damayanti'], ['nl-NL', 'Xander']]) {
    const spoken = IDS.map((id) => characterSpeech(v(lang, name), lang, id));
    assert.ok(spoken.every((s) => s.voice.name === name));
    const pitches = spoken.map((s) => s.pitch).sort((a, b) => a - b);
    for (let i = 1; i < pitches.length; i += 1) assert.ok(pitches[i] - pitches[i - 1] >= 0.05, pitches.join());
    assert.ok(pitches[0] >= 0.5 && pitches.at(-1) <= 1.5);
  }
  assert.equal(characterSpeech([], 'en-US', 'nath').voice, null);
});

test('every course language knows at least one female and one male voice name', () => {
  const samples = {
    en: ['Samantha', 'Alex'], ko: ['Yuna', 'Minsu'], ja: ['Kyoko', 'Otoya'], id: ['Damayanti', 'Microsoft Ardi Online (Natural) - Indonesian (Indonesia)'],
    fr: ['Amélie', 'Thomas'], es: ['Mónica', 'Jorge'], de: ['Anna', 'Markus'], zh: ['Tingting', 'Microsoft Yunyang Online (Natural) - Chinese (Mainland)'],
    it: ['Alice', 'Luca'], ar: ['Laila', 'Majed'], ru: ['Milena', 'Yuri'], th: ['Kanya', 'Microsoft Niwat Online (Natural) - Thai (Thailand)'],
    pt: ['Luciana', 'Felipe'], nl: ['Ellen', 'Xander'], vi: ['Linh', 'Microsoft NamMinh Online (Natural) - Vietnamese (Vietnam)'], tl: ['Rosa', 'Microsoft Angelo Online (Natural) - Filipino (Philippines)'],
  };
  for (const { id, speechLocale } of COURSES) {
    assert.deepEqual(samples[id].map((name) => genderOf({ name, lang: speechLocale })), ['female', 'male'], id);
  }
  assert.equal(genderOf({ name: 'Eddy (German (Germany))', lang: 'de-DE' }), 'male');
  assert.equal(genderOf({ name: 'Somebody', lang: 'de-DE' }), null);
});

test('joke voices are never used and the region of the lesson wins', () => {
  assert.deepEqual(voicesFor(v('en-US', 'Bahh', 'Zarvox', 'Boing', 'Good News'), 'en-US'), []);
  assert.equal(characterSpeech(DEVICES.mac, 'en-GB', 'vanvan').voice.name, 'Daniel');
  // No British man: a man from elsewhere, before a British woman.
  assert.equal(characterSpeech(v('en-GB', 'Kate').concat(v('en-US', 'Alex')), 'en-GB', 'vanvan').voice.name, 'Alex');
});

// ---------- dialogue ----------

const CONTEXTS = ['tap_idle', 'greeting', 'correct', 'wrong', 'streak', 'lesson_complete', 'rank_up_or_safe', 'triumph', 'karaoke_invite', 'loading_tip'];
const every = IDS.flatMap((id) => CONTEXTS.flatMap((c) => DIALOGUE[id][c].map((text) => ({ id, c, text }))));

test('voice bible: every character has several lines for every moment, and no line is shared', () => {
  for (const id of IDS) {
    assert.deepEqual(Object.keys(DIALOGUE[id]).sort(), [...CONTEXTS].sort());
    for (const c of CONTEXTS) assert.ok(DIALOGUE[id][c].length >= 2, `${id} ${c}`);
  }
  const texts = every.map((l) => l.text);
  assert.equal(new Set(texts).size, texts.length);
});

test('voice bible: short, plain, no jargon, no slogans, no stiff or translated wording', () => {
  const banned = [
    /\b(engine|fonem|fonetik|gamifikasi|leaderboard|user|pengguna|fitur|sesi|progress|update|konten|AI)\b/i,
    /\b(anda|kalian|silakan|mohon|selamat anda|luar biasa|semangat terus|pantang menyerah|raih mimpi|jadilah|versi terbaik|setiap langkah|perjalanan|petualangan)\b/i,
    /\b(gas(keun)?|bestie|slay|gokil|sabi|anjay|mantul|literally|jujurly|cuy|guys)\b/i,
    /—|–|!!|\?\?|[\p{Extended_Pictographic}]/u,
  ];
  for (const { id, c, text } of every) {
    const shown = text.replace('{bahasa}', 'Mandarin');
    // Titles in the lesson footer have to fit one or two short rows.
    assert.ok(shown.length <= (['correct', 'wrong', 'streak'].includes(c) ? 42 : 60), `${id} ${c} is long: ${text}`);
    assert.ok(shown.split(/[.!?]+/).filter((s) => s.trim()).length <= 2, `${id} ${c} rambles: ${text}`);
    for (const rule of banned) assert.doesNotMatch(text, rule, `${id} ${c}`);
    assert.equal(/\{/.test(text), c === 'karaoke_invite', `${id} ${c}: ${text}`);
  }
});

test('lines rotate and name the language', () => {
  const n = DIALOGUE.nath.greeting.length;
  assert.equal(sayLine('nath', 'greeting', n), sayLine('nath', 'greeting', 0));
  assert.notEqual(sayLine('nath', 'greeting', 1), sayLine('nath', 'greeting', 0));
  assert.match(sayLine('jejes', 'karaoke_invite', 0, 'Korea'), /lagu Korea/);
  assert.doesNotMatch(readSource('apps/dugonginaja/src/components/SingerLineup.tsx'), /const LINES/);
});
