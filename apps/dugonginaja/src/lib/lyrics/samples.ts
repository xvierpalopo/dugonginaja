import type { SourceLanguageSelection } from '../types';

export interface DemoLrcTrack {
  id: string;
  lang: SourceLanguageSelection;
  shortLabel: string;
  title: string;
  artist: string;
  durationSec: number;
  lrcDurationSec?: number;
  lrclibId?: number;
  youtubeVideoId?: string;
  artworkUrl?: string;
  lrc: string;
}

export const DEFAULT_KARAOKE_TRACK: DemoLrcTrack = {
  id: 'yoasobi-yoru-default',
  lang: 'ja',
  shortLabel: 'Jepang',
  title: 'Yoru ni Kakeru',
  artist: 'YOASOBI',
  durationSec: 262,
  lrcDurationSec: 261,
  lrclibId: 18124075,
  youtubeVideoId: 'by4SYYWlhEs',
  artworkUrl: 'https://i.ytimg.com/vi/by4SYYWlhEs/hqdefault.jpg',
  lrc: `[00:01.51] 沈むように溶けてゆくように
[00:09.05] 二人だけの空が広がる夜に
[00:31.44] 「さよなら」だけだった
[00:34.28] その一言で全てが分かった
[00:37.85] 日が沈み出した空と君の姿
[00:42.29] フェンス越しに重なっていた
[00:46.22] 初めて会った日から
[00:48.98] 僕の心の全てを奪った
[00:52.83] どこか儚い空気を纏う君は
[00:57.08] 寂しい目をしてたんだ
[01:00.55] いつだってチックタックと
[01:02.23] 鳴る世界で何度だってさ
[01:04.07] 触れる心無い言葉うるさい声に
[01:06.58] 涙が零れそうでも
[01:08.75] ありきたりな喜びきっと二人なら見つけられる
[01:15.37] 騒がしい日々に笑えない君に
[01:19.36] 思い付く限り眩しい明日を
[01:22.85] 明けない夜に落ちてゆく前に
[01:26.46] 僕の手を掴んでほら
[01:29.52] 忘れてしまいたくて閉じ込めた日々も
[01:34.09] 抱きしめた温もりで溶かすから
[01:37.53] 怖くないよいつか日が昇るまで
[01:41.95] 二人でいよう
[01:58.44] 君にしか見えない
[02:00.88] 何かを見つめる君が嫌いだ
[02:04.53] 見惚れているかのような恋するような
[02:08.92] そんな顔が嫌いだ
[02:12.64] 信じていたいけど信じれないこと
[02:14.50] そんなのどうしたってきっと
[02:16.48] これからだって いくつもあって
[02:18.17] そのたんび怒って 泣いていくの
[02:19.93] それでもきっといつかはきっと 僕らはきっと
[02:22.94] 分かり合えるさ 信じてるよ
[02:40.72] もう嫌だって疲れたんだって
[02:43.21] がむしゃらに差し伸べた 僕の手を振り払う君
[02:48.39] もう嫌だって 疲れたよなんて
[02:50.61] 本当は僕も言いたいんだ
[02:54.93] Ah ほらまたチックタックと
[02:56.77] 鳴る世界で何度だってさ
[02:58.55] 君の為に用意した言葉 どれも届かない
[03:01.82] 「終わりにしたい」 だなんてさ
[03:04.12] 釣られて言葉にした時
[03:06.48] 君は初めて笑った
[03:11.59] 騒がしい日々に笑えなくなっていた
[03:15.40] 僕の目に映る君は綺麗だ
[03:19.13] 明けない夜に零れた涙も
[03:22.96] 君の笑顔に溶けていく
[03:28.16] 変わらない日々に泣いていた僕を
[03:32.19] 君は優しく終わりへと誘う
[03:35.82] 沈むように溶けてゆくように
[03:39.38] 染み付いた霧が晴れる
[03:42.48] 忘れてしまいたくて閉じ込めた日々に
[03:46.76] 差し伸べてくれた君の手を取る
[03:50.43] 涼しい風が空を泳ぐように今 吹き抜けていく
[03:57.23] 繋いだ手を離さないでよ
[04:00.84] 二人いま 夜に駆け出していく`,
};

export const DEMO_LRC_TRACKS: DemoLrcTrack[] = [
  DEFAULT_KARAOKE_TRACK,
  {
    id: 'demo-kpop',
    lang: 'auto',
    shortLabel: 'Korea + Inggris',
    title: 'Midnight Seoul (Demo Campuran)',
    artist: 'Contoh Lirik K-Pop',
    durationSec: 22,
    lrc: `[00:00.50]사랑해 baby don't stop tonight
[00:04.50]오늘 밤 we'll be fine
[00:08.50]안녕하세요 서울 하늘 아래
[00:13.00]Hold me close, jangan pernah pergi`,
  },
  {
    id: 'demo-fr',
    lang: 'auto',
    shortLabel: 'Prancis',
    title: 'Lune sur la Montagne (Demo)',
    artist: 'Contoh Lirik Prancis',
    durationSec: 22,
    lrc: `[00:00.50]Bonjour mon ami, regarde la lune
[00:04.50]Je suis très heureux de marcher ce soir
[00:08.50]Dans cette rue paisible et silencieuse
[00:13.00]Chaque mot résonne avec douceur et rythme`,
  },
  {
    id: 'demo-ja',
    lang: 'auto',
    shortLabel: 'Jepang',
    title: '東京の朝 (Demo)',
    artist: 'Contoh Lirik Jepang',
    durationSec: 22,
    lrc: `[00:00.50]おはようございます 朝の光の中で
[00:04.50]東京の街が静かに目覚めていく
[00:09.00]新幹線に乗って遠くへ旅に出よう
[00:13.50]富士山を見上げながら深呼吸をして`,
  },
  {
    id: 'demo-th',
    lang: 'auto',
    shortLabel: 'Thailand',
    title: 'โต๊ะริม & ฝนตกไหม (Demo Thailand)',
    artist: 'Contoh Lirik Thailand',
    durationSec: 22,
    lrc: `[00:00.50]แค่ผ่านมา เพียงสบตา เหมือนว่าใจ ลอยหลุดไป
[00:05.00]ฝนตกอีกแล้ว คืนนี้คงหนาวกว่าคืนไหน ๆ
[00:10.00]ก็คิดถึงเธอ อยากรู้ว่าเธอน่ะเป็นเช่นไร
[00:15.00]สวัสดีครับ วันนี้สบายดีไหม ไม่เป็นไรนะ`,
  },
  {
    id: 'demo-tl',
    lang: 'auto',
    shortLabel: 'Filipina',
    title: 'Raining in Manila & Palagi (Demo Filipina)',
    artist: 'Contoh Lirik Tagalog & Taglish',
    durationSec: 22,
    lrc: `[00:00.50]It's been raining in Manila, hindi ka ba nilalamig?
[00:05.50]So, I'll be waiting in Manila kahit 'di ka na babalik
[00:10.50]Hindi man araw-araw na nakangiti
[00:15.50]Mga alaala'y ibabaon, kalakip ang tamis ng kahapon`,
  },
  {
    id: 'demo-id',
    lang: 'id',
    shortLabel: 'Indonesia',
    title: 'Hati-Hati di Jalan (Demo Indonesia)',
    artist: 'Contoh Lirik Indonesia',
    durationSec: 20,
    lrc: `[00:00.50]Perjalanan membawamu bertemu denganku
[00:05.50]Ku bertemu kamu, sepertimu yang kucari
[00:10.50]Hati-hati di jalan, semoga kita bertemu lagi
[00:15.50]Kisah kita berakhir di Januari`,
  },
];
