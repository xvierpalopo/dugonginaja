import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { readSource, sourceFiles } from './helpers.mjs';

const lib = '../apps/dugonginaja/src/lib';
const layersLib = await import(`${lib}/karaoke-layers.ts`);
const { findLyrics } = await import(`${lib}/lyrics/find-lyrics.ts`);
const { formatOffset } = await import(`${lib}/lyrics/lrc-parser.ts`);
const { cleanYouTubeTitle } = await import(`${lib}/lyrics/youtube-title.ts`);
const { practiceHrefFor } = await import(`${lib}/cross-app.ts`);

const { DEFAULT_STAGE_PREFS, lyricSourceName, lyricTimingName, parseStagePrefs, showReading, showSoramimi, stageNote, tempoText, toggleLayer } = layersLib;
const src = (file) => readSource(`apps/dugonginaja/src/${file}`);

// ── Layers and preferences ──────────────────────────────────────────────────────────────────────────

test('layers: every layer can be switched, but the stage never ends up without lyrics', () => {
  let layers = DEFAULT_STAGE_PREFS.layers;
  layers = toggleLayer(layers, 'original');
  assert.deepEqual([layers.original, layers.reading], [false, true]);
  assert.equal(toggleLayer(layers, 'reading'), layers, 'the last layer with lyrics stays on');
  layers = toggleLayer(layers, 'soramimi');
  assert.equal(toggleLayer(layers, 'reading').reading, false);
  assert.equal(toggleLayer(layers, 'words').words, false);
});

test('layers: the tabs switch the main layer and leave the others alone', () => {
  const layers = { original: true, reading: true, soramimi: false, words: false };
  assert.deepEqual(showSoramimi(layers), { original: true, reading: false, soramimi: true, words: false });
  assert.deepEqual(showReading(showSoramimi(layers)), layers);
});

test('stage preferences: damaged or old data falls back instead of breaking the stage', () => {
  assert.equal(parseStagePrefs(null), null);
  assert.equal(parseStagePrefs('{oops'), null);
  assert.equal(parseStagePrefs('null'), null);
  assert.deepEqual(parseStagePrefs('{}'), DEFAULT_STAGE_PREFS);
  assert.deepEqual(
    parseStagePrefs(JSON.stringify({ layers: { original: false, reading: false, soramimi: false }, textScale: 99, background: 'x' })),
    { ...DEFAULT_STAGE_PREFS, textScale: layersLib.MAX_TEXT_SCALE }
  );
  const own = { layers: { original: false, reading: true, soramimi: true, words: false }, textScale: 1.25, background: 'plain' };
  assert.deepEqual(parseStagePrefs(JSON.stringify(own)), own);
});

test('stage: silent while all is well, one short note when the singer has to know something', () => {
  for (const source of ['lrclib', 'youtube-music', 'youtube-manual', 'netease', 'qq', 'kugou', 'manual', 'demo']) assert.equal(stageNote(source, true), null, source);
  assert.equal(stageNote('youtube-asr', true), 'Subtitle otomatis');
  for (const source of ['lrclib', 'genius', 'youtube-description', 'manual', null]) assert.equal(stageNote(source, false), 'Lirik teks — ketuk baris untuk sinkron');
  assert.equal(stageNote('genius', false, true), null, 'two taps later there is nothing left to do');

  const stage = src('components/karaoke/KaraokeStage.tsx');
  assert.doesNotMatch(stage, /Audio Resmi|Lirik Sinkron|lyric-source-badge/i);
  const settings = src('components/karaoke/KaraokeSettings.tsx');
  assert.ok(settings.indexOf('<SourceSection />') > settings.indexOf('Geser sinkronisasi') && settings.indexOf('<SourceSection />') < settings.indexOf('<VideoSourceSection />'));
});

test('stage: while taps set the timing, a word on the active line does not swallow them', () => {
  const stage = src('components/karaoke/KaraokeStage.tsx');
  assert.match(stage, /tapsSetTiming = tapSync \|\| \(!isSynced && tapProgress !== 'locked'\)/);
  assert.match(stage, /onEditWord=\{tapsSetTiming \? undefined : handleEditWord\}/);
});

test('stage: only lyrics with real times say something about the speed of the video', () => {
  assert.match(src('components/karaoke/KaraokeSettings.tsx'), /tappedTempo = trackMeta\.isSynced \? tempoText\(tempoScale\) : null/);
  assert.match(src('components/karaoke/KaraokeStage.tsx'), /!isSynced\s*\? 'Terkunci\. Liriknya mengikuti ketukanmu\.'/);
});

test('settings: every source has a name people can read, and the timing says how far to trust it', () => {
  for (const source of ['lrclib', 'youtube-music', 'youtube-manual', 'youtube-asr', 'youtube-description', 'netease', 'qq', 'kugou', 'genius', 'lyrics-ovh', 'manual', 'demo']) assert.ok(lyricSourceName(source).length > 3, source);
  assert.deepEqual(
    [lyricTimingName('qq', true, false), lyricTimingName('youtube-asr', true, false), lyricTimingName('genius', false, false), lyricTimingName('genius', false, true)],
    ['sinkron per baris', 'bisa kurang tepat', 'belum sinkron', 'mengikuti ketukanmu']
  );
  assert.deepEqual([1, 1.002, 1.03, 0.955].map(tempoText), [null, null, '3% lebih cepat', '4,5% lebih lambat']);
});

test('offset text: Indonesian decimals, a real minus sign, never "−0,0"', () => {
  assert.deepEqual([0, 0.3, -1.5, -0.04].map(formatOffset), ['+0,0 dtk', '+0,3 dtk', '−1,5 dtk', '+0,0 dtk']);
});

test('"Latih kata ini" carries the line and the video of the song', () => {
  const url = new URL(practiceHrefFor({ detectedLang: 'ko', sourceText: '사랑', readingText: 'sarang' }, { context: '사랑을 했다', videoId: 'gdZLi9oWNZg' }));
  assert.deepEqual(
    ['word', 'sourceLang', 'context', 'videoId'].map((key) => url.searchParams.get(key)),
    ['사랑', 'ko', '사랑을 했다', 'gdZLi9oWNZg']
  );
});

// ── Looking up lyrics from the browser ──────────────────────────────────────────────────────────────

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
const song = { title: 'Gajah', artist: 'Tulus', studioSec: 0 };
const lyric = (id, syncedLyrics) => ({ id, trackName: 'x', artistName: 'y', duration: 1, syncedLyrics, plainLyrics: 'teks' });
const answer = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('lyrics: the order of the server is kept, because it measured the timing against the video', async () => {
  globalThis.fetch = async () => answer({ tracks: [lyric(2, null), lyric(1, '[00:01.00] a')] });
  const { tracks } = await findLyrics(song, { queries: ['Tulus Gajah'], videoId: 'gdZLi9oWNZg', durationSec: 240 }, new AbortController().signal);
  assert.deepEqual(tracks.map((t) => t.id), [2, 1]);
});

test('lyrics: the next search text is tried once, and equal ones only count once', async () => {
  const asked = [];
  globalThis.fetch = async (url) => {
    const q = new URL(url, 'http://x').searchParams.get('q');
    asked.push(q);
    return answer({ tracks: q === 'gajah' ? [lyric(1, '[00:01.00] a')] : [] });
  };
  const { tracks } = await findLyrics(song, { queries: ['Tulus Gajah', ' tulus gajah ', '', 'gajah'] }, new AbortController().signal);
  assert.deepEqual([asked, tracks.length], [['Tulus Gajah', 'gajah'], 1]);
});

test('lyrics: changing the song aborts the request, and that is not reported as a failure', async () => {
  const controller = new AbortController();
  globalThis.fetch = (_url, { signal }) =>
    new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('x', 'AbortError'))));
  const pending = findLyrics(song, { queries: ['Tulus Gajah'] }, controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});

test('lyrics: a server error offers another try instead of saying "not found"', async () => {
  globalThis.fetch = async (url) => {
    if (String(url).includes('lrclib.net')) throw new TypeError('Failed to fetch');
    return answer({ error: 'x' }, 502);
  };
  const { tracks, error } = await findLyrics(song, { queries: ['Tulus Gajah'] }, new AbortController().signal);
  assert.deepEqual(tracks, []);
  assert.match(error, /Coba lagi/);
});

test('titles: the film a song comes from is not its title', () => {
  const read = (title, author) => {
    const { titleGuess, artistGuess } = cleanYouTubeTitle(title, author);
    return [titleGuess, artistGuess];
  };
  const end = ['The End Of The World', 'SIENNA SPIRO'];
  assert.deepEqual(read('The End Of The World (From “Avengers: Doomsday”)', 'SIENNA SPIRO - Topic'), end);
  assert.deepEqual(read('SIENNA SPIRO - The End Of The World (From "Avengers: Doomsday")', 'SIENNA SPIRO and Marvel Entertainment'), end);
  assert.deepEqual(read('The End Of The World - From “Avengers: Doomsday”', 'SIENNA SPIRO - Topic'), end);
  assert.deepEqual(read('Let It Go (from the Motion Picture Frozen)', 'Idina Menzel - Topic'), ['Let It Go', 'Idina Menzel']);
  assert.deepEqual(read('TWICE "The Feels" M/V', 'JYP Entertainment'), ['The Feels', 'TWICE'], 'quotes still mark a title');
  assert.deepEqual(read('春が灯り - When Spring Glows', 'Kenshi Yonezu - Topic'), ['春が灯り', 'Kenshi Yonezu']);
  assert.deepEqual(read('Tulus - Gajah', 'Tulus'), ['Gajah', 'Tulus']);
  assert.equal(read('Letters From Home', 'Penyanyi - Topic')[0], 'Letters From Home');
  assert.deepEqual(read('Blueming (Blueming)', 'IU - Topic'), ['Blueming', 'IU'], 'the same title twice');
  assert.equal(cleanYouTubeTitle('Blueming (Blueming)', 'IU - Topic').title, 'Blueming');
});

// ── Things that broke before ────────────────────────────────────────────────────────────────────────

test('player: events of the YouTube player do not die with the first video', () => {
  const player = src('components/YouTubeMiniPlayer.tsx');
  const events = player.slice(player.indexOf('events: {'), player.indexOf('playerRef.current = player;'));
  assert.doesNotMatch(events, /!active/, 'the effect of the first video ends when the second one is loaded');
  assert.equal(events.match(/isCurrent\(player\)/g).length, 3);
});

test('player: a YouTube song is only heard while its video can be seen, at 200 by 200 px at least', () => {
  const player = src('components/YouTubeMiniPlayer.tsx');
  assert.doesNotMatch(player, /-bottom-96|-right-96|w-1 h-1|left-\[-|-9999/, 'no hiding place outside the screen');
  assert.match(player, /const shown = inUse && \(onStage \|\| wanted\);/);
  assert.match(player, /play: \(\) => \{\s+setWanted\(true\);/, 'visible before it is told to play');
  assert.match(player, /w-\[min\(356px,calc\(100vw-24px\)\)\]/);
  assert.match(player, /aspect-video min-h-\[200px\]/);
  assert.match(src('components/karaoke/KaraokeStage.tsx'), /data-testid="video-slot"\s+className=\{`mx-auto aspect-video min-h-\[200px\] w-\[min\(480px,calc\(100%-24px\)\)\]/);
  const all = sourceFiles('apps/dugonginaja/src', /\.tsx?$/).map(readSource).join('\n');
  assert.doesNotMatch(all, /Sembunyikan Video|Lihat Video|ytVisible/);
});

test('stage: countdown, notes and loading share a strip of their own, nothing floats over a lyric line', () => {
  const stage = src('components/karaoke/KaraokeStage.tsx');
  const strip = stage.slice(stage.indexOf('data-testid="stage-strip"'), stage.indexOf('data-testid="karaoke-lyric-scroller"'));
  for (const part of ['<ReadingProgress', 'data-testid="stage-note"', '<InterludeCountdown />']) assert.ok(strip.includes(part), part);
  assert.match(stage, /className="flex h-9 shrink-0 /, 'always the same height');
  assert.doesNotMatch(src('components/karaoke/InterludeCountdown.tsx'), /absolute|fixed/);
  assert.match(stage, /scaleX\(/);
});

test('no countdown while a line is still being sung, only in a real pause', async () => {
  const { MAX_LINE_SUNG_SEC, pauseAfter, resolveWordSpans } = await import('../apps/dugonginaja/src/lib/lyrics/word-timing.ts');
  const line = { timeSec: 11.3 };
  assert.equal(pauseAfter(line, 18.1), null, 'a long line is no pause');
  const pause = pauseAfter(line, 30);
  assert.deepEqual(pause, { fromSec: 11.3 + MAX_LINE_SUNG_SEC, toSec: 30 });
  assert.ok(resolveWordSpans(line, ['satu', 'dua'], 30).at(-1).endSec <= pause.fromSec, 'the highlight is done by then');
  const timed = { timeSec: 10, wordTimings: [{ startSec: 10, endSec: 11 }, { startSec: 11, endSec: 12.5 }] };
  assert.deepEqual(pauseAfter(timed, 18), { fromSec: 12.5, toSec: 18 });
  assert.equal(pauseAfter(timed, 14), null);
});

test('readings arrive batch by batch, so the first lines do not wait for the last one', () => {
  const batches = src('lib/lyrics/batch-phonetics.ts');
  assert.match(batches, /for \(let start = 0;[\s\S]+onLines\(\[\.\.\.output\]\);/);
  assert.match(src('hooks/usePersistentKaraokePlayer.ts'), /\(lines\) => setProcessed\(\{ of: parsedLines, lines \}\)/);
});

test('stage: nothing that renders the lyrics listens to the 10x per second clock', () => {
  const listeners = sourceFiles('apps/dugonginaja/src', /\.tsx$/)
    .filter((file) => /useKaraokeTime\(\)/.test(readSource(file)))
    .map((file) => file.split('/').pop())
    .sort();
  assert.deepEqual(listeners, ['GlobalBottomPlayer.tsx', 'InterludeCountdown.tsx', 'KaraokePlayerProvider.tsx']);
});

test('stage: one way to open a song, so every path aborts the previous one', () => {
  const hook = src('hooks/usePersistentKaraokePlayer.ts');
  const opener = hook.slice(hook.indexOf('const openSong = useCallback('), hook.indexOf('const handleSelectLrclibTrack'));
  for (const step of ['songRequest.cancel()', 'videoRequest.cancel()', 'stopAllPlayback()', 'clearLyrics()', 'setPlaybackRate(1)', 'loadSync(']) {
    assert.ok(opener.includes(step), step);
  }
});

test('home: the prerendered page does not depend on the clock of the build server', () => {
  const home = src('components/HomeRecommendations.tsx');
  assert.match(home, /useSyncExternalStore\(noSubscription, today, prerenderDay\)/);
  assert.match(home, /buildRecommendations\(\{\s*now: day === PRERENDER_DAY/);
});
