import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOCALES, messagesOf, readSource, sourceFiles, visibleStrings } from './helpers.mjs';

const JARGON =
  /\b(IPA|ONNX|WASM|WebAssembly|eSpeak|Kuromoji|PKCE|G2P|G2p|inferen(?:ce|si)|fonem|phoneme|phonetic|engine|mesin (?:baca|bacanya|pelafalan)|endpoint|payload|metadata|tokenizer|proksi|proxy|upstream|LRCLIB|Soramimi|held-out|worker|localStorage|cache|debug)\b/i;

// Names of services inside code that are matched, stored or sent, never shown.
const CODE_ONLY = [
  /lib\/server\//,
  /app\/api\/lyrics\/resolve\//,
  /lib\/translate\/provider\.ts$/,
  /workers\//,
];

// Labels that name a lyric source or a header in code; the screen shows its own wording for them.
const INTERNAL = /^(LRCLIB|Cache-Control$|ETIMEDOUT)/;

for (const app of ['apps/dugonginaja', 'apps/english-app']) {
  test(`${app}: no technical words in visible text`, () => {
    const leaks = sourceFiles(`${app}/src`)
      .filter((file) => !CODE_ONLY.some((skip) => skip.test(file)))
      .flatMap((file) =>
        visibleStrings(file)
          .filter(({ text }) => JARGON.test(text) && !INTERNAL.test(text))
          .map(({ text, line }) => `${file}:${line} ${text}`)
      );
    assert.deepEqual(leaks, []);
  });

  test(`${app}: no blanket or linear transitions`, () => {
    const hits = sourceFiles(`${app}/src`, /\.(tsx?|css)$/).filter((file) =>
      /transition-all|ease-linear|transition:\s*all/.test(readSource(file))
    );
    assert.deepEqual(hits, []);
  });
}

test('English app: US and UK are only named in Pengaturan', () => {
  const hits = sourceFiles('apps/english-app/src')
    // There the word means a mark on a letter.
    .filter((file) => !file.endsWith('courses/more.ts'))
    .flatMap((file) =>
      visibleStrings(file)
        .filter(({ text }) => /\((US|UK)\)|\bBritish\b|\baksen\b/i.test(text) && !/^M[\d.]/.test(text))
        .map(({ text, line }) => `${file}:${line} ${text}`)
    );
  assert.deepEqual(hits, []);
  for (const locale of LOCALES) {
    const named = Object.entries(messagesOf(locale)).filter(([, text]) => /\((US|UK)\)/.test(text)).map(([key]) => key);
    assert.deepEqual(named, ['settings.accentUs', 'settings.accentUk'], locale);
  }
});

test('English app: the message files have no technical words either', () => {
  for (const locale of LOCALES) {
    for (const name of locale === 'id' ? ['id'] : [locale, `content.${locale}`]) {
      const texts = Object.entries(JSON.parse(readSource(`apps/english-app/src/messages/${name}.json`)));
      assert.deepEqual(texts.filter(([, text]) => JARGON.test(text) || /[<>](?!\/?[ab]>|[ab]>|\w)/.test(text.replace(/<\/?[ab]>/g, ''))), [], name);
    }
  }
});

test('no leftover promises: nothing says "coming soon"', () => {
  const hits = ['apps/dugonginaja/src', 'apps/english-app/src']
    .flatMap((dir) => sourceFiles(dir))
    .flatMap((file) =>
      visibleStrings(file)
        .filter(({ text }) => /coming soon|segera hadir|lorem ipsum/i.test(text))
        .map(({ text, line }) => `${file}:${line} ${text}`)
    );
  assert.deepEqual(hits, []);
});

test('one name for the learning app: DugonginBahasa', () => {
  const files = [
    ...sourceFiles('apps/dugonginaja/src'),
    ...sourceFiles('apps/english-app/src'),
    ...sourceFiles('packages/mascot/src'),
    'apps/english-app/public/manifest.json',
    'apps/english-app/public/offline.html',
  ];
  // "short_name" stays short: phones cut home-screen labels at about 12 letters.
  const old = /Dugongin Inggris|\bDugongin\b(?!")/;
  assert.deepEqual(files.filter((file) => old.test(readSource(file))), []);
  assert.equal(JSON.parse(readSource('apps/english-app/public/manifest.json')).name, 'DugonginBahasa');
});
