import type { SourceLanguageSelection } from '../types';

export interface DemoLrcTrack {
  id: string;
  lang: SourceLanguageSelection;
  shortLabel: string;
  title: string;
  artist: string;
  durationSec: number;
  lrc: string;
}

export const DEMO_LRC_TRACKS: DemoLrcTrack[] = [
  {
    id: 'demo-en',
    lang: 'auto',
    shortLabel: 'Inggris',
    title: 'Treat You Better (Demo)',
    artist: 'Contoh Lirik Inggris',
    durationSec: 20,
    lrc: `[00:03.00]Give me a sign, take my hand we'll be fine
[00:07.50]Promise I won't let you down
[00:11.50]Just know that you don't have to do this alone
[00:16.50]Because I know I can treat you better than he can`,
  },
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
