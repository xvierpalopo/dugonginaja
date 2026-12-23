import type { YoutubeCandidate, YoutubeCandidateCategory } from './karaoke-contracts';
import { isLabelChannelName } from './lyrics/sanitize-title';
import {
  containsPhrase,
  differInScript,
  foldText,
  isSameLength,
  matchArtist,
  matchSong,
  parseSongQuery,
  type SongQuery,
} from './lyrics/track-match';

/** One search result, as much as the source told us about it. */
export interface VideoHit {
  videoId: string;
  title: string;
  channelName: string;
  durationSec: number;
  description?: string;
  views?: number;
  /** YouTube's "Official Artist Channel" note. */
  artistBadge?: boolean;
  verifiedBadge?: boolean;
  /** Channels of a YouTube collaboration post; every one of them had to accept it. */
  collaborators?: string[];
  /** From YouTube Music: the label's own studio audio with the album cover as picture. */
  isStudioAudio?: boolean;
  /** First answer of YouTube Music, which knows artists under all their names. */
  isTopMusicResult?: boolean;
}

/** Video span ÷ lyrics span of the same sentences. Inside this range the video runs 1:1 with the studio. */
export const TEMPO_RANGE = [0.98, 1.02] as const;
export const isSameTempo = (ratio: number): boolean => ratio >= TEMPO_RANGE[0] && ratio <= TEMPO_RANGE[1];

export interface VideoTarget {
  song: SongQuery;
  /** Studio length the video should have; `null` = unknown. */
  durationSec: number | null;
}

export interface ScoredVideo {
  hit: VideoHit;
  category: YoutubeCandidateCategory;
  score: number;
  reason: string;
  /** Why it must not be played, or `null` when it is a real option. */
  rejected: 'unwanted_version' | 'other_song' | 'bad_length' | null;
}

/**
 * Never wanted unless the user asked for it by name. Tested on folded text (lower case, no
 * punctuation) after the song's own title is taken out, so "Live Forever" and "Cover Me Up" survive.
 */
const UNWANTED: RegExp[] = [
  /\b(?:sped|speed|speeded)\s*up\b|\bspedup\b/,
  /\bslowed\b/,
  /\breverb(?:ed)?\b/,
  /\b(?:nightcore|daycore)\b/,
  /\b(?:8|16|32)\s?d\b/,
  /\b(?:karaoke|minus one|backing track|sing along)\b/,
  /\b(?:instrumental|inst|off vocal)\b/,
  /\bcover(?:s|e?d)?\b/,
  // Written without spaces, so there is no word boundary to look for.
  /歌ってみた|歌いました|歌わせて|弾いてみた|叩いてみた|演奏してみた|耳コピ|カバー|カラオケ|翻唱|커버|노래방/,
  /\b(?:reaction|reactions|reacts?|reacting)\b/,
  /\blive\b/,
  /\b(?:concert|konser)\b/,
  /\bfancam\b|직캠/,
  /\b(?:remix|bootleg|koplo)\b/,
  /\b(?:parody|parodi)\b/,
  /\b(?:amv|fmv|mmv|gmv)\b/,
  /\b\d+\s*(?:hours?|hrs?|jam)\b/,
  /\bshorts?\b/,
  /\btik\s*tok\b/,
  /\b(?:mashup|medley)\b/,
  /\b(?:audio edit|edit audio)\b/,
  /\b(?:bass boosted|lofi|lo fi|pitch shifted)\b/,
  /\b(?:teaser|trailer|tutorial|interview|podcast|behind the scenes?|making of)\b/,
  // "BTS" alone is a band; with these words in front it is footage of the recording.
  /\b(?:recording|shooting|studio|mv|video) bts\b/,
  /\b(?:playlist|full album|compilation)\b/,
  // Same melody, other words: the lyrics would not fit.
  /\b(?:japanese|korean|english|chinese|spanish|indonesian?) ver(?:sion)?\b/,
];

/** The right song by the right people, but filmed or sung differently from the studio recording. */
const OTHER_TAKE: RegExp[] = [
  /\b(?:performance|dance practice|choreography|special clip|stage)\b/,
  /\b(?:acoustic|akustik|unplugged|session|piano|guitar|demo|extended)\b/,
  /\b(?:vietsub|sub indo|terjemahan|translation)\b/,
];

const AUDIO_TITLE_RE = /\b(?:official (?:\w+ )?audio|audio official|full audio|audio only|audio)\b/;
const LYRIC_TITLE_RE = /\b(?:lyrics?|lirik|letra|paroles|visuali[sz]er)\b|가사|歌詞/;
const VIDEO_TITLE_RE = /\b(?:video|mv|m v|clip|film|movie)\b|뮤직비디오/;

const LABEL_RE =
  /^(?:smtown|hybe labels?|jyp entertainment|yg entertainment|1thek|starship|stone music(?: entertainment)?|kq entertainment|(?:sony|warner|universal) music\b.*|88rising|avex|aniplex|lantis|gmm grammy\b.*|genierock|t series|viva records|star music|musica studios?|aquarius musikindo|trinity optima production|nagaswara\b.*|e motion entertainment|atlantic records|republic records|columbia records|ministry of sound|spinnin records|nocopyrightsounds)$/;

type ChannelKind = 'topic' | 'artist' | 'label' | 'other';

/** "IVE Official", "LuisFonsiVEVO", "IVE - Topic" → the name in front. */
const ownerName = (channel: string): string =>
  channel
    .replace(/\s+-\s+Topic$/i, '')
    .replace(/\s*VEVO$/i, '')
    .replace(/\b(?:official|channel|music|tv|band)\b/gi, ' ')
    .trim();

/**
 * Who uploaded it. The word "Official" proves nothing (fan channels use it), so an artist channel must
 * carry the artist's own name, YouTube's artist badge, or be part of an accepted collaboration.
 */
function channelKind(hit: VideoHit, artists: string[], raw: string): ChannelKind {
  const named = (name: string) => {
    const own = foldText(ownerName(name)).replace(/ /g, '');
    return own !== '' && artists.some((a) => foldText(ownerName(a)).replace(/ /g, '') === own);
  };
  // Free text names no artist. A badge only says "a musician", and musicians upload covers as well, so the
  // channel has to be mentioned in the search or in its own title. Names come in two scripts at times.
  const mentioned = (name: string) => {
    const own = foldText(ownerName(name));
    const latin = own.replace(/[^\u0000-\u024f]+/g, ' ').trim();
    const native = own.replace(/[\u0000-\u024f]+/g, ' ').trim();
    const texts = [foldText(raw), foldText(hit.title)];
    return [own, latin, native].some((n) => n.length > 1 && texts.some((t) => containsPhrase(t, n)));
  };
  const matches = (name: string) =>
    artists.length === 0 ? mentioned(name) : artists.some((a) => matchArtist(a, name) === 'match');

  if (hit.isStudioAudio || /\s-\sTopic$/i.test(hit.channelName)) {
    // One letter off ("YoungBoy Never Brok Again") is how copies of an artist are named.
    const owner = ownerName(hit.channelName);
    return artists.length === 0 || artists.some((a) => matchArtist(a, owner, false) === 'match') ? 'topic' : 'other';
  }
  if (hit.artistBadge && matches(hit.channelName)) return 'artist';
  if (named(hit.channelName) || hit.collaborators?.some(named)) return 'artist';
  if (artists.length === 0) {
    if (/provided to youtube by/i.test(hit.description ?? '')) return 'artist';
    if (hit.collaborators?.some(mentioned)) return 'artist';
  }
  if (/vevo$/i.test(hit.channelName) && matches(ownerName(hit.channelName))) return 'artist';
  if (LABEL_RE.test(foldText(hit.channelName)) || isLabelChannelName(hit.channelName)) return 'label';
  return 'other';
}

/**
 * Tiers are further apart than all bonuses together, so a bonus never lifts a video into a better tier. Fan
 * uploads start far below: many are a little faster or slower than the song, to slip past Content ID.
 */
const TIER: Record<YoutubeCandidateCategory, number> = {
  official_audio: 1000,
  official_lyric: 750,
  official_mv: 500,
  fallback: 0,
};
const TIER_REASON: Record<YoutubeCandidateCategory, string> = {
  official_audio: 'Audio studio resmi',
  official_lyric: 'Video lirik resmi',
  official_mv: 'Video musik resmi',
  fallback: 'Unggahan lain',
};
const MIN_SEC = 40;
const MAX_SEC = 900;

/**
 * The studio length (± 3 s or 1.5 %) or not: studio lyrics are only in time on a video that has it. Another
 * length costs more than one tier, past 15 s more than two.
 */
function lengthScore(diffSec: number, isSame: boolean): number {
  if (isSame) return 60;
  return diffSec <= 15 ? -200 - 8 * diffSec : -600;
}
/** Measured to run at another speed: only better than nothing. */
const WRONG_TEMPO_PENALTY = 900;

const without = (folded: string, phrase: string): string =>
  phrase ? ` ${folded} `.replace(` ${phrase} `, ' ').trim() : folded;

export function scoreVideo(hit: VideoHit, target: VideoTarget, position = 0): ScoredVideo {
  const { song } = target;
  const title = foldText(hit.title);
  const channel = foldText(hit.channelName);
  const artists = [...new Set(song.readings.map((r) => r.artist).filter(Boolean))];
  const result = (
    category: YoutubeCandidateCategory,
    score: number,
    rejected: ScoredVideo['rejected'],
    reason = TIER_REASON[category]
  ): ScoredVideo => ({ hit, category, score: Math.round(score), reason, rejected });

  // Which reading of the request does this title fit? Free text has to be covered word by word.
  let songTitle = '';
  let titleFit = 0;
  for (const r of song.readings) {
    const wanted = foldText(r.looseTitle);
    let fit = containsPhrase(title, wanted) ? 1 : 0;
    if (!fit) {
      const words = wanted.split(' ').filter(Boolean);
      const text = r.artist ? title : `${title} ${channel}`;
      fit = words.filter((w) => containsPhrase(text, w)).length / Math.max(1, words.length);
      if (fit < 0.99) fit = Math.max(fit * 0.9, matchSong(song, parseSongQuery({ title: hit.title, artist: ownerName(hit.channelName) })).title * 0.9);
    }
    if (fit > titleFit) {
      titleFit = fit;
      // Free text ("gajah tulus live") mixes the title with everything else, so there is nothing to take out.
      songTitle = r.artist ? wanted : '';
    }
  }

  const diff = target.durationSec && hit.durationSec ? Math.abs(hit.durationSec - target.durationSec) : null;
  const sameLength = Boolean(target.durationSec && hit.durationSec && isSameLength(hit.durationSec, target.durationSec));
  let kind = channelKind(hit, artists, song.raw);
  // Korean stores say "식케이" where YouTube Music says "Sik-K". Letters cannot settle that, but YouTube Music
  // knows both names: its first answer with the full title and the studio length is the song.
  if (
    kind === 'other' &&
    hit.isTopMusicResult &&
    titleFit === 1 &&
    sameLength &&
    artists.every((a) => differInScript(a, ownerName(hit.channelName)) || matchArtist(a, ownerName(hit.channelName)) === 'match')
  ) {
    kind = 'topic';
  }
  const artistSeen =
    artists.length === 0 ||
    kind === 'topic' ||
    kind === 'artist' ||
    artists.some((a) => containsPhrase(`${title} ${channel}`, foldText(a)));

  // A romanised request ("Yoru ni Kakeru") never matches a title in kana: trust the artist's own channel
  // plus the same length instead.
  const sameRecording = (kind === 'topic' || kind === 'artist') && artists.length > 0 && sameLength;
  if (titleFit < 0.7 && !(sameRecording && /[^\u0000-\u024f\s]/.test(title))) {
    return result('fallback', -1000 - position, 'other_song');
  }
  if (!artistSeen && !(titleFit === 1 && sameLength)) {
    return result('fallback', -1000 - position, 'other_song');
  }

  const names = artists.map(foldText);
  const rest = without(title, songTitle);
  const channelRest = names.reduce(without, channel);
  const asked = without(foldText(song.raw), songTitle);
  const hasWord = (re: RegExp) => re.test(rest) || (kind !== 'topic' && re.test(channelRest));
  if (UNWANTED.some((re) => hasWord(re) && !re.test(asked))) return result('fallback', -500 - position, 'unwanted_version');
  if (hit.durationSec < MIN_SEC || (hit.durationSec > MAX_SEC && !(diff !== null && diff <= 15))) {
    return result('fallback', -700 - position, 'bad_length');
  }

  const official = kind === 'artist' || kind === 'label';
  const otherTake = OTHER_TAKE.some((re) => re.test(rest) && !re.test(asked));
  // Topic uploads are often shown under the artist's own channel: bare track title, studio length.
  const mergedTopic =
    kind === 'artist' &&
    (/provided to youtube by/i.test(hit.description ?? '') ||
      (diff !== null &&
        diff <= 2 &&
        // The title in its own script ("夜に駆ける" for "Yoru ni Kakeru") can only be recognised by what it lacks.
        (title.replace(/^\d{1,2} /, '') === songTitle ||
          (titleFit < 0.7 && ![LYRIC_TITLE_RE, VIDEO_TITLE_RE, ...OTHER_TAKE].some((re) => re.test(title)) &&
            !artists.some((a) => containsPhrase(title, foldText(a)))))));

  let category: YoutubeCandidateCategory = 'fallback';
  if (!artistSeen) category = 'fallback'; // Same title, unknown singer: possible, never official.
  else if (kind === 'topic' || mergedTopic) category = 'official_audio';
  else if (official && LYRIC_TITLE_RE.test(rest)) category = 'official_lyric';
  else if (official && AUDIO_TITLE_RE.test(rest) && !VIDEO_TITLE_RE.test(rest)) category = 'official_audio';
  else if (official) category = 'official_mv';

  let score = TIER[category] + titleFit * 50 - Math.min(position, 20);
  score += Math.min(20, 2 * Math.log10((hit.views ?? 0) + 1));
  if (hit.artistBadge || hit.isStudioAudio) score += 20;
  if (category === 'fallback' && (LYRIC_TITLE_RE.test(rest) || AUDIO_TITLE_RE.test(rest))) score += 40;
  if (category === 'fallback' && hit.verifiedBadge) score += 15;
  if (!artistSeen) score -= 100;
  if (otherTake) score -= 260;
  // Somebody who asks for the karaoke or live version does not want the studio one first.
  const askedVersions = UNWANTED.filter((re) => re.test(asked));
  const isAskedVersion = askedVersions.some(hasWord);
  if (askedVersions.length > 0 && !isAskedVersion) score -= TIER.official_audio + 300;
  // A live or karaoke version has a length of its own.
  if (diff !== null && !isAskedVersion) score += lengthScore(diff, sameLength);

  let reason = TIER_REASON[category];
  if (sameLength) reason += ', durasinya sama dengan versi studio';
  else if (diff !== null) {
    const longer = hit.durationSec > (target.durationSec ?? 0);
    reason += `, ${Math.round(diff)} detik lebih ${longer ? 'panjang' : 'pendek'} dari versi studio`;
  }
  return result(category, score, null, reason);
}

/**
 * Linear drift check: `ratio` is the time between the first and the last shared sentence in the video,
 * divided by the same stretch in the studio lyrics.
 */
export function withTempo(video: ScoredVideo, ratio: number): ScoredVideo {
  if (isSameTempo(ratio)) return video;
  const percent = Math.abs(ratio - 1) * 100;
  return {
    ...video,
    score: video.score - WRONG_TEMPO_PENALTY,
    reason: `Temponya ${percent.toFixed(0)}% lebih ${ratio < 1 ? 'cepat' : 'lambat'} dari versi studio`,
  };
}

/** Scores and sorts search results, best first. Rejected ones stay at the end, each video once. */
export function rankVideos(hits: VideoHit[], target: VideoTarget): ScoredVideo[] {
  const byId = new Map<string, VideoHit>();
  for (const hit of hits) {
    const known = byId.get(hit.videoId);
    // The same upload can come from two searches; keep every fact either of them knew.
    byId.set(
      hit.videoId,
      known
        ? {
            ...hit,
            ...known,
            description: known.description || hit.description,
            views: Math.max(known.views ?? 0, hit.views ?? 0),
            artistBadge: known.artistBadge || hit.artistBadge,
            verifiedBadge: known.verifiedBadge || hit.verifiedBadge,
            isStudioAudio: known.isStudioAudio || hit.isStudioAudio,
            isTopMusicResult: known.isTopMusicResult || hit.isTopMusicResult,
            collaborators: known.collaborators ?? hit.collaborators,
          }
        : hit
    );
  }
  return [...byId.values()]
    .map((hit, position) => scoreVideo(hit, target, position))
    .sort((a, b) => b.score - a.score);
}

export function toCandidate(video: ScoredVideo, embeddable: boolean | null): YoutubeCandidate {
  return {
    videoId: video.hit.videoId,
    title: video.hit.title,
    channelName: video.hit.channelName,
    durationSec: video.hit.durationSec,
    category: video.category,
    score: video.score,
    embeddable,
    thumbnailUrl: `https://i.ytimg.com/vi/${video.hit.videoId}/hqdefault.jpg`,
    reason: video.reason,
  };
}
