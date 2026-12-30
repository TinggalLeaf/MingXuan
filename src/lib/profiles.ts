/**
 * 命盘存档库：把出生档案（本人/他人）保存到本地，供各排盘页快捷调用。
 * 统一走 storage.ts（内存 + localStorage 镜像 + Tauri KV 原子落盘），
 * 启动时按 id 合并本地、KV 磁盘与旧 profiles.json（冲突取 updatedAt/createdAt 较新者）。
 */

import type { BirthProfile } from "mingyu-core";
import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "@/lib/env";
import { flushStorage, initStorage, onStorageChange, storageGet, storageSet } from "@/lib/storage";

const LS_KEY = "mingxuan.profiles";
const LEGACY_MIGRATED_KEY = "mingxuan.profiles.legacyMigrated";

export interface SavedProfile {
  id: string;
  label: string;
  /** 关系标签：本人 / 家人 / 伴侣 / 朋友 / 其他 */
  relation: "本人" | "家人" | "伴侣" | "朋友" | "其他";
  profile: BirthProfile;
  createdAt: number;
  updatedAt?: number;
}

let lastLegacyWrite: Promise<unknown> = Promise.resolve();

function profileTime(p: SavedProfile): number {
  return (typeof p.updatedAt === "number" ? p.updatedAt : p.createdAt) || 0;
}

function normalizeProfiles(raw: unknown): SavedProfile[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedProfile[] = [];
  for (const p of raw) {
    if (!p || typeof p !== "object") continue;
    const item = p as Partial<SavedProfile>;
    if (typeof item.id !== "string" || !item.id || typeof item.label !== "string" || !item.profile) continue;
    out.push({
      id: item.id,
      label: item.label,
      relation: item.relation ?? "其他",
      profile: item.profile,
      createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
      ...(typeof item.updatedAt === "number" ? { updatedAt: item.updatedAt } : {}),
    });
  }
  return out;
}

/** 按 id 取并集；同 id 保留 updatedAt/createdAt 较大者（相等时保留 base 列表项）。 */
export function mergeProfilesById(base: SavedProfile[], incoming: SavedProfile[]): SavedProfile[] {
  const map = new Map<string, SavedProfile>();
  for (const p of base) if (!map.has(p.id)) map.set(p.id, p);
  for (const p of incoming) {
    const cur = map.get(p.id);
    if (!cur || profileTime(p) > profileTime(cur)) map.set(p.id, p);
  }
  return Array.from(map.values());
}

/** 应用启动时调用：合并本地、KV 磁盘与旧 profiles.json 后统一持久化。 */
export async function initProfilesStore(): Promise<void> {
  let merged = loadProfiles();
  if (isTauri) {
    try {
      await initStorage();
    } catch {
      /* KV 水合失败时仍用本地数据 */
    }

    const sources: SavedProfile[][] = [];
    try {
      const kvRaw = await invoke<string | null>("kv_read", { key: LS_KEY });
      if (kvRaw) sources.push(normalizeProfiles(JSON.parse(kvRaw)));
    } catch {
      /* 新装环境无旧 KV 文件 */
    }

    if (!storageGet<boolean>(LEGACY_MIGRATED_KEY, false)) {
      try {
        const json = await invoke<string>("read_profiles");
        sources.push(normalizeProfiles(JSON.parse(json)));
      } catch {
        /* 旧文件不存在或损坏时忽略 */
      }
      storageSet(LEGACY_MIGRATED_KEY, true);
    }

    for (const list of sources) merged = mergeProfilesById(merged, list);
  }
  persist(merged);
}

export function loadProfiles(): SavedProfile[] {
  return normalizeProfiles(storageGet<unknown>(LS_KEY, []));
}

function persist(list: SavedProfile[]) {
  storageSet(LS_KEY, list);
  if (isTauri) {
    // 保留旧 profiles.json 同步写，便于降级回旧版本时数据一致；主存储已是 KV 文件。
    const json = JSON.stringify(list);
    lastLegacyWrite = invoke("write_profiles", { json }).catch(() => {});
  }
}

/** 等待当前命盘数据写入 Tauri KV 磁盘与旧兼容文件。 */
export async function flushProfiles(): Promise<void> {
  await Promise.all([flushStorage(), lastLegacyWrite]);
}

onStorageChange(LS_KEY, () => {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("mx-profiles-changed"));
});

export function saveProfile(entry: Omit<SavedProfile, "id" | "createdAt">): SavedProfile {
  const now = Date.now();
  const saved: SavedProfile = {
    ...entry,
    id: `p_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: now,
    updatedAt: now,
  };
  persist([saved, ...loadProfiles()]);
  return saved;
}

export function deleteProfile(id: string) {
  persist(loadProfiles().filter((p) => p.id !== id));
}

/**
 * 从备份导入命盘列表（整体替换）。
 * 走统一 persist 通道更新内存、localStorage、Tauri KV 与旧 profiles.json。
 * 返回实际导入的条数；数据不合法时抛错。
 */
export function importProfiles(raw: unknown): number {
  if (!Array.isArray(raw)) throw new Error("命盘数据格式不正确（应为数组）");
  const list = normalizeProfiles(raw).map((p) => ({
    ...p,
    updatedAt: p.updatedAt ?? p.createdAt,
  }));
  persist(list);
  return list.length;
}

/** 命盘摘要（列表展示用） */
export function profileSummary(p: BirthProfile): string {
  const cal = p.calendarType === "lunar" ? "农历" : "公历";
  const sex = p.gender === "male" ? "乾" : p.gender === "female" ? "坤" : "";
  const time =
    p.hour !== undefined
      ? `${String(p.hour).padStart(2, "0")}:${String(p.minute ?? 0).padStart(2, "0")}`
      : p.timeIndex !== undefined
        ? `时辰${p.timeIndex}`
        : "";
  return `${sex} · ${cal} ${p.year}-${p.month}-${p.day} ${time}`;
}
