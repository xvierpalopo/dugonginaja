import assert from 'node:assert/strict';
import { createDecipheriv, createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import https from 'node:https';
import { mock, test } from 'node:test';

const lib = '../apps/dugonginaja/src/lib';
const { cleanSongTitle, isSameLength, looseSongTitle, matchArtist, matchSong, parseSongQuery } = await import(`${lib}/lyrics/track-match.ts`);
const { isSameTempo, rankVideos, scoreVideo, withTempo } = await import(`${lib}/karaoke-video-score.ts`);
const { getTextIpv4 } = await import(`${lib}/server/http-ipv4.ts`);
const { TtlCache } = await import(`${lib}/server/ttl-cache.ts`);
const { CircuitBreaker } = await import(`${lib}/server/circuit-breaker.ts`);
const { parseMusicLyrics, parseMusicTrack } = await import(`${lib}/server/youtube-music-lyrics.ts`);
const { fetchQQLrc, searchQQ } = await import(`${lib}/server/qq-lyrics.ts`);
const { parseGeniusPage, searchGenius } = await import(`${lib}/server/genius-lyrics.ts`);
const { ROUGH_TIMING_TAG, parseLrcLyrics } = await import(`${lib}/lyrics/lrc-parser.ts`);
const { fetchStudioTrack } = await import(`${lib}/server/studio-metadata.ts`);
const { parseMusicSearch, parseWebSearch } = await import(`${lib}/server/youtube-search.ts`);
const { resolveYoutubeCandidates, studioLengthFrom } = await import(`${lib}/server/youtube-resolver.ts`);
const captions = await import(`${lib}/server/youtube-captions.ts`);
const { cleanKugouLyrics } = await import(`${lib}/server/kugou-lyrics.ts`);
const { cleanLyrics, usableLyrics } = await import(`${lib}/server/catalogue-song.ts`);
const { eapiParams, fetchNetEaseLrc, searchNetEase } = await import(`${lib}/server/netease-lyrics.ts`);
const { resolveLyrics, toLyricsResult } = await import(`${lib}/server/lyrics-waterfall.ts`);
const { fitTiming, measureOffsetMs, stretchLrc } = await import(`${lib}/server/timing-fit.ts`);
const sync = await import(`${lib}/karaoke-sync-engine.ts`);
const { MAX_SAVED_OFFSETS } = await import(`${lib}/karaoke-contracts.ts`);

// ── Helpers ──────────────────────────────────────────────────────────────────────────────────────────

const json = (value, status = 200) => ({ status, body: JSON.stringify(value) });
const timeout = () => Promise.reject(new Error('ETIMEDOUT: test'));

/** Fake network: the first pattern found in the URL answers; anything else is "not found". */
function fakeHttp(routes) {
  const calls = [];
  const answer = async (url, payload) => {
    calls.push(url);
    const route = Object.entries(routes).find(([part]) => url.includes(part));
    if (!route) return { status: 404, body: '{}' };
    return typeof route[1] === 'function' ? route[1](url, payload) : route[1];
  };
  return { calls, getText: (url) => answer(url), postJson: (url, payload) => answer(url, payload), postForm: (url, form) => answer(url, form) };
}

/** LRC with one line every 5 s, starting at `firstSec`. */
const WORDS = ['alfa bravo charlie', 'delta echo foxtrot', 'golf hotel india', 'juliet kilo lima', 'mike november oscar', 'papa quebec romeo'];
const stamp = (sec) => `[${String(Math.floor(sec / 60)).padStart(2, '0')}:${(sec % 60).toFixed(2).padStart(5, '0')}]`;
const lrc = (firstSec = 10, words = WORDS) => words.map((w, i) => `${stamp(firstSec + i * 5)} ${w}`).join('\n');
const record = (id, over = {}) => ({
  id, trackName: 'Judul', artistName: 'Penyanyi', albumName: null, duration: 200, instrumental: false,
  syncedLyrics: lrc(), plainLyrics: WORDS.join('\n'), ...over,
});

const target = (title, artist, durationSec = null, query = '') => ({ song: parseSongQuery({ title, artist, query }), durationSec });
const video = (videoId, title, channelName, durationSec, over = {}) => ({ videoId, title, channelName, durationSec, ...over });
const order = (hits, goal) => rankVideos(hits, goal).filter((v) => !v.rejected).map((v) => [v.hit.videoId, v.category]);

// ── Titles ───────────────────────────────────────────────────────────────────────────────────────────

test('titles: upload words, features, remaster notes and brackets go, the song stays', () => {
  const cases = {
    'Lagu Baru (Official Music Video)': 'Lagu Baru',
    'Lagu Baru [MV]': 'Lagu Baru',
    'Lagu Baru (Audio) ft. Orang Lain': 'Lagu Baru',
    'Lagu Baru - Remastered 2011': 'Lagu Baru',
    'Lagu Baru - 2011 Remaster': 'Lagu Baru',
    'Lagu Baru (2024)': 'Lagu Baru',
    'Lagu Baru Official Lyric Video': 'Lagu Baru',
    '01. REBEL HEART': 'REBEL HEART',
    '【MV】Lagu Baru': 'Lagu Baru',
    'Hati-Hati di Jalan': 'Hati Hati di Jalan',
    1999: '1999',
    Video: 'Video',
  };
  for (const [raw, clean] of Object.entries(cases)) assert.equal(cleanSongTitle(raw), clean, raw);
});

test('titles: the wide form also drops versions and years, the precise form keeps them', () => {
  assert.match(cleanSongTitle("Love Story (Taylor's Version)"), /Version/);
  assert.equal(looseSongTitle("Love Story (Taylor's Version)"), 'Love Story');
  assert.equal(looseSongTitle('Yellow - Live at Glastonbury'), 'Yellow');
  assert.equal(looseSongTitle('Lagu Baru 2025'), 'Lagu Baru');
});

test('titles: artist and title are read from every common upload style', () => {
  const read = (title, artist) => {
    const { title: t, artist: a } = parseSongQuery({ title, artist });
    return [a, t];
  };
  assert.deepEqual(read('Tulus - Hati-Hati di Jalan (Official Lyric Video)', 'Tulus'), ['Tulus', 'Hati Hati di Jalan']);
  assert.deepEqual(read('Hati-Hati di Jalan - Tulus', 'Tulus'), ['Tulus', 'Hati Hati di Jalan']);
  assert.deepEqual(read("IVE 아이브 'REBEL HEART' MV", 'STARSHIP'), ['IVE', 'REBEL HEART']);
  assert.deepEqual(read('YOASOBI「アイドル」 Official Music Video', 'Ayase / YOASOBI'), ['YOASOBI', 'アイドル']);
  assert.deepEqual(read('Yellow - Live at Glastonbury', 'Coldplay')[0], 'Coldplay');
  // A fan channel says nothing about the order, so the other one is kept as well.
  const { readings } = parseSongQuery({ title: 'Hati-Hati di Jalan - Tulus | Lirik Lagu', artist: 'Indolirik' });
  assert.ok(readings.some((r) => r.artist === 'Tulus' && r.title === 'Hati Hati di Jalan'));
});

test('matching: same artist in any spelling, never a name inside another word', () => {
  assert.equal(matchArtist('ROSÉ', 'ROSÉ & Bruno Mars'), 'match');
  assert.equal(matchArtist('Luis Fonsi', 'LuisFonsi'), 'match');
  assert.equal(matchArtist('IVE', 'IVE (아이브)'), 'match');
  assert.equal(matchArtist('IVE', 'Olive'), 'mismatch');
  assert.equal(matchArtist('', 'Tulus'), 'unknown');
});

test('matching: another language, a karaoke track or a remix is not the same lyrics', () => {
  const song = parseSongQuery({ title: 'REBEL HEART', artist: 'IVE' });
  assert.equal(matchSong(song, { title: 'Rebel Heart', artist: 'IVE' }).title, 1);
  for (const title of ['REBEL HEART -Japanese version-', 'REBEL HEART (Instrumental)', 'REBEL HEART (Remix)', 'REBEL HEART (Sped Up)']) {
    assert.ok(matchSong(song, { title, artist: 'IVE' }).title <= 0.5, title);
  }
  const free = matchSong(parseSongQuery({ query: 'hati hati di jalan tulus' }), { title: 'Hati-Hati di Jalan', artist: 'Tulus' });
  assert.ok(free.title > 0.9 && free.artist === 'match');
});

// ── Choosing the video ───────────────────────────────────────────────────────────────────────────────

test('video: Topic audio, then official lyric video, then official music video, then the rest', () => {
  const hits = [
    video('fan00000000', 'Tulus - Hati-Hati di Jalan (Lyrics)', 'Musik Keren', 242, { views: 9e8 }),
    video('mv000000000', 'TULUS - Hati-Hati di Jalan (Official Music Video)', 'Tulus', 250, { artistBadge: true, views: 9e8 }),
    video('lyric000000', 'TULUS - Hati-Hati di Jalan (Official Lyric Video)', 'Tulus', 243, { artistBadge: true }),
    video('topic000000', 'Hati-Hati di Jalan', 'Tulus - Topic', 242),
  ];
  assert.deepEqual(order(hits, target('Hati-Hati di Jalan', 'Tulus', 242)), [
    ['topic000000', 'official_audio'], ['lyric000000', 'official_lyric'], ['mv000000000', 'official_mv'], ['fan00000000', 'fallback'],
  ]);
});

test('video: "Official" in the name of a fan channel does not make it official', () => {
  const goal = target('REBEL HEART', 'IVE', 189);
  const category = (hit) => scoreVideo(hit, goal).category;
  assert.equal(category(video('a', "IVE 아이브 'REBEL HEART' Official Audio", 'JXS_BP Official', 189)), 'fallback');
  assert.equal(category(video('b', "IVE 아이브 'REBEL HEART' Official Audio", 'IVE', 189)), 'official_audio');
  assert.equal(category(video('c', "IVE 아이브 'REBEL HEART' MV", 'STARSHIP and IVE', 193, { collaborators: ['STARSHIP', 'IVE'] })), 'official_mv');
  // Topic upload shown under the artist's own channel.
  assert.equal(category(video('d', '01. REBEL HEART', 'IVE', 189, { artistBadge: true })), 'official_audio');
  const yoru = target('Yoru ni Kakeru', 'YOASOBI', 261);
  assert.equal(scoreVideo(video('d2', '夜に駆ける', 'YOASOBI', 262, { artistBadge: true }), yoru).category, 'official_audio');
  assert.equal(scoreVideo(video('d4', '夜に駆ける', 'YOASOBI - Topic', 262), target('Yoru ni Kakeru', 'YOASOBI', 259)).category, 'official_audio');
  assert.equal(scoreVideo(video('d5', '群青', 'YOASOBI - Topic', 248), target('Yoru ni Kakeru', 'YOASOBI', 259)).rejected, 'other_song');
  assert.equal(scoreVideo(video('d3', 'YOASOBI「夜に駆ける」 Official Music Video', 'YOASOBI', 262, { artistBadge: true }), yoru).category, 'official_mv');
  assert.equal(category(video('e', 'Rebel Heart (Official Audio)', 'Atlantic Records', 189)), 'fallback', 'the artist is nowhere to be seen');
});

test('video: unwanted versions are rejected, unless they were asked for', () => {
  const words = [
    'sped up', 'slowed', 'reverb', 'nightcore', '8D', 'karaoke', 'instrumental', 'cover', 'reaction', 'live', 'concert', 'fancam',
    'remix', 'parody', 'AMV', 'FMV', '1 hour', '#shorts', 'TikTok', 'mashup', 'audio edit',
  ];
  for (const word of words) {
    const hit = video('x', `Tulus - Gajah (${word})`, 'Tulus', 240, { artistBadge: true, views: 1e9 });
    assert.equal(scoreVideo(hit, target('Gajah', 'Tulus', 240)).rejected, 'unwanted_version', word);
    for (const query of [`tulus gajah ${word}`, `gajah tulus ${word}`, `${word} gajah`]) {
      assert.equal(scoreVideo(hit, target('', '', 240, query)).rejected, null, query);
    }
  }
  // "BTS" is a band; only footage of the recording is unwanted.
  assert.equal(scoreVideo(video('z', 'Ayumu Imazu - 告白 [Recording BTS]', 'Ayumu Imazu', 218), target('告白', 'Ayumu Imazu', 218)).rejected, 'unwanted_version');
  assert.equal(scoreVideo(video('z', 'BTS - Dynamite (Official Audio)', 'HYBE LABELS', 199), target('Dynamite', 'BTS', 199)).rejected, null);
  const both = [video('studio00000', 'Gajah', 'Tulus - Topic', 240), video('karaoke0000', 'Tulus - Gajah (Karaoke Version)', 'Kanal Nyanyi', 244)];
  assert.equal(order(both, target('', '', 240, 'gajah tulus karaoke'))[0][0], 'karaoke0000');
  assert.deepEqual(order(both, target('Gajah', 'Tulus', 240)).map(([id]) => id), ['studio00000']);
  assert.equal(scoreVideo(video('y', 'Tulus - Gajah', 'Nightcore Zone', 240), target('Gajah', 'Tulus')).rejected, 'unwanted_version');
});

test('video: a free search does not take the cover of another musician for the original', () => {
  const free = (query) => target('', '', null, query);
  const badge = { artistBadge: true };
  const yonezu = free('米津玄師 春が灯り');
  assert.equal(scoreVideo(video('a', '【至って真面目に】米津玄師 "春が灯り" 歌いました', 'Ryoji Takarabe財部亮治', 234, badge), yonezu).rejected, 'unwanted_version');
  assert.equal(scoreVideo(video('b', '米津玄師 - 春が灯り 歌ってみた！', 'りみー(RiMy)', 206, badge), yonezu).rejected, 'unwanted_version');
  assert.equal(scoreVideo(video('c', '米津玄師 - 春が灯り', 'Ryoji Takarabe財部亮治', 206, badge), yonezu).category, 'fallback');
  assert.equal(scoreVideo(video('d', '米津玄師 - 春が灯り', 'Kenshi Yonezu  米津玄師', 206, badge), yonezu).category, 'official_mv');
  assert.equal(scoreVideo(video('e', 'YOASOBI Idol (Eng Ver.)', 'GMRGWorksSoundtracksVEVO', 216), free('yoasobi idol')).category, 'fallback');
  // Only the title was typed: the owner is named in the title of the upload.
  assert.equal(scoreVideo(video('f', 'TULUS - Gajah (Official Audio)', 'Tulus', 241, badge), free('gajah')).category, 'official_audio');
  assert.equal(scoreVideo(video('g', 'Yellow', 'Coldplay - Topic', 267), free('yellow')).category, 'official_audio');
  const both = { collaborators: ['SIENNA SPIRO', 'Marvel Entertainment'] };
  assert.equal(scoreVideo(video('h', 'SIENNA SPIRO - The End Of The World', 'SIENNA SPIRO and Marvel Entertainment', 171, both), free('sienna spiro the end of the world')).category, 'official_mv');
});

test('video: a blacklisted word inside the song title is just the title', () => {
  const goal = target('Live Forever', 'Oasis', 277);
  assert.equal(scoreVideo(video('a', 'Oasis - Live Forever (Official Audio)', 'Oasis', 277), goal).category, 'official_audio');
  assert.equal(scoreVideo(video('b', 'Oasis - Live Forever (Live at Knebworth)', 'Oasis', 277), goal).rejected, 'unwanted_version');
});

test('video: more than 15 s away from the studio length loses to every video of the right length', () => {
  const goal = target('Gajah', 'Tulus', 240);
  const longIntro = video('longintro00', 'Tulus - Gajah (Official Music Video)', 'Tulus', 275, { artistBadge: true, views: 1e9 });
  const fan = video('fan00000000', 'Tulus - Gajah (Lirik)', 'Kanal Lirik', 240);
  assert.deepEqual(order([longIntro, fan], goal).map(([id]) => id), ['fan00000000', 'longintro00']);
  assert.match(scoreVideo(longIntro, goal).reason, /35 detik lebih panjang/);
  const at = (sec) => scoreVideo({ ...longIntro, durationSec: sec }, goal).score;
  assert.ok(at(241) > at(250) && at(250) > at(254) && at(254) > at(256));
});

test('video: another song of the same artist never gets in, a title in kana does', () => {
  assert.equal(scoreVideo(video('a', 'Tulus - Monokrom (Official Audio)', 'Tulus', 240, { artistBadge: true }), target('Gajah', 'Tulus', 200)).rejected, 'other_song');
  const kana = scoreVideo(video('b', '夜に駆ける', 'YOASOBI - Topic', 262, { isStudioAudio: true }), target('Yoru ni Kakeru', 'YOASOBI', 261));
  assert.deepEqual([kana.rejected, kana.category], [null, 'official_audio']);
});

test('video: the studio length means ± 3 s, or 1.5 % on long songs', () => {
  assert.deepEqual([[200, 203], [200, 203.5], [200, 197], [300, 304.5], [300, 305], [60, 63]].map(([a, b]) => isSameLength(a, b)), [true, false, true, true, false, true]);
  const goal = target('Gajah', 'Tulus', 240);
  const topic = video('topic000000', 'Gajah', 'Tulus - Topic', 248);
  const lyricVideo = video('lyric000000', 'Tulus - Gajah (Official Lyric Video)', 'Tulus', 241, { artistBadge: true });
  assert.equal(order([topic, lyricVideo], goal)[0][0], 'lyric000000', 'audio of another cut loses against the official video of the right length');
  assert.equal(order([{ ...topic, durationSec: 243 }, lyricVideo], goal)[0][0], 'topic000000');
});

test('video: official uploads stay far ahead of fan lyric videos', () => {
  const goal = target('Gajah', 'Tulus', 240);
  const fan = video('fan00000000', 'Tulus - Gajah (Lirik)', 'Kanal Lirik', 240, { views: 9e8, verifiedBadge: true });
  const official = [
    video('topic000000', 'Gajah', 'Tulus - Topic', 240), video('audio000000', 'Tulus - Gajah (Official Audio)', 'Tulus', 241, { artistBadge: true }),
    video('label000000', 'Tulus - Gajah (Official Lyric Video)', 'Musica Studios', 240), video('mv000000000', 'Tulus - Gajah (Official Music Video)', 'Tulus', 252, { artistBadge: true }),
  ];
  for (const hit of official) assert.equal(order([fan, hit], goal)[0][0], hit.videoId, hit.title);
  const lead = scoreVideo(official[1], goal).score - scoreVideo(fan, goal).score;
  assert.ok(lead > 800, `only ${lead} ahead`);
});

test('video: a copy with one letter changed in the name is not the artist', () => {
  const goal = target('Exit', 'YoungBoy Never Broke Again');
  assert.equal(scoreVideo(video('a', 'Exit', 'YoungBoy Never Brok Again - Topic', 159, { isStudioAudio: true }), goal).rejected, 'other_song');
  assert.equal(scoreVideo(video('b', 'Exit', 'YoungBoy Never Broke Again - Topic', 174, { isStudioAudio: true }), goal).category, 'official_audio');
  const song = parseSongQuery({ title: 'Exit', artist: 'YoungBoy Never Broke Again' });
  const hits = [['YoungBoy Never Brok Again', 159], ['YoungBoy Never Broke Again', 174], ['YoungBoy Never Broke Again', 190], ['YoungBoy Never Broke Again', 175]]
    .map(([name, sec], i) => video(`v${i}`, 'Exit', `${name} - Topic`, sec, { isStudioAudio: true }));
  assert.equal(studioLengthFrom(hits, song), 174, 'the length most uploads of the real artist have');
});

test('video: an artist written in another script is found through the first answer of YouTube Music', () => {
  const goal = target('OK OK OK (feat. ZICO)', '식케이 & 릴 모쉬핏', 178);
  const hit = video('a', 'OK OK OK (feat. ZICO)', 'Sik-K & Lil Moshpit - Topic', 178, { isStudioAudio: true, isTopMusicResult: true });
  assert.equal(scoreVideo(hit, goal).category, 'official_audio');
  assert.notEqual(scoreVideo({ ...hit, durationSec: 190 }, goal).category, 'official_audio');
  assert.notEqual(scoreVideo({ ...hit, isTopMusicResult: false }, goal).category, 'official_audio');
  assert.notEqual(scoreVideo(hit, target('OK OK OK', 'Orang Lain', 178)).category, 'official_audio', 'same script, other name');
});

test('studio length: an artist under another name needs a second witness', async () => {
  const song = parseSongQuery({ title: 'OK OK OK (feat. ZICO)', artist: '식케이 & 릴 모쉬핏' });
  assert.equal(song.artist, '식케이', 'an "&" is not a name');
  const top = video('a', 'OK OK OK (feat. ZICO)', 'Sik-K & Lil Moshpit - Topic', 178, { isStudioAudio: true, isTopMusicResult: true });
  const fan = video('b', '식케이 (Sik-K), Lil Moshpit - OK OK OK (Feat. ZICO) 가사', '알파', 178);
  assert.equal(studioLengthFrom([top, fan], song), 178);
  assert.equal(studioLengthFrom([top], song), null);
  assert.equal(studioLengthFrom([top, { ...fan, durationSec: 190 }], song), null);
  assert.equal(studioLengthFrom([{ ...top, title: 'Lagu Lain' }, fan], song), null);

  const store = (...results) => fakeHttp({ itunes: json({ results: results.map(([trackName, artistName, sec]) => ({ trackName, artistName, trackTimeMillis: sec * 1000 })) }) });
  const kaylee = (title) => parseSongQuery({ title, artist: '코드 쿤스트' });
  assert.equal((await fetchStudioTrack(kaylee('Kaylee'), store(['Kaylee', 'CODE KUNST & DIMO REX', 168]))).durationSec, 168);
  assert.equal(await fetchStudioTrack(kaylee('Eyes'), store(['Lagu Lain', 'CODE KUNST', 200], ['Eyes', 'LUCY', 201])), null, 'only the first answer is an alias');
});

test('titles: a title in two languages is found by either of them', () => {
  const fit = (title, artist, candidate) => matchSong(parseSongQuery({ title, artist }), { title: candidate, artist });
  assert.ok(fit('kokuhaku', 'Ayumu Imazu', '告白 - kokuhaku').title >= 0.95);
  const long = '春が灯り - When Spring Glows - Harugatomori - When Spring Glows';
  for (const title of ['春が灯り', 'When Spring Glows', 'Harugatomori - When Spring Glows']) assert.ok(fit(title, 'Kenshi Yonezu', long).title >= 0.95, title);
  assert.ok(fit('Hello', 'Biduan', 'Hello - Goodbye').title < 0.85, 'two halves in one script are one title');
  assert.ok(fit('告白', 'Ayumu Imazu', '告白 - kokuhaku (Live)').title <= 0.5);
});

const webVideo = (id, title, owner, length, badge) => ({
  videoRenderer: {
    videoId: id, title: { runs: [{ text: title }] }, ownerText: { runs: [{ text: owner }] }, lengthText: { simpleText: length },
    viewCountText: { simpleText: '1,234 views' },
    ...(badge ? { ownerBadges: [{ metadataBadgeRenderer: { style: badge, tooltip: 'x' } }] } : {}),
  },
});
const webSearch = (...videos) => ({ contents: { any: { depth: [{ itemSectionRenderer: { contents: videos } }] } } });
const musicSearch = (...rows) => ({
  contents: rows.map(([videoId, title, details, type = 'MUSIC_VIDEO_TYPE_ATV']) => ({
    musicResponsiveListItemRenderer: {
      playlistItemData: { videoId },
      flexColumns: [title, details, '223M plays'].map((text) => ({ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text }] } } })),
      overlay: { watchEndpointMusicConfig: { musicVideoType: type } },
    },
  })),
});

test('video: search answers of YouTube and YouTube Music are read', () => {
  assert.deepEqual(parseWebSearch(webSearch(webVideo('v1', 'Judul', 'Tulus', '1:01:39', 'BADGE_STYLE_TYPE_VERIFIED_ARTIST')))[0], {
    videoId: 'v1', title: 'Judul', channelName: 'Tulus', durationSec: 3699, description: '', views: 1234, artistBadge: true, verifiedBadge: true,
  });
  const rows = parseMusicSearch(musicSearch(['m1', 'REBEL HEART', 'IVE • IVE EMPATHY • 3:09'], ['m2', 'x', 'y • 3:00', 'MUSIC_VIDEO_TYPE_UGC']));
  assert.deepEqual(rows, [{ videoId: 'm1', title: 'REBEL HEART', channelName: 'IVE - Topic', durationSec: 189, views: 223e6, isStudioAudio: true }]);
  assert.deepEqual([parseWebSearch(null), parseMusicSearch({ odd: 1 })], [[], []]);
});

const itunes = (trackName, artistName, seconds) => json({ results: [{ trackName, artistName, trackTimeMillis: seconds * 1000 }] });

test('resolver: iTunes gives the length, blocked videos are dropped, at most three come back', async () => {
  const http = fakeHttp({
    'itunes.apple.com': itunes('Lagu Satu', 'Biduan', 200),
    'music.youtube.com': json(musicSearch(['blocked0000', 'Lagu Satu', 'Biduan • Album • 3:20'], ['audio000000', 'Lagu Satu', 'Biduan • Album • 3:21'])),
    'youtubei/v1/search': json(webSearch(
      webVideo('lyric000000', 'Biduan - Lagu Satu (Official Lyric Video)', 'Biduan', '3:20'),
      webVideo('mv000000000', 'Biduan - Lagu Satu (Official Music Video)', 'Biduan', '3:25'),
      webVideo('sped0000000', 'Biduan - Lagu Satu (sped up)', 'Biduan', '2:30'),
      webVideo('fan00000000', 'Biduan - Lagu Satu lirik', 'Kanal Lain', '3:20'),
    )),
    oembed: (url) => ({ status: url.includes('blocked0000') ? 401 : 200, body: '{}' }),
  });
  const { candidates, anchorDurationSec } = await resolveYoutubeCandidates({ title: 'Lagu Satu', artist: 'Biduan' }, { http });
  assert.equal(anchorDurationSec, 200);
  assert.deepEqual(candidates.map((c) => c.videoId), ['audio000000', 'lyric000000', 'mv000000000']);
  assert.deepEqual(Object.keys(candidates[0]).sort(), ['category', 'channelName', 'durationSec', 'embeddable', 'reason', 'score', 'thumbnailUrl', 'title', 'videoId']);
  assert.ok(candidates.every((c) => c.embeddable === true));
});

test('resolver: a slow embed check is "unknown", not "blocked"; without iTunes the Topic length counts', async () => {
  const http = fakeHttp({
    'itunes.apple.com': timeout,
    'music.youtube.com': json(musicSearch(['audio200000', 'Lagu Dua', 'Biduan • Album • 3:20'])),
    'youtubei/v1/search': timeout,
    oembed: timeout,
  });
  const { candidates, anchorDurationSec } = await resolveYoutubeCandidates({ title: 'Lagu Dua', artist: 'Biduan' }, { http });
  assert.deepEqual([candidates.length, candidates[0].embeddable, anchorDurationSec], [1, null, 200]);
});

test('resolver: the backup search helps when YouTube fails; only a total failure is an error', async () => {
  const http = fakeHttp({ youtubei: timeout, oembed: json({}) });
  const backupSearch = async () => [video('backup00000', 'Biduan - Lagu Tiga (Official Audio)', 'Biduan', 200)];
  const { candidates } = await resolveYoutubeCandidates({ title: 'Lagu Tiga', artist: 'Biduan', durationSec: 200 }, { http, backupSearch });
  assert.equal(candidates[0].videoId, 'backup00000');
  await assert.rejects(resolveYoutubeCandidates({ title: 'Lagu Empat', artist: 'Biduan', durationSec: 200 }, { http, backupSearch: timeout }), /ETIMEDOUT/);
  const nothing = fakeHttp({ youtubei: json({}) });
  assert.deepEqual((await resolveYoutubeCandidates({ title: 'Lagu Lima', artist: 'Biduan', durationSec: 9 }, { http: nothing, backupSearch: async () => [] })).candidates, []);
});

test('resolver: an answer without YouTube Music is marked, so nobody keeps it for hours', async () => {
  const web = json(webSearch(webVideo('lyricpart00', 'Biduan - Lagu Enam (Lyrics)', 'Kanal Lain', '3:20')));
  const routes = { itunes: json({ results: [] }), 'music.youtube.com': timeout, 'youtubei/v1/search': web, oembed: json({}) };
  const ask = (title, over) =>
    resolveYoutubeCandidates({ title, artist: 'Biduan', durationSec: 200 }, { http: fakeHttp({ ...routes, ...over }) });
  assert.equal((await ask('Lagu Enam', {})).partial, true);
  assert.equal((await ask('Lagu Enam Lengkap', { 'music.youtube.com': json(musicSearch()) })).partial, false);
});

test('studio length: only the right song counts, and Apple being down is not an error', async () => {
  const ask = (title, route) => fetchStudioTrack(parseSongQuery({ title, artist: 'Biduan' }), fakeHttp({ itunes: route }));
  assert.equal((await ask('Lagu Studio', itunes('Lagu Studio', 'Biduan', 201))).durationSec, 201);
  assert.equal(await ask('Lagu Studio Dua', itunes('Lagu Studio Dua', 'Orang Lain', 201)), null);
  assert.equal(await ask('Lagu Studio Tiga', itunes('Lagu Studio Tiga (Instrumental)', 'Biduan', 201)), null);
  assert.equal(await ask('Lagu Studio Empat', timeout), null);
  assert.equal(await ask('Lagu Studio Lima', { status: 200, body: '<html>' }), null);
});

// ── Lyric formats ────────────────────────────────────────────────────────────────────────────────────

const captionPlayer = (tracks, over = {}) => json({
  videoDetails: { title: 'Judul', author: 'Penyanyi', shortDescription: '', lengthSeconds: '200', ...over },
  captions: { playerCaptionsTracklistRenderer: { captionTracks: tracks } },
});
const track = (languageCode, kind) => ({ baseUrl: `https://www.youtube.com/api/timedtext?lang=${languageCode}&k=${kind ?? 'manual'}`, languageCode, ...(kind ? { kind } : {}) });
const json3 = (firstSec, words = WORDS) => json({
  events: words.map((text, i) => ({
    tStartMs: (firstSec + i * 5) * 1000,
    segs: text.split(' ').map((w, k) => ({ utf8: k ? ` ${w}` : w, tOffsetMs: k * 300 })),
  })),
});

test('captions: JSON3, both XML formats and VTT become timed lines', () => {
  assert.deepEqual(captions.parseJson3Captions(json3(1, ['satu dua']).body), [{ timeSec: 1, text: 'satu dua' }]);
  assert.deepEqual(captions.parseJson3Words(json3(1, ['satu dua']).body), [{ timeSec: 1, text: 'satu' }, { timeSec: 1.3, text: 'dua' }]);
  assert.deepEqual(captions.parseXmlCaptions('<timedtext format="3"><body><p t="3670" d="3670">시작은 항상</p></body></timedtext>'), [{ timeSec: 3.67, text: '시작은 항상' }]);
  assert.deepEqual(captions.parseXmlCaptions('<transcript><text start="2.5" dur="1">Aku &amp; kamu</text></transcript>'), [{ timeSec: 2.5, text: 'Aku &amp; kamu' }]);
  assert.deepEqual(captions.parseVttOrSrtCaptions('WEBVTT\n\n00:00:03.000 --> 00:00:05.000\nBaris A'), [{ timeSec: 3, text: 'Baris A' }]);
  assert.equal(captions.formatCueRowsToLrc([{ timeSec: 1, text: '[Music]' }, { timeSec: 65.5, text: '♪ Aku &amp; kamu ♪' }]).lrc, '[01:05.50] Aku & kamu');
});

test('captions: the language of the song wins over translations; no guess when it is unclear', () => {
  const pick = (tracks, languages) => captions.pickBestCaptionTrack(tracks, 'manual', languages)?.languageCode ?? null;
  const all = ['zh', 'en', 'ja', 'ko', 'es'].map((code) => track(code));
  assert.equal(pick(all, ['ko']), 'ko');
  assert.equal(pick(all), null);
  assert.equal(pick([track('en')], ['ko']), null, 'an English translation is not the lyrics');
  assert.equal(pick([track('en'), track('id'), track('id', 'asr')]), 'id');
  assert.equal(pick([track('id', 'asr')]), null);
  assert.deepEqual(captions.guessSongLanguages(["IVE 아이브 'REBEL HEART'"]), ['ko']);
  assert.deepEqual(captions.guessSongLanguages(['YOASOBI「アイドル」']), ['ja']);
  assert.deepEqual(captions.guessSongLanguages(['Rebel Heart'], 'K-Pop'), ['ko']);
  assert.deepEqual(captions.guessSongLanguages(['Yellow'], 'Alternative'), []);
});

test('NetEase and Kugou: credits, title row and "no lyrics" notices are removed', () => {
  const raw = '{"t":0,"c":[]}\n[00:00.00] 作词 : A\n[00:01.00] 作曲 : B\n[00:02.44]编曲：C\n[00:03.95]시작은 항상\n[00:07.77]엔딩은 마치\n[00:11.20]겁내지 않고';
  assert.equal(cleanLyrics(raw), '[00:03.95]시작은 항상\n[00:07.77]엔딩은 마치\n[00:11.20]겁내지 않고');
  assert.equal(usableLyrics('[00:00.00]纯音乐，请欣赏'), null);
  const kugou = '[ti:REBEL HEART]\n[00:00.30]REBEL HEART - IVE (아이브)\n[00:00.82]词：N\n[00:00.94]曲：E\n[00:03.81]시작은 항상\n[00:07.50]엔딩은 마치\n[00:11.34]겁내지 않고';
  assert.doesNotMatch(cleanKugouLyrics(kugou, 'REBEL HEART'), /REBEL HEART - IVE|词|曲/);
  assert.match(cleanKugouLyrics(kugou, 'REBEL HEART'), /\[00:03\.81\]시작은/);
});

test('NetEase: an encrypted answer is skipped for the endpoint that still speaks JSON', async () => {
  const http = fakeHttp({ 'api/search/get': json({ result: '35b1748964af' }), 'api/cloudsearch/pc': json({ result: { songs: [{ id: 7, name: 'Judul', dt: 200400, ar: [{ name: 'A' }, { name: 'B' }] }] } }) });
  assert.deepEqual(await searchNetEase('x', http, 1000), [{ id: '7', title: 'Judul', artist: 'A, B', album: null, durationSec: 200 }]);
});

// ── Waterfall ────────────────────────────────────────────────────────────────────────────────────────

const netease = (songs, lyric) => ({ 'music.163.com/api/search/get': json({ result: { songs } }), 'music.163.com/api/song/lyric': json({ lrc: { lyric } }) });
const neteaseSong = (name, artist, seconds) => ({ id: 5, name, duration: seconds * 1000, artists: [{ name: artist }] });

test('lyrics 1: LRCLIB is chosen by length and timestamps, not by its order', async () => {
  const list = [
    record(1, { duration: 230 }), record(2, { syncedLyrics: null }), record(3, { duration: 202 }), record(4, { duration: 201 }),
    record(5, { trackName: 'Judul (Live)', duration: 200 }), record(6, { artistName: 'Orang Lain' }), record(7, { instrumental: true }),
  ];
  const http = fakeHttp({ 'lrclib.net/api/search': json(list) });
  const { best, others, degraded } = await resolveLyrics({ title: 'Judul', artist: 'Penyanyi', durationSec: 200 }, { http });
  assert.deepEqual([best.id, best.confidence, degraded], ['4', 'exact', false]);
  assert.deepEqual(others.map((h) => h.id), ['3', '2', '1']);
  assert.equal(others[2].confidence, 'plain', '30 s off: only the words are usable');
  assert.ok(http.calls.every((url) => url.includes('lrclib.net')), 'nobody else is asked');

  const result = toLyricsResult(best);
  assert.deepEqual([result.source, result.synced, result.durationSec, result.matchConfidence], ['lrclib', true, 201, 'exact']);
  assert.deepEqual(result.lines[1], { id: 1, startMs: 15000, text: 'delta echo foxtrot' });
  assert.equal(result.plainText, undefined);
});

test('lyrics 1: a record with the timing of another cut loses against the majority', async () => {
  const http = fakeHttp({ 'lrclib.net/api/search': json([record(1, { syncedLyrics: lrc(28) }), record(2, { duration: 201 }), record(3, { duration: 201 })]) });
  assert.equal((await resolveLyrics({ title: 'Judul', artist: 'Penyanyi', durationSec: 200, query: 'majority' }, { http })).best.id, '2');
});

test('lyrics 1: LRCLIB being busy for a moment does not cost the timestamps', async () => {
  let asked = 0;
  const http = fakeHttp({ 'lrclib.net/api/search': () => (++asked <= 2 ? { status: 503, body: '' } : json([record(1)])) });
  const { best } = await resolveLyrics({ title: 'Judul', artist: 'Penyanyi', durationSec: 200, query: 'sibuk' }, { http });
  assert.deepEqual([best.origin, best.confidence], ['lrclib', 'exact']);
});

test('lyrics 1: the original writing beats romanised lyrics; an English version only wins when it is sung', async () => {
  const romaji = lrc(10, ['yume naraba dore hodo', 'imada ni anata no koto', 'wasureta mono wo tori ni', 'furubita omoide no hokori']);
  const kana = lrc(10, ['ゆめならばどれほど', 'いまだにあなたのこと', 'わすれたものをとりに', 'ふるびたおもいでのほこり']);
  const english = lrc(10, ['you are the light of my life', 'and it is what you want', 'this is for you and for me', 'with the love that you give']);
  let n = 0;
  const ask = async (texts, over = {}, routes = {}) => {
    const http = fakeHttp({ 'lrclib.net/api/search': json(texts.map((syncedLyrics, i) => record(i + 1, { syncedLyrics }))), ...routes });
    return (await resolveLyrics({ title: 'Judul', artist: 'Penyanyi', durationSec: 200, query: `tulisan ${n++}`, ...over }, { http })).best.id;
  };
  const heard = (code) => ({ 'youtubei/v1/player': captionPlayer([track(code, 'asr')]), timedtext: json({ events: [] }) });
  assert.equal(await ask([romaji, romaji, kana]), '3');
  assert.equal(await ask([english, english, kana], { language: 'ja' }), '3', 'the card knows the language');
  assert.equal(await ask([english, english, kana], { videoId: 'didengarja0' }, heard('ja')), '3');
  assert.equal(await ask([kana, kana, english], { videoId: 'didengaren0' }, heard('en')), '3');
  assert.equal(await ask([english, kana]), '1', 'no evidence, no change');
  assert.equal(await ask([romaji, kana], { language: 'id' }), '1', 'a translation of an Indonesian song');
  assert.equal(await ask([kana, romaji, romaji, romaji, romaji]), '1', 'the order stays when one record stands alone');
  // LRCLIB only knows the romanised one: the next catalogue is asked.
  const other = netease([neteaseSong('Judul', 'Penyanyi', 200)], kana);
  assert.equal(await ask([romaji], { language: 'ja' }, other), '5');
  assert.equal(await ask([romaji], {}, other), '1');
});

test('lyrics 1: … and the video itself overrules a majority that is wrong', async () => {
  const http = fakeHttp({
    'lrclib.net/api/search': json([record(1), record(2), record(3, { duration: 201, syncedLyrics: lrc(28) })]),
    'youtubei/v1/player': captionPlayer([track('id', 'asr')]),
    timedtext: json3(28),
  });
  assert.equal((await resolveLyrics({ title: 'Judul', artist: 'Penyanyi', durationSec: 200, videoId: 'arbitrate00' }, { http })).best.id, '3');
});

test('lyrics 2: a new song gets the captions of its own video, in its own language', async () => {
  const http = fakeHttp({
    'youtubei/v1/player': captionPlayer([track('en'), track('ko'), track('en', 'asr')], { title: "가수 '새 노래' MV" }),
    'lang=ko': json3(3, ['시작은 항상', '엔딩은 마치', '겁내지 않고', '내 모양대로']),
    'lang=en': json3(3, ['The start', 'The end', 'Not afraid', 'My own way']),
  });
  const { best } = await resolveLyrics({ title: '새 노래', artist: '가수', durationSec: 200, videoId: 'captions000' }, { http });
  const result = toLyricsResult(best);
  assert.deepEqual([result.source, result.synced, result.matchConfidence], ['youtube_cc', true, 'exact']);
  assert.deepEqual(result.lines[0], { id: 0, startMs: 3000, text: '시작은 항상' });
});

test('lyrics 2: a Chinese translation is not taken for the lyrics of a Japanese artist', async () => {
  const http = fakeHttp({ 'youtubei/v1/player': captionPlayer([track('zh-Hans'), track('en'), track('ko')], { title: '米津玄師 - Lemon' }), timedtext: json3(5) });
  assert.equal((await resolveLyrics({ title: 'Lemon', artist: '米津玄師', durationSec: 200, videoId: 'terjemahan0' }, { http })).best, null);
});

test('lyrics 3: NetEase and Kugou fill in, Kugou alone when NetEase is down', async () => {
  const viaNetease = await resolveLyrics(
    { title: 'Rilis Baru', artist: 'Penyanyi', durationSec: 200 },
    { http: fakeHttp({ ...netease([neteaseSong('Rilis Baru', 'Penyanyi', 200)], lrc()) }) }
  );
  assert.deepEqual([viaNetease.best.origin, viaNetease.best.confidence, viaNetease.degraded], ['netease', 'exact', false]);

  const kugou = {
    'music.163.com': timeout,
    'lyrics.kugou.com/search': json({ candidates: [{ id: '1', accesskey: 'K', singer: 'Penyanyi', song: 'Rilis Kedua', duration: 200300 }] }),
    'lyrics.kugou.com/download': json({ content: Buffer.from(lrc()).toString('base64') }),
  };
  const viaKugou = await resolveLyrics({ title: 'Rilis Kedua', artist: 'Penyanyi', durationSec: 200 }, { http: fakeHttp(kugou) });
  assert.deepEqual([viaKugou.best.origin, toLyricsResult(viaKugou.best).source], ['kugou', 'kugou']);
  assert.equal(viaKugou.degraded, false, 'lyrics that fit are final, whoever else was down');
});

test('lyrics 3: lyrics of another song are never accepted, and not even downloaded', async () => {
  const wrong = [neteaseSong('Judul Langka', 'Orang Lain', 200), neteaseSong('Judul Lain', 'Penyanyi', 200), neteaseSong('Judul Langka (Live)', 'Penyanyi', 200)];
  const http = fakeHttp({ 'lrclib.net/api/search': json([record(1, { trackName: 'Rindu', artistName: 'Orang Lain' })]), ...netease(wrong, lrc()) });
  assert.equal((await resolveLyrics({ title: 'Judul Langka', artist: 'Penyanyi', durationSec: 200 }, { http })).best, null);
  assert.ok(!http.calls.some((url) => url.includes('song/lyric')));
  assert.equal((await resolveLyrics({ title: 'Rindu', artist: 'Kanal Lirik', durationSec: 200 }, { http })).best, null, 'a short title with another artist proves nothing');
});

test('lyrics 4: words without timestamps instead of an empty screen', async () => {
  const http = fakeHttp({ 'lyrics.ovh': json({ lyrics: `Paroles de la chanson X par Y\n${WORDS.join('\n\n')}` }) });
  const { best } = await resolveLyrics({ title: 'Hanya Teks', artist: 'Penyanyi', durationSec: 200 }, { http });
  const result = toLyricsResult(best);
  assert.deepEqual([result.source, result.synced, result.matchConfidence, result.lines.length], ['plain_fallback', false, 'plain', WORDS.length]);
  assert.ok(result.lines.every((line) => line.startMs === null));
  assert.match(result.plainText, /^alfa bravo/);
});

test('lyrics: auto captions only as the very last resort, and marked as such', async () => {
  const routes = { 'youtubei/v1/player': captionPlayer([track('id', 'asr')]), timedtext: json3(5) };
  const alone = await resolveLyrics({ title: 'Cuma ASR', artist: 'Penyanyi', durationSec: 200, videoId: 'asronly0000' }, { http: fakeHttp(routes) });
  assert.deepEqual([toLyricsResult(alone.best).autoGenerated, alone.best.confidence], [true, 'approximate']);
  const withText = await resolveLyrics(
    { title: 'Ada Teks', artist: 'Penyanyi', durationSec: 200, videoId: 'asrtext0000' },
    { http: fakeHttp({ ...routes, 'lyrics.ovh': json({ lyrics: WORDS.join('\n') }) }) }
  );
  assert.equal(withText.best.origin, 'lyrics-ovh');
});

test('lyrics: a music video with a long intro gets a measured offset', async () => {
  const http = fakeHttp({
    'lrclib.net/api/search': json([record(1)]),
    'youtubei/v1/player': captionPlayer([track('id', 'asr')], { lengthSeconds: '240' }),
    timedtext: json3(28),
  });
  const { best } = await resolveLyrics({ title: 'Judul', artist: 'Penyanyi', videoId: 'longintro00' }, { http });
  assert.deepEqual([best.confidence, best.offsetHintMs, best.synced !== null], ['approximate', -18000, true]);

  const lines = toLyricsResult(best).lines;
  assert.equal(measureOffsetMs(lines, [{ timeSec: 1, text: 'kata yang sama sekali lain' }]), null, 'no evidence, no hint');
});

test('lyrics: every provider down, slow or talking nonsense still ends in an answer', async () => {
  const logged = mock.method(console, 'error', () => {});
  const outages = [timeout, { status: 429, body: 'slow down' }, { status: 200, body: '<html>' }, { status: 200, body: 'null' }, json({ result: null, candidates: 3 })];
  for (const [i, outage] of outages.entries()) {
    const http = fakeHttp({ '://': outage });
    const outcome = await resolveLyrics({ title: `Semua Mati ${'abcde'[i]}`, artist: 'Penyanyi', durationSec: 200, videoId: 'outage00000' }, { http });
    assert.deepEqual([outcome.best, outcome.degraded], [null, true], `outage ${i}`);
  }
  assert.equal(logged.mock.callCount(), 0, 'handled where it happens, not by the safety net');
  logged.mock.restore();
  assert.equal((await resolveLyrics({}, { http: fakeHttp({}) })).best, null);
});

test('lyrics: a good answer is cached, a failed one is asked again, twins share one lookup', async () => {
  const good = fakeHttp({ 'lrclib.net/api/search': json([record(1, { trackName: 'Simpan Ini' })]) });
  const ask = (http, title) => resolveLyrics({ title, artist: 'Penyanyi', durationSec: 200 }, { http });
  await Promise.all([ask(good, 'Simpan Ini'), ask(good, 'Simpan Ini')]);
  const calls = good.calls.length;
  await ask(good, 'Simpan Ini');
  assert.equal(good.calls.length, calls);
  assert.equal(new Set(good.calls).size, calls, 'no URL was fetched twice');

  await ask(fakeHttp({ '://': timeout }), 'Coba Lagi');
  assert.equal((await ask(fakeHttp({ 'lrclib.net/api/search': json([record(1, { trackName: 'Coba Lagi' })]) }), 'Coba Lagi')).best.id, '1');
});

test('cache: entries expire and the least recently used one leaves first', () => {
  let now = 0;
  const cache = new TtlCache(2, () => now);
  cache.set('a', 1, 100);
  cache.set('b', 2, 100);
  cache.get('a');
  cache.set('c', 3, 100);
  assert.deepEqual([cache.get('a'), cache.get('b'), cache.get('c')], [1, undefined, 3]);
  now = 100;
  assert.deepEqual([cache.get('a'), cache.size], [undefined, 1]);
});

test('http: an upstream that drips bytes or stalls is cut off at the deadline', async () => {
  const fake = (onOpen) => mock.method(https, 'request', () => {
    const req = Object.assign(new EventEmitter(), { end() { onOpen(req); }, destroy() { req.destroyed = true; } });
    return req;
  });
  const respond = (req, statusCode, headers = {}) => {
    const res = Object.assign(new EventEmitter(), { statusCode, headers, resume() {} });
    req.emit('response', res);
    return res;
  };
  let drip;
  const slow = fake((req) => { const res = respond(req, 200); drip = setInterval(() => res.emit('data', Buffer.from('.')), 5); });
  await assert.rejects(getTextIpv4('https://slow.test/', { timeoutMs: 60 }), /ETIMEDOUT/);
  clearInterval(drip);
  slow.mock.restore();
  const loop = fake((req) => respond(req, 302, { location: '/again' }));
  await assert.rejects(getTextIpv4('https://loop.test/', { timeoutMs: 500 }), /ELOOP/);
  loop.mock.restore();
});

// ── YouTube Music, QQ Music, Genius, descriptions ────────────────────────────────────────────────────

const LYRICS_PAGE = { browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_TRACK_LYRICS' } } };
const musicNext = (videoId, title, byline, length, { lyrics = true, type = 'MUSIC_VIDEO_TYPE_ATV' } = {}) => ({
  tabs: [
    { tabRenderer: { title: 'Up next', content: { playlistPanelVideoRenderer: {
      videoId, title: { runs: [{ text: title }] }, longBylineText: { runs: byline.map((text) => ({ text })) }, lengthText: { runs: [{ text: length }] },
      navigationEndpoint: { watchEndpointMusicSupportedConfigs: { watchEndpointMusicConfig: { musicVideoType: type } } },
    } } } },
    { tabRenderer: { title: 'Lyrics', ...(lyrics ? {} : { unselectable: true }), endpoint: { browseEndpoint: { browseId: `MPLYt_${videoId}`, ...LYRICS_PAGE } } } },
  ],
});
const musicBrowse = (rows) => ({ model: { timedLyricsModel: { lyricsData: {
  timedLyricsData: rows.map(([lyricLine, ms]) => ({ lyricLine, ...(ms === undefined ? {} : { cueRange: { startTimeMilliseconds: String(ms), endTimeMilliseconds: String(ms + 900) } }) })),
  sourceMessage: 'Source: LyricFind',
} } } });
const musicRoutes = (videoId, title, artist, length, rows, over = {}) => ({
  'music.youtube.com/youtubei/v1/next': json(musicNext(videoId, title, [artist, ' • ', 'Album', ' • ', '2026'], length, over)),
  'music.youtube.com/youtubei/v1/browse': json(musicBrowse(rows)),
});
const timedRows = (firstSec = 10, stepSec = 5) => WORDS.map((text, i) => [text, (firstSec + i * stepSec) * 1000]);

test('YouTube Music: song, artist, length and the page with the lyrics are read', () => {
  const track = parseMusicTrack(musicNext('aaaaaaaaaaa', 'OK OK OK (feat. ZICO)', ['Sik-K', ' & ', 'Lil Moshpit', ' • ', 'ANTIHERO', ' • ', '2026'], '2:58'), 'aaaaaaaaaaa');
  assert.deepEqual(track, { videoId: 'aaaaaaaaaaa', title: 'OK OK OK (feat. ZICO)', artist: 'Sik-K & Lil Moshpit', durationSec: 178, isStudioAudio: true, lyricsId: 'MPLYt_aaaaaaaaaaa' });
  const without = parseMusicTrack(musicNext('b', 'x', ['y'], '1:00', { lyrics: false, type: 'MUSIC_VIDEO_TYPE_UGC' }), 'b');
  assert.deepEqual([without.lyricsId, without.isStudioAudio], [null, false], 'a tab that cannot be opened has no lyrics');
  assert.equal(parseMusicTrack(musicNext('b', 'x', ['y'], '1:00'), 'another'), null);
  assert.equal(parseMusicTrack(null, 'b'), null);
});

test('YouTube Music: timed rows become LRC, rows without times stay words, notes and headings go', () => {
  const timed = parseMusicLyrics(musicBrowse([['♪', 0], ['[Chorus]', 500], ...timedRows()]));
  assert.equal(timed.synced.split('\n')[0], '[00:10.00] alfa bravo charlie');
  assert.equal(timed.synced.split('\n').length, WORDS.length);
  const words = parseMusicLyrics(musicBrowse(WORDS.map((text) => [text])));
  assert.deepEqual([words.synced, words.plain], [null, WORDS.join('\n')]);
  const website = { musicDescriptionShelfRenderer: { description: { runs: [{ text: WORDS.join('\r\n') }] } } };
  assert.equal(parseMusicLyrics(website).plain, WORDS.join('\n'));
  assert.deepEqual([parseMusicLyrics(null), parseMusicLyrics({}), parseMusicLyrics(musicBrowse([]))], [null, null, null]);
});

test('lyrics 2: a song of today gets the timed lyrics of the very video that plays', async () => {
  const http = fakeHttp(musicRoutes('harirelease', 'Baru Rilis', 'Penyanyi', '3:20', timedRows()));
  const { best, degraded } = await resolveLyrics({ title: 'Baru Rilis', artist: 'Penyanyi', durationSec: 200, videoId: 'harirelease' }, { http });
  const result = toLyricsResult(best);
  assert.deepEqual([result.source, result.synced, result.matchConfidence, result.lines[0].startMs, degraded], ['youtube_music', true, 'exact', 10_000, false]);
  assert.ok(!http.calls.some((url) => /163\.com|qq\.com|kugou|genius/.test(url)), 'nobody else is bothered');
  // The artist is written in another script, but the title and the video are the same.
  const hangul = await resolveLyrics({ title: 'Baru Rilis', artist: '식케이', durationSec: 200, videoId: 'harirelease' }, { http: fakeHttp(musicRoutes('harirelease', 'Baru Rilis', 'Sik-K', '3:20', timedRows())) });
  assert.equal(hangul.best.origin, 'youtube-music');
});

test('lyrics 2: lyrics of a video that plays quite another song are not used', async () => {
  const http = fakeHttp(musicRoutes('lagulain000', 'Lagu Lain', 'Orang Lain', '3:20', timedRows()));
  assert.equal((await resolveLyrics({ title: 'Yang Diminta', artist: 'Penyanyi', durationSec: 200, videoId: 'lagulain000' }, { http })).best, null);
});

test('lyrics 2: a music video only has the words, so the studio audio of the label is asked for the times', async () => {
  const upload = (length) => musicSearch(['studioaudio', 'Video Klip', `Penyanyi • Album • ${length}`]);
  const ask = (studio, played, id) => resolveLyrics({ title: 'Video Klip', artist: 'Penyanyi', durationSec: played, videoId: id }, { http: fakeHttp({
    'youtubei/v1/search': json(upload(studio)),
    'youtubei/v1/next': (_, { videoId }) => json(musicNext(videoId, 'Video Klip', ['Penyanyi'], videoId === id ? '3:21' : studio)),
    'youtubei/v1/browse': (_, { browseId }) => json(musicBrowse(browseId.endsWith(id) ? WORDS.map((text) => [text]) : timedRows())),
  }) });
  const same = (await ask('3:20', 201, 'klipsama000')).best;
  assert.deepEqual([same.origin, same.confidence, same.id], ['youtube-music', 'exact', 'studioaudio']);
  const longer = (await ask('3:20', 216, 'klippanjang')).best;
  assert.deepEqual([longer.confidence, longer.synced], ['plain', null], 'times of the studio cut are not passed off as those of the video');
  assert.equal(toLyricsResult(longer).lines[0].startMs, 10_000, 'but they come along as a first guess');

  // The same for an artist who is written in another script there, but then only with the right length.
  const alias = async (played, artist, id) => (await resolveLyrics({ title: 'Kaylee', artist, durationSec: played, videoId: id }, { http: fakeHttp({
    'youtubei/v1/search': json(musicSearch(['aliasstudio', 'Kaylee', 'CODE KUNST • Album • 2:48'])),
    'youtubei/v1/next': (_, { videoId }) => json(musicNext(videoId, 'Kaylee', ['CODE KUNST'], '2:48', { lyrics: videoId === 'aliasstudio' })),
    'youtubei/v1/browse': json(musicBrowse(timedRows())),
  }) })).best;
  assert.equal((await alias(169, '코드 쿤스트', 'unggahan000')).confidence, 'exact');
  assert.equal(await alias(190, '코드 쿤스트', 'unggahan001'), null);
  assert.equal(await alias(169, 'Orang Lain', 'unggahan002'), null);
});

const qqSong = (songmid, songname, singer, interval) => ({ songmid, songname, singer: [{ name: singer }], interval, albumname: '' });
const qq = (list, lyric) => ({ client_search_cp: json({ code: 0, data: { song: { list } } }), fcg_query_lyric_new: json({ retcode: 0, lyric }) });

test('QQ Music: search and lyrics are read, title row and credits go', async () => {
  const raw = `[ti:アイドル]\n[offset:0]\n[00:00.00]アイドル (偶像) - YOASOBI (ヨアソビ)\n[00:00.42]词：Ayase\n[00:00.74]Don&apos;t stop\n[00:03.61]知りたい\n[00:06.18]抜けてる`;
  const http = fakeHttp(qq([qqSong('mid1', 'アイドル (偶像)', 'YOASOBI (ヨアソビ)', 213), { songname: 'tanpa id' }], raw));
  const songs = await searchQQ('YOASOBI アイドル', http, 1000);
  assert.deepEqual(songs, [{ id: 'mid1', title: 'アイドル (偶像)', artist: 'YOASOBI (ヨアソビ)', album: null, durationSec: 213 }]);
  assert.equal(await fetchQQLrc(songs[0], http, 1000), "[ti:アイドル]\n[offset:0]\n[00:00.74]Don't stop\n[00:03.61]知りたい\n[00:06.18]抜けてる");
  assert.equal(await fetchQQLrc(songs[0], fakeHttp({ lyric_new: json({ lyric: '[00:00.00]此歌曲为没有填词的纯音乐，请您欣赏' }) }), 1000), null);
  await assert.rejects(searchQQ('x', fakeHttp({ client_search_cp: json({ code: 500 }) }), 1000), /unreadable/);
});

test('lyrics 4: QQ Music fills in when NetEase and Kugou are down, and only for the right song', async () => {
  const down = { 'music.163.com': timeout, 'kugou.com': timeout };
  const right = await resolveLyrics({ title: 'Hanya di QQ', artist: 'Penyanyi', durationSec: 200 }, { http: fakeHttp({ ...down, ...qq([qqSong('m', 'Hanya di QQ', 'Penyanyi', 200)], lrc()) }) });
  assert.deepEqual([right.best.origin, toLyricsResult(right.best).source, right.best.confidence], ['qq', 'qq', 'exact']);
  const wrong = [qqSong('a', 'Hanya di QQ', 'Orang Lain', 200), qqSong('b', 'Judul Lain', 'Penyanyi', 200), qqSong('c', 'Hanya di QQ (Live)', 'Penyanyi', 200)];
  const http = fakeHttp({ ...down, ...qq(wrong, lrc()) });
  assert.equal((await resolveLyrics({ title: 'Hanya di QQ', artist: 'Penyanyi', durationSec: 201 }, { http })).best, null);
  assert.ok(!http.calls.some((url) => url.includes('lyric_new')), 'the lyrics of another song are not even downloaded');
});

test('NetEase: when the public address is closed the one of the app is used', async () => {
  const forms = [];
  const http = fakeHttp({
    'music.163.com/api/': { status: 200, body: '{"result":"35b1748964af8a7c"}' },
    'interface3.music.163.com/eapi/cloudsearch/pc': (url, form) => { forms.push(form); return json({ result: { songs: [{ id: 7, name: 'Judul', dt: 200_400, ar: [{ name: 'Penyanyi' }], al: { name: 'Album' } }] } }); },
    'interface3.music.163.com/eapi/song/lyric/v1': json({ lrc: { lyric: `{"t":0,"c":[{"tx":"作词: "}]}\n${lrc()}` } }),
  });
  assert.deepEqual(await searchNetEase('x', http, 1000), [{ id: '7', title: 'Judul', artist: 'Penyanyi', album: 'Album', durationSec: 200 }]);
  assert.match(forms[0].params, /^[0-9A-F]+$/);
  assert.equal(await fetchNetEaseLrc('7', http, 1000), lrc());
  const opener = createDecipheriv('aes-128-ecb', 'e82ckenh8dichen8', null);
  const opened = opener.update(eapiParams('/api/a', { b: 1 }), 'hex', 'utf8') + opener.final('utf8');
  const digest = createHash('md5').update('nobody/api/ause{"b":1}md5forencrypt').digest('hex');
  assert.equal(opened, `/api/a-36cd479b6b5-{"b":1}-36cd479b6b5-${digest}`);
  await assert.rejects(searchNetEase('x', fakeHttp({ '163.com': timeout }), 1000), /ETIMEDOUT/);
  assert.equal(await fetchNetEaseLrc('7', fakeHttp({ '163.com': json({ nolyric: true }) }), 1000), null);
});

test('providers: one that hangs costs its own time only, and is left alone after three failures', async () => {
  const hangs = (_, __) => new Promise((_, reject) => setTimeout(() => reject(new Error('ETIMEDOUT: test')), 40));
  const http = fakeHttp({ 'music.163.com': hangs, 'interface3': hangs, 'kugou.com': json({ candidates: [] }), ...qq([], '') });
  const asked = () => http.calls.filter((url) => url.includes('163.com')).length;
  for (const title of ['Macet Satu', 'Macet Dua', 'Macet Tiga']) await resolveLyrics({ title, artist: 'Penyanyi', durationSec: 200 }, { http });
  const before = asked();
  assert.ok(before >= 3);
  const { degraded } = await resolveLyrics({ title: 'Macet Empat', artist: 'Penyanyi', durationSec: 200 }, { http });
  assert.equal(asked(), before, 'the circuit is open');
  assert.equal(degraded, false, 'asking again in a minute would not change anything');
});

test('circuit breaker: opens after three failures in a row or one refusal, and gives another chance later', () => {
  let now = 0;
  const breaker = new CircuitBreaker(() => now);
  breaker.failed('a');
  breaker.failed('a');
  breaker.succeeded('a');
  breaker.failed('a');
  breaker.failed('a');
  assert.equal(breaker.isOpen('a'), false, 'a success in between starts the count again');
  breaker.failed('a', 500);
  assert.deepEqual([breaker.isOpen('a'), breaker.isOpen('b')], [true, false]);
  now = 61_000;
  assert.equal(breaker.isOpen('a'), false);
  breaker.failed('b', 403);
  now += 10 * 60_000;
  assert.equal(breaker.isOpen('b'), true, 'a refusal is respected for longer');
});

const geniusPage = (html) => `<html><body><div class="x"><div data-lyrics-container="true" class="Lyrics__Container">${html}</div></div><div>Embed</div></body></html>`;
const geniusHit = (title, artist, url = 'https://genius.com/x-lyrics') => ({ result: { title, primary_artist: { name: artist }, artist_names: artist, url, instrumental: false } });
const geniusSearch = (...hits) => json({ response: { sections: [{ type: 'song', hits }] } });

test('Genius: the words of a page without contributors, headings and markup', async () => {
  const page = geniusPage(
    '<div data-exclude-from-selection="true"><div>42 Contributors</div><h2>Judul Lyrics</h2></div>[Verse 1: Penyanyi]<br/><a href="/1"><span>alfa <i>bravo</i></span></a><br/>delta &amp; echo<br/><br/>[식케이 "OK" 가사]<br/>golf it&#x27;s'
  );
  assert.equal(parseGeniusPage(page), "alfa bravo\ndelta & echo\ngolf it's");
  assert.equal(parseGeniusPage('<html>Just a moment...</html>'), null);
  const http = fakeHttp({ 'api/search/song': geniusSearch(geniusHit('Judul', 'Penyanyi'), geniusHit('Judul', 'Penyanyi', 'https://jahat.example/x')) });
  assert.deepEqual((await searchGenius('x', http, 1000)).map((s) => s.id), ['https://genius.com/x-lyrics']);
});

test('lyrics 5: Genius has the words of an indie song on its first day, and never those of another one', async () => {
  const routes = (title, ...hits) => ({ 'genius.com/api/search/song': geniusSearch(...hits), 'genius.com/': { status: 200, body: geniusPage(WORDS.join('<br/>')) } });
  const { best } = await resolveLyrics({ title: 'Indie Hari Ini', artist: 'Band Lokal', durationSec: 200 }, { http: fakeHttp(routes('', geniusHit('Indie Hari Ini', 'Genius Romanizations'), geniusHit('Indie Hari Ini', 'Band Lokal'))) });
  const result = toLyricsResult(best);
  assert.deepEqual([result.source, result.synced, result.lines.length, result.lines.every((l) => l.startMs === null)], ['genius', false, WORDS.length, true]);
  const wrong = fakeHttp(routes('', geniusHit('Indie Hari Ini', 'Genius English Translations'), geniusHit('Judul Lain', 'Band Lokal')));
  assert.equal((await resolveLyrics({ title: 'Indie Hari Ini', artist: 'Band Lokal', durationSec: 201 }, { http: wrong })).best, null);
  // "Are you human?" is respected: nobody asks again, and the next source answers.
  const closed = fakeHttp({ 'genius.com': { status: 403, body: '<html>Just a moment...</html>' }, 'lyrics.ovh': json({ lyrics: WORDS.join('\n') }) });
  for (const title of ['Tertutup Satu', 'Tertutup Dua']) assert.equal((await resolveLyrics({ title, artist: 'Band Lokal', durationSec: 200 }, { http: closed })).best.origin, 'lyrics-ovh');
  assert.equal(closed.calls.filter((url) => url.includes('genius')).length, 1);
});

test('description: lyrics under the video are found, credits and search words are not lyrics', async () => {
  const { extractLyricsFromDescription: extract } = captions;
  const words = WORDS.concat(WORDS.map((w) => `${w} lagi`));
  assert.equal(extract(`Dengarkan di sini: https://x.co/a\n\nLirik:\n[Verse 1]\n${words.join('\n')}\n\nFollow us\nhttps://x.co/b`), words.join('\n'));
  assert.equal(extract(`Official video.\n\n${words.join('\n')}\n\n#lagu #baru`), words.join('\n'));
  const notLyrics = [
    '코드 쿤스트 (CODE KUNST) & 정국 - Love is Blind (Feat. Jung Kook of BTS)\n\n앨범: Prankstar\n발매일: 2026.12.03\n작사: Tone Stith\n작곡: 코드 쿤스트, Pick!\n편곡: 코드 쿤스트\n기획: 두오버엔터테인먼트\n\n이 영상으로 발생하는 모든 수익은 원저작자에게 돌아갑니다.',
    ['code kunst', 'dpr ian', 'jungkook', 'dimo rex', 'bryan chase', 'cero ismael', 'mack keane', 'joyce wrice', 'minha kim', 'kaylee lyric', 'kaylee lyrics', 'kaylee audio', 'kaylee romanized', 'code kunst kaylee lyrics'].join('\n'),
    'Provided to YouTube by Label\n\nJudul · Penyanyi\n\nLyricist: Satu\nComposer: Dua\nArranger: Tiga\nProducer: Empat\nMixer: Lima\nVocalist: Enam\nBassist: Tujuh\nDrummer: Delapan\nGuitarist: Sembilan',
    `Provided to YouTube by Label\n\n${words.join('\n')}`,
    'Penyanyi: Budi\nJudul: Rindu\nCipt. Budi\nLabel Musik: ABC Records\nArranger Musik: Doni\nSutradara: Rani\nPenata Kamera: Eko\nPenyunting Gambar: Fani\nPenata Rias: Gita',
  ];
  for (const text of notLyrics) assert.equal(extract(text), null, text.slice(0, 40));

  const routes = (title) => ({ 'youtubei/v1/player': captionPlayer([], { title, shortDescription: `Lirik:\n${words.join('\n')}` }) });
  const ask = (videoTitle, id) => resolveLyrics({ title: 'Dari Deskripsi', artist: 'Band Lokal', durationSec: 200, videoId: id }, { http: fakeHttp(routes(videoTitle)) });
  const { best } = await ask('Band Lokal - Dari Deskripsi (Official Lyric Video)', 'deskripsi00');
  assert.deepEqual([best.origin, best.synced], ['youtube-description', null]);
  assert.equal((await ask('Band Lokal - Lagu Yang Lain', 'deskripsi01')).best, null, 'the description of another song');
});

// ── Tempo: linear drift check ────────────────────────────────────────────────────────────────────────

/** Sixteen different lines, one every 10 s: long enough to read a speed from. */
const LONG = Array.from({ length: 16 }, (_, i) => `${WORDS[i % 6].split(' ')[0]}${'abcdefghijklmnop'[i]} ${WORDS[(i + 1) % 6].split(' ')[1]} nomor${'abcdefghijklmnop'[i]}`);
const longLines = LONG.map((text, id) => ({ id, startMs: 10_000 + id * 10_000, text }));
const longLrc = longLines.map((l) => `${stamp(l.startMs / 1000)} ${l.text}`).join('\n');
const heardAt = (ratio, shiftSec = 0, texts = LONG) => texts.flatMap((text, i) =>
  text.split(' ').map((word, k) => ({ timeSec: (10 + i * 10) * ratio + shiftSec + k * 0.3 + ((i * 7) % 5) * 0.04, text: word })));

test('tempo: the span of the sentences tells a video that runs 1:1 from one that does not', () => {
  for (const ratio of [0.92, 0.97, 1, 1.05, 1.12]) {
    const fit = fitTiming(longLines, heardAt(ratio, 6));
    near(fit.tempoRatio, ratio, 0.004);
    near(fit.offsetMs, -6100, 250);
    assert.equal(isSameTempo(fit.tempoRatio), ratio === 1, `${ratio}`);
  }
  assert.deepEqual([0.979, 0.98, 1, 1.02, 1.021].map(isSameTempo), [false, true, true, true, false]);
  assert.equal(fitTiming(longLines, heardAt(1.001)).tempoRatio, 1, 'a tenth of a percent is noise');
  assert.equal(fitTiming(longLines, [{ timeSec: 3, text: 'kata yang sama sekali lain' }]), null);
  assert.equal(fitTiming(longLines.slice(0, 4), heardAt(1.1, 0, LONG.slice(0, 4)))?.tempoRatio ?? 1, 1, 'four sentences prove no speed');
  // Japanese has no spaces, and the captions cut the sentence wherever they like.
  const kana = ['無敵の笑顔で荒らすメディア', '知りたいその秘密ミステリアス', '抜けてるとこさえ彼女のエリア', '完璧で嘘つきな君は', '天才的なアイドル様', '今日何食べた好きな本は'];
  const cues = kana.flatMap((text, i) => [text.slice(0, 4), text.slice(4)].map((part, k) => ({ timeSec: (5 + i * 12) * 1.06 + k, text: part })));
  near(fitTiming(kana.map((text, id) => ({ id, startMs: (5 + id * 12) * 1000, text })), cues).tempoRatio, 1.06, 0.004);
});

test('tempo: lyrics are stretched to a video that runs at another speed', async () => {
  assert.equal(stretchLrc('[offset:1000]\n[00:10.00] <00:10.00>a <01:00.50>b', 1.1), '[offset:1100]\n[00:11.00] <00:11.00>a <01:06.55>b');
  const http = fakeHttp({
    'lrclib.net/api/search': json([record(1, { trackName: 'Diperlambat', duration: 180, syncedLyrics: longLrc })]),
    'youtubei/v1/player': captionPlayer([track('id', 'asr')], { title: 'Diperlambat', lengthSeconds: '191' }),
    timedtext: json({ events: heardAt(1.06).map(({ timeSec, text }) => ({ tStartMs: Math.round(timeSec * 1000), segs: [{ utf8: text }] })) }),
  });
  const { best } = await resolveLyrics({ title: 'Diperlambat', artist: 'Penyanyi', durationSec: 191, videoId: 'diperlambat' }, { http });
  near(best.tempoRatio, 1.06, 0.004);
  const { lines, tempoRatio, synced } = toLyricsResult(best);
  assert.equal(synced, true);
  near(lines[15].startMs - lines[0].startMs, 150_000 * 1.06, 700);
  assert.equal(tempoRatio, best.tempoRatio);
});

test('tempo: a video at another speed drops behind one that runs 1:1', async () => {
  const scored = scoreVideo(video('a', 'Biduan - Lagu (Official Lyric Video)', 'Biduan', 200), target('Lagu', 'Biduan', 200));
  assert.equal(withTempo(scored, 1.015), scored);
  assert.ok(withTempo(scored, 0.96).score < scored.score - 800);
  assert.match(withTempo(scored, 0.96).reason, /4% lebih cepat/);

  const events = (ratio) => json({ events: heardAt(ratio).map(({ timeSec, text }) => ({ tStartMs: Math.round(timeSec * 1000), segs: [{ utf8: text }] })) });
  const http = fakeHttp({
    'lrclib.net/api/search': json([record(1, { trackName: 'Lagu Tempo', artistName: 'Biduan', duration: 180, syncedLyrics: longLrc })]),
    'music.youtube.com': json(musicSearch()),
    'youtubei/v1/search': json(webSearch(
      webVideo('cepat000000', 'Biduan - Lagu Tempo (Official Lyric Video)', 'Biduan', '3:00'), webVideo('normal00000', 'Biduan - Lagu Tempo lirik', 'Kanal Lain', '3:01'),
    )),
    'youtubei/v1/player': (_, { videoId }) => captionPlayer([{ ...track('id', 'asr'), baseUrl: `https://www.youtube.com/api/timedtext?v=${videoId}` }]),
    'v=cepat000000&': events(0.95),
    'v=normal00000&': events(1),
    oembed: json({}),
  });
  const { candidates } = await resolveYoutubeCandidates({ title: 'Lagu Tempo', artist: 'Biduan', durationSec: 180 }, { http });
  assert.deepEqual(candidates.map((c) => c.videoId), ['normal00000', 'cepat000000']);
  assert.match(candidates[1].reason, /5% lebih cepat/);
});

test('tempo: nothing is measured when the studio audio is already in front', async () => {
  const http = fakeHttp({ 'music.youtube.com': json(musicSearch(['studio11111', 'Lagu Studio', 'Biduan • Album • 3:20'])), 'youtubei/v1/search': json(webSearch()), oembed: json({}) });
  await resolveYoutubeCandidates({ title: 'Lagu Studio', artist: 'Biduan', durationSec: 200 }, { http });
  assert.ok(!http.calls.some((url) => url.includes('/player') || url.includes('lrclib')));
});

test('lyrics: times of a cut with another length are a first guess and marked as one', async () => {
  const ask = async (duration, query) => (await resolveLyrics({ title: 'Judul', artist: 'Penyanyi', durationSec: 200, query }, { http: fakeHttp({ 'lrclib.net/api/search': json([record(1, { duration })]) }) })).best;
  assert.equal((await ask(203, 'pas')).confidence, 'exact');
  const rough = await ask(206, 'selisih enam');
  assert.deepEqual([rough.confidence, rough.synced], ['plain', null]);
  const result = toLyricsResult(rough);
  assert.deepEqual([result.synced, result.lines[1].startMs, result.plainText], [false, 15_000, WORDS.join('\n')]);
  assert.equal(toLyricsResult(await ask(240, 'jauh sekali')).lines[0].startMs, null, '40 s apart the times help nobody');

  const parsed = parseLrcLyrics(`${ROUGH_TIMING_TAG}\n${lrc()}`);
  assert.deepEqual([parsed.isSynced, parsed.isRough, parsed.lines[0].timeSec, parsed.lines.length], [false, true, 10, WORDS.length]);
  assert.deepEqual([parseLrcLyrics(lrc()).isSynced, parseLrcLyrics(WORDS.join('\n')).isRough], [true, false]);
});

// ── Clock ────────────────────────────────────────────────────────────────────────────────────────────

function clockAt() {
  const time = { now: 1000 };
  return { time, clock: new sync.KaraokeClock(() => time.now) };
}
const near = (actual, expected, within = 1) => assert.ok(Math.abs(actual - expected) <= within, `${actual} is not about ${expected}`);

test('clock: runs between two reports at 60 fps, at every speed', () => {
  for (const rate of [0.75, 1, 1.25]) {
    const { time, clock } = clockAt();
    clock.report({ positionMs: 5000, playing: true, playbackRate: rate });
    for (let frame = 1; frame <= 30; frame++) {
      time.now += 1000 / 60;
      near(clock.position(), 5000 + (frame * 1000 * rate) / 60);
    }
  }
});

test('clock: pause holds, resume continues, a speed change does not jump', () => {
  const { time, clock } = clockAt();
  clock.play();
  time.now += 2000;
  clock.pause();
  time.now += 9000;
  near(clock.position(), 2000);
  clock.play();
  time.now += 1000;
  clock.setPlaybackRate(1.25);
  near(clock.position(), 3000);
  time.now += 1000;
  near(clock.position(), 4250);
});

test('clock: seek counts at once and late reports of the old position are ignored', () => {
  const { time, clock } = clockAt();
  clock.report({ positionMs: 100_000, playing: true });
  time.now += 500;
  clock.seek(20_000);
  near(clock.position(), 20_000);
  time.now += 100;
  clock.report({ positionMs: 100_600, playing: true });
  near(clock.position(), 20_100);
  time.now += 200;
  clock.report({ positionMs: 20_250, playing: true });
  near(clock.position(), 20_300, 60);
  // Seeking inside the iframe comes without any warning.
  time.now += 100;
  clock.report({ positionMs: 60_000, playing: true });
  near(clock.position(), 60_000);
});

test('clock: buffering stops it, whether the player says so or just stands still', () => {
  const { time, clock } = clockAt();
  clock.report({ positionMs: 1000, playing: true });
  time.now += 100;
  clock.report({ positionMs: 1100, playing: true, buffering: true });
  time.now += 3000;
  near(clock.position(), 1100);
  clock.report({ positionMs: 1200, playing: true });
  assert.equal(clock.buffering, false);
  for (let i = 0; i < 20; i++) {
    time.now += 100;
    clock.report({ positionMs: 1200, playing: true });
  }
  assert.equal(clock.buffering, true);
  near(clock.position(), 1200);
});

test('clock: coarse, jittery reports over three minutes: no drift, never backwards', () => {
  const { time, clock } = clockAt();
  const start = time.now;
  let last = 0;
  let worst = 0;
  for (let frame = 0; frame < 180 * 60; frame++) {
    time.now = start + (frame * 1000) / 60;
    const truth = time.now - start;
    // Polled every 100 ms, but YouTube refreshes its number only every 250 ms, up to 60 ms late.
    if (frame % 6 === 0) clock.report({ positionMs: Math.max(0, Math.floor(truth / 250) * 250 - ((frame * 7) % 60)), playing: true });
    const shown = clock.position();
    assert.ok(shown >= last, `went back at frame ${frame}`);
    last = shown;
    if (frame > 120) worst = Math.max(worst, Math.abs(shown - truth));
  }
  assert.ok(worst < 200, `off by ${worst} ms`);
});

test('clock: a stop the player never mentions is worked off without a jump', () => {
  for (const lostMs of [150, 300]) {
    const { time, clock } = clockAt();
    const start = time.now;
    let last = 0;
    let truth = 0;
    let steepest = 0;
    for (let frame = 1; frame <= 60 * 12; frame++) {
      time.now = start + (frame * 1000) / 60;
      // Micro-buffering after four seconds: the music stands still, the state stays "playing".
      truth = time.now - start - Math.max(0, Math.min(lostMs, time.now - start - 4000));
      if (frame % 6 === 0) clock.report({ positionMs: truth, playing: true });
      const shown = clock.position();
      if (frame > 6) steepest = Math.max(steepest, shown - last);
      assert.ok(shown >= last, `went back at frame ${frame}`);
      last = shown;
    }
    near(last, truth, sync.DRIFT_LIMIT_MS);
    assert.ok(steepest < 30, `one frame moved ${steepest} ms`);
  }
});

test('clock: small jitter is left alone, a drift is noticed within two checks', () => {
  const { time, clock } = clockAt();
  clock.report({ positionMs: 0, playing: true });
  const run = (ms, offset) => { for (let t = 0; t < ms; t += 100) { time.now += 100; clock.report({ positionMs: time.now - 1000 + offset(t), playing: true }); } };
  run(5000, (t) => (t % 200 ? 60 : -60));
  near(clock.position(), time.now - 1000, 1);
  run(2 * sync.DRIFT_CHECK_MS + 1000, () => -200);
  near(clock.position(), time.now - 1200, sync.DRIFT_LIMIT_MS);
});

test('speed: every new song starts at 1.0, a new offset or new lyrics leave it alone', () => {
  const { engine } = engineAt();
  engine.load('yt:a', 60_000);
  engine.clock.setPlaybackRate(1.25);
  engine.setLyrics(syncedLyrics());
  engine.setOffset(300);
  assert.equal(engine.state().playbackRate, 1.25);
  engine.load('yt:b', 60_000);
  assert.deepEqual([engine.state().playbackRate, engine.state().tempoScale], [1, 1]);
});

// ── Lines, taps, offsets ─────────────────────────────────────────────────────────────────────────────

test('active line: binary search, also for equal times and an empty song', () => {
  const starts = [1000, 2000, 2000, 5000];
  assert.deepEqual([0, 999, 1000, 1999, 2000, 4999, 5000, 1e9].map((t) => sync.findLineIndex(starts, t)), [-1, -1, 0, 0, 2, 2, 3, 3]);
  assert.equal(sync.findLineIndex([], 5), -1);
  let reads = 0;
  const huge = new Proxy({ length: 1_000_000 }, { get: (t, key) => (key === 'length' ? t.length : (reads++, Number(key) * 10)) });
  assert.equal(sync.findLineIndex(huge, 1_234_567), 123_456);
  assert.ok(reads <= 20, `${reads} reads`);
});

test('active line: no flicker when the clock wobbles around the start of a line', () => {
  const starts = [0, 5000, 10_000];
  const seen = [];
  let index = -1;
  for (const t of [4900, 5010, 4960, 5020, 4930, 5100]) seen.push((index = sync.findStableLineIndex(starts, t, index)));
  assert.deepEqual(seen, [0, 1, 1, 1, 1, 1]);
  assert.equal(sync.findStableLineIndex(starts, 4000, 1), 0, 'a real step back does count');
  assert.equal(sync.findStableLineIndex(starts, 100, 2), 0);
});

test('plain lyrics: spread over the song, always in order, also without a known length', () => {
  const texts = ['pendek', 'baris yang jauh lebih panjang dari yang lain', 'pendek', 'pendek'];
  const starts = sync.spreadLines(texts, 200_000);
  assert.ok(starts[0] > 0 && starts.at(-1) < 200_000);
  assert.ok(starts[2] - starts[1] > 3 * (starts[1] - starts[0]), 'long lines last longer');
  const unknown = sync.spreadLines(texts, 0);
  assert.equal(new Set(unknown).size, texts.length);
  assert.deepEqual(sync.spreadLines([], 1000), []);
});

test('tap-to-sync: the tapped line starts now and the rest of the song shifts along', () => {
  const texts = Array.from({ length: 10 }, () => 'satu baris lirik');
  const before = sync.spreadLines(texts, 200_000);
  const tapped = sync.spreadLines(texts, 200_000, [{ lineIndex: 3, atMs: 90_000 }]);
  assert.equal(tapped[3], 90_000);
  assert.deepEqual(tapped, [...tapped].sort((a, b) => a - b));
  assert.ok(tapped[6] > before[6] && tapped[9] < 200_000);
  near(tapped[5] - tapped[4], tapped[9] - tapped[8], 2);

  const taps = sync.addTap([{ lineIndex: 2, atMs: 50_000 }, { lineIndex: 6, atMs: 120_000 }], { lineIndex: 4, atMs: 45_000 });
  assert.deepEqual(taps, [{ lineIndex: 4, atMs: 45_000 }, { lineIndex: 6, atMs: 120_000 }], 'a contradicting tap is forgotten');
  const late = sync.spreadLines(texts, 200_000, [{ lineIndex: 1, atMs: 199_000 }]);
  assert.equal(sync.findLineIndex(late, 199_000), 1, 'a tap near the end does not skip to the last line');
});

const memory = (start = {}) => ({ data: { ...start }, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } });

test('offsets: 0.1 s steps, at most as long as the intro of a music video', () => {
  assert.deepEqual([149, 151, -14_990, 999_999, -999_999, Number.NaN].map(sync.clampOffsetMs), [100, 200, -15_000, 120_000, -120_000, 0]);
  assert.deepEqual([sync.songOffsetKey('abc', 'sp:x'), sync.songOffsetKey('', 'sp:x')], ['yt:abc', 'sp:x']);
});

test('offsets: saved per song, the 200 most recently used survive, broken storage is harmless', () => {
  let now = 0;
  const storage = memory();
  const store = new sync.SongOffsetStore(storage, () => ++now);
  store.set('first', { offsetMs: 1500, tempoScale: 1.03 });
  for (let i = 0; i < MAX_SAVED_OFFSETS - 1; i++) store.set(`song${i}`, { offsetMs: 100 });
  assert.deepEqual(store.get('first'), { offsetMs: 1500, tempoScale: 1.03 }, 'reading counts as using');
  store.set('one more', { offsetMs: -300 });
  assert.equal(Object.keys(store.read()).length, MAX_SAVED_OFFSETS);
  assert.deepEqual([store.get('first')?.tempoScale, store.get('song0'), store.get('one more')?.offsetMs], [1.03, null, -300]);
  store.set('first', { offsetMs: 0, tempoScale: 1 });
  assert.equal(store.get('first'), null, 'nothing to remember, no entry');

  // Entries from before the speed was saved, and speeds nobody could have tapped.
  const old = new sync.SongOffsetStore(memory({ 'dugongin-karaoke-offsets-v1': '{"a":{"offsetMs":700,"usedAt":1},"b":{"offsetMs":0,"tempoScale":7,"usedAt":2}}' }));
  assert.deepEqual([old.get('a'), old.get('b').tempoScale], [{ offsetMs: 700, tempoScale: 1 }, 1.1]);

  for (const broken of ['{oops', '[]', 'null', '{"a":{"offsetMs":"x"}}']) {
    assert.deepEqual(new sync.SongOffsetStore({ getItem: () => broken, setItem() {} }).read(), {});
  }
  const full = new sync.SongOffsetStore({ getItem: () => null, setItem() { throw new Error('QuotaExceededError'); } });
  assert.doesNotThrow(() => full.set('a', { offsetMs: 100 }));
  assert.equal(new sync.SongOffsetStore(null).get('a'), null);
});

function engineAt(storage = memory()) {
  const time = { now: 0 };
  const engine = new sync.KaraokeSyncEngine({ now: () => time.now, offsets: new sync.SongOffsetStore(storage) });
  return { time, engine, storage };
}
const syncedLyrics = (over = {}) => ({
  source: 'lrclib', synced: true, matchConfidence: 'exact',
  lines: [10_000, 20_000, 30_000].map((startMs, id) => ({ id, startMs, text: `baris ${id}` })), ...over,
});

test('engine: positive offset shows lyrics earlier, negative later, and jumping to a line respects it', () => {
  const { engine } = engineAt();
  engine.load('yt:a', 60_000);
  engine.setLyrics(syncedLyrics());
  engine.clock.seek(19_000);
  assert.equal(engine.state().activeLineIndex, 0);
  engine.setOffset(1000);
  assert.deepEqual([engine.state().activeLineIndex, engine.state().lyricMs, engine.seekTargetFor(1)], [1, 20_000, 19_000]);
  engine.setOffset(-10_000);
  assert.deepEqual([engine.state().activeLineIndex, engine.seekTargetFor(1)], [-1, 30_000]);
  engine.nudgeOffset(100);
  engine.nudgeOffset(500);
  assert.equal(engine.state().offsetMs, -9400);
});

test('engine: each video keeps its own offset, also after a reload', () => {
  const { engine, storage } = engineAt();
  engine.load('yt:a');
  engine.setOffset(700);
  engine.load('yt:b');
  assert.equal(engine.state().offsetMs, 0);
  const next = engineAt(storage).engine;
  next.load('yt:a');
  assert.equal(next.state().offsetMs, 700);
  next.setOffset(0);
  assert.deepEqual(new sync.SongOffsetStore(storage).read(), {}, 'no shift leaves nothing behind');
});

test('engine: a measured intro longer than 15 s counts in full, with the offset of the user on top', () => {
  const { engine } = engineAt();
  engine.load('yt:mv', 80_000);
  engine.setLyrics(syncedLyrics({ matchConfidence: 'approximate', offsetHintMs: -18_300 }));
  assert.equal(engine.seekTargetFor(0), 28_300);
  engine.clock.seek(28_300);
  assert.deepEqual([engine.state().activeLineIndex, engine.state().lyricMs, engine.state().offsetMs], [0, 10_000, 0]);
  engine.setOffset(-500);
  assert.equal(engine.seekTargetFor(0), 28_800);
});

test('engine: plain lyrics follow the taps', () => {
  const { time, engine } = engineAt();
  engine.load('yt:plain', 100_000);
  engine.setLyrics({ source: 'plain_fallback', synced: false, matchConfidence: 'plain', lines: WORDS.map((text, id) => ({ id, startMs: null, text })) });
  engine.clock.play();
  time.now = 40_000;
  assert.equal(engine.state().mode, 'proportional');
  engine.tapLine(1);
  assert.deepEqual([engine.state().activeLineIndex, engine.state().lineProgress], [1, 0]);
  time.now = 99_000;
  assert.equal(engine.state().activeLineIndex, WORDS.length - 1);
  // Between and after any number of taps every tapped line starts exactly when it was tapped.
  engine.clock.seek(48_000);
  engine.tapLine(4);
  near(engine.seekTargetFor(1), 40_000);
  near(engine.seekTargetFor(4), 48_000);
  assert.ok(engine.seekTargetFor(5) > 48_000 && engine.seekTargetFor(5) < 100_000);
});

// ── Two-point tap-to-sync ────────────────────────────────────────────────────────────────────────────

/** Lyrics with a line every 10 s, for a video that starts `introMs` later and runs `speed` times as fast. */
function tapping(speed, introMs, storage) {
  const { engine, time } = engineAt(storage);
  const lines = Array.from({ length: 20 }, (_, id) => ({ id, startMs: 5000 + id * 10_000, text: `baris nomor ${id}` }));
  engine.load('yt:tap', 220_000);
  engine.setLyrics(syncedLyrics({ lines, matchConfidence: 'approximate' }));
  const playerMs = (index) => lines[index].startMs / speed + introMs;
  const tap = (index, lateMs = 0) => { engine.clock.seek(playerMs(index) + lateMs); time.now += 2000; return engine.tapLine(index); };
  return { engine, playerMs, tap };
}

test('two taps: the first moves the lyrics, the second locks the speed to the end of the song', () => {
  for (const [speed, intro] of [[1.05, 12_000], [0.94, 3000], [1.03, -2000]]) {
    const { engine, playerMs, tap } = tapping(speed, intro);
    assert.deepEqual(tap(2), { locked: false, tempoScale: 1 });
    near(engine.seekTargetFor(2), playerMs(2), 1);
    assert.ok(Math.abs(engine.seekTargetFor(19) - playerMs(19)) > 4000, 'one tap cannot know the speed');
    const { locked, tempoScale } = tap(12);
    assert.equal(locked, true);
    near(tempoScale, speed, 0.0005);
    for (const index of [0, 7, 19]) near(engine.seekTargetFor(index), Math.max(0, playerMs(index)), 60);
    engine.clock.seek(playerMs(17) + 100);
    assert.equal(engine.state().activeLineIndex, 17);
  }
});

test('two taps: too close together the second one replaces the first', () => {
  const starts = Array.from({ length: 20 }, (_, i) => i * 4000);
  const first = sync.fitTaps([], { lineIndex: 4, atMs: 20_000 }, starts);
  const close = sync.fitTaps(first.taps, { lineIndex: 6, atMs: 29_000 }, starts);
  assert.deepEqual([close.locked, close.tempoScale, close.taps.length, close.shiftMs], [false, 1, 1, -5000]);
  assert.equal(sync.fitTaps(first.taps, { lineIndex: 4 + sync.MIN_TAP_LINES, atMs: 32_000 }, starts).locked, true, 'three lines are enough');
  const slow = [0, 20_000, 40_000];
  assert.equal(sync.fitTaps([{ lineIndex: 0, atMs: 1000 }], { lineIndex: 1, atMs: 1000 + 20_000 }, slow).locked, true, 'and so are 15 seconds');
});

test('two taps: the finger is not the tempo, and the speed stays within 0.90 – 1.10', () => {
  const starts = Array.from({ length: 20 }, (_, i) => i * 5000);
  const late = sync.fitTaps([{ lineIndex: 2, atMs: 12_000 }], { lineIndex: 6, atMs: 32_250 }, starts);
  assert.deepEqual([late.locked, late.tempoScale, late.shiftMs], [true, 1, -2125], 'a quarter of a second is shared between both taps');
  const wild = sync.fitTaps([{ lineIndex: 2, atMs: 10_000 }], { lineIndex: 12, atMs: 100_000 }, starts);
  assert.deepEqual([wild.tempoScale, wild.locked], [0.9, false], 'no video is that slow, so one tap was wrong');
  near(100_000 * wild.tempoScale + wild.shiftMs, starts[12], 1);
  assert.equal(sync.fitTaps([{ lineIndex: 2, atMs: 10_000 }], { lineIndex: 12, atMs: 40_000 }, starts).tempoScale, 1.1);
  // A third tap is paired with the farthest one, so the speed only gets better.
  const third = sync.fitTaps([{ lineIndex: 2, atMs: 10_000 }, { lineIndex: 6, atMs: 30_500 }], { lineIndex: 18, atMs: 10_000 + 80_000 / 1.04 }, starts);
  near(third.tempoScale, 1.04, 0.0005);
});

test('two taps: after a wrong tap the next two still lock, and a guess never becomes a claim', () => {
  const { engine, playerMs, tap } = tapping(1.04, 8000);
  engine.clock.seek(playerMs(9));
  assert.equal(engine.tapLine(2).locked, false);
  assert.equal(tap(12).locked, false, 'ten lines in three lines of music');
  near(engine.seekTargetFor(12), playerMs(12), 1);
  const fixed = tap(18);
  assert.equal(fixed.locked, true);
  near(fixed.tempoScale, 1.04, 0.0005);
});

test('two taps: speed and offset survive a reload, reset forgets both', () => {
  const storage = memory();
  const { engine, playerMs, tap } = tapping(1.04, 8000, storage);
  tap(1);
  tap(14);
  const target = engine.seekTargetFor(18);
  near(target, playerMs(18), 60);
  const again = tapping(1.04, 8000, storage).engine;
  assert.deepEqual([again.state().offsetMs, again.state().tempoScale], [engine.state().offsetMs, engine.state().tempoScale]);
  near(again.seekTargetFor(18), target, 1);
  again.nudgeOffset(500);
  near(again.state().tempoScale, 1.04, 0.0005);

  again.resetSync();
  assert.deepEqual([again.state().offsetMs, again.state().tempoScale, again.seekTargetFor(3)], [0, 1, 35_000]);
  assert.deepEqual(new sync.SongOffsetStore(storage).read(), {});
});

test('two taps: what was tapped on plain text is not used for real timestamps that turn up later', () => {
  const storage = memory();
  const plain = { source: 'genius', synced: false, matchConfidence: 'plain', lines: LONG.map((text, id) => ({ id, startMs: null, text })) };
  const { engine } = engineAt(storage);
  engine.load('yt:plain', 200_000);
  engine.setLyrics(plain);
  engine.clock.seek(30_000);
  engine.tapLine(1);
  engine.clock.seek(120_000);
  assert.equal(engine.tapLine(9).locked, true);
  near(engine.seekTargetFor(1), 30_000, 1);
  near(engine.seekTargetFor(9), 120_000, 1);
  const saved = engine.state().offsetMs;
  assert.notEqual(saved, 0);

  const next = engineAt(storage).engine;
  next.load('yt:plain', 200_000);
  next.setLyrics(plain);
  assert.equal(next.state().offsetMs, saved, 'the same text gets it back');
  next.setLyrics(syncedLyrics());
  assert.deepEqual([next.state().offsetMs, next.state().tempoScale, next.seekTargetFor(1)], [0, 1, 20_000]);
});

test('taps: lyrics with the times of another cut keep their rhythm and move as a whole', () => {
  const { engine } = engineAt();
  engine.load('yt:rough', 100_000);
  engine.setLyrics(syncedLyrics({ synced: false, matchConfidence: 'plain' }));
  assert.deepEqual([engine.state().mode, engine.seekTargetFor(2)], ['proportional', 30_000]);
  engine.clock.seek(18_000);
  engine.tapLine(0);
  assert.deepEqual([0, 1, 2].map((i) => engine.seekTargetFor(i)), [18_000, 28_000, 38_000]);
  assert.equal(engine.tapLine(99), null);
});

// ── Switching songs quickly ──────────────────────────────────────────────────────────────────────────

test('switching songs: the old request is aborted and its answer never arrives', async () => {
  const slot = new sync.LatestRequest();
  const signals = [];
  let finishFirst;
  // This task ignores the abort signal on purpose, like an answer that was already on its way.
  const first = slot.run((signal) => { signals.push(signal); return new Promise((resolve) => { finishFirst = resolve; }); });
  const second = slot.run(async (signal) => { signals.push(signal); return 'lagu B'; });
  finishFirst('lagu A');
  assert.deepEqual([await first, await second], [{ stale: true }, { stale: false, value: 'lagu B' }]);
  assert.deepEqual(signals.map((s) => s.aborted), [true, false]);
});

test('switching songs: an abort is not an error, a real failure is, and cancel drops everything', async () => {
  const slot = new sync.LatestRequest();
  const untilAborted = (signal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  const old = slot.run(untilAborted);
  const failing = slot.run(async () => { throw new Error('HTTP 502'); });
  assert.deepEqual(await old, { stale: true });
  await assert.rejects(failing, /502/);
  const dropped = slot.run(untilAborted);
  slot.cancel();
  assert.deepEqual(await dropped, { stale: true });
});
