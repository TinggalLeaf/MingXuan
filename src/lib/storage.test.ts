import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  exportAllStorage,
  flushStorage,
  importAllStorage,
  initStorage,
  onStorageChange,
  storageGet,
  storageRemove,
  storageSet,
} from "./storage";

const envState = vi.hoisted(() => ({ isTauri: true }));
const invokeMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/env", () => ({
  get isTauri() {
    return envState.isTauri;
  },
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));

let seq = 0;
function nextKey(label: string) {
  seq += 1;
  return `mingxuan.test.${label}.${seq}`;
}

beforeEach(async () => {
  await flushStorage().catch(() => {});
  invokeMock.mockReset();
  invokeMock.mockResolvedValue(undefined);
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("storageGet / storageSet / storageRemove", () => {
  it("对象写入 JSON 镜像，读取反序列化，删除后返回 fallback", async () => {
    const key = nextKey("basic");
    const value = { a: 1, nested: { 中文: ["梦", 2] } };
    storageSet(key, value);
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual(value);
    expect(storageGet(key, null)).toEqual(value);
    storageRemove(key);
    expect(localStorage.getItem(key)).toBeNull();
    expect(storageGet(key, "fallback")).toBe("fallback");
    await flushStorage();
    expect(invokeMock).toHaveBeenCalledWith("kv_remove", { key });
  });

  it("兼容旧版直接存放在 localStorage 的 JSON 或纯字符串", () => {
    const key = nextKey("legacy");
    localStorage.setItem(key, JSON.stringify({ old: true }));
    expect(storageGet(key, null)).toEqual({ old: true });
    localStorage.setItem(key, "plain-text");
    expect(storageGet<string>(key, "")).toBe("plain-text");
  });
});

describe("防抖队列与 flushStorage", () => {
  it("同 key 连续写防抖合并，只落盘最新值", async () => {
    vi.useFakeTimers();
    const key = nextKey("debounce");
    storageSet(key, { v: 1 });
    storageSet(key, { v: 2 });
    storageSet(key, { v: 3 });
    expect(invokeMock).not.toHaveBeenCalledWith("kv_write", expect.objectContaining({ key }));
    await vi.advanceTimersByTimeAsync(250);
    const writes = invokeMock.mock.calls.filter(([cmd, args]) => cmd === "kv_write" && args.key === key);
    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0][1].value)).toEqual({ v: 3 });
  });

  it("批次写入中途失败时已删出队列的后续 key 不丢失，恢复后重试且不被旧值覆盖", async () => {
    const k1 = nextKey("retry1");
    const k2 = nextKey("retry2");
    const k3 = nextKey("retry3");
    let fail = true;
    invokeMock.mockImplementation((cmd: string, args: { key?: string }) => {
      if (fail && cmd === "kv_write" && args.key === k1) return Promise.reject(new Error("disk full"));
      return Promise.resolve(undefined);
    });
    storageSet(k1, 1);
    storageSet(k2, 2);
    storageSet(k3, 3);

    await expect(flushStorage()).rejects.toThrow("disk full");
    expect(invokeMock.mock.calls.filter(([cmd, a]) => cmd === "kv_write" && a.key === k2)).toHaveLength(0);

    fail = false;
    storageSet(k1, 99);
    await flushStorage();
    const writesFor = (k: string) => invokeMock.mock.calls.filter(([cmd, a]) => cmd === "kv_write" && a.key === k);
    expect(writesFor(k1)).toHaveLength(2);
    expect(JSON.parse(writesFor(k1)[1][1].value)).toBe(99);
    expect(writesFor(k2)).toHaveLength(1);
    expect(writesFor(k3)).toHaveLength(1);
  });

  it("flushStorage 立即清队列并等待 Rust 写入完成后才 resolve", async () => {
    const key = nextKey("flush");
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    invokeMock.mockImplementation((cmd: string) => (cmd === "kv_write" ? gate : Promise.resolve()));

    storageSet(key, { v: "a" });
    storageSet(key, { v: "b" });
    let finished = false;
    const p = flushStorage().then(() => { finished = true; });
    await Promise.resolve();
    expect(finished).toBe(false);
    const writes = invokeMock.mock.calls.filter(([cmd, args]) => cmd === "kv_write" && args.key === key);
    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0][1].value)).toEqual({ v: "b" });

    release();
    await p;
    expect(finished).toBe(true);
  });
});

describe("订阅与跨标签同步", () => {
  it("onStorageChange 收到同 key 新值，取消后不再通知，storage 事件同步内存", () => {
    const key = nextKey("sub");
    const values: unknown[] = [];
    const off = onStorageChange(key, (v) => values.push(v));
    storageSet(key, { n: 1 });
    expect(values).toEqual([{ n: 1 }]);
    off();
    storageSet(key, { n: 2 });
    expect(values).toEqual([{ n: 1 }]);

    const crossValues: unknown[] = [];
    const offCross = onStorageChange(key, (v) => crossValues.push(v));
    window.dispatchEvent(new StorageEvent("storage", { key, newValue: JSON.stringify({ n: 3 }) }));
    expect(storageGet(key, null)).toEqual({ n: 3 });
    expect(crossValues).toEqual([{ n: 3 }]);
    offCross();
  });
});

describe("配额安全与水合、备份", () => {
  it("localStorage QuotaExceededError 不丢内存数据且继续写 Tauri 磁盘", async () => {
    const key = nextKey("quota");
    vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("quota exceeded", "QuotaExceededError");
    });
    const big = { text: "梦境".repeat(1000) };
    expect(() => storageSet(key, big)).not.toThrow();
    expect(storageGet(key, null)).toEqual(big);
    await flushStorage();
    expect(invokeMock).toHaveBeenCalledWith("kv_write", { key, value: JSON.stringify(big) });
  });

  it("initStorage 从磁盘恢复本地缺失 key 并发出水合事件", async () => {
    const key = nextKey("hydrate");
    invokeMock.mockImplementation((cmd: string) => {
      if (cmd === "kv_load_all") return Promise.resolve([[key, JSON.stringify({ fromDisk: "水合" })]] as Array<[string, string]>);
      return Promise.resolve(undefined);
    });
    let hydrated = false;
    window.addEventListener("mx-storage-hydrated", () => { hydrated = true; }, { once: true });
    await initStorage();
    expect(hydrated).toBe(true);
    expect(storageGet(key, null)).toEqual({ fromDisk: "水合" });
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ fromDisk: "水合" });
  });

  it("importAllStorage / exportAllStorage 往返一致", async () => {
    const k1 = nextKey("export1");
    const k2 = nextKey("export2");
    const data = { [k1]: { theme: "light", n: 1.2 }, [k2]: ["a", "b"] };
    importAllStorage(data);
    const exported = exportAllStorage();
    expect(exported[k1]).toEqual(data[k1]);
    expect(exported[k2]).toEqual(data[k2]);

    storageRemove(k1);
    storageRemove(k2);
    expect(storageGet(k1, null)).toBeNull();
    importAllStorage(exported);
    expect(storageGet(k1, null)).toEqual(data[k1]);
    expect(storageGet(k2, null)).toEqual(data[k2]);
    await flushStorage();
  });
});
