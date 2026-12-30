/**
 * 周公解梦 · 意象检索与本地解梦算法（纯函数/引擎，不依赖 DOM 与存储）
 *
 * 解决原算法问题：
 * 1. 标题/摘要/正文含大量「是什么意思？好不好？」与网站 SEO 广告前缀，原样索引污染检索与 AI 上下文；
 * 2. 分词只做单字+二字滑窗，「梦见」成为全库通用高分词，噪声淹没真实意象；
 * 3. 缺少同义词扩展与多意象覆盖度评估，组合梦境匹配差；
 * 4. 无本地综合解梦能力（未配置 AI 时无法解梦），AI 提示词也只塞单条脏正文。
 */

import type { DreamCategory, DreamEntry } from "./dream";

export interface CleanDreamText {
  /** 去掉「梦见」「是什么意思？好不好？」后的核心短语，如「蛇在水里游」「爱人 恋人」 */
  corePhrase: string;
  /** 适合界面展示的干净标题，如「梦见爱人 · 恋人」 */
  cleanTitle: string;
  /** 拆分后的别名列表（含主核心词），如 ["爱人","恋人"] */
  aliases: string[];
  /** 从正文中提取的干净释义摘要（不含网站话术） */
  summary: string;
  /** 去除 SEO 前言与站点水印后的干净正文（保留梦境解说/心理分析段落） */
  body: string;
}

const SEO_LINE_PATTERNS = [
  /周公解梦网/i,
  /jiemengwang/i,
  /精心整理/,
  /有现实的影响和反应/,
  /编辑为您/,
  /www\./i,
];

function stripTitleBoilerplate(title: string): string {
  return title
    .replace(/^#{1,6}\s*/, "")
    .replace(/(?:是什么意思|是什么意思？|是什么意思\?)[？?]?\s*好不好[？?]?\s*$/, "")
    .replace(/是什么意思[？?]?$/g, "")
    .replace(/[？?]\s*$/, "")
    .trim();
}

function isBoilerplateParagraph(p: string): boolean {
  const t = p.trim();
  if (!t) return true;
  if (SEO_LINE_PATTERNS.some((re) => re.test(t))) return true;
  if (/^#{1,6}\s*梦见[^\n]{0,30}$/.test(t)) return true;
  if (/梦见.{1,30}是什么意思[？?]\s*做梦梦见/.test(t)) return true;
  // 纯栏目引导行（如「心理学解梦梦见老鹰」「周公解梦」），保留其下具体的梦境解说/心理分析段落
  if (/^(心理学解梦|传统周公解梦|周公解梦|梦境解析|案例分析)(梦见.{1,25})?$/.test(t)) return true;
  return false;
}

export function cleanDreamBody(content: string): string {
  if (!content) return "";
  const rawParas = content.replace(/\r\n?/g, "\n").split(/\n{2,}/);
  const kept: string[] = [];
  for (const raw of rawParas) {
    const p = raw.trim();
    if (!p || isBoilerplateParagraph(p)) continue;
    // 跳过与标题重复的纯问句行
    if (/^梦见.{1,30}是什么意思[？?].{0,4}好不好[？?]$/.test(p)) continue;
    kept.push(p);
  }
  return kept.join("\n\n");
}

function makeSummaryFromBody(body: string, maxLen = 116): string {
  const paras = body.split("\n\n").map((s) => s.trim()).filter(Boolean);
  if (!paras.length) return "";
  // 优先取前两个非标题释义段落拼接，遇到 。！； 就近收尾
  const combined = (paras.length > 1 ? `${paras[0]} ${paras[1]}` : paras[0]).replace(/\s+/g, " ").trim();
  if (combined.length <= maxLen) return combined;
  const slice = combined.slice(0, maxLen);
  const lastStop = Math.max(slice.lastIndexOf("。"), slice.lastIndexOf("！"), slice.lastIndexOf("；"));
  if (lastStop >= Math.floor(maxLen * 0.45)) return slice.slice(0, lastStop + 1);
  return slice.trimEnd() + "…";
}

export function cleanDreamEntryText(entry: Pick<DreamEntry, "title" | "summary" | "content">): CleanDreamText {
  const stripped = stripTitleBoilerplate(entry.title || "梦境");
  const corePhrase = stripped.replace(/^梦见\s*/, "").trim() || stripped;
  const aliasesRaw = corePhrase
    .split(/[\s、，,·/|]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const aliases = Array.from(new Set(aliasesRaw.length ? aliasesRaw : [corePhrase]));
  const cleanTitle = aliases.length > 1
    ? `梦见${aliases.join(" · ")}`
    : corePhrase.startsWith("梦见")
      ? corePhrase
      : `梦见${corePhrase}`;
  const body = cleanDreamBody(entry.content || "");
  let summary = makeSummaryFromBody(body);
  if (!summary && entry.summary && !SEO_LINE_PATTERNS.some((re) => re.test(entry.summary))) {
    summary = entry.summary.trim().slice(0, 116);
  }
  return { corePhrase, cleanTitle, aliases, summary, body };
}

/** 常见梦象领域词典补充词（与资料库别名合并成分词词典） */
const DOMAIN_LEXICON = [
  "蛇", "蟒蛇", "大蛇", "小蛇", "白蛇", "青蛇", "水", "河水", "江水", "湖水", "海水", "洪水", "大水", "清水", "浑水", "雨水", "海水", "井", "井里", "水井", "池塘", "水池", "游泳", "游水", "游", "水里", "落水", "溺水", "淹", "渡河",
  "飞", "飞翔", "飞行", "飞起来", "飞上天", "飞走", "天空", "空中", "上天", "神仙", "云", "云彩", "云里", "飞机", "飞机场", "小鸟", "鸟", "凤凰", "龙", "龙凤", "虎", "老虎", "狮子", "狼", "狗", "狗咬", "猫", "老鼠", "兔子", "马", "牛", "羊", "猪", "鸡", "鸭", "鱼", "大鱼", "小鱼", "钓鱼", "抓鱼", "吃鱼", "金鱼",
  "牙齿", "牙", "掉牙", "牙掉", "掉牙齿", "拔牙", "补牙", "牙疼", "牙痛", "门牙", "大牙", "血", "流血", "出血", "吐血", "受伤", "伤口", "血光", "手术", "医院", "生病", "病", "吃药", "医生", "护士",
  "死人", "死", "死亡", "去世", "逝世", "棺材", "坟墓", "墓地", "墓碑", "葬礼", "出殡", "鬼魂", "鬼", "鬼怪", "妖怪", "魔鬼", "菩萨", "佛", "佛祖", "观音", "神仙", "庙", "寺庙", "烧香", "拜佛",
  "火", "大火", "着火", "火灾", "放火", "救火", "烟", "烟雾", "爆炸", "雷", "雷电", "闪电", "打雷", "下雨", "大雨", "暴雨", "雨", "雪", "下雪", "大风", "风", "台风", "冰雹", "地震", "山", "高山", "爬山", "上山", "下山", "悬崖", "石头", "土", "泥土",
  "钱", "钱财", "金钱", "发财", "财富", "钞票", "人民币", "金子", "黄金", "金", "银子", "银", "珠宝", "宝石", "珍珠", "钻石", "玉", "玉石", "捡钱", "捡", "钱包", "红包", "偷钱", "借钱", "还钱", "欠钱", "发财",
  "结婚", "婚礼", "新娘", "新郎", "婚纱", "娶", "嫁", "出嫁", "订婚", "相亲", "恋爱", "情人", "恋人", "爱人", "老公", "老婆", "丈夫", "妻子", "男友", "女友", "男朋友", "女朋友", "出轨", "外遇", "离婚", "分手", "复合", "前任", "第三者",
  "怀孕", "有喜", "生孩子", "生小孩", "分娩", "难产", "流产", "婴儿", "宝宝", "孩子", "小孩", "儿童", "儿子", "女儿", "妈妈", "母亲", "爸爸", "父亲", "爷爷", "奶奶", "外公", "外婆", "兄弟", "姐妹", "亲戚", "家人", "亲人",
  "考试", "高考", "中考", "分数", "成绩", "落榜", "录取", "大学", "学校", "上学", "课堂", "教室", "老师", "校长", "同学", "作业", "写字", "读书", "迟到", "毕业",
  "工作", "上班", "下班", "加班", "失业", "辞职", "升职", "晋升", "调动", "面试", "领导", "老板", "同事", "开会", "出差", "生意", "店铺", "开店", "倒闭", "赚钱", "赔钱", "破产", "工资",
  "被追", "追", "追赶", "追杀", "追打", "逃跑", "逃走", "躲藏", "躲", "藏", "跑", "跑步", "走", "走路", "迷路", "找不到路", "找不到", "丢失", "丢了", "丢失东西", "被偷", "小偷", "偷", "抢劫",
  "打架", "打人", "吵架", "争吵", "骂人", "生气", "愤怒", "打人见血", "杀人", "被杀", "自杀", "刀", "刀子", "枪", "枪击", "枪杀", "砍", "砍人", "伤害",
  "房子", "房屋", "家", "家里", "房间", "卧室", "厨房", "厕所", "卫生间", "门", "窗户", "屋顶", "墙", "墙壁", "倒塌", "拆迁", "搬家", "乔迁", "新房", "装修", "盖房", "建房",
  "车", "汽车", "开车", "坐车", "坐车", "车祸", "撞车", "刹车", "翻车", "轮胎", "自行车", "电动车", "摩托车", "火车", "高铁", "地铁", "船", "轮船", "坐船", "开车", "自行车", "行李", "旅行", "旅游", "回家", "车站", "机场",
  "花", "开花", "鲜花", "梅花", "桃花", "莲花", "荷花", "菊花", "玫瑰花", "玫瑰", "树", "大树", "小树", "树林", "森林", "种树", "砍树", "竹子", "草", "草地", "果园", "水果", "苹果", "梨", "桃", "桃子", "葡萄", "西瓜", "橘子", "香蕉",
  "饭", "吃饭", "做饭", "食物", "肉", "猪肉", "鸡肉", "牛肉", "鱼", "面条", "饺子", "包子", "馒头", "米", "米饭", "粥", "汤", "酒", "喝酒", "醉酒", "茶", "喝茶", "水", "喝水",
  "衣服", "新衣", "穿衣服", "脱衣", "脱衣服", "裸体", "赤身", "鞋", "鞋子", "帽子", "裤子", "裙子", "镜", "镜子", "梳头", "头发", "白头发", "白发", "掉头发", "脱发", "剪头发", "理发", "洗澡", "洗脸", "刷牙", "洗手", "厕所", "大便", "小便", "粪便", "屎", "尿",
  "床", "睡觉", "醒来", "做梦", "失眠", "枕头", "被子", "灯", "灯光", "蜡烛", "太阳", "月亮", "星星", "星空", "流星", "彩虹", "日食", "月食", "天", "天空", "地", "大地", "黑洞", "宇宙",
  "唱歌", "跳舞", "唱歌跳舞", "音乐", "哭", "哭泣", "大哭", "流泪", "眼泪", "笑", "大笑", "开心", "高兴", "害怕", "恐惧", "惊吓", "惊醒", "噩梦", "焦虑", "紧张", "担心", "悲伤", "难过", "伤心", "孤独", "寂寞",
  "手", "脚", "腿", "头", "头发", "脸", "眼睛", "眼", "耳朵", "鼻子", "嘴", "嘴巴", "舌头", "牙齿", "喉咙", "脖子", "肩膀", "背", "腰", "肚子", "屁股", "乳房", "胸", "心脏", "肝", "肺", "肾", "胃", "肠子", "骨头", "指甲",
  "纸", "纸钱", "书", "书包", "笔", "钢笔", "手机", "电话", "电脑", "电视", "钥匙", "锁", "开门", "关门", "密码", "包", "箱子", "盒子", "镜子", "梳子", "伞", "雨伞", "雨衣", "鞋", "袜", "袜", "手套",
  "猪", "牛", "马", "羊", "鹿", "象", "大象", "猴子", "猴", "蛇", "蟒", "龙", "龟", "乌龟", "甲鱼", "鳖", "虾", "螃蟹", "蟹", "贝壳", "青蛙", "蛤蟆", "蝌蚪", "蜘蛛", "蝎子", "蜈蚣", "蜜蜂", "蜂", "蝴蝶", "蛾", "蚊子", "苍蝇", "蟑螂", "蚂蚁", "虫",
];

/** 同义词组：组内词可互相弱权重扩展（不互相覆盖原始精确词权重） */
const SYNONYM_GROUPS: string[][] = [
  ["飞", "飞翔", "飞行", "飞起来", "飞上天", "翱翔"],
  ["牙", "牙齿", "掉牙", "牙掉", "掉牙齿", "牙齿掉了", "牙掉了"],
  ["蛇", "蟒蛇", "蟒"],
  ["水", "大水", "洪水"],
  ["游", "游泳", "游水"],
  ["死", "死亡", "死人", "去世"],
  ["结婚", "婚礼", "娶亲", "出嫁"],
  ["怀孕", "有喜", "身孕"],
  ["孩子", "小孩", "儿童", "孩童"],
  ["钱", "钱财", "金钱", "钞票"],
  ["发财", "赚钱", "财运"],
  ["追", "追赶", "追逐", "被追"],
  ["追杀", "追打", "被追杀"],
  ["逃跑", "逃走", "逃离"],
  ["鬼", "鬼魂", "鬼怪"],
  ["考试", "高考", "考试测验"],
  ["工作", "上班", "工作事业"],
  ["老公", "丈夫"], ["老婆", "妻子"], ["男友", "男朋友"], ["女友", "女朋友"],
  ["情人", "恋人", "爱人"],
  ["妈妈", "母亲"], ["爸爸", "父亲"],
  ["家", "家里", "房子", "房屋"],
  ["搬家", "乔迁"],
  ["车", "汽车"], ["开车", "驾驶"],
  ["火", "大火", "火焰"],
  ["花", "鲜花"],
  ["狗", "犬"],
  ["猫", "猫咪"],
  ["鸟", "小鸟"],
  ["鱼", "鱼儿"],
  ["哭", "哭泣", "流泪"],
  ["笑", "大笑"],
  ["害怕", "恐惧", "害怕紧张", "受惊"],
  ["担心", "焦虑", "担忧"],
  ["生气", "愤怒", "发火"],
  ["迷路", "找不到路"],
  ["丢", "丢失", "遗失"],
  ["偷", "偷窃", "被偷"],
  ["吵架", "争吵", "争执"],
  ["打架", "斗殴"],
  ["杀人", "杀死"],
  ["血", "流血", "出血"],
  ["病", "生病", "疾病"],
  ["发烧", "发热"],
  ["头发", "发丝"], ["白头发", "白发"],
  ["大便", "屎", "粪便"], ["小便", "尿"],
  ["衣服", "衣裳"],
  ["镜子", "镜"],
  ["船", "轮船"],
  ["雨", "下雨"], ["雪", "下雪"], ["风", "刮风"], ["雷", "打雷"],
  ["山", "高山"], ["海", "大海"], ["河", "河流"],
];

const SYNONYM_INDEX = new Map<string, string[]>();
for (const group of SYNONYM_GROUPS) {
  for (const w of group) {
    const cur = SYNONYM_INDEX.get(w) ?? [];
    for (const other of group) {
      if (other !== w && !cur.includes(other)) cur.push(other);
    }
    SYNONYM_INDEX.set(w, cur);
  }
}

/** 停用/虚词：拆分片段时用空格隔开，避免前后词粘连，且不单独作为检索 token */
const STOP_PHRASES = [
  "昨晚", "昨夜", "今天凌晨", "今天早晨", "早上醒来", "睡梦里", "梦里", "梦中", "在梦里",
  "好不好", "什么意思", "代表什么", "预示什么", "预示着什么", "意味着什么", "有什么预兆", "什么预兆",
  "请问", "想问", "想知道", "帮我", "帮忙", "周公解梦", "解梦",
  "自己的", "自己", "我的", "我们", "你们", "他们", "她们",
  "一个", "一些", "有点", "一点", "非常", "特别", "然后", "后来", "接着", "突然", "忽然",
  "好像", "似乎", "仿佛", "感觉", "梦见自己",
];

const SEGMENT_SEPARATORS = /[\s，。！？、；：,.!?;:（）()【】\[\]「」『』""''—…~·\-]+/;
const SEGMENT_SPLIT_WORDS = /(?:的|了|着|过|和|跟|与|以及|还有|并且|之后|以后|时候|看到|看见|听到|变成)/g;

export const NOISE_SINGLE_TOKENS = new Set([
  "梦", "见", "做", "个", "些", "这", "那", "其", "什", "么",
  "在", "里", "中", "上", "下", "内", "外", "一", "二", "三", "两", "四", "五", "六", "七", "八", "九", "十",
  "又", "也", "后", "前", "去", "来", "会", "能", "要", "把", "被", "让", "给", "对", "从", "往", "还", "再",
]);

/** 基础单字/短符号：复合别名（如「很多钱」「飞起来」）命中时额外拆出基础子符号加权召回 */
const BASE_SUBSYMBOLS = new Set([
  "蛇", "水", "火", "雨", "雪", "风", "雷", "山", "河", "海", "云", "星", "月", "日", "花", "树", "草",
  "鱼", "鸟", "龙", "虎", "狗", "猫", "马", "牛", "羊", "猪", "鸡", "鼠", "兔", "虫", "蜂", "蝶", "龟", "船",
  "牙", "血", "钱", "财", "金", "银", "玉", "宝", "车", "船", "房", "屋", "门", "窗", "床", "灯", "镜", "伞",
  "刀", "枪", "书", "笔", "衣", "鞋", "帽", "饭", "米", "肉", "酒", "茶", "面", "桃", "梨", "果",
  "死", "鬼", "佛", "神", "仙", "坟", "棺", "庙", "飞", "游", "跑", "走", "追", "逃", "躲", "哭", "笑",
  "打", "杀", "咬", "砍", "烧", "偷", "捡", "抢", "丢", "掉", "断", "生", "嫁", "娶", "病", "伤",
]);

const EMOTION_STOP_WORDS = new Set([
  "害怕", "恐惧", "焦虑", "担心", "紧张", "不安", "开心", "高兴", "快乐", "兴奋", "激动",
  "悲伤", "难过", "伤心", "痛苦", "生气", "愤怒", "烦躁", "奇怪", "疑惑", "迷茫", "轻松", "舒服", "安心", "无助",
]);

function isCjkText(s: string): boolean {
  return /^[一-龥]+$/.test(s);
}

export interface TokenWeight {
  text: string;
  weight: number;
  origin: "exact" | "synonym" | "fallback";
}

export interface ParsedQuery {
  rawClean: string;
  phrase: string;
  tokens: TokenWeight[];
  /** 主要用于意象拆解的核心词（不含同义扩展词与噪声单字） */
  symbols: string[];
}

export function tokenizeDreamQuery(text: string, lexicon: Set<string>): ParsedQuery {
  let s = (text || "").toLowerCase().trim();
  if (!s) return { rawClean: "", phrase: "", tokens: [], symbols: [] };

  s = s.replace(/(?:昨晚|昨夜|昨天夜里|夜里|半夜)?\s*(?:我)?\s*(?:做梦)?\s*(?:梦见|梦到|梦見|梦着了|梦着)/g, " ");
  for (const p of STOP_PHRASES) {
    if (s.includes(p)) s = s.split(p).join(" ");
  }
  s = s.replace(SEGMENT_SPLIT_WORDS, " ").replace(/[的地得呢吗吧啊呀哦]/g, " ");

  const segments = s.split(SEGMENT_SEPARATORS).map((x) => x.trim()).filter(Boolean);
  const tokenMap = new Map<string, TokenWeight>();
  const symbols: string[] = [];
  const addToken = (t: string, weight: number, origin: TokenWeight["origin"]) => {
    if (!t) return;
    const prev = tokenMap.get(t);
    if (!prev || prev.weight < weight) tokenMap.set(t, { text: t, weight, origin });
  };

  const maxWordLen = 7;
  for (const segRaw of segments) {
    const seg = segRaw.replace(/^在(?=[一-龥])/, "");
    if (!seg) continue;
    if (!isCjkText(seg)) {
      if (/^[a-z0-9]{2,20}$/.test(seg)) addToken(seg, 0.8, "exact");
      continue;
    }
    const chars = Array.from(seg);
    let i = 0;
    let fallbackBuf = "";
    const flushFallback = () => {
      if (!fallbackBuf) return;
      const fb = Array.from(fallbackBuf);
      if (fb.length === 1) {
        if (!NOISE_SINGLE_TOKENS.has(fb[0])) addToken(fb[0], 0.25, "fallback");
      } else {
        for (let k = 0; k < fb.length - 1; k++) {
          const bg = fb[k] + fb[k + 1];
          if (!NOISE_SINGLE_TOKENS.has(bg[0]) && !NOISE_SINGLE_TOKENS.has(bg[1])) addToken(bg, 0.32, "fallback");
        }
      }
      fallbackBuf = "";
    };

    while (i < chars.length) {
      let matched = "";
      const upper = Math.min(maxWordLen, chars.length - i);
      for (let len = upper; len >= 1; len--) {
        const cand = chars.slice(i, i + len).join("");
        if (len === 1 && NOISE_SINGLE_TOKENS.has(cand)) break;
        if (lexicon.has(cand)) {
          matched = cand;
          break;
        }
      }
      if (matched) {
        flushFallback();
        if (matched.length === 1 && NOISE_SINGLE_TOKENS.has(matched)) {
          i += 1;
          continue;
        }
        addToken(matched, matched.length >= 2 ? 1.15 : 0.95, "exact");
        if (!symbols.includes(matched)) symbols.push(matched);
        i += matched.length;
      } else {
        fallbackBuf += chars[i];
        i += 1;
      }
    }
    flushFallback();
  }

  // 复合词拆解基础子符号（如「很多钱」拆出「钱」，「飞起来」拆出「飞」），提升跨条目召回
  const initialExact = Array.from(tokenMap.values()).filter((t) => t.origin === "exact").map((t) => t.text);
  const expandedSymbols: string[] = [];
  const pushSym = (w: string) => {
    if (!w || EMOTION_STOP_WORDS.has(w) || NOISE_SINGLE_TOKENS.has(w)) return;
    if (!expandedSymbols.includes(w)) expandedSymbols.push(w);
  };
  for (const term of initialExact) {
    const subs: string[] = [];
    if (term.length >= 2) {
      for (const sub of BASE_SUBSYMBOLS) {
        if (sub !== term && term.includes(sub) && lexicon.has(sub)) subs.push(sub);
      }
    }
    if (subs.length) {
      for (const sub of subs) {
        addToken(sub, 0.82, "exact");
        pushSym(sub);
      }
    } else {
      pushSym(term);
    }
  }

  // 同义词弱权重扩展（仅对词典精确词扩展，避免误扩散）
  const exactTerms = Array.from(tokenMap.values()).filter((t) => t.origin === "exact").map((t) => t.text);
  for (const term of exactTerms) {
    const syns = SYNONYM_INDEX.get(term);
    if (!syns) continue;
    for (const syn of syns) {
      if (!tokenMap.has(syn)) addToken(syn, 0.38, "synonym");
    }
  }

  const rawClean = segments.join("");
  const phrase = Array.from(rawClean).length >= 2 ? rawClean : "";
  void symbols;
  const mainSymbols = expandedSymbols.length
    ? expandedSymbols
    : Array.from(tokenMap.values()).filter((t) => t.weight >= 0.7).map((t) => t.text);
  const finalSymbols = mainSymbols.slice(0, 8);

  return { rawClean, phrase, tokens: Array.from(tokenMap.values()), symbols: finalSymbols };
}

// ===== 情绪与吉凶辞令词典 =====

const EMOTION_LEXICON: Array<[string, RegExp]> = [
  ["害怕 / 恐惧", /害怕|恐惧|吓坏|惊吓|心惊|胆战|毛骨悚然|恐怖/],
  ["焦虑 / 担心", /焦虑|担心|担忧|忐忑|不安|紧张|忧虑/],
  ["开心 / 喜悦", /开心|高兴|快乐|喜悦|愉快|兴奋|欣喜|幸福/],
  ["悲伤 / 难过", /悲伤|难过|伤心|心酸|痛苦|失落|沮丧|痛哭|委屈/],
  ["愤怒 / 烦躁", /生气|愤怒|恼火|烦躁|气愤|气死/],
  ["无助 / 迷茫", /无助|无奈|迷茫|困惑|不知所措|孤独|寂寞/],
  ["轻松 / 释然", /轻松|释然|放松|自在|舒服|安心/],
  ["奇怪 / 疑惑", /奇怪|诡异|疑惑|不解|莫名其妙/],
];

const AUSPICIOUS_RE = /大吉|吉兆|祥兆|祥瑞|吉利|吉祥如意|好运|福气|喜事|有喜|财运|发财|得财|进财|偏财|正财|丰收|顺利|顺遂|成功|如意|称心|贵人|提拔|晋升|升职|升迁|名利双收|飞黄腾达|学业进步|金榜题名|爱情甜蜜|婚姻美满|白头偕老|和睦|团圆|健康|长寿|康复|平安|幸福|收获|馈赠|奖励|中奖/g;
const CAUTION_RE = /凶兆|不祥|大凶|不吉|灾祸|灾难|厄运|小心|提防|谨防|注意|破财|失财|漏财|亏损|破财|生病|疾病|重疾|住院|手术|疼痛|受伤|意外|车祸|麻烦|困境|挫折|阻碍|困难|危机|失败|倒闭|失业|口舌|是非|纠纷|官司|争吵|吵架|小人|陷害|欺骗|背叛|分离|分手|离婚|反目|绝交|失去|死亡|病重|危险|压力|焦虑/g;

const THEME_RULES: Array<{ label: string; pattern: RegExp }> = [
  { label: "事业与学业", pattern: /工作|事业|升职|晋升|领导|同事|生意|开店|赚钱|倒闭|面试|考试|学业|成绩|高考|录取|学校|老师|论文/ },
  { label: "财富与得失", pattern: /财|钱|金|银|宝|投资|理财|欠债|还钱|捡到|丢失|发财|赚钱|亏损/ },
  { label: "情感与人际", pattern: /爱|恋|情|婚|嫁|娶|婚|男友|女友|老公|老婆|朋友|亲人|家人|分手|吵架|和好|桃花|性/ },
  { label: "家庭与亲缘", pattern: /父|母|爸妈|儿子|女儿|孩子|小孩|婴儿|怀孕|亲人|家人|祖|兄|弟|姐|妹/ },
  { label: "身心与健康", pattern: /血|病|牙|身体|骨|疼|痛|伤|医院|医生|手术|健康|累|疲惫|虚弱/ },
  { label: "变动与出行", pattern: /飞|行|走|跑|车|船|路|旅行|旅游|回家|搬家|迁移|远方|出国|桥|车/ },
  { label: "内心压力与境遇", pattern: /被|追|逃|躲|害怕|紧张|焦虑|压力|鬼|死|黑|困|迷路|孤独|水|火|考试/ },
];

// ===== 搜索引擎与本地解梦 =====

interface IndexedDoc {
  idx: number;
  entry: DreamEntry;
  clean: CleanDreamText;
  coreLower: string;
  aliasesLower: string[];
  tagsLower: string[];
  summaryLower: string;
  bodyLower: string;
  coreTerms: Set<string>;
  auspiciousHits: number;
  inauspiciousHits: number;
}

export interface ScoredDreamEntry {
  entry: DreamEntry;
  score: number;
  matchedSymbols: string[];
}

export interface DreamImagery {
  term: string;
  entry: DreamEntry;
  cleanTitle: string;
  category: DreamCategory;
  summary: string;
  score: number;
}

export interface DreamAnalysis {
  query: string;
  symbols: string[];
  imageries: DreamImagery[];
  emotions: string[];
  themes: string[];
  tendency: string;
  tendencyScore: number;
  coverageNote: string;
  reportMarkdown: string;
}

function matchDocTerms(text: string, lexicon: Set<string>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const segments = text.split(/[^一-龥a-z0-9]+/).filter(Boolean);
  for (const seg of segments) {
    if (!isCjkText(seg)) {
      if (/^[a-z0-9]{2,20}$/.test(seg) && !seen.has(seg)) { seen.add(seg); out.push(seg); }
      continue;
    }
    const chars = Array.from(seg);
    let i = 0;
    while (i < chars.length) {
      let matched = "";
      const upper = Math.min(4, chars.length - i);
      for (let len = upper; len >= 2; len--) {
        const cand = chars.slice(i, i + len).join("");
        if (lexicon.has(cand)) { matched = cand; break; }
      }
      if (!matched) {
        const single = chars[i];
        if (!NOISE_SINGLE_TOKENS.has(single) && lexicon.has(single)) matched = single;
      }
      if (matched) {
        if (!seen.has(matched)) { seen.add(matched); out.push(matched); }
        i += Array.from(matched).length;
      } else {
        i += 1;
      }
    }
  }
  return out;
}

export class DreamSearchEngine {
  private docs: IndexedDoc[] = [];
  readonly lexicon = new Set<string>();
  private postings = new Map<string, number[]>();

  constructor(entries: DreamEntry[]) {
    for (const d of DOMAIN_LEXICON) if (d.length <= 4) this.lexicon.add(d.toLowerCase());

    // 先清洗并收集别名建词典
    const prelim = entries.map((entry) => ({ entry, clean: cleanDreamEntryText(entry) }));
    for (const { entry, clean } of prelim) {
      for (const a of clean.aliases) {
        if (a.length >= 2 && a.length <= 4 && isCjkText(a)) this.lexicon.add(a);
      }
      for (const t of entry.tags || []) {
        const tg = t.trim().toLowerCase();
        if (tg && tg.length <= 8) this.lexicon.add(tg);
      }
    }

    this.docs = prelim.map(({ entry, clean }, idx) => {
      const coreLower = clean.corePhrase.toLowerCase();
      const aliasesLower = clean.aliases.map((a) => a.toLowerCase());
      const tagsLower = (entry.tags || []).map((t) => t.toLowerCase());
      const summaryLower = clean.summary.toLowerCase();
      const bodyLower = clean.body.toLowerCase();
      const coreTerms = new Set<string>(matchDocTerms(clean.corePhrase, this.lexicon));

      const excerpt = summaryLower + " " + bodyLower.slice(0, 600);
      const auspiciousHits = Math.min(8, countMatches(excerpt, AUSPICIOUS_RE));
      const inauspiciousHits = Math.min(8, countMatches(excerpt, CAUTION_RE));

      return {
        idx,
        entry,
        clean,
        coreLower,
        aliasesLower,
        tagsLower,
        summaryLower,
        bodyLower,
        coreTerms,
        auspiciousHits,
        inauspiciousHits,
      };
    });

    // 倒排索引：核心短语词、别名、标签、正文摘要词（后段仅用于补召回）
    this.docs.forEach((d) => {
      const keys = new Set<string>(d.coreTerms);
      for (const a of d.aliasesLower) keys.add(a);
      for (const t of d.tagsLower) keys.add(t);

      for (const k of keys) {
        if (!k || k.length > 10) continue;
        let list = this.postings.get(k);
        if (!list) {
          list = [];
          this.postings.set(k, list);
        }
        list.push(d.idx);
      }
    });
  }

  private scoreDoc(d: IndexedDoc, tokens: TokenWeight[], phrase: string, symbols: string[]): { score: number; matched: string[] } {
    let score = 0;
    const matched = new Set<string>();
    for (const tk of tokens) {
      const t = tk.text;
      const w = tk.weight;
      const lenFactor = t.length >= 3 ? 1.25 : t.length === 2 ? 1.1 : 0.85;
      let s = 0;
      let coreHit = false;
      if (d.coreLower === t) {
        s += 55;
        coreHit = true;
      } else if (d.coreLower.includes(t) && (t.length >= 2 || d.coreTerms.has(t))) {
        s += 28;
        coreHit = true;
      }
      if (d.aliasesLower.includes(t)) {
        s += 36;
        coreHit = true;
      }
      if (d.tagsLower.some((tag) => tag === t || (t.length >= 2 && tag.includes(t)))) s += 22;
      if (d.summaryLower.includes(t)) s += 10;
      else if (d.bodyLower.includes(t)) s += 3;
      if (coreHit || s > 0) {
        score += s * w * lenFactor;
        if (coreHit && w >= 0.6) matched.add(t);
      }
    }

    if (phrase && phrase.length >= 2) {
      if (d.coreLower === phrase) score += 120;
      else if (d.coreLower.includes(phrase)) score += 65 + 10 * Math.min(10, phrase.length);
    }

    let symHits = 0;
    for (const sym of symbols) {
      if (d.coreLower.includes(sym) || d.aliasesLower.includes(sym)) symHits++;
    }
    if (symbols.length >= 2 && symHits >= 2) score += symHits * symHits * 7;

    score -= d.coreLower.length * 0.18;
    return { score, matched: Array.from(matched) };
  }

  private rankParsed(parsed: ParsedQuery): ScoredDreamEntry[] {
    const candSet = new Set<number>();
    for (const tk of parsed.tokens) {
      const posts = this.postings.get(tk.text);
      if (posts) for (const id of posts) candSet.add(id);
    }
    // 对倒排索引完全没覆盖到的 token（罕见词），在短摘要/前段正文补召回（上限防止泛化）
    for (const tk of parsed.tokens) {
      if (this.postings.has(tk.text)) continue;
      if (tk.weight < 0.3) continue;
      let extra = 0;
      for (const d of this.docs) {
        if (d.summaryLower.includes(tk.text) || d.bodyLower.slice(0, 220).includes(tk.text)) {
          candSet.add(d.idx);
          if (++extra >= 160) break;
        }
      }
    }

    const out: ScoredDreamEntry[] = [];
    for (const id of candSet) {
      const d = this.docs[id];
      const { score, matched } = this.scoreDoc(d, parsed.tokens, parsed.phrase, parsed.symbols);
      if (score > 1) out.push({ entry: d.entry, score, matchedSymbols: matched });
    }
    out.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title, "zh"));
    return out;
  }

  keyword(q: string): DreamEntry[] {
    const raw = q.trim().toLowerCase();
    if (!raw) return [];
    // 兼容粘贴完整原始标题「梦见xxx是什么意思？好不好？」或带空格多词
    const cleaned = stripTitleBoilerplate(raw).replace(/^梦见\s*/, "").toLowerCase().trim();
    const groups = raw.split(/\s+/).map((x) => stripTitleBoilerplate(x).replace(/^梦见\s*/, "").toLowerCase()).filter(Boolean);
    const terms = groups.length > 1 ? groups : [cleaned || raw];
    const out: Array<{ d: IndexedDoc; score: number }> = [];
    for (const d of this.docs) {
      let total = 0;
      let matchedAll = true;
      for (const t of terms) {
        if (!t) continue;
        let s = 0;
        if (d.coreLower === t) s += 100;
        else if (d.aliasesLower.includes(t)) s += 85;
        else if (d.coreLower.includes(t)) s += 60 + Math.min(20, t.length * 2);
        if (d.entry.title.toLowerCase().includes(raw)) s = Math.max(s, 90);
        if (d.entry.category.toLowerCase().includes(t)) s = Math.max(s, 20);
        if (d.tagsLower.some((tag) => tag.includes(t))) s += 40;
        if (d.summaryLower.includes(t)) s += 24;
        else if (d.bodyLower.includes(t)) s += 10;
        if (s === 0) {
          matchedAll = false;
          break;
        }
        total += s;
      }
      if (matchedAll && total > 0) out.push({ d, score: total });
    }
    out.sort((a, b) => b.score - a.score || a.d.clean.corePhrase.length - b.d.clean.corePhrase.length);
    return out.map((x) => x.d.entry);
  }

  natural(text: string, limit = 30): DreamEntry[] {
    return this.naturalScored(text, limit).map((s) => s.entry);
  }

  naturalScored(text: string, limit = 30): ScoredDreamEntry[] {
    const parsed = tokenizeDreamQuery(text, this.lexicon);
    if (!parsed.tokens.length) return [];
    return this.rankParsed(parsed).slice(0, Math.max(1, limit));
  }

  analyze(text: string, maxSymbols = 6): DreamAnalysis {
    const parsed = tokenizeDreamQuery(text, this.lexicon);
    const emotions = EMOTION_LEXICON.filter(([, re]) => re.test(text)).map(([label]) => label);

    const imageries: DreamImagery[] = [];
    const usedEntryIds = new Set<string>();
    const usedConceptTerms: string[] = [];

    const candidatesSymbols = parsed.symbols.length
      ? parsed.symbols
      : parsed.tokens.filter((t) => t.weight >= 0.5).map((t) => t.text);

    for (const sym of candidatesSymbols) {
      if (imageries.length >= maxSymbols) break;
      // 避免同一概念的嵌套词重复占名额（如已有「飞翔」则跳过其子词「飞」或反之由更贴切长度决定）
      if (usedConceptTerms.some((u) => u !== sym && (u.includes(sym) || sym.includes(u)) && Math.abs(u.length - sym.length) <= 1 && u.includes(sym))) {
        continue;
      }

      const single: ParsedQuery = {
        rawClean: sym,
        phrase: sym.length >= 2 ? sym : "",
        tokens: [{ text: sym, weight: 1, origin: "exact" }],
        symbols: [sym],
      };
      // 为单个意象找最贴切的典籍条目：核心/别名精确匹配优先，同分时偏好简洁规范条目
      let best: ScoredDreamEntry | null = null;
      for (const r of this.rankParsed(single)) {
        const d = this.docs[r.entry ? this.findDocIdx(r.entry.id) : -1];
        if (!d) continue;
        if (!d.coreLower.includes(sym) && !d.aliasesLower.includes(sym) && !d.tagsLower.some((t) => t.includes(sym))) continue;
        const adjusted = r.score - d.coreLower.length * 1.2 + (d.coreLower === sym ? 120 : d.aliasesLower.includes(sym) ? 90 : 0);
        if (!best || adjusted > best.score) {
          best = { ...r, score: adjusted };
        }
      }
      if (!best || best.score < 12) continue;
      const d = this.docs[this.findDocIdx(best.entry.id)];
      if (!d) continue;
      usedConceptTerms.push(sym);
      // 允许多个不同意象引用同一大类条目但优先选不同条目，提升典籍覆盖面
      if (usedEntryIds.has(d.entry.id) && imageries.some((im) => im.term !== sym && im.term.includes(sym))) continue;
      usedEntryIds.add(d.entry.id);
      imageries.push({
        term: sym,
        entry: d.entry,
        cleanTitle: d.clean.cleanTitle,
        category: d.entry.category,
        summary: d.clean.summary || d.clean.body.slice(0, 110),
        score: Math.round(best.score),
      });
    }

    // 主题统计：按命中意象的正文/核心词与分类映射主题
    const themeScores = new Map<string, number>();
    for (const im of imageries) {
      const corpus = `${im.term} ${im.cleanTitle} ${im.summary}`;
      for (const rule of THEME_RULES) {
        if (rule.pattern.test(corpus)) themeScores.set(rule.label, (themeScores.get(rule.label) ?? 0) + 2);
      }
      themeScores.set(im.category, (themeScores.get(im.category) ?? 0) + 0.5);
    }
    const themes = Array.from(themeScores.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([label]) => label);

    // 民俗辞令倾向统计（仅统计命中文献释义的褒贬词频，温和措辞表达）
    let ausp = 0, caut = 0;
    imageries.forEach((im, i) => {
      const d = this.docs[this.findDocIdx(im.entry.id)];
      if (!d) return;
      const w = 1 / (1 + i * 0.25); // 越主要的意象权重越高
      ausp += d.auspiciousHits * w;
      caut += d.inauspiciousHits * w;
    });
    const net = ausp - caut;
    let tendency = "平和中正 · 以常理论之";
    if (imageries.length === 0) tendency = "暂未锁定明确意象";
    else if (net >= 5) tendency = "偏吉 · 典籍多主顺遂吉庆";
    else if (net >= 1.5) tendency = "平中带吉 · 稳中有喜";
    else if (net <= -5) tendency = "宜守正审慎 · 提醒防患为先";
    else if (net <= -1.5) tendency = "有守有戒 · 谨慎处事宜稳";

    const coverageNote = imageries.length
      ? `识别出 ${imageries.length} 组核心意象（${imageries.map((i) => i.term).join("、")}）`
      : "未从描述中拆解出足够明确的梦象词条，可补充具体的人、物或场景";

    const reportMarkdown = this.renderLocalReport(text, imageries, emotions, themes, tendency, coverageNote, ausp, caut);
    return {
      query: text,
      symbols: imageries.map((i) => i.term),
      imageries,
      emotions,
      themes,
      tendency,
      tendencyScore: Math.round(net * 10) / 10,
      coverageNote,
      reportMarkdown,
    };
  }

  private findDocIdx(entryId: string): number {
    if (!this.idIndex) {
      this.idIndex = new Map(this.docs.map((d, i) => [d.entry.id, i] as const));
    }
    return this.idIndex.get(entryId) ?? -1;
  }
  private idIndex?: Map<string, number>;

  private renderLocalReport(
    query: string,
    imageries: DreamImagery[],
    emotions: string[],
    themes: string[],
    tendency: string,
    coverageNote: string,
    ausp: number,
    caut: number,
  ): string {
    const lines: string[] = [];
    lines.push("## 一、梦境取象");
    lines.push(coverageNote + "。");
    if (themes.length) lines.push(`核心议题：**${themes.join(" · ")}**。`);
    if (emotions.length) lines.push(`梦中情绪底色：${emotions.map((e) => `**${e}**`).join("、")}。`);

    if (imageries.length) {
      lines.push("\n## 二、典籍参详");
      imageries.forEach((im, i) => {
        const label = `意象${CN_NUM[i] ?? String(i + 1)} · ${im.term}`;
        lines.push(`### ${label}（${im.category}｜参《${im.cleanTitle}》）`);
        lines.push(im.summary || "此意象典籍有载，详参原文。");
      });
    }

    lines.push("\n## 三、合参互解");
    if (imageries.length >= 2) {
      const [first, second] = imageries;
      lines.push(
        `梦非孤立一字可断，当合参诸象。此梦以「**${first.term}**」为主象，兼见「${imageries.slice(1).map((i) => i.term).join("」「")}」诸象相参。传统释梦重「象由心生、境随心转」：主象定事端之类，配象示当下处境与转变之机。若梦中诸象由紧转松、由险入夷，多主先难后易；若一路逼仄逼迫，则多提示近期心境紧绷，宜先安其心、再理其事。`,
      );
      lines.push(
        `结合议题倾向（${themes.length ? themes.join("、") : "综合运势"}），可对照现实中近期最挂心之事：「${first.term}」往往对应你正在面对的核心处境，而「${second.term}」更像是伴随此事而来的助力或阻力信号。`,
      );
    } else if (imageries.length === 1) {
      lines.push(`此梦以「**${imageries[0].term}**」为核心单象。单象之解，重在分清梦中自己是旁观者还是亲历者、心绪是坦然还是惊惧——同一意象，处境与感受不同，所指亦不同。`);
    } else {
      lines.push("可尝试写下梦里最具体的物件、动物、人物关系或动作（如「蛇追着我」「牙掉了」「在水上飞」），意象越具体，典籍取象越准。");
    }

    if (emotions.length) {
      lines.push("\n## 四、心绪映照");
      lines.push(
        `梦中出现${emotions.join("、")}之感，往往比意象本身更能说明现实压力来源。传统释梦讲「日有所思，夜有所梦」，梦境常把白天未处理完的情绪放大为具体画面；醒后记录梦境时若能记住情绪走向，比死记画面更有参考价值。`,
      );
    }

    lines.push("\n## 五、民俗倾向参考");
    lines.push(`综合参引典籍辞令（吉庆语 ${Math.round(ausp)} 处 / 警示语 ${Math.round(caut)} 处，按主象权重折算），传统倾向为：**${tendency}**。`);
    lines.push("> 民俗解梦属传统文化与娱乐参考，不作确定性预言，亦不宜据此单独做重大决策。请结合现实处境理性看待。");
    void query;
    return lines.join("\n");
  }

  /** 构建给大模型用的精简多意象 RAG 资料块（自动剥离 SEO 杂质并限长） */
  buildAiRagContext(analysis: DreamAnalysis, maxItems = 5, maxCharsPerItem = 280): string {
    const chosen = analysis.imageries.slice(0, maxItems);
    if (!chosen.length) {
      return "（本地资料库未检索到完全对应的具体意象条目，请结合传统释梦常识与心理学谨慎参解，切勿编造具体典籍条目。）";
    }
    return chosen
      .map((im, i) => {
        const d = this.docs[this.findDocIdx(im.entry.id)];
        const body = d ? d.clean.body : im.summary;
        const clean = body.replace(/\s+/g, " ").trim();
        const excerpt = clean.length > maxCharsPerItem ? clean.slice(0, maxCharsPerItem) + "…" : clean;
        return `【意象 ${i + 1}：${im.term}｜类别：${im.category}｜典籍条目：${im.cleanTitle}】\n${excerpt || im.summary}`;
      })
      .join("\n\n");
  }
}

const CN_NUM = ["一", "二", "三", "四", "五", "六", "七", "八"];

function countMatches(text: string, re: RegExp): number {
  const m = text.match(re);
  return m ? m.length : 0;
}
