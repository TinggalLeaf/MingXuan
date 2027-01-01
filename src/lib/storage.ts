/**
 * 明玄 · 统一 KV 存储引擎
 *
 * - 内存缓存立即生效；localStorage 作为同步镜像（配额超限时自动降级为内存 + Tauri 磁盘）。
 * - Tauri 下磁盘写入进入「同 key 合并 + 防抖 + 串行 invoke」队列，写入 app_data_dir/kv/ 原子文件。
 * - 支持跨标签页 storage 事件同步、同页订阅、启动磁盘水合与全量备份导入导出。
 */

import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "@/lib/env";

const DEBOUNCE_MS = 200;
const HYDRATED_EVENT = "mx-storage-hydrated";
const APP_KEY_PREFIX = "mingxuan.";
const LEGACY_SKIP_KEYS = new Set(["mingxuan.dream.db", "mingxuan.dream.db.version"]);

type DiskOp = { kind: "set"; raw: string } | { kind: "remove" };
type ChangeListener = (value: unknown) => void;

const memory = new Map<string, string>();
const lastSeenLocal = new Map<string, string | null>();
const pendingOps = new Map<string, DiskOp>();
const listeners = new Map<string, Set<ChangeListener>>();

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let activeDrain: Promise<void> | null = null;
let initPromise: Promise<void> | null = null;

function parseRaw(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function serialize(value: unknown): string {
  const raw = JSON.stringify(value);
  return raw === undefined ? "null" : raw;
}

function localRead(key: string): { ok: boolean; raw: string | null } {
  try {
    return { ok: true, raw: localStorage.getItem(key) };
  } catch {
    return { ok: false, raw: null };
  }
}

function localWrite(key: string, raw: string): void {
  try {
    localStorage.setItem(key, raw);
    lastSeenLocal.set(key, raw);
  } catch {
    lastSeenLocal.set(key, localRead(key).raw);
  }
}

function localErase(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
  lastSeenLocal.set(key, localRead(key).raw);
}

/** 检测调用方绕过 storageSet 直接改 localStorage 的情况（如测试或旧组件清理）。 */
function syncExternalLocal(key: string): void {
  const r = localRead(key);
  if (!r.ok) return;
  if (!lastSeenLocal.has(key)) {
    if (r.raw !== null && memory.get(key) !== r.raw) memory.set(key, r.raw);
    lastSeenLocal.set(key, r.raw);
    return;
  }
  if (lastSeenLocal.get(key) !== r.raw) {
    if (r.raw === null) memory.delete(key);
    else memory.set(key, r.raw);
    lastSeenLocal.set(key, r.raw);
  }
}

function notify(key: string): void {
  const set = listeners.get(key);
  if (!set || set.size === 0) return;
  const raw = memory.get(key);
  const value = raw === undefined ? undefined : parseRaw(raw);
  for (const cb of Array.from(set)) {
    try {
      cb(value);
    } catch {
      /* 单个订阅者异常不影响其他订阅者 */
    }
  }
}

function clearDebounceTimer(): void {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

function scheduleDrain(): void {
  if (!isTauri) return;
  clearDebounceTimer();
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void ensureDrain().catch(() => {
      /* 失败项已放回 pendingOps，后续写入或退出时会重试 */
    });
  }, DEBOUNCE_MS);
}

async function drainLoop(): Promise<void> {
  while (pendingOps.size > 0) {
    const batch = Array.from(pendingOps.entries());
    for (const [key] of batch) pendingOps.delete(key);
    for (let i = 0; i < batch.length; i++) {
      const [key, op] = batch[i];
      try {
        if (op.kind === "set") {
          await invoke("kv_write", { key, value: op.raw });
        } else {
          await invoke("kv_remove", { key });
        }
      } catch (err) {
        for (let j = i; j < batch.length; j++) {
          const [pendingKey, pendingOp] = batch[j];
          if (!pendingOps.has(pendingKey)) pendingOps.set(pendingKey, pendingOp);
        }
        throw err;
      }
    }
  }
}

function ensureDrain(): Promise<void> {
  if (!isTauri || pendingOps.size === 0) return Promise.resolve();
  if (!activeDrain) {
    activeDrain = drainLoop().finally(() => {
      activeDrain = null;
    });
  }
  return activeDrain;
}

export function storageGet<T>(key: string, fallback: T): T {
  syncExternalLocal(key);
  const raw = memory.get(key);
  if (raw === undefined) return fallback;
  return parseRaw(raw) as T;
}

export function storageSet<T>(key: string, value: T): void {
  const raw = serialize(value);
  memory.set(key, raw);
  localWrite(key, raw);
  if (isTauri) {
    pendingOps.set(key, { kind: "set", raw });
    scheduleDrain();
  }
  notify(key);
}

export function storageRemove(key: string): void {
  memory.delete(key);
  localErase(key);
  if (isTauri) {
    pendingOps.set(key, { kind: "remove" });
    scheduleDrain();
  }
  notify(key);
}

/** 读取未经 JSON.parse 的字符串镜像（不存在返回 null）。 */
export function storageGetRaw(key: string): string | null {
  syncExternalLocal(key);
  return memory.get(key) ?? null;
}

/** 直接写入原始字符串；磁盘同样原样保存。常规对象存取请用 storageSet。 */
export function storageSetRaw(key: string, raw: string): void {
  memory.set(key, raw);
  localWrite(key, raw);
  if (isTauri) {
    pendingOps.set(key, { kind: "set", raw });
    scheduleDrain();
  }
  notify(key);
}

export function onStorageChange(key: string, cb: ChangeListener): () => void {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(cb);
  return () => {
    set.delete(cb);
    if (set.size === 0) listeners.delete(key);
  };
}

/** 立即刷入防抖队列中的全部写入，等待 Rust invoke 真正完成磁盘替换后 resolve。 */
export async function flushStorage(): Promise<void> {
  clearDebounceTimer();
  while (isTauri && (pendingOps.size > 0 || activeDrain !== null)) {
    const running = activeDrain ?? ensureDrain();
    await running;
  }
}

/**
 * 从 Tauri KV 磁盘目录水合全部数据。
 * 冲突时保留本地 localStorage/内存中尚未落盘的值并回写磁盘；本地缺失的 key 由磁盘恢复。
 */
export function initStorage(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    if (isTauri) {
      let entries: Array<[string, string]> | Record<string, string> | null = null;
      try {
        entries = await invoke<Array<[string, string]> | Record<string, string>>("kv_load_all");
      } catch {
        /* 磁盘读取失败时仍完成本地水合并广播事件 */
      }
      const disk = new Map<string, string>();
      if (Array.isArray(entries)) {
        for (const item of entries) {
          if (Array.isArray(item) && typeof item[0] === "string" && typeof item[1] === "string") {
            disk.set(item[0], item[1]);
          }
        }
      } else if (entries && typeof entries === "object") {
        for (const [k, v] of Object.entries(entries)) {
          if (typeof v === "string") disk.set(k, v);
        }
      }

      const localKeys: string[] = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(APP_KEY_PREFIX) && !LEGACY_SKIP_KEYS.has(k)) localKeys.push(k);
        }
      } catch {
        /* ignore */
      }

      const changed = new Set<string>();
      for (const key of new Set([...disk.keys(), ...memory.keys(), ...localKeys])) {
        syncExternalLocal(key);
        const localRaw = memory.get(key);
        const diskRaw = disk.get(key);
        if (localRaw !== undefined) {
          if (diskRaw !== localRaw) {
            pendingOps.set(key, { kind: "set", raw: localRaw });
            changed.add(key);
          }
        } else if (diskRaw !== undefined) {
          memory.set(key, diskRaw);
          localWrite(key, diskRaw);
          changed.add(key);
        }
      }

      for (const key of changed) notify(key);
    }
    try {
      window.dispatchEvent(new CustomEvent(HYDRATED_EVENT));
    } catch {
      /* 非浏览器环境忽略 */
    }
  })();
  return initPromise;
}

/** 导出全部应用 KV（值为反序列化后的对象/数组/原始值）。 */
export function exportAllStorage(): Record<string, unknown> {
  const keys = new Set<string>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(APP_KEY_PREFIX)) keys.add(k);
    }
  } catch {
    /* ignore */
  }
  for (const k of memory.keys()) keys.add(k);
  for (const k of pendingOps.keys()) keys.add(k);

  const out: Record<string, unknown> = {};
  for (const key of keys) {
    syncExternalLocal(key);
    const raw = memory.get(key);
    if (raw !== undefined) out[key] = parseRaw(raw);
  }
  return out;
}

/** 导入 exportAllStorage 生成的备份（或任意 key → 值字典），立即更新内存并排队持久化。 */
export function importAllStorage(data: Record<string, unknown>): void {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("存储备份格式不正确（应为对象）");
  }
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) storageSet(key, value);
  }
}

export function useStorageValue<T>(key: string, fallback: T): T {
  const [value, setValue] = useState<T>(() => storageGet(key, fallback));
  useEffect(() => {
    setValue(storageGet(key, fallback));
    return onStorageChange(key, (next) => {
      setValue(next === undefined ? fallback : (next as T));
    });
    // fallback 仅作为无值时的兜底，不以其对象引用变化触发重订阅
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return value;
}

if (typeof window !== "undefined") {
  const flushBestEffort = () => {
    if (isTauri && pendingOps.size > 0) void flushStorage().catch(() => {});
  };
  window.addEventListener("beforeunload", flushBestEffort);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flushBestEffort();
    });
  }

  window.addEventListener("storage", (event: StorageEvent) => {
    if (event.storageArea && event.storageArea !== localStorage) return;
    if (event.key === null) {
      for (const key of Array.from(memory.keys())) {
        memory.delete(key);
        lastSeenLocal.set(key, localRead(key).raw);
        notify(key);
      }
      return;
    }
    if (event.newValue === null) memory.delete(event.key);
    else memory.set(event.key, event.newValue);
    lastSeenLocal.set(event.key, localRead(event.key).raw);
    notify(event.key);
  });
}
