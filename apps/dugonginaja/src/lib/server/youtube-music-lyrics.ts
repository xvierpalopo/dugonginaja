import { usableLyrics } from './catalogue-song';
import { readJson, type HttpClient } from './http-ipv4';
import { formatCueRowsToLrc } from './youtube-captions';
import { MUSIC_CLIENT, MUSIC_HEADERS, collect, parseClock, textOf } from './youtube-search';

/*
 * The licensed lyrics YouTube Music shows next to a song. They exist on the day of release, and the ones
 * with times are timed for the very upload they belong to.
 */

/** What YouTube Music knows about one video. */
export interface MusicTrack {
  videoId: string;
  title: string;
  artist: string;
  durationSec: number | null;
  /** The label's own audio, as opposed to a music video or a fan upload. */
  isStudioAudio: boolean;
  /** Page with the lyrics; `null` when there are none. */
  lyricsId: string | null;
}

export interface MusicLyrics {
  /** LRC text, or `null` when the lyrics have no times. */
  synced: string | null;
  plain: string;
}

/** The app gets the times of each line; the website only gets the words. */
const TIMED_CLIENT = { clientName: 'ANDROID_MUSIC', clientVersion: '7.21.50', androidSdkVersion: 34, hl: 'en', gl: 'ID' };
const TIMED_USER_AGENT = 'com.google.android.apps.youtube.music/7.21.50 (Linux; U; Android 14) gzip';

export function parseMusicTrack(payload: unknown, videoId: string): MusicTrack | null {
  const row = collect(payload, 'playlistPanelVideoRenderer').find((r) => r.videoId === videoId);
  const title = textOf(row?.title);
  if (!row || !title) return null;
  const lyricsTab = collect(payload, 'tabRenderer').find(
    (tab) => collect(tab.endpoint, 'browseEndpointContextMusicConfig')[0]?.pageType === 'MUSIC_PAGE_TYPE_TRACK_LYRICS'
  );
  // Without lyrics the tab is still there, but it cannot be opened.
  const browse = lyricsTab?.unselectable ? null : collect(lyricsTab, 'browseEndpoint')[0];
  return {
    videoId,
    title,
    artist: textOf(row.longBylineText).split(' • ')[0] ?? '',
    durationSec: parseClock(textOf(row.lengthText)) || null,
    isStudioAudio: collect(row, 'watchEndpointMusicConfig').some((c) => c.musicVideoType === 'MUSIC_VIDEO_TYPE_ATV'),
    lyricsId: typeof browse?.browseId === 'string' ? browse.browseId : null,
  };
}

interface TimedRow {
  lyricLine?: string;
  cueRange?: { startTimeMilliseconds?: string };
}

export function parseMusicLyrics(payload: unknown): MusicLyrics | null {
  const model = collect(payload, 'lyricsData')[0] as { timedLyricsData?: TimedRow[] } | undefined;
  const rows = (Array.isArray(model?.timedLyricsData) ? model.timedLyricsData : []).map((row) => ({
    text: (row.lyricLine ?? '').trim(),
    timeSec: Number(row.cueRange?.startTimeMilliseconds ?? Number.NaN) / 1000,
  }));
  const text = rows.length > 0 ? rows.map((row) => row.text).join('\n') : textOf(collect(payload, 'musicDescriptionShelfRenderer')[0]?.description);
  const plain = usableLyrics(text);
  if (!plain) return null;
  const isTimed = rows.length > 0 && rows.every((row) => Number.isFinite(row.timeSec));
  return { synced: isTimed ? usableLyrics(formatCueRowsToLrc(rows).lrc) : null, plain };
}

const call = (path: string, client: object, body: object, http: HttpClient, timeoutMs: number, headers = {}) =>
  readJson<unknown>(
    http.postJson(
      `https://music.youtube.com/youtubei/v1/${path}?prettyPrint=false`,
      { context: { client }, ...body },
      { timeoutMs, headers: { ...MUSIC_HEADERS, ...headers } }
    )
  );

/** Throws when YouTube Music does not answer; `null` means it does not know the video. */
export async function fetchMusicTrack(videoId: string, http: HttpClient, timeoutMs: number): Promise<MusicTrack | null> {
  return parseMusicTrack(await call('next', MUSIC_CLIENT, { videoId, isAudioOnly: true }, http, timeoutMs), videoId);
}

export async function fetchMusicLyrics(lyricsId: string, http: HttpClient, timeoutMs: number): Promise<MusicLyrics | null> {
  return parseMusicLyrics(
    await call('browse', TIMED_CLIENT, { browseId: lyricsId }, http, timeoutMs, { 'User-Agent': TIMED_USER_AGENT })
  );
}
