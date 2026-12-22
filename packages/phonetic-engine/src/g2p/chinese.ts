import { cachedFetchArrayBuffer } from '../asset-cache';
import { ENGINE_ASSET_PATHS } from '../asset-url';
import type { ReadingStyle } from '../types';

const HANZI_RE = /[\u4E00-\u9FFF\u3400-\u4DBF々]/;
const KANA_RE = /[\u3040-\u30FF\u31F0-\u31FF]/;

interface ZhPinyinRange {
  start: number;
  count: number;
  low: Uint8Array;
  high: Uint8Array;
}

interface ZhPinyinTable {
  syllables: string[];
  ranges: ZhPinyinRange[];
}

let lazyPinyinTable: ZhPinyinTable | null = null;
let lazyPinyinPromise: Promise<ZhPinyinTable | null> | null = null;

function parseZhPinyinBinary(buf: ArrayBuffer): ZhPinyinTable | null {
  if (buf.byteLength < 12) return null;
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  if (
    bytes[0] !== 0x5a || // Z
    bytes[1] !== 0x48 || // H
    bytes[2] !== 0x50 || // P
    bytes[3] !== 0x59 || // Y
    view.getUint16(4, true) !== 1
  ) {
    return null;
  }
  const syllableCount = view.getUint16(6, true);
  const rangeCount = view.getUint16(8, true);
  const blobBytes = view.getUint16(10, true);
  let offset = 12;
  if (offset + blobBytes > buf.byteLength) return null;

  let blobStr = '';
  for (let i = 0; i < blobBytes; i++) {
    blobStr += String.fromCharCode(bytes[offset + i]);
  }
  const syllables = blobStr ? blobStr.split('\0') : [];
  if (syllables.length !== syllableCount) return null;
  offset += blobBytes;

  const ranges: ZhPinyinRange[] = [];
  for (let r = 0; r < rangeCount; r++) {
    if (offset + 8 > buf.byteLength) return null;
    const start = view.getUint32(offset, true);
    const count = view.getUint32(offset + 4, true);
    offset += 8;
    const highLen = Math.ceil(count / 8);
    if (offset + count + highLen > buf.byteLength) return null;
    const low = new Uint8Array(buf, offset, count);
    offset += count;
    const high = new Uint8Array(buf, offset, highLen);
    offset += highLen;
    ranges.push({ start, count, low, high });
  }
  return { syllables, ranges };
}

/** Lazily loads the compact 32 KB binary Pinyin table for Hanzi outside CHAR_TO_PINYIN. */
export async function loadMandarinPinyinTable(): Promise<boolean> {
  if (lazyPinyinTable) return true;
  if (typeof fetch === 'undefined') return false;
  if (!lazyPinyinPromise) {
    lazyPinyinPromise = cachedFetchArrayBuffer(ENGINE_ASSET_PATHS.zhPinyinBin)
      .then((buf) => {
        lazyPinyinTable = parseZhPinyinBinary(buf);
        return lazyPinyinTable;
      })
      .catch(() => {
        lazyPinyinPromise = null;
        return null;
      });
  }
  const loaded = await lazyPinyinPromise;
  return loaded !== null;
}

export function lookupLazyHanziPinyin(ch: string): string | null {
  if (!lazyPinyinTable) return null;
  const cp = ch.codePointAt(0);
  if (cp === undefined) return null;
  for (const r of lazyPinyinTable.ranges) {
    if (cp >= r.start && cp < r.start + r.count) {
      const idx = cp - r.start;
      const id = r.low[idx] | (((r.high[idx >> 3] >> (idx & 7)) & 1) << 8);
      return id > 0 ? (lazyPinyinTable.syllables[id - 1] ?? null) : null;
    }
  }
  return null;
}

export function hasHanzi(text: string): boolean {
  return HANZI_RE.test(text);
}

export function hasKana(text: string): boolean {
  return KANA_RE.test(text);
}

export function hasUnknownHanzi(text: string): boolean {
  for (const ch of text) {
    if (HANZI_RE.test(ch) && !CHAR_TO_PINYIN[ch] && !lookupLazyHanziPinyin(ch)) {
      return true;
    }
  }
  return false;
}

// Multi-character Mandarin overrides (handles tone sandhi & common lyric words)
const ZH_PHRASE_PINYIN: Record<string, string[]> = {
  谢谢: ['xie', 'xie'],
  睡觉: ['shui', 'jiao'],
  长大: ['zhang', 'da'],
  成长: ['cheng', 'zhang'],
  银行: ['yin', 'hang'],
  重新: ['chong', 'xin'],
  重来: ['chong', 'lai'],
  中国: ['zhong', 'guo'],
  请问: ['qing', 'wen'],
  对不起: ['dui', 'bu', 'qi'],
  没关系: ['mei', 'guan', 'xi'],
  再见: ['zai', 'jian'],
  你好: ['ni', 'hao'],
  早上好: ['zao', 'shang', 'hao'],
  晚安: ['wan', 'an'],
  月亮: ['yue', 'liang'],
  代表: ['dai', 'biao'],
  我们: ['wo', 'men'],
  你们: ['ni', 'men'],
  他们: ['ta', 'men'],
  她们: ['ta', 'men'],
  朋友: ['peng', 'you'],
  喜欢: ['xi', 'huan'],
  知道: ['zhi', 'dao'],
  什么: ['shen', 'me'],
  怎么: ['zen', 'me'],
  为什么: ['wei', 'shen', 'me'],
  因为: ['yin', 'wei'],
  所以: ['suo', 'yi'],
  如果: ['ru', 'guo'],
  虽然: ['sui', 'ran'],
  但是: ['dan', 'shi'],
  不要: ['bu', 'yao'],
  可以: ['ke', 'yi'],
  没有: ['mei', 'you'],
  不是: ['bu', 'shi'],
  一直: ['yi', 'zhi'],
  一起: ['yi', 'qi'],
  永远: ['yong', 'yuan'],
  世界: ['shi', 'jie'],
  时间: ['shi', 'jian'],
  今天: ['jin', 'tian'],
  明天: ['ming', 'tian'],
  昨天: ['zuo', 'tian'],
  现在: ['xian', 'zai'],
  快乐: ['kuai', 'le'],
  幸福: ['xing', 'fu'],
  离开: ['li', 'kai'],
  回来: ['hui', 'lai'],
  等待: ['deng', 'dai'],
  回忆: ['hui', 'yi'],
  孤独: ['gu', 'du'],
  眼泪: ['yan', 'lei'],
  微笑: ['wei', 'xiao'],
  梦想: ['meng', 'xiang'],
  温柔: ['wen', 'rou'],
  天空: ['tian', 'kong'],
  星星: ['xing', 'xing'],
  阳光: ['yang', 'guang'],
  大海: ['da', 'hai'],
  冬天: ['dong', 'tian'],
  夏天: ['xia', 'tian'],
  春天: ['chun', 'tian'],
  秋天: ['qiu', 'tian'],
  故事: ['gu', 'shi'],
  音乐: ['yin', 'yue'],
  唱歌: ['chang', 'ge'],
};

// Compact high-frequency Mandarin character -> Pinyin dictionary grouped by syllable for maintainability
const PINYIN_TO_HANZI_GROUPS: [string, string][] = [
  ['wo', '我握'],
  ['ni', '你泥逆拟呢'],
  ['ta', '他她它塔踏'],
  ['men', '们门闷'],
  ['de', '的得地德'],
  ['le', '了乐勒'],
  ['ma', '吗妈马骂麻嘛'],
  ['ba', '吧把爸八巴罢'],
  ['ne', '呢'],
  ['a', '啊阿'],
  ['ya', '呀压牙亚雅'],
  ['la', '啦拉辣蓝蜡'],
  ['ai', '爱哀挨矮'],
  ['an', '安暗按岸'],
  ['ang', '昂'],
  ['ao', '傲奥熬'],
  ['bai', '白百败拜'],
  ['ban', '半办班般板伴'],
  ['bang', '帮邦棒榜'],
  ['bao', '抱保包宝报暴'],
  ['bei', '被北悲背杯贝辈'],
  ['ben', '本奔笨'],
  ['bi', '比必闭笔鼻避币'],
  ['bian', '边变遍便编'],
  ['biao', '表标'],
  ['bie', '别'],
  ['bing', '冰并病兵'],
  ['bo', '波伯博播'],
  ['bu', '不步部布补捕'],
  ['cai', '才彩菜猜采'],
  ['can', '参残惨'],
  ['cang', '藏苍仓'],
  ['cao', '草操'],
  ['ce', '测策侧'],
  ['ceng', '曾层'],
  ['cha', '茶差查插察'],
  ['chan', '产颤'],
  ['chang', '唱长常场肠尝'],
  ['chao', '超朝潮吵炒'],
  ['che', '车彻扯'],
  ['chen', '沉尘晨称臣'],
  ['cheng', '成城程承诚乘'],
  ['chi', '吃迟持池尺赤'],
  ['chong', '重冲充虫宠'],
  ['chou', '愁抽丑臭'],
  ['chu', '出初处除楚触'],
  ['chuan', '穿船传串'],
  ['chuang', '窗床创闯'],
  ['chui', '吹垂'],
  ['chun', '春纯唇'],
  ['ci', '次词此辞刺'],
  ['cong', '从聪匆'],
  ['cuo', '错措'],
  ['da', '大打达答搭'],
  ['dai', '代带待戴袋呆'],
  ['dan', '但单担淡蛋弹'],
  ['dang', '当党挡荡'],
  ['dao', '到道倒刀岛导'],
  ['deng', '等灯登'],
  ['di', '第低底敌递帝弟'],
  ['dian', '点电店典'],
  ['diao', '掉调吊雕'],
  ['die', '跌蝶叠'],
  ['ding', '定顶订盯'],
  ['dong', '懂动东冬洞'],
  ['dou', '都斗抖豆'],
  ['du', '独读度毒渡赌'],
  ['duan', '断短段端'],
  ['dui', '对队兑'],
  ['dun', '顿盾蹲'],
  ['duo', '多朵躲夺'],
  ['e', '恶饿额鹅'],
  ['en', '恩'],
  ['er', '而儿二耳尔'],
  ['fa', '发法罚乏'],
  ['fan', '烦翻反饭犯凡繁'],
  ['fang', '放方房防访芳'],
  ['fei', '飞非费肥废'],
  ['fen', '分份粉纷'],
  ['feng', '风封疯丰峰逢'],
  ['fu', '服福复付父负富副浮'],
  ['gai', '该改盖概'],
  ['gan', '感敢干甘赶肝'],
  ['gang', '刚钢港岗'],
  ['gao', '高告搞糕'],
  ['ge', '歌个各格哥割革'],
  ['gei', '给'],
  ['gen', '跟根'],
  ['geng', '更耕'],
  ['gong', '工公功共供宫'],
  ['gou', '够狗勾构购'],
  ['gu', '孤故古固顾鼓骨'],
  ['gua', '挂刮瓜寡'],
  ['guai', '怪乖拐'],
  ['guan', '关观官管惯馆'],
  ['guang', '光广逛'],
  ['gui', '归贵鬼规轨跪'],
  ['guo', '国过果锅'],
  ['hai', '海还害孩'],
  ['han', '寒喊含汗汉旱'],
  ['hang', '行航'],
  ['hao', '好号毫豪'],
  ['he', '和喝合河何核盒贺'],
  ['hei', '黑'],
  ['hen', '很恨狠痕'],
  ['heng', '横恒'],
  ['hong', '红洪虹宏'],
  ['hou', '后候厚猴喉'],
  ['hu', '呼湖护忽户互乎狐'],
  ['hua', '花话画华化滑划'],
  ['huai', '坏怀徊'],
  ['huan', '欢换还环缓幻唤'],
  ['huang', '黄慌皇荒晃谎'],
  ['hui', '回会灰挥悔毁辉汇'],
  ['hun', '婚混魂昏'],
  ['huo', '火活或获货伙'],
  ['ji', '机记几己寄及极急集级计季迹寂寄'],
  ['jia', '家加假价架驾嫁'],
  ['jian', '见间件坚减简检肩渐建剑'],
  ['jiang', '将讲江奖降'],
  ['jiao', '叫教交角脚骄觉校'],
  ['jie', '界接节借姐解街结洁'],
  ['jin', '今进近金尽紧禁仅'],
  ['jing', '经静精惊京景镜竟净'],
  ['jiu', '就久九酒救究旧'],
  ['ju', '局举句巨具聚距拒'],
  ['juan', '卷捐圈'],
  ['jue', '觉决绝'],
  ['jun', '军均君俊'],
  ['kai', '开凯'],
  ['kan', '看砍刊'],
  ['kang', '康抗扛'],
  ['kao', '靠考烤'],
  ['ke', '可刻客课科颗渴克'],
  ['ken', '肯'],
  ['kong', '空控恐孔'],
  ['kou', '口扣'],
  ['ku', '哭苦库酷'],
  ['kua', '夸跨'],
  ['kuai', '快块筷'],
  ['kuan', '宽款'],
  ['kuang', '况狂框矿'],
  ['kui', '亏愧'],
  ['kun', '困昆'],
  ['kuo', '阔扩'],
  ['lai', '来莱'],
  ['lan', '蓝懒烂拦篮览'],
  ['lang', '浪狼朗廊'],
  ['lao', '老劳牢'],
  ['lei', '泪累类雷'],
  ['leng', '冷'],
  ['li', '里离力立理礼李历丽励利例'],
  ['lian', '脸连恋练联怜莲'],
  ['liang', '亮两凉良量粮梁'],
  ['liao', '了聊料辽'],
  ['lie', '烈列裂'],
  ['lin', '林临邻淋'],
  ['ling', '零灵领令另铃'],
  ['liu', '流留六刘柳'],
  ['long', '龙隆笼'],
  ['lou', '楼漏露'],
  ['lu', '路录陆露鹿绿炉'],
  ['luan', '乱卵'],
  ['lue', '略'],
  ['lun', '论轮伦'],
  ['luo', '落罗洛络'],
  ['lv', '旅律绿虑率'],
  ['mai', '买卖迈麦埋'],
  ['man', '满慢漫曼'],
  ['mang', '忙茫盲'],
  ['mao', '猫毛帽貌冒'],
  ['mei', '没每美妹眉煤枚梅'],
  ['meng', '梦猛盟蒙'],
  ['mi', '迷密秘米蜜'],
  ['mian', '面棉免眠勉'],
  ['miao', '秒妙描庙'],
  ['mie', '灭'],
  ['min', '民敏'],
  ['ming', '明名命鸣'],
  ['mo', '摸模魔末漠默磨'],
  ['mou', '某谋'],
  ['mu', '母目木幕慕牧'],
  ['na', '那拿哪纳娜'],
  ['nan', '难男南'],
  ['nao', '闹脑恼'],
  ['nei', '内那'],
  ['neng', '能'],
  ['nian', '年念粘'],
  ['niang', '娘酿'],
  ['niao', '鸟尿'],
  ['nie', '捏'],
  ['nin', '您'],
  ['ning', '宁凝'],
  ['niu', '牛扭纽'],
  ['nong', '农浓弄'],
  ['nu', '努怒奴'],
  ['nuan', '暖'],
  ['nuo', '诺'],
  ['nv', '女'],
  ['ou', '偶欧'],
  ['pa', '怕爬趴'],
  ['pai', '拍排牌派'],
  ['pan', '盼判盘攀'],
  ['pang', '旁胖'],
  ['pao', '跑抛炮泡'],
  ['pei', '陪配佩赔'],
  ['pen', '喷盆'],
  ['peng', '朋碰捧棚膨'],
  ['pi', '皮疲脾匹批披'],
  ['pian', '片骗偏篇'],
  ['piao', '飘票漂'],
  ['pin', '品拼贫频'],
  ['ping', '平瓶评凭屏'],
  ['po', '破迫坡泼颇'],
  ['pu', '普铺扑朴葡'],
  ['qi', '起气期奇七其妻齐欺骑旗启'],
  ['qian', '前千钱浅签欠迁牵谦'],
  ['qiang', '强墙抢枪'],
  ['qiao', '桥悄敲巧翘'],
  ['qie', '切且'],
  ['qin', '亲琴勤侵'],
  ['qing', '请情清轻青晴庆倾'],
  ['qiong', '穷'],
  ['qiu', '秋求球'],
  ['qu', '去取曲区趣驱屈'],
  ['quan', '全权圈泉劝'],
  ['que', '却缺确雀'],
  ['qun', '群裙'],
  ['ran', '然燃染'],
  ['rang', '让'],
  ['rao', '绕扰'],
  ['re', '热惹'],
  ['ren', '人认任忍仁刃'],
  ['reng', '仍扔'],
  ['ri', '日'],
  ['rong', '容融荣'],
  ['rou', '柔肉'],
  ['ru', '如入软辱'],
  ['ruan', '软'],
  ['rui', '瑞锐'],
  ['run', '润'],
  ['ruo', '若弱'],
  ['sa', '洒撒'],
  ['sai', '赛塞'],
  ['san', '三散伞'],
  ['sang', '伤丧桑'],
  ['sao', '扫'],
  ['se', '色涩'],
  ['sen', '森'],
  ['sha', '沙杀傻纱'],
  ['shai', '晒'],
  ['shan', '山闪善伤衫扇'],
  ['shang', '上伤商赏尚'],
  ['shao', '少烧稍哨'],
  ['she', '舍社设射蛇涉'],
  ['shei', '谁'],
  ['shen', '深身神甚伸审慎'],
  ['sheng', '生声胜升省剩圣'],
  ['shi', '是时世事十实识使始士失诗试适式室示视势石'],
  ['shou', '手受收首守售瘦寿兽'],
  ['shu', '书数熟树输属束述舒鼠'],
  ['shua', '刷'],
  ['shuai', '帅衰摔甩'],
  ['shuan', '栓'],
  ['shuang', '双霜爽'],
  ['shui', '水谁睡税'],
  ['shun', '顺瞬'],
  ['shuo', '说硕'],
  ['si', '思死四似丝司私斯撕寺'],
  ['song', '送松宋颂'],
  ['sou', '搜'],
  ['su', '诉速素苏俗宿塑'],
  ['suan', '算酸'],
  ['sui', '岁随碎虽'],
  ['sun', '损孙'],
  ['suo', '所锁缩索'],
  ['tai', '太台态抬'],
  ['tan', '谈叹弹探坦贪'],
  ['tang', '躺糖汤堂唐'],
  ['tao', '逃套讨桃淘'],
  ['te', '特'],
  ['teng', '疼腾'],
  ['ti', '提题体替踢梯'],
  ['tian', '天甜填田添'],
  ['tiao', '跳条挑调'],
  ['tie', '铁贴'],
  ['ting', '听停庭挺厅'],
  ['tong', '同痛通童统铜'],
  ['tou', '头偷透投'],
  ['tu', '图突土涂吐兔徒'],
  ['tuan', '团'],
  ['tui', '退推腿'],
  ['tun', '吞'],
  ['tuo', '脱拖托妥'],
  ['wa', '挖瓦哇娃'],
  ['wai', '外歪'],
  ['wan', '晚完万玩弯碗顽'],
  ['wang', '望忘往王网亡'],
  ['wei', '为位微未味围唯维伟伪尾卫'],
  ['wen', '问温文闻稳吻'],
  ['weng', '嗡翁'],
  ['wu', '无五物舞雾误恶屋悟武午'],
  ['xi', '喜洗息西希吸惜戏细习系夕'],
  ['xia', '下夏吓瞎峡霞'],
  ['xian', '先现线显险仙鲜闲献县'],
  ['xiang', '想向像香响乡相项享箱'],
  ['xiao', '小笑消校效销晓'],
  ['xie', '谢写些鞋协斜血'],
  ['xin', '心新信辛欣薪'],
  ['xing', '行星醒兴姓幸性形型'],
  ['xiong', '兄胸雄熊'],
  ['xiu', '修休羞秀绣'],
  ['xu', '需许续虚须序'],
  ['xuan', '选宣悬旋'],
  ['xue', '学雪血削'],
  ['xun', '寻训迅讯询'],
  ['yan', '眼言演烟严颜研延盐验'],
  ['yang', '阳样养洋扬央痒'],
  ['yao', '要摇药咬腰遥邀'],
  ['ye', '也夜叶业野爷'],
  ['yi', '一以已意衣移依医亿易议义艺仪异疑'],
  ['yin', '因音阴引银印饮'],
  ['ying', '影应英迎赢营硬映'],
  ['yong', '永用拥勇涌'],
  ['you', '有又友由游右油邮优忧犹'],
  ['yu', '与雨语于鱼余遇育预欲玉域'],
  ['yuan', '远原愿圆院元源缘园'],
  ['yue', '月越约悦乐跃'],
  ['yun', '云运允晕韵'],
  ['za', '杂砸'],
  ['zai', '在再载'],
  ['zan', '赞暂'],
  ['zang', '脏葬'],
  ['zao', '早造糟噪'],
  ['ze', '责则择'],
  ['zen', '怎'],
  ['zeng', '增赠曾'],
  ['zha', '扎炸眨'],
  ['zhai', '摘窄债'],
  ['zhan', '站战展占沾'],
  ['zhang', '张长章掌丈账涨障'],
  ['zhao', '找照着招朝召赵'],
  ['zhe', '这着者折遮'],
  ['zhen', '真珍阵镇振针'],
  ['zheng', '正整争政证挣睁'],
  ['zhi', '只知之直指纸止支值至志治制质'],
  ['zhong', '中重种终钟众忠'],
  ['zhou', '周洲州舟骤'],
  ['zhu', '住主注助猪竹煮追'],
  ['zhua', '抓'],
  ['zhuan', '转专砖赚'],
  ['zhuang', '装撞状壮庄'],
  ['zhui', '追坠'],
  ['zhun', '准'],
  ['zhuo', '桌捉着'],
  ['zi', '自字子紫仔资姿'],
  ['zong', '总纵宗踪'],
  ['zou', '走奏'],
  ['zu', '足组族阻祖租'],
  ['zuan', '钻'],
  ['zui', '最嘴醉罪'],
  ['zun', '尊遵'],
  ['zuo', '做作坐昨左座'],
];

/** Characters listed under more than one syllable above: the reading that songs use most. */
const CHAR_TO_PINYIN: Record<string, string> = {
  呢: 'ne', 那: 'na', 还: 'hai', 行: 'xing', 觉: 'jue', 着: 'zhe', 重: 'zhong', 谁: 'shui', 伤: 'shang',
  追: 'zhui', 蓝: 'lan', 绿: 'lv', 软: 'ruan', 血: 'xue', 露: 'lu', 圈: 'quan', 校: 'xiao', 恶: 'e',
  曾: 'ceng', 称: 'cheng',
};
for (const [py, chars] of PINYIN_TO_HANZI_GROUPS) {
  for (const ch of chars) {
    if (!CHAR_TO_PINYIN[ch]) {
      CHAR_TO_PINYIN[ch] = py;
    }
  }
}

const TONE_MARKS_MAP: Record<string, string> = {
  ā: 'a', á: 'a', ǎ: 'a', à: 'a',
  ē: 'e', é: 'e', ě: 'e', è: 'e',
  ī: 'i', í: 'i', ǐ: 'i', ì: 'i',
  ō: 'o', ó: 'o', ǒ: 'o', ò: 'o',
  ū: 'u', ú: 'u', ǔ: 'u', ù: 'u',
  ǖ: 'v', ǘ: 'v', ǚ: 'v', ǜ: 'v', ü: 'v',
};

function normalizePinyinAscii(raw: string): string {
  let out = '';
  for (const ch of raw.toLowerCase()) {
    out += TONE_MARKS_MAP[ch] ?? ch;
  }
  return out.replace(/[^a-z0-9]/g, '');
}

/**
 * Maps a single Mandarin Pinyin syllable to natural Indonesian reading
 * without tone marks (`zh->j`, `x->sy`, `q->ch`, `c->ts`, `ao->au`, `uo->wo`, `ie->ye`).
 */
export function pinyinSyllableToIndonesian(rawSyllable: string): string {
  const s = normalizePinyinAscii(rawSyllable).replace(/[1-5]/g, '');
  if (!s) return '';

  // Direct standalone y/w syllables
  if (s === 'ye' || s === 'ya' || s === 'yo' || s === 'yi' || s === 'yu') return s;
  if (s === 'yin' || s === 'ying' || s === 'you' || s === 'yong') return s;
  if (s === 'yan' || s === 'yang' || s === 'yun') return s;
  if (s === 'yao') return 'yau';
  if (s === 'yue') return 'ywe';
  if (s === 'yuan') return 'ywan';
  if (/^w/.test(s)) return s;

  let ini = '';
  let fin = s;

  if (s.startsWith('zh')) {
    ini = 'j';
    fin = s.slice(2);
  } else if (s.startsWith('ch')) {
    ini = 'ch';
    fin = s.slice(2);
  } else if (s.startsWith('sh')) {
    ini = 'sy';
    fin = s.slice(2);
  } else if (s.startsWith('x')) {
    ini = 'sy';
    fin = s.slice(1);
  } else if (s.startsWith('q')) {
    ini = 'ch';
    fin = s.slice(1);
  } else if (s.startsWith('c')) {
    ini = 'ts';
    fin = s.slice(1);
  } else if (/^[bpmfdtnlgkhjzrs]/.test(s)) {
    ini = s[0];
    fin = s.slice(1);
  }

  // Convert Pinyin finals cleanly for Indonesian orthography
  if (fin === 'iao') fin = 'yau';
  else if (fin === 'ian') fin = 'yan';
  else if (fin === 'iang') fin = 'yang';
  else if (fin === 'iong') fin = 'yong';
  else if (fin === 'ia') fin = 'ya';
  else if (fin === 'iu') fin = 'yu';
  else if (fin === 'ie') fin = 'ye';
  else if (fin === 'ao') fin = 'au';
  else if (fin === 'ui') fin = 'wei';
  else if (fin === 'uo') fin = 'wo';
  else if (fin === 'uai') fin = 'wai';
  else if (fin === 'uan') fin = 'wan';
  else if (fin === 'uang') fin = 'wang';
  else if (fin === 'ua') fin = 'wa';
  else if (fin === 'v' || fin === 've' || fin === 'van' || fin === 'vn') {
    if (ini === 'l' || ini === 'n') {
      fin = fin === 'v' ? 'yu' : fin === 've' ? 'ywe' : 'yu';
    } else {
      fin = fin.replace(/^v/, 'u');
    }
  } else if (fin === 'ue') {
    fin = 'we';
  }

  // Prevent doubled `yy` after palatal `sy` (`xie -> syye -> sye`)
  let combined = `${ini}${fin}`;
  if (combined.startsWith('syy')) {
    combined = `sy${combined.slice(3)}`;
  }

  return combined;
}

const ESPEAK_INITIALS: Record<string, string> = {
  p: 'b', ph: 'p', t: 'd', th: 't', k: 'g', kh: 'k', m: 'm', n: 'n', l: 'l', f: 'f', s: 's',
  'χ': 'h', 'ʐ': 'r', 'ts.': 'zh', 'ts.h': 'ch', 's.': 'sh', ts: 'z', tsh: 'c', 'tɕ': 'j', 'tɕh': 'q', 'ɕ': 'x',
};

const ESPEAK_FINALS: Record<string, string> = {
  'ɑ': 'a', a: 'a', ai: 'ai', 'ɑu': 'ao', ei: 'ei', ou: 'ou', o: 'o', 'o-': 'e', 'ə': 'e', 'ər': 'er',
  i: 'i', 'i.': 'i', 'i̪': 'i', 'iɑ': 'ia', 'iɛ': 'ie', iou: 'iu', u: 'u', ua: 'ua', uo: 'uo', uai: 'uai',
  uei: 'ui', 'uə': 'ue', 'onɡ': 'ong', y: 'v', 'yɛ': 've', 'yæ': 'va', 'yə': 'v', yi: 'v',
};

/**
 * Splits eSpeak `cmn` output into syllables. Spaces are not enough: `j_i5_p_ˈei5` (一杯) has none.
 * Each syllable has one vowel phone; `n` and `ŋ` after it belong to it unless a vowel or glide follows.
 */
function splitEspeakSyllables(ipa: string): string[][] {
  const phones = ipa
    .replace(/\([a-z-]+\)/g, '')
    .split('_')
    .map((phone) => phone.replace(/[ˈˌ]|[1-5ɜ]+$/g, ''))
    .filter(Boolean);
  const isVowel = (phone: string | undefined) => phone !== undefined && phone in ESPEAK_FINALS;
  const out: string[][] = [];
  let current: string[] = [];
  let hasVowel = false;
  phones.forEach((phone, i) => {
    const next = phones[i + 1];
    const opensNext = isVowel(next) || next === 'j' || next === 'w';
    const isCoda = hasVowel && (phone === 'ŋ' || (phone === 'n' && !opensNext));
    if (hasVowel && !isCoda) {
      out.push(current);
      current = [];
      hasVowel = false;
    }
    current.push(phone);
    if (isVowel(phone)) hasVowel = true;
  });
  if (current.length > 0) out.push(current);
  return out;
}

/** One syllable, e.g. `kh ɑ` or `tɕ iɛ n`, as Pinyin. Null when it is not Mandarin. */
function espeakSyllableToPinyin(syllable: string[]): string | null {
  const phones = [...syllable];
  const initial = ESPEAK_INITIALS[phones[0]] !== undefined ? ESPEAK_INITIALS[phones.shift()!] : '';
  const glide = phones[0] === 'j' || phones[0] === 'w' ? phones.shift()! : '';
  const nucleus = ESPEAK_FINALS[phones.shift() ?? ''];
  if (nucleus === undefined || phones.length > 1) return null;
  const coda = phones[0] === 'ŋ' ? 'ng' : phones[0] === 'n' ? 'n' : '';
  if (phones.length === 1 && !coda) return null;

  let final = nucleus + coda;
  if (final === 'ien') final = 'ian';
  if (final === 'uen') final = 'un';

  if (initial) {
    if (glide === 'j') final = `i${final}`;
    if (glide === 'w' && !final.startsWith('u')) final = `u${final}`;
    if (final === 'uei') final = 'ui';
    if (final === 'uen') final = 'un';
    // Pinyin writes ü as u after j, q and x.
    return initial + (/^[jqx]$/.test(initial) ? final.replace(/^v/, 'u') : final);
  }
  if (glide === 'j') {
    if (final.startsWith('v')) return `yu${final.slice(1)}`;
    if (final === 'iu') return 'you';
    return /^i(?:n|ng)?$/.test(final) ? `y${final}` : `y${final.replace(/^i/, '')}`;
  }
  if (glide === 'w') {
    if (final === 'un') return 'wen';
    return final === 'u' ? 'wu' : `w${final.replace(/^u/, '')}`;
  }
  return final;
}

/** Readings eSpeak worked out for words with characters outside the table below. */
const learnedPinyin = new Map<string, string[]>();

/** Stores the eSpeak `cmn` result for `text`, so every reading and script uses the same syllables. */
export function learnMandarinReading(text: string, espeakIpa: string): void {
  const chars = [...text];
  const heard = splitEspeakSyllables(espeakIpa).map(espeakSyllableToPinyin);
  const aligned = heard.length === chars.length;
  const syllables = aligned
    ? chars.map((ch, i) => heard[i] ?? CHAR_TO_PINYIN[ch] ?? null)
    : heard;
  const known = syllables.filter((s): s is string => Boolean(s));
  if (known.length > 0) learnedPinyin.set(text, known);
}

/**
 * Extracts normalized unaccented Pinyin syllables from Mandarin Hanzi or whitespace-separated Pinyin.
 */
export function extractMandarinPinyinSyllables(text: string): string[] | null {
  if (!hasHanzi(text)) {
    return text
      .split(/\s+/)
      .map((item) => normalizePinyinAscii(item).replace(/[1-5]/g, ''))
      .filter(Boolean);
  }

  const learned = learnedPinyin.get(text);
  if (learned) return learned;

  const syllables: string[] = [];
  let idx = 0;

  while (idx < text.length) {
    let matched = false;
    for (const len of [3, 2]) {
      const sub = text.slice(idx, idx + len);
      const phrasePy = ZH_PHRASE_PINYIN[sub];
      if (phrasePy) {
        for (const s of phrasePy) {
          const clean = normalizePinyinAscii(s).replace(/[1-5]/g, '');
          if (clean) syllables.push(clean);
        }
        idx += len;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    const ch = text[idx];
    const charPy = CHAR_TO_PINYIN[ch] ?? lookupLazyHanziPinyin(ch);
    if (charPy) {
      syllables.push(normalizePinyinAscii(charPy).replace(/[1-5]/g, ''));
    } else if (HANZI_RE.test(ch)) {
      return null;
    }
    idx += 1;
  }

  return syllables.length > 0 ? syllables : null;
}

function pinyinSyllableToIpaTokens(syllable: string): string[] {
  const s = normalizePinyinAscii(syllable).replace(/[1-5]/g, '');
  if (!s) return [];

  if (s === 'ye') return ['j', 'ɛ'];
  if (s === 'ya') return ['j', 'a'];
  if (s === 'yo') return ['j', 'o'];
  if (s === 'yi') return ['i'];
  if (s === 'yu') return ['y'];
  if (s === 'yin') return ['i', 'n'];
  if (s === 'ying') return ['i', 'ŋ'];
  if (s === 'you') return ['j', 'oʊ'];
  if (s === 'yong') return ['j', 'ʊ', 'ŋ'];
  if (s === 'yan') return ['j', 'ɛ', 'n'];
  if (s === 'yang') return ['j', 'a', 'ŋ'];
  if (s === 'yao') return ['j', 'aʊ'];
  if (s === 'yue') return ['ɥ', 'e'];
  if (s === 'yuan') return ['ɥ', 'ɛ', 'n'];
  if (s === 'yun') return ['y', 'n'];

  let ini = '';
  let fin = s;
  let apic = false;
  if (s.startsWith('zh')) {
    ini = 'tʂ';
    fin = s.slice(2);
    apic = true;
  } else if (s.startsWith('ch')) {
    ini = 'tʂʰ';
    fin = s.slice(2);
    apic = true;
  } else if (s.startsWith('sh')) {
    ini = 'ʂ';
    fin = s.slice(2);
    apic = true;
  } else if (s.startsWith('r') && s.length > 1) {
    ini = 'ɻ';
    fin = s.slice(1);
    apic = true;
  } else if (s.startsWith('z')) {
    ini = 'ts';
    fin = s.slice(1);
    apic = true;
  } else if (s.startsWith('c')) {
    ini = 'tsʰ';
    fin = s.slice(1);
    apic = true;
  } else if (s.startsWith('s')) {
    ini = 's';
    fin = s.slice(1);
    apic = true;
  } else if (s.startsWith('j')) {
    ini = 'tɕ';
    fin = s.slice(1);
  } else if (s.startsWith('q')) {
    ini = 'tɕʰ';
    fin = s.slice(1);
  } else if (s.startsWith('x')) {
    ini = 'ɕ';
    fin = s.slice(1);
  } else if (s.startsWith('w')) {
    ini = 'w';
    fin = s.slice(1);
  } else if (/^[bpmfdtnlgkh]/.test(s)) {
    const ch = s[0];
    ini =
      ch === 'p'
        ? 'pʰ'
        : ch === 'b'
          ? 'p'
          : ch === 't'
            ? 'tʰ'
            : ch === 'd'
              ? 't'
              : ch === 'k'
                ? 'kʰ'
                : ch === 'g'
                  ? 'k'
                  : ch === 'h'
                    ? 'x'
                    : ch;
    fin = s.slice(1);
  }

  const out: string[] = [];
  if (ini) out.push(ini);

  if (apic && fin === 'i') {
    out.push('ɯ');
    return out;
  }
  if (fin === 'e' && !s.startsWith('j') && !s.startsWith('y')) {
    out.push('ɤ');
    return out;
  }
  if (fin === 'ao') {
    out.push('aʊ');
    return out;
  }
  if (fin === 'ai') {
    out.push('aɪ');
    return out;
  }
  if (fin === 'ei') {
    out.push('eɪ');
    return out;
  }
  if (fin === 'ou') {
    out.push('oʊ');
    return out;
  }
  if (fin === 'ui') {
    out.push('w', 'eɪ');
    return out;
  }
  if (fin === 'iu') {
    out.push('j', 'oʊ');
    return out;
  }
  if (fin === 'uo') {
    out.push('w', 'o');
    return out;
  }
  if (fin === 'iao') {
    out.push('j', 'aʊ');
    return out;
  }
  if (fin === 'ian') {
    out.push('j', 'ɛ', 'n');
    return out;
  }
  if (fin === 'iang') {
    out.push('j', 'a', 'ŋ');
    return out;
  }
  if (fin === 'ie') {
    out.push('j', 'e');
    return out;
  }
  if (fin === 'iong') {
    out.push('j', 'ʊ', 'ŋ');
    return out;
  }
  if (fin === 'ang' || fin === 'ong' || fin === 'eng' || fin === 'ing') {
    const v = fin === 'eng' ? 'ə' : fin === 'ong' ? 'ʊ' : fin[0];
    out.push(v, 'ŋ');
    return out;
  }
  if (fin === 'en') {
    out.push('ə', 'n');
    return out;
  }
  if (fin === 'v' || fin === 'u') {
    out.push((ini === 'tɕ' || ini === 'tɕʰ' || ini === 'ɕ') ? 'y' : 'u');
    return out;
  }
  for (const ch of fin) {
    out.push(ch === 'g' ? 'ŋ' : ch === 'v' ? 'y' : ch);
  }
  return out;
}

export function chineseWordToIpa(text: string): string {
  const sylls = extractMandarinPinyinSyllables(text);
  if (!sylls) return '';
  return sylls.flatMap(pinyinSyllableToIpaTokens).join('_');
}

/**
 * Converts Mandarin Hanzi (or tone-marked Pinyin) into clean space-separated Indonesian reading.
 */
export function chineseWordToEasyLyrics(
  text: string,
  readingStyle: ReadingStyle = 'santai'
): string {
  const pinyinSylls = extractMandarinPinyinSyllables(text);
  if (pinyinSylls) {
    const mapped = pinyinSylls.map(pinyinSyllableToIndonesian).filter(Boolean);
    return readingStyle === 'santai' ? mapped.join(' ') : mapped.join('');
  }

  return text;
}
