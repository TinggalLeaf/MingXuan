/**
 * 起名 · 三才五格 + 典籍雅名
 *
 * 雅名数据整理自开源项目 yzh-7/naming-app（v0.30.0，MIT，见 scripts/build-naming-data.mjs）：
 * 从《诗经》《楚辞》《论语》《唐诗》《宋词》《道法》《乐府》与真实姓名语料按固定口径取词，
 * 每条候选自带可核对的原句、今译、逐字字义、读音声调、笔画、用字常见度与谐音避坑。
 *
 * 数据随前端按需加载（约 2.7 MB JSON，懒加载分块），浏览器预览与桌面端行为一致。
 */

import strokeData from "./naming-data/unihan-strokes.json";

// ===== 笔画查询（本地 Unihan 数据） =====

export function getStroke(ch: string): number {
  const v = (strokeData as Record<string, number>)[ch];
  return typeof v === "number" ? v : 0;
}

// ===== 三才五格算法 =====

const STROKE_GOODS = new Set([
  1, 3, 5, 6, 7, 8, 11, 13, 15, 16, 17, 18,
  21, 23, 24, 25, 29, 31, 32, 33, 35, 37, 39, 41,
  45, 47, 48, 52, 57, 61, 63, 65, 67, 68, 81,
]);
const STROKE_GENERALS = new Set([27, 38, 42, 55, 58, 71, 72, 73, 77, 78]);
const WUXING_GOODS = new Set([
  "木木木", "木木火", "木木土", "木火木", "木火土", "木水木", "木水金", "木水水",
  "火木木", "火木火", "火木土", "火火木", "火火土", "火土火", "火土土", "火土金",
  "土火木", "土火火", "土火土", "土土火", "土土土", "土土金", "土金土", "土金金",
  "土金水", "金土火", "金土土", "金土金", "金金土", "金水木", "金水金", "水木木",
  "水木火", "水木土", "水木水", "水金土", "水金水", "水水木", "水水金",
]);
const WUXING_GENERALS = new Set([
  "木火火", "木土火", "火木水", "火火火", "土木木", "土木火", "土土木", "金土木",
  "金金金", "金金水", "金水水", "水火木", "水土火", "水土土", "水土金", "水金金",
  "水水水",
]);

function wuxing(n: number): string {
  const v = n % 10;
  if (v === 1 || v === 2) return "木";
  if (v === 3 || v === 4) return "火";
  if (v === 5 || v === 6) return "土";
  if (v === 7 || v === 8) return "金";
  return "水";
}

export type GridKind = "大吉" | "中吉" | "凶" | "";

export interface GridItem {
  value: number;
  kind: GridKind;
}

export function strokeKind(n: number): GridKind {
  if (STROKE_GOODS.has(n)) return "大吉";
  if (STROKE_GENERALS.has(n)) return "中吉";
  return "凶";
}

export function calcWuge(name: string) {
  if (name.length !== 3) throw new Error("三才五格仅支持单姓双字名（3 个汉字）");
  const x = getStroke(name[0]);
  const m1 = getStroke(name[1]);
  const m2 = getStroke(name[2]);
  const tian = x + 1;
  const ren = x + m1;
  const di = m1 + m2;
  const zong = x + m1 + m2;
  const wai = zong - ren + 1;
  const sc = wuxing(tian) + wuxing(ren) + wuxing(di);
  return {
    name,
    strokes: [x, m1, m2] as [number, number, number],
    tian: { value: tian, kind: strokeKind(tian) },
    ren: { value: ren, kind: strokeKind(ren) },
    di: { value: di, kind: strokeKind(di) },
    zong: { value: zong, kind: strokeKind(zong) },
    wai: { value: wai, kind: strokeKind(wai) },
    sancai: sc,
    sancaiKind: (WUXING_GOODS.has(sc) ? "大吉" : "凶") as GridKind,
  };
}

function strokeAllowed(n: number, allowGeneral: boolean): boolean {
  const k = strokeKind(n);
  return k === "大吉" || (allowGeneral && k === "中吉");
}

function allowedStrokePairs(
  surnameStroke: number,
  allowGeneral: boolean,
  minS: number,
  maxS: number,
): Set<string> {
  const out = new Set<string>();
  const lo = Math.max(1, minS);
  const hi = Math.min(81, Math.max(lo, maxS));
  const tian = surnameStroke + 1;
  for (let s1 = lo; s1 <= hi; s1++) {
    for (let s2 = lo; s2 <= hi; s2++) {
      const ren = surnameStroke + s1;
      const di = s1 + s2;
      const zong = surnameStroke + s1 + s2;
      const wai = s2 + 1;
      if (![ren, di, zong, wai].every((n) => strokeAllowed(n, allowGeneral))) continue;
      const sc = wuxing(tian) + wuxing(ren) + wuxing(di);
      if (!WUXING_GOODS.has(sc) && !(allowGeneral && WUXING_GENERALS.has(sc))) continue;
      out.add(`${s1},${s2}`);
    }
  }
  return out;
}

// ===== 来源定义 =====

export type BookId = "shijing" | "chuci" | "lunyu" | "tangshi" | "songci" | "yuefu" | "daofa";
export type SourceId = BookId | "real";

export const SOURCE_LABELS: Record<SourceId | "all", string> = {
  all: "全部",
  shijing: "诗经",
  chuci: "楚辞",
  lunyu: "论语",
  tangshi: "唐诗",
  songci: "宋词",
  yuefu: "乐府",
  daofa: "道法",
  real: "真实人名",
};

// ===== 雅名数据（懒加载） =====

type GenderSide = "m" | "f" | "n";

interface CuratedAlt {
  book: SourceId;
  title: string;
  author: string;
  sentence: string;
  seg: string;
  translation: string;
}

interface CuratedBase {
  id: string;
  name: string;
  book: SourceId;
  pinyin: string;
  pinyinPlain: string;
  tones: number[];
  genderSide: GenderSide;
  genderStrong: boolean;
  genderBasis: string;
  gloss: Array<string | null>;
  gn: number[];
  rn: number;
  rs: string | null;
}

interface CuratedPoetic extends CuratedBase {
  book: BookId;
  title: string;
  author: string;
  sentence: string;
  translation: string;
  seg: string;
  famous: boolean;
  redup: boolean;
  gap: number;
  foot: number;
  a: number;
  w: number;
  spl: string;
  risk: { word: string; freq: number } | null;
  altCount: number;
  alts?: CuratedAlt[];
}

interface CuratedReal extends CuratedBase {
  book: "real";
}

type CuratedRecord = CuratedPoetic | CuratedReal;

interface CuratedChar {
  py: string[];
  t: number[];
  st?: number;
  sx?: string;
  cf: number;
  gn?: number;
}

interface CuratedMeta {
  upstream: {
    repo: string;
    url: string;
    commit: string;
    version: string;
    license: string;
  };
  poeticCount: number;
  realCount: number;
  bySource: Record<string, number>;
  wordLayerCount: number;
  famousCount: number;
  upstreamCorpusSha: string;
  upstreamLineGlossCount: number;
}

interface HomophoneEntry {
  py: string;
  w: string;
}

interface NamingDataset {
  poetic: CuratedPoetic[];
  real: CuratedReal[];
  chars: Record<string, CuratedChar>;
  gloss: Record<string, string>;
  homoFull: Map<string, string>;
  homoInit: Map<string, string>;
  riskHigh: Set<string>;
  meta: CuratedMeta;
  poeticByName: Map<string, CuratedPoetic>;
  realByName: Map<string, CuratedReal>;
}

let datasetPromise: Promise<NamingDataset> | null = null;

async function loadDataset(): Promise<NamingDataset> {
  if (!datasetPromise) {
    datasetPromise = Promise.all([
      import("./naming-data/curated/poetic-names.json"),
      import("./naming-data/curated/real-names.json"),
      import("./naming-data/curated/chars.json"),
      import("./naming-data/curated/gloss.json"),
      import("./naming-data/curated/homophone.json"),
      import("./naming-data/curated/risk.json"),
      import("./naming-data/curated/meta.json"),
    ])
      .then(([poeticMod, realMod, charsMod, glossMod, homoMod, riskMod, metaMod]) => {
        const poetic = poeticMod.default as unknown as CuratedPoetic[];
        const real = realMod.default as unknown as CuratedReal[];
        const chars = charsMod.default as unknown as Record<string, CuratedChar>;
        const gloss = glossMod.default as unknown as Record<string, string>;
        const homo = homoMod.default as unknown as {
          full: HomophoneEntry[];
          initial: HomophoneEntry[];
        };
        const risk = riskMod.default as unknown as { high: string[] };
        const meta = metaMod.default as unknown as CuratedMeta;
        const poeticByName = new Map<string, CuratedPoetic>();
        for (const it of poetic) if (!poeticByName.has(it.name)) poeticByName.set(it.name, it);
        const realByName = new Map<string, CuratedReal>();
        for (const it of real) if (!realByName.has(it.name)) realByName.set(it.name, it);
        return {
          poetic,
          real,
          chars,
          gloss,
          homoFull: new Map(homo.full.map((h) => [h.py, h.w])),
          homoInit: new Map(homo.initial.map((h) => [h.py, h.w])),
          riskHigh: new Set(risk.high),
          meta,
          poeticByName,
          realByName,
        };
      })
      .catch((e) => {
        datasetPromise = null;
        throw e;
      });
  }
  return datasetPromise;
}

export interface NamingStats {
  poeticCount: number;
  realCount: number;
  bySource: Record<string, number>;
  wordLayerCount: number;
  famousCount: number;
  upstream: CuratedMeta["upstream"];
}

export async function getNamingStats(): Promise<NamingStats> {
  const ds = await loadDataset();
  return {
    poeticCount: ds.meta.poeticCount,
    realCount: ds.meta.realCount,
    bySource: ds.meta.bySource,
    wordLayerCount: ds.meta.wordLayerCount,
    famousCount: ds.meta.famousCount,
    upstream: ds.meta.upstream,
  };
}

// ===== 读音与声调（与上游一致：由不带调音节 + 声调号推导带调写法） =====

const TONE_MARKS: Record<string, string> = {
  a: "āáǎà",
  e: "ēéěè",
  i: "īíǐì",
  o: "ōóǒò",
  u: "ūúǔù",
  ü: "ǖǘǚǜ",
};

const STANDALONE: Record<string, Record<number, string>> = {
  m: { 2: "ḿ", 3: "m̌", 4: "m̀" },
  n: { 2: "ń", 3: "ň", 4: "ǹ" },
  ng: { 1: "ṅg", 2: "ńg", 3: "ňg", 4: "ǹg" },
  ê: { 1: "ê̄", 2: "ế", 3: "ê̌", 4: "ề" },
};

function vowelIndex(syl: string): number {
  for (const v of ["a", "o", "e"]) {
    const i = syl.indexOf(v);
    if (i >= 0) return i;
  }
  const ou = syl.indexOf("ou");
  if (ou >= 0) return ou;
  const iu = syl.indexOf("iu");
  if (iu >= 0) return iu + 1;
  const ui = syl.indexOf("ui");
  if (ui >= 0) return ui + 1;
  for (let i = 0; i < syl.length; i++) if (TONE_MARKS[syl[i] ?? ""]) return i;
  return -1;
}

function markSyllable(syl: string, tone: number): string {
  if (!tone || tone === 5) return syl;
  const standalone = STANDALONE[syl];
  if (standalone && standalone[tone]) return standalone[tone];
  const i = vowelIndex(syl);
  const marks = i >= 0 ? TONE_MARKS[syl[i] ?? ""] : undefined;
  if (!marks || tone < 1 || tone > 4) return syl;
  return syl.slice(0, i) + marks[tone - 1] + syl.slice(i + 1);
}

interface Reading {
  syl: string;
  tone: number;
  mark: string;
}

function charReadings(ds: NamingDataset, ch: string): Reading[] {
  const info = ds.chars[ch];
  if (!info) return [];
  return info.py.map((syl, i) => {
    const tone = info.t[i] ?? 0;
    return { syl, tone, mark: markSyllable(syl, tone) };
  });
}

// ===== 音律检查（声调 / 双声叠韵 / 双唇音 / 谐音 / 生僻） =====

const BILABIAL = new Set(["b", "p", "m"]);

interface Delta {
  rule: string;
  delta: number;
}

function finalOf(syl: string): string {
  const m = syl.match(/^(ch|zh|sh|[bpmfdtnlgkhjqxrzcsyw])?(.*)$/);
  const ini = m?.[1] ?? "";
  const fin = m?.[2] ?? syl;
  return /^[jqxy]$/.test(ini) && fin.startsWith("u") ? `ü${fin.slice(1)}` : fin;
}

const MAX_COMBOS = 4096;

function syllableCombos(charsArr: string[], ds: NamingDataset): string[] {
  let acc: string[][] = [[]];
  for (const ch of charsArr) {
    const rs = charReadings(ds, ch);
    if (!rs.length) return [];
    const next: string[][] = [];
    for (const p of acc) {
      for (const r of rs) {
        if (next.length < MAX_COMBOS) next.push([...p, r.syl]);
      }
    }
    acc = next;
  }
  return acc.map((a) => a.join(""));
}

function phonetics(
  surname: string,
  name: string,
  ds: NamingDataset,
): { deltas: Delta[]; flags: string[]; readings: string[] } {
  const deltas: Delta[] = [];
  const flags: string[] = [];
  const sur = [...surname].map((ch) => charReadings(ds, ch)[0]).filter(Boolean) as Reading[];
  const nm = [...name].map((ch) => charReadings(ds, ch)[0]).filter(Boolean) as Reading[];
  if (sur.length !== [...surname].length || nm.length !== [...name].length || !nm.length) {
    return { deltas, flags, readings: [] };
  }

  const seq = [...sur, ...nm];
  const tones = seq.map((x) => x.tone);
  if (seq.length >= 3 && tones.every((t) => t === tones[0])) {
    deltas.push({ rule: "三字同声调，读起来平", delta: -8 });
  } else if (new Set(tones).size > 1) {
    deltas.push({ rule: "声调有起伏", delta: 6 });
  }

  const nameInitials = nm.map((x) => x.syl.charAt(0));
  const [m0, m1] = nm;
  if (nm.length === 2 && m0 && m1 && name[0] !== name[1]) {
    if (nameInitials[0] === nameInitials[1]) {
      deltas.push({ rule: "名字双声（声母相同）", delta: -4 });
    } else if (finalOf(m0.syl) === finalOf(m1.syl)) {
      deltas.push({ rule: "名字叠韵", delta: -4 });
    } else {
      deltas.push({ rule: "声母韵母错开，连读顺口", delta: 6 });
    }
  }

  const adj = [...sur.map((x) => x.syl.charAt(0)), ...nameInitials];
  for (let i = 1; i < adj.length; i++) {
    const prev = adj[i - 1];
    const cur = adj[i];
    if (!prev || !cur) continue;
    if (BILABIAL.has(prev) && BILABIAL.has(cur)) {
      deltas.push({ rule: `双唇音相邻（${prev}·${cur}）拗口`, delta: -6 });
      flags.push("拗口");
      break;
    }
  }

  const fullCombos = syllableCombos([...surname, ...name], ds);
  let hitFull: string | undefined;
  for (const py of fullCombos) {
    const w = ds.homoFull.get(py);
    if (w) {
      hitFull = w;
      break;
    }
  }
  if (hitFull) {
    deltas.push({ rule: `连读谐音「${hitFull}」`, delta: -20 });
    flags.push(`谐音：${hitFull}`);
  } else {
    const initCombos = initialCombos([...surname, ...name], ds);
    let hitInit: string | undefined;
    for (const py of initCombos) {
      const w = ds.homoInit.get(py);
      if (w) {
        hitInit = w;
        break;
      }
    }
    if (hitInit) {
      deltas.push({ rule: `简拼谐音「${hitInit}」`, delta: -12 });
      flags.push(`简拼似：${hitInit}`);
    }
  }

  if (nm.length === 2) {
    const nmFull = syllableCombos([...name], ds);
    let nmHit: string | undefined;
    for (const py of nmFull) {
      const w = ds.homoFull.get(py);
      if (w) {
        nmHit = w;
        break;
      }
    }
    if (nmHit && !hitFull) {
      deltas.push({ rule: `名字连读谐音「${nmHit}」`, delta: -20 });
      flags.push(`谐音：${nmHit}`);
    }
  }

  if (name.length === 2 && ds.riskHigh.has(name)) {
    deltas.push({ rule: `与高频现代词同形：${name}`, delta: -40 });
  } else if (name.length === 2 && ds.riskHigh.has(surname + name)) {
    deltas.push({ rule: `连读与高频词同形：${surname}${name}`, delta: -40 });
  }

  for (const ch of name) {
    const info = ds.chars[ch];
    if (info && info.cf < 50) {
      deltas.push({ rule: `单字现代频度低（${ch}）`, delta: -10 });
      flags.push("较生僻");
      break;
    }
  }

  return { deltas, flags, readings: seq.map((x) => x.mark) };
}

function initialCombos(charsArr: string[], ds: NamingDataset): string[] {
  let acc: string[][] = [[]];
  for (const ch of charsArr) {
    const rs = charReadings(ds, ch);
    if (!rs.length) return [];
    const next: string[][] = [];
    for (const p of acc) {
      for (const r of rs) {
        if (next.length < MAX_COMBOS) next.push([...p, r.syl.charAt(0)]);
      }
    }
    acc = next;
  }
  return acc.map((a) => a.join(""));
}

// ===== 评分（源自 yzh-7/naming-app 的可解释加减项，用于候选排序） =====

function wordTier(rec: CuratedRecord): "attested" | "modern" | "redup" | "none" | "real" {
  if (rec.book === "real") return "real";
  if (rec.a >= 2) return "attested";
  if (rec.w > 0) return "modern";
  if (rec.redup) return "redup";
  return "none";
}

function wordNote(rec: CuratedRecord): string {
  if (rec.book === "real") return "真实人名 · 非典籍出处";
  if (rec.a >= 2) return `典籍成词 · 相邻出现 ${rec.a} 次`;
  if (rec.w > 0) return "现代汉语词表收录";
  if (rec.redup) return "典籍叠字";
  return "未见成词依据 · 从句中取字";
}

function uniqueness(name: string, chars: Record<string, CuratedChar>): number {
  const gns = [...name].map((ch) => chars[ch]?.gn ?? 0);
  if (!gns.length) return 0;
  const maxGn = Math.max(0, ...gns);
  const minGn = Math.min(0, ...gns);
  const rarityBase = Math.max(0, (8000 - maxGn) / 8000);
  const rarityBonus = Math.max(0, (2000 - minGn) / 2000) * 0.3;
  return Math.round(Math.min(100, (rarityBase + rarityBonus) * 100));
}

function scoreRecord(
  surname: string,
  rec: CuratedRecord,
  genderWanted: "" | "男" | "女",
  ds: NamingDataset,
): { total: number; flags: string[]; deltas: Delta[] } {
  const deltas: Delta[] = [{ rule: "名用字表收录", delta: 20 }];

  if (rec.book !== "real") {
    if (rec.redup) deltas.push({ rule: "典籍叠字", delta: 3 });
    if (rec.gap === 2) deltas.push({ rule: "跨一字取词", delta: -4 });
    else if (rec.gap >= 3) deltas.push({ rule: "跨两字取词", delta: -8 });
    if (rec.famous) deltas.push({ rule: "原句属名句层", delta: 8 });
    if (rec.book === "chuci" || rec.book === "shijing") {
      deltas.push({ rule: "出处为楚辞/诗经", delta: 3 });
    }
    if (rec.a >= 2) {
      deltas.push({
        rule: `成词 · 典籍相邻出现 ${rec.a} 次`,
        delta: rec.a >= 30 ? 12 : rec.a >= 10 ? 9 : 6,
      });
    } else if (rec.w > 0) {
      deltas.push({ rule: "成词 · 现代汉语词表收录", delta: 2 });
    } else if (!rec.redup) {
      deltas.push({ rule: "未见成词依据", delta: -6 });
    }
    if (rec.spl) {
      deltas.push({ rule: `拆词 · 原句里相邻的「${rec.spl}」被剪开`, delta: -10 });
    }
  }

  const ph = phonetics(surname, rec.name, ds);
  deltas.push(...ph.deltas);
  const flags = [...ph.flags];

  if (genderWanted) {
    const wantSide = genderWanted === "男" ? "m" : "f";
    if (rec.genderSide === wantSide) {
      deltas.push({
        rule: rec.genderStrong ? "性别风格强匹配" : "性别风格疑似匹配",
        delta: rec.genderStrong ? 4 : 2,
      });
    } else if (rec.genderSide === "n" && rec.genderBasis === "both-tables") {
      deltas.push({ rule: "中性匹配", delta: 3 });
    }
  }

  const uniq = uniqueness(rec.name, ds.chars);
  if (uniq >= 10) deltas.push({ rule: `独特度 ${uniq}/100`, delta: Math.round(uniq / 10) });

  if (rec.book !== "real" && rec.risk && rec.risk.freq < 5000) {
    deltas.push({ rule: `与现代词同形：${rec.risk.word}`, delta: -12 });
    flags.push(`同形：${rec.risk.word}`);
  }

  return { total: deltas.reduce((a, d) => a + d.delta, 0), flags, deltas };
}

// ===== 对外类型 =====

export interface NameCandidate {
  id: string;
  fullName: string;
  firstName: string;
  gender: string;
  genderSide: GenderSide;
  stroke1: number;
  stroke2: number;
  source: SourceId;
  sourceLabel: string;
  title: string;
  author: string;
  sentence: string;
  seg: string;
  translation: string;
  pinyin: string;
  tones: number[];
  score: number;
  gloss: Array<string | null>;
  flags: string[];
  famous: boolean;
  redup: boolean;
  altCount: number;
  realCount: number;
  wordTier: "attested" | "modern" | "redup" | "none" | "real";
  wordNote: string;
}

export interface GenerateOptions {
  surname: string;
  source: SourceId | "all";
  gender: "" | "男" | "女";
  allowGeneral: boolean;
  dislikeChars: string[];
  minStroke: number;
  maxStroke: number;
  limit: number;
  /** 只看典籍成词/叠字层（真实人名不受影响）；默认 true */
  wordOnly?: boolean;
}

export interface WugeResult {
  name: string;
  strokes: [number, number, number];
  tian: GridItem;
  ren: GridItem;
  di: GridItem;
  zong: GridItem;
  wai: GridItem;
  sancai: string;
  sancaiKind: GridKind;
  validGender?: string | null;
  pinyin?: string;
  gloss?: Array<{ ch: string; meaning: string | null }>;
  realCount?: number;
  altCount?: number;
  resources: Array<{
    source_type: string;
    title: string;
    author: string;
    sentence: string;
    segment?: string;
    translation?: string;
  }>;
}

export interface NamingDbStatus {
  available: boolean;
  indexesReady: boolean;
  shardCount?: number;
  message: string;
}

function genderText(side: GenderSide): string {
  return side === "m" ? "偏男" : side === "f" ? "偏女" : "中性";
}

function errText(e: unknown, fallback: string): string {
  if (typeof e === "string" && e.trim()) return e;
  if (e instanceof Error && e.message) return e.message;
  const m = (e as { message?: string } | null)?.message;
  return m || fallback;
}

/** 轻量词库状态检查 */
export async function checkNamingDb(): Promise<NamingDbStatus> {
  try {
    const ds = await loadDataset();
    return {
      available: true,
      indexesReady: true,
      message: `雅名库已就绪 · ${ds.poetic.length} 条典籍雅名 · ${ds.real.length} 条真实人名`,
    };
  } catch (e) {
    return {
      available: false,
      indexesReady: false,
      message: `雅名库加载异常：${errText(e, "请稍后重试")}`,
    };
  }
}

/** 生成候选名：三才五格大吉/中吉筛选 + 音律出处评分排序 */
export async function generateNames(opts: GenerateOptions): Promise<NameCandidate[]> {
  const ds = await loadDataset();
  const surname = opts.surname.trim();
  const surnameChars = [...surname];
  if (surnameChars.length !== 1) throw new Error("仅支持单字姓氏（1 个汉字）");

  const surnameStroke = ds.chars[surname]?.st ?? getStroke(surname) ?? 8;
  const pairSet = allowedStrokePairs(
    surnameStroke || 8,
    opts.allowGeneral,
    opts.minStroke,
    opts.maxStroke,
  );
  if (pairSet.size === 0) return [];

  const wantSide: GenderSide | null =
    opts.gender === "男" ? "m" : opts.gender === "女" ? "f" : null;
  const dislike = new Set(opts.dislikeChars);
  const wordOnly = opts.wordOnly ?? true;
  const source = opts.source ?? "all";

  let pool: CuratedRecord[];
  if (source === "all") pool = [...ds.poetic, ...ds.real];
  else if (source === "real") pool = ds.real;
  else pool = ds.poetic.filter((p) => p.book === source);

  const scored: Array<{
    rec: CuratedRecord;
    total: number;
    flags: string[];
    stroke1: number;
    stroke2: number;
  }> = [];

  for (const rec of pool) {
    const charsArr = [...rec.name];
    if (charsArr.length !== 2) continue;
    if (dislike.size && charsArr.some((c) => dislike.has(c))) continue;
    if (wordOnly && rec.book !== "real" && wordTier(rec) === "none") continue;
    if (wantSide && rec.genderSide !== wantSide && rec.genderSide !== "n") continue;

    const stroke1 = ds.chars[charsArr[0]]?.st ?? getStroke(charsArr[0]);
    const stroke2 = ds.chars[charsArr[1]]?.st ?? getStroke(charsArr[1]);
    if (stroke1 < opts.minStroke || stroke1 > opts.maxStroke) continue;
    if (stroke2 < opts.minStroke || stroke2 > opts.maxStroke) continue;
    if (!pairSet.has(`${stroke1},${stroke2}`)) continue;

    const sc = scoreRecord(surname, rec, opts.gender, ds);
    scored.push({ rec, total: sc.total, flags: sc.flags, stroke1, stroke2 });
  }

  scored.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    const aFamous = a.rec.book !== "real" && a.rec.famous ? 1 : 0;
    const bFamous = b.rec.book !== "real" && b.rec.famous ? 1 : 0;
    if (bFamous !== aFamous) return bFamous - aFamous;
    const aClassic = a.rec.book !== "real" ? 1 : 0;
    const bClassic = b.rec.book !== "real" ? 1 : 0;
    if (bClassic !== aClassic) return bClassic - aClassic;
    return a.rec.name.localeCompare(b.rec.name, "zh-Hans-CN");
  });

  const lim = Math.min(Math.max(1, opts.limit), 500);
  return scored.slice(0, lim).map(({ rec, total, flags, stroke1, stroke2 }) => {
    const classic = rec.book !== "real";
    const poetic = rec as CuratedPoetic;
    return {
      id: rec.id,
      fullName: surname + rec.name,
      firstName: rec.name,
      gender: genderText(rec.genderSide),
      genderSide: rec.genderSide,
      stroke1,
      stroke2,
      source: rec.book,
      sourceLabel: SOURCE_LABELS[rec.book],
      title: classic ? poetic.title : "",
      author: classic ? poetic.author : "",
      sentence: classic ? poetic.sentence : "",
      seg: classic ? poetic.seg : "",
      translation: classic ? poetic.translation : "",
      pinyin: rec.pinyin,
      tones: rec.tones,
      score: total,
      gloss: rec.gloss,
      flags,
      famous: classic ? poetic.famous : false,
      redup: classic ? poetic.redup : false,
      altCount: classic ? poetic.altCount : 0,
      realCount: rec.rn ?? 0,
      wordTier: wordTier(rec),
      wordNote: wordNote(rec),
    };
  });
}

/** 查 3 字姓名：三才五格 + 雅名出处/今译/字义 */
export async function lookupName(name: string): Promise<WugeResult> {
  const charsArr = [...name];
  if (charsArr.length !== 3) throw new Error("仅支持单姓双字名（3 个汉字）");
  const w = calcWuge(name);
  const ds = await loadDataset();
  const firstName = charsArr.slice(1).join("");
  const poetic = ds.poeticByName.get(firstName);
  const real = ds.realByName.get(firstName);

  const resources: WugeResult["resources"] = [];
  if (poetic) {
    resources.push({
      source_type: poetic.book,
      title: poetic.title,
      author: poetic.author,
      sentence: poetic.sentence,
      segment: poetic.seg,
      translation: poetic.translation,
    });
    for (const alt of poetic.alts ?? []) {
      resources.push({
        source_type: alt.book,
        title: alt.title,
        author: alt.author,
        sentence: alt.sentence,
        segment: alt.seg,
        translation: alt.translation,
      });
    }
  }

  const rec = poetic ?? real;
  const pinyin = charsArr
    .map((ch) => charReadings(ds, ch)[0]?.mark ?? ch)
    .join(" ");
  const gloss = charsArr.map((ch) => ({ ch, meaning: ds.gloss[ch] ?? null }));

  return {
    ...w,
    validGender: rec ? genderText(rec.genderSide) : null,
    pinyin,
    gloss,
    realCount: rec?.rn ?? 0,
    altCount: poetic?.altCount ?? 0,
    resources,
  };
}
