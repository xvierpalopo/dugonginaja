/**
 * Audits Kuromoji Lite (`apps/dugonginaja/public/dict`) against full IPADIC Kuromoji
 * (`node_modules/@sglkc/kuromoji/dict`) across 90 diverse real-world J-Pop / anime lyric lines
 * strictly outside the built-in demo songs (`Yoru ni Kakeru` and `東京の朝`).
 *
 * Covers: popular kanji compounds, colloquial contractions (てる/ちゃう/じゃん/って/んだ),
 * modern slang & katakana loanwords, everyday verb/adjective conjugations, particles,
 * counters, anime/cultural terms, and poetic vocabulary.
 *
 * Usage:
 *   node --import ./scripts/ts-hooks.mjs ml-training/eval_kuromoji_audit.mjs [--show]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { katakanaToEasyLyrics, toKatakana } from '../packages/phonetic-engine/src/g2p/japanese.ts';

const req = createRequire(import.meta.url);
const kuromoji = req('@sglkc/kuromoji');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FULL_DICT = path.join(ROOT, 'node_modules', '@sglkc', 'kuromoji', 'dict');
const LITE_DICT = path.join(ROOT, 'apps', 'dugonginaja', 'public', 'dict');
const KANJI_LEXICON = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'apps', 'dugonginaja', 'public', 'models', 'ja_kanji_lexicon.json'), 'utf8')
);

// 90 diverse J-Pop & anime lyric lines strictly outside the demo tracks
export const JPOP_AUDIT_LINES = [
  // Popular anime & J-Pop imagery / kanji compounds (1-25)
  '紅蓮の弓矢が空を貫く',
  '残酷な天使のテーゼが響く',
  '夢ならばどれほどよかったでしょう',
  '未だにあなたのことを夢にみる',
  '忘れた物を取りに帰るように',
  '古びた思い出の埃を払う',
  '戻らない幸せがあることを',
  '最後にあなたが教えてくれた',
  '言えずに隠してた昏い過去も',
  'あなたがいなきゃ永遠に昏いまま',
  'きっともうこれ以上傷つくことなど',
  'ありはしないとわかっている',
  'あの日の悲しみさえあの日の苦しみさえ',
  'そのすべてを愛してたあなたとともに',
  '胸に残り離れない苦いレモンの匂い',
  '雨が降り止むまでは帰れない',
  '今でもあなたはわたしの光',
  '暗闇であなたの背をなぞった',
  'その輪郭を鮮明に覚えている',
  '受け止めきれないものと出会うたび',
  '溢れてやまないのは涙だけ',
  '何をしていたの何を見ていたの',
  'わたしの知らない横顔で',
  'どこかであなたが今わたしと同じ様な',
  '涙にくれ淋しさの中にいるなら',

  // Colloquial contractions, slang & conversational J-Pop (26-50)
  'どうしようもないくらい好きになっちゃった',
  '分かってるのに止められないじゃん',
  'もう無理だって泣きそうになるんだ',
  'ちゃんと聞いてるから話してみてよ',
  'マジでヤバいくらい胸が高鳴る',
  'ぶっちゃけ君しか見えてないんだよ',
  'エモい夕焼けにスマホをかざす',
  '推しがいれば毎日が最高になる',
  '眠れなくて深夜のコンビニへ行く',
  'イヤホンから流れる大好きなメロディ',
  'スクランブル交差点で立ち止まる',
  '改札を抜けて君のもとへ走る',
  '終電を逃しても構わないと思った',
  'バイト帰りの夜風が気持ちいい',
  '既読がつかない画面を何度も見る',
  'ごめんねって素直に言えたらいいのに',
  '強がってばかりでごまかしていた',
  'めちゃくちゃ笑って全部吹き飛ばそう',
  'ちょっと待ってまだ心の準備ができてない',
  'なんだって乗り越えられる気がした',
  'ずっとそばにいてくれるって言ったじゃん',
  'こんなはずじゃなかったと呟く',
  '気づいたら君のことばかり考えてる',
  '会いたくて会いたくて震える夜',
  '大好きだよって叫びたいんだ',

  // Everyday conjugations, counters & idiomatic expressions (51-70)
  '一歩ずつ前へ進んでいこう',
  '二度と戻らない季節を抱きしめる',
  '三日月の下で約束を交わした',
  '千年の時を超えて巡り会う',
  '万華鏡みたいに景色が変わっていく',
  '誰にも負けない強さを手に入れたい',
  '諦めかけた夢をもう一度追いかける',
  '傷ついた翼を広げて飛び立とう',
  '風に吹かれて舞い上がる花びら',
  '雨上がりの虹が架かる空を見上げる',
  '手を伸ばせば届きそうな星屑',
  '鏡に映る自分と向き合ってみる',
  '懐かしい匂いが記憶を呼び覚ます',
  '季節外れの雪が静かに舞い落ちる',
  '心臓の鼓動が早くなっていく',
  '息を切らしながら坂道を駆け上がる',
  '眩しすぎる太陽に目を細めた',
  '影法師が長く伸びる帰り道',
  '放課後の教室で交わした約束',
  '卒業アルバムを開いて微笑む',

  // Modern urban, fantasy, emotional & cultural kanji (71-90)
  '運命の歯車が静かに回り始める',
  '幻想と現実の境界線が揺らぐ',
  '孤独な魂が共鳴し合っている',
  '奇跡みたいな瞬間を焼き付けたい',
  '絶望の淵から希望の光を探す',
  '真夜中のハイウェイを駆け抜ける',
  'ネオンライトが濡れた路面に映る',
  '渋谷の雑踏に紛れて歩き出す',
  '京都の古い寺で鐘の音を聴く',
  '沖縄の青い海と白い砂浜を思い出す',
  '北海道の冬空に輝くオリオン座',
  '大阪の賑やかな商店街を歩く',
  '横浜の港で潮風を感じながら',
  '花火大会の夜に浴衣で歩いた',
  '夏祭りの提灯が優しく揺れている',
  '桜並木の下で新しい春を迎える',
  '紅葉が燃えるように山を染める',
  '流れ星にそっと願い事を託した',
  '物語の最終章が幕を開ける',
  '終わらない歌を君に届けよう',

  // Extra challenging anime/poetic kanji, literary terms, Kansai dialect & botanical words (91-100)
  '刹那の閃光が蒼穹を切り裂く',
  '泡沫の夢に躊躇うこともなく',
  '憂鬱な雨の日に珈琲を淹れる',
  '硝子細工みたいな旋律が溶ける',
  '黎明の空と黄昏の彼岸花',
  '金木犀の香りと紫陽花の道',
  '向日葵と蒲公英が揺れる夏休み',
  '天の川を渡る織姫と彦星',
  'めっちゃ好きやねんって言わへんけど',
  '薔薇の花束と檸檬の欠片を胸に',
];

function buildTokenizer(dicPath) {
  return new Promise((resolve, reject) => {
    kuromoji.builder({ dicPath }).build((err, tok) => (err ? reject(err) : resolve(tok)));
  });
}

function lookupKanji(surface) {
  if (KANJI_LEXICON[surface]) return KANJI_LEXICON[surface];
  let out = '';
  for (const ch of surface) out += KANJI_LEXICON[ch] ?? toKatakana(ch);
  return out;
}

function readLineWithTokenizer(tokenizer, line) {
  const rawTokens = tokenizer.tokenize(line);
  const parts = [];
  for (let i = 0; i < rawTokens.length; i++) {
    const tok = rawTokens[i];
    const surface = tok.surface_form;
    if (/^\s+$/.test(surface) || tok.pos === '記号') continue;
    const nextTok = rawTokens[i + 1];
    if ((surface === '一' || surface === '二') && nextTok?.surface_form === '人' && rawTokens[i + 2]?.surface_form !== '目') {
      parts.push(surface === '一' ? 'ヒトリ' : 'フタリ');
      i += 1;
      continue;
    }
    let reading =
      tok.pronunciation && tok.pronunciation !== '*'
        ? tok.pronunciation
        : tok.reading && tok.reading !== '*'
          ? tok.reading
          : lookupKanji(surface);
    if (tok.pos === '助詞') {
      if (surface === 'は') reading = 'ワ';
      else if (surface === 'へ') reading = 'エ';
      else if (surface === 'を') reading = 'オ';
    } else if (surface === '皆' && reading === 'カイ') {
      reading = 'ミナ';
    } else if (surface === '何' && reading === 'ナニ' && /^[だでとのな]/.test(nextTok?.surface_form ?? '')) {
      reading = 'ナン';
    }
    parts.push(reading);
  }
  const kata = parts.join('');
  const easy = katakanaToEasyLyrics(kata, 'rapi');
  return { kata, easy, tokens: rawTokens };
}

function measureDirSizes(dir) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.dat.gz'));
  let gzBytes = 0;
  let brBytes = 0;
  for (const f of files) {
    const buf = fs.readFileSync(path.join(dir, f));
    gzBytes += buf.byteLength;
    brBytes += zlib.brotliCompressSync(buf, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 },
    }).byteLength;
  }
  return { fileCount: files.length, gzBytes, brBytes };
}

export async function runKuromojiAudit() {
  const [fullTok, liteTok] = await Promise.all([
    buildTokenizer(FULL_DICT),
    buildTokenizer(LITE_DICT),
  ]);

  let exactKata = 0;
  let exactEasy = 0;
  const diffs = [];

  for (const line of JPOP_AUDIT_LINES) {
    const f = readLineWithTokenizer(fullTok, line);
    const l = readLineWithTokenizer(liteTok, line);
    if (f.kata === l.kata) exactKata += 1;
    if (f.easy === l.easy) {
      exactEasy += 1;
    } else {
      diffs.push({
        line,
        fullKata: f.kata,
        liteKata: l.kata,
        fullEasy: f.easy,
        liteEasy: l.easy,
        fullTokens: f.tokens.map((t) => `${t.surface_form}(${t.pos}/${t.pos_detail_1}:${t.pronunciation || t.reading || '*'})`),
        liteTokens: l.tokens.map((t) => `${t.surface_form}(${t.pos}/${t.pos_detail_1}:${t.pronunciation || t.reading || '*'})`),
      });
    }
  }

  const liteSize = measureDirSizes(LITE_DICT);
  const fullSize = measureDirSizes(FULL_DICT);
  return {
    totalLines: JPOP_AUDIT_LINES.length,
    exactKata,
    exactEasy,
    parityPct: Number(((exactEasy / JPOP_AUDIT_LINES.length) * 100).toFixed(1)),
    liteSize,
    fullSize,
    diffs,
  };
}

if (process.argv[1]?.endsWith('eval_kuromoji_audit.mjs')) {
  const res = await runKuromojiAudit();
  console.log(
    `Kuromoji Lite Audit (${res.totalLines} unseen J-Pop/anime lines): ` +
      `Easy parity=${res.exactEasy}/${res.totalLines} (${res.parityPct}%), Kata parity=${res.exactKata}/${res.totalLines}`
  );
  console.log(
    `Dict size: Full ${(res.fullSize.gzBytes / 1048576).toFixed(2)} MB -> Lite ${(res.liteSize.gzBytes / 1048576).toFixed(2)} MB served ` +
      `(${(res.liteSize.brBytes / 1048576).toFixed(2)} MB Brotli-9, budget <= 8.00 MB)`
  );
  if (process.argv.includes('--show') || res.diffs.length > 0) {
    console.log(`Diffs (${res.diffs.length}):`);
    for (const d of res.diffs) {
      console.log(`  "${d.line}"`);
      console.log(`    full: ${d.fullEasy} [${d.fullKata}]`);
      console.log(`    lite: ${d.liteEasy} [${d.liteKata}]`);
      console.log(`    fullTok: ${d.fullTokens.join(' ')}`);
      console.log(`    liteTok: ${d.liteTokens.join(' ')}`);
    }
  }
}
