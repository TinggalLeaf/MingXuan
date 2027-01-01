/**
 * 周公解梦 · 本地资料库
 *
 * 数据来源：jiemengwang.net（解梦网）公开释梦条目，已由 scripts/crawl-jiemengwang.mjs 离线抓取。
 *
 * 存储模型（不再把 9550+ 默认库整体写入 localStorage）：
 * - 内置 DEFAULT_DREAM_DB 常驻内存，启动只建一次 Map 与预小写搜索索引；
 * - mingxuan.dream.custom    仅保存用户导入、新增或修改过的条目（id → DreamEntry）；
 * - mingxuan.dream.deleted   用户删除（或 replaceAllDreams 排除）的默认条目 id；
 * - mingxuan.dream.favorites 收藏 id 数组；
 * - mingxuan.dream.history   最近 50 条解梦历史；
 * 以上增量数据统一经 storage.ts 写入 localStorage 镜像与 Tauri KV 原子文件。
 * 旧版 mingxuan.dream.db 会在首次初始化时提取自定义/修改项并立即删除释放配额。
 */

import { flushStorage, onStorageChange, storageGet, storageRemove, storageSet } from "@/lib/storage";
import { DEFAULT_DREAM_DB } from "./dream-db";
export type { DreamAnalysis, ScoredDreamEntry } from "./dream-algorithm";
import {
  DreamSearchEngine,
  cleanDreamEntryText,
  type CleanDreamText,
  type DreamAnalysis,
  type ScoredDreamEntry,
} from "./dream-algorithm";

export type DreamCategory =
  | "人物"
  | "动物"
  | "植物"
  | "物品"
  | "活动"
  | "生活"
  | "自然"
  | "鬼神"
  | "建筑"
  | "其它";

export interface DreamEntry {
  id: string;
  title: string;
  category: DreamCategory;
  summary: string;
  content: string;
  tags: string[];
  source: "seed" | "crawl" | "import";
  sourceUrl?: string;
  updatedAt: number;
}

const LS_LEGACY_DB = "mingxuan.dream.db";
const LS_LEGACY_VERSION = "mingxuan.dream.db.version";
const LS_CUSTOM = "mingxuan.dream.custom";
const LS_DELETED = "mingxuan.dream.deleted";
const LS_HISTORY = "mingxuan.dream.history";
const LS_FAVORITES = "mingxuan.dream.favorites";

function hashId(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i);
    h |= 0;
  }
  return `d_${(h >>> 0).toString(36)}`;
}

function normalizeEntry(e: Partial<DreamEntry>, fallbackId?: string): DreamEntry | null {
  if (!e || typeof e !== "object" || typeof e.title !== "string" || !e.title) return null;
  const id = (typeof e.id === "string" && e.id) || fallbackId || hashId(e.title);
  return {
    id,
    title: e.title,
    category: (typeof e.category === "string" ? e.category : "其它") as DreamCategory,
    summary: typeof e.summary === "string" ? e.summary : "",
    content: typeof e.content === "string" ? e.content : "",
    tags: Array.isArray(e.tags) ? e.tags.filter((t): t is string => typeof t === "string") : [],
    source: e.source === "import" || e.source === "seed" || e.source === "crawl" ? e.source : "import",
    ...(typeof e.sourceUrl === "string" ? { sourceUrl: e.sourceUrl } : {}),
    updatedAt: typeof e.updatedAt === "number" && Number.isFinite(e.updatedAt) ? e.updatedAt : 0,
  };
}

const defaultMap = new Map<string, DreamEntry>();
for (const item of DEFAULT_DREAM_DB) {
  const normalized = normalizeEntry(item, item.id || hashId(item.title));
  if (normalized && !defaultMap.has(normalized.id)) defaultMap.set(normalized.id, normalized);
}

let initialized = false;
let batchDepth = 0;
let customMap = new Map<string, DreamEntry>();
let deletedSet = new Set<string>();
let allCache: DreamEntry[] = [];
let byIdCache = new Map<string, DreamEntry>();
let favoritesCache: string[] = [];
let historyCache: DreamHistoryItem[] = [];
let searchEngine: DreamSearchEngine | null = null;
const cleanTextCache = new WeakMap<DreamEntry, CleanDreamText>();

function readCustomMap(): Map<string, DreamEntry> {
  const raw = storageGet<unknown>(LS_CUSTOM, {});
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object"
      ? Object.values(raw)
      : [];
  const out = new Map<string, DreamEntry>();
  for (const item of list) {
    const n = normalizeEntry(item as Partial<DreamEntry>);
    if (n) out.set(n.id, n);
  }
  return out;
}

function readDeletedSet(): Set<string> {
  const raw = storageGet<unknown>(LS_DELETED, []);
  return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : []);
}

function readFavorites(): string[] {
  const raw = storageGet<unknown>(LS_FAVORITES, []);
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
}

function readHistory(): DreamHistoryItem[] {
  const raw = storageGet<unknown>(LS_HISTORY, []);
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: DreamHistoryItem[] = [];
  for (const x of raw) {
    if (!x || typeof x !== "object" || typeof (x as DreamHistoryItem).id !== "string" || typeof (x as DreamHistoryItem).query !== "string") continue;
    const item = x as DreamHistoryItem;
    if (seen.has(item.query)) continue;
    seen.add(item.query);
    out.push(item);
    if (out.length >= 50) break;
  }
  return out;
}

function rebuildCache(): void {
  const map = new Map<string, DreamEntry>();
  for (const [id, entry] of defaultMap) {
    if (!deletedSet.has(id)) map.set(id, entry);
  }
  for (const [id, entry] of customMap) map.set(id, entry);

  allCache = Array.from(map.values()).sort((a, b) => a.title.localeCompare(b.title, "zh"));
  byIdCache = new Map(allCache.map((e) => [e.id, e] as const));
  searchEngine = new DreamSearchEngine(allCache);
}

function dispatchChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("mx-dream-changed"));
}

function runBatch(fn: () => void): void {
  batchDepth++;
  try {
    fn();
  } finally {
    batchDepth--;
  }
}

function sameLibraryContent(a: DreamEntry, b: DreamEntry): boolean {
  return (
    a.title === b.title &&
    a.category === b.category &&
    a.summary === b.summary &&
    a.content === b.content &&
    a.source === b.source &&
    a.sourceUrl === b.sourceUrl &&
    a.tags.length === b.tags.length &&
    a.tags.every((t, i) => t === b.tags[i])
  );
}

function migrateLegacyIfPresent(): void {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(LS_LEGACY_DB);
  } catch {
    return;
  }
  if (raw === null) return;

  try {
    const arr = JSON.parse(raw) as unknown;
    if (Array.isArray(arr)) {
      for (const item of arr) {
        const entry = normalizeEntry(item as Partial<DreamEntry>);
        if (!entry) continue;
        const def = defaultMap.get(entry.id);
        if (entry.source === "import" || !def || !sameLibraryContent(entry, def)) {
          const existing = customMap.get(entry.id);
          if (!existing || entry.updatedAt >= existing.updatedAt) customMap.set(entry.id, entry);
        }
      }
    }
  } catch {
    /* 损坏 JSON 也要继续清理旧巨型 key */
  }

  // 旧收藏/历史原本就是独立 key；主动写回一次使它们进入 Tauri KV 队列。
  storageSet(LS_CUSTOM, Object.fromEntries(customMap));
  storageSet(LS_FAVORITES, readFavorites());
  storageSet(LS_HISTORY, readHistory());
  try {
    localStorage.removeItem(LS_LEGACY_DB);
  } catch {
    /* ignore */
  }
  storageRemove(LS_LEGACY_DB);
  storageRemove(LS_LEGACY_VERSION);
}

/** 同步触发初始化（用于 main.tsx 启动阶段），可重复调用以重新同步外部存储变更。 */
export function initDreamDb(): void {
  runBatch(() => {
    customMap = readCustomMap();
    deletedSet = readDeletedSet();
    migrateLegacyIfPresent();
    customMap = readCustomMap();
    deletedSet = readDeletedSet();
    favoritesCache = readFavorites();
    historyCache = readHistory();
    rebuildCache();
    initialized = true;
  });
  dispatchChanged();
}

function ensureInitialized(): void {
  if (!initialized) initDreamDb();
}

onStorageChange(LS_CUSTOM, () => {
  if (batchDepth > 0) return;
  customMap = readCustomMap();
  rebuildCache();
  dispatchChanged();
});
onStorageChange(LS_DELETED, () => {
  if (batchDepth > 0) return;
  deletedSet = readDeletedSet();
  rebuildCache();
  dispatchChanged();
});
onStorageChange(LS_FAVORITES, () => {
  if (batchDepth > 0) return;
  favoritesCache = readFavorites();
  dispatchChanged();
});
onStorageChange(LS_HISTORY, () => {
  if (batchDepth > 0) return;
  historyCache = readHistory();
  dispatchChanged();
});

/** 默认数据已随模块内存就绪，保留异步签名兼容旧调用方。 */
export function ensureCrawledDbLoaded(): Promise<void> {
  ensureInitialized();
  return Promise.resolve();
}

/** 返回模块内缓存的只读视图，调用方请勿原地修改。 */
export function getAllDreams(): DreamEntry[] {
  ensureInitialized();
  return allCache;
}

export function getDreamById(id: string): DreamEntry | undefined {
  ensureInitialized();
  return byIdCache.get(id);
}

function getEngine(): DreamSearchEngine {
  ensureInitialized();
  if (!searchEngine) rebuildCache();
  return searchEngine!;
}

function getCleanText(entry: DreamEntry): CleanDreamText {
  const cached = cleanTextCache.get(entry);
  if (cached) return cached;
  const clean = cleanDreamEntryText(entry);
  cleanTextCache.set(entry, clean);
  return clean;
}

/** 展示用干净标题（去掉「是什么意思？好不好？」SEO 后缀） */
export function cleanTitleOf(entry: DreamEntry): string {
  return getCleanText(entry).cleanTitle;
}

/** 展示用真实释义摘要（从正文提取，替代原网站广告前言摘要） */
export function cleanSummaryOf(entry: DreamEntry): string {
  return getCleanText(entry).summary || entry.summary;
}

/** 去水印/SEO 前言后的干净正文（保留心理学解梦与释梦段落） */
export function cleanBodyOf(entry: DreamEntry): string {
  return getCleanText(entry).body || entry.content;
}

/**
 * 关键字检索：支持空格分隔多词（AND 语义）、别名/核心词/标签优先与字段加权排序。
 * 保留原导出签名；空查询返回全库缓存。
 */
export function searchByKeyword(q: string): DreamEntry[] {
  ensureInitialized();
  const norm = q.trim();
  if (!norm) return allCache;
  return getEngine().keyword(norm);
}

/** 自然语言意象检索：中文领域词典分词 + 同义词扩展 + 字段加权 + 多意象覆盖度排序 */
export function searchByNatural(text: string, limit = 8): DreamEntry[] {
  ensureInitialized();
  if (!text.trim()) return [];
  return getEngine().natural(text, limit);
}

/** 带相关度分数与命中意象的检索结果（供 UI 展示匹配依据） */
export function searchDreamScored(text: string, limit = 30): ScoredDreamEntry[] {
  if (!text.trim()) return [];
  return getEngine().naturalScored(text, limit);
}

/**
 * 本地综合解梦：拆解多意象、匹配各自最贴切典籍条目，统计主题/情绪与传统辞令倾向，
 * 输出完整 Markdown 解梦签文（无需配置 AI 即可即时生成）。
 */
export function analyzeDream(text: string, maxSymbols?: number): DreamAnalysis {
  return getEngine().analyze(text, maxSymbols);
}

/** 为 AI 综合解读生成多意象精简 RAG 资料块（干净正文摘录、按意象去重） */
export function buildDreamAiContext(analysis: DreamAnalysis, maxItems?: number, maxCharsPerItem?: number): string {
  return getEngine().buildAiRagContext(analysis, maxItems, maxCharsPerItem);
}

/** 合并外部抓取 / 导入的条目：仅差异写入 custom，默认未改条目仍不落地。 */
export function mergeDreams(entries: Omit<DreamEntry, "id" | "updatedAt" | "source">[]) {
  ensureInitialized();
  const nextCustom = new Map(customMap);
  const nextDeleted = new Set(deletedSet);
  for (const e of entries) {
    if (!e || typeof e.title !== "string" || !e.title) continue;
    const baseId = hashId(e.title);
    let id = baseId;
    for (let n = 1; ; n++) {
      const existing = nextCustom.get(id) ?? defaultMap.get(id);
      if (!existing || existing.title === e.title) break;
      id = `${baseId}_${n}`;
    }
    const now = Date.now();
    nextCustom.set(id, {
      ...e,
      id,
      source: "import",
      updatedAt: now,
    });
    nextDeleted.delete(id);
  }
  customMap = nextCustom;
  deletedSet = nextDeleted;
  runBatch(() => {
    storageSet(LS_CUSTOM, Object.fromEntries(customMap));
    storageSet(LS_DELETED, Array.from(deletedSet));
  });
  rebuildCache();
  dispatchChanged();
  return allCache;
}

/**
 * 整体替换用户可见库：
 * 与默认库相同且仍存在的条目不进 custom；被排除的默认 id 记入 deleted（仅约百余 KB 字符串数组），
 * 新增或被修改的条目存入 custom，从而即使传入了完整 9000+ 条数组也不会重复序列化未改默认项。
 */
export function replaceAllDreams(entries: DreamEntry[]) {
  ensureInitialized();
  const present = new Map<string, DreamEntry>();
  for (const e of entries) {
    const n = normalizeEntry(e, e.id || hashId(e.title));
    if (n) present.set(n.id, n);
  }
  const nextCustom = new Map<string, DreamEntry>();
  for (const [id, entry] of present) {
    const def = defaultMap.get(id);
    if (!def || !sameLibraryContent(entry, def)) nextCustom.set(id, entry);
  }
  const nextDeleted: string[] = [];
  for (const id of defaultMap.keys()) {
    if (!present.has(id)) nextDeleted.push(id);
  }

  customMap = nextCustom;
  deletedSet = new Set(nextDeleted);
  runBatch(() => {
    storageSet(LS_CUSTOM, Object.fromEntries(customMap));
    storageSet(LS_DELETED, nextDeleted);
  });
  rebuildCache();
  dispatchChanged();
  return Array.from(present.values()).sort((a, b) => a.title.localeCompare(b.title, "zh"));
}

// ===== 解梦历史 =====

export interface DreamHistoryItem {
  id: string;
  query: string;
  matchedIds: string[];
  aiAnswer?: string;
  createdAt: number;
}

export function getDreamHistory(): DreamHistoryItem[] {
  ensureInitialized();
  return historyCache;
}

export function pushDreamHistory(item: Omit<DreamHistoryItem, "createdAt">) {
  ensureInitialized();
  historyCache = [{ ...item, createdAt: Date.now() }, ...historyCache.filter((h) => h.query !== item.query)].slice(0, 50);
  runBatch(() => {
    storageSet(LS_HISTORY, historyCache);
  });
  dispatchChanged();
}

// ===== 收藏 =====

export function getFavorites(): string[] {
  ensureInitialized();
  return favoritesCache;
}

export function toggleFavorite(id: string) {
  ensureInitialized();
  const list = favoritesCache.slice();
  const idx = list.indexOf(id);
  if (idx >= 0) list.splice(idx, 1);
  else list.unshift(id);
  favoritesCache = list;
  runBatch(() => {
    storageSet(LS_FAVORITES, favoritesCache);
  });
  dispatchChanged();
}

export function isFavorite(id: string): boolean {
  ensureInitialized();
  return favoritesCache.includes(id);
}

// ===== 资料库统计与重置 =====

export function dbStats() {
  ensureInitialized();
  const byCat: Record<string, number> = {};
  let lastUpdate = 0;
  for (const d of allCache) {
    byCat[d.category] = (byCat[d.category] ?? 0) + 1;
    if (d.updatedAt > lastUpdate) lastUpdate = d.updatedAt;
  }
  return { total: allCache.length, byCategory: byCat, lastUpdate };
}

/**
 * 清空用户增量（custom、deleted、history）与旧库残留，恢复纯净默认库；
 * 收藏夹默认保留（若需连同收藏一起清空请调用 clearDreamStorage）。
 */
export function resetDreamUserData(): void {
  resetInternal(false);
}

/** 完全清空梦境模块的用户数据（包含收藏夹）并恢复默认库。 */
export function clearDreamStorage(): void {
  resetInternal(true);
}

function resetInternal(clearFavoritesToo: boolean): void {
  runBatch(() => {
    storageRemove(LS_CUSTOM);
    storageRemove(LS_DELETED);
    storageRemove(LS_HISTORY);
    storageRemove(LS_LEGACY_DB);
    storageRemove(LS_LEGACY_VERSION);
    if (clearFavoritesToo) storageRemove(LS_FAVORITES);
    customMap = new Map();
    deletedSet = new Set();
    historyCache = [];
    if (clearFavoritesToo) favoritesCache = [];
    else favoritesCache = readFavorites();
    rebuildCache();
    initialized = true;
  });
  dispatchChanged();
}

/** 供设置页在清空后等待 Tauri 磁盘落盘完成。 */
export function flushDreamStorage(): Promise<void> {
  return flushStorage();
}
