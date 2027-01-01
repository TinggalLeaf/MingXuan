import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadLocationConfig, saveLocationConfig, searchLocation } from "./location";

type InvokeFn = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

const invokeState: { impl: InvokeFn | null; calls: Array<{ cmd: string; args?: Record<string, unknown> }> } = {
  impl: null,
  calls: [],
};

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (cmd: string, args?: Record<string, unknown>) => {
    invokeState.calls.push({ cmd, args });
    if (!invokeState.impl) throw new Error("invoke 未注入");
    return invokeState.impl(cmd, args);
  },
}));

// storage.ts 顶层依赖 invoke（Tauri 磁盘水合），mock 掉以隔离 KV 层
vi.mock("./storage", () => ({
  storageGet: (key: string, fallback: unknown) => {
    if (!(key in memStore)) return fallback;
    try {
      return JSON.parse(memStore[key]);
    } catch {
      return memStore[key];
    }
  },
  storageSet: (key: string, value: unknown) => {
    memStore[key] = JSON.stringify(value);
  },
  storageRemove: (key: string) => {
    delete memStore[key];
  },
}));

const memStore: Record<string, string> = {};

function setCfg(cfg: { provider: string; apiKey: string }) {
  saveLocationConfig(cfg as never);
}

beforeEach(() => {
  for (const k of Object.keys(memStore)) delete memStore[k];
  invokeState.calls.length = 0;
  invokeState.impl = null;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("searchLocation 严格诊断模式", () => {
  it("普通模式在后端失败时静默降级到内置城市库，不抛错", async () => {
    setCfg({ provider: "amap", apiKey: "bad-key" });
    invokeState.impl = () => Promise.reject(new Error("高德请求失败：INVALID_USER_KEY"));
    const r = await searchLocation("北京");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].source).toBe("local");
  });

  it("严格模式下后端失败如实抛出原因", async () => {
    setCfg({ provider: "amap", apiKey: "bad-key" });
    invokeState.impl = () => Promise.reject(new Error("高德请求失败：INVALID_USER_KEY"));
    await expect(searchLocation("北京", { strict: true })).rejects.toThrow("INVALID_USER_KEY");
  });

  it("严格模式下未配置 Key 时直接报错，不发起请求也不降级", async () => {
    setCfg({ provider: "amap", apiKey: "" });
    await expect(searchLocation("北京", { strict: true })).rejects.toThrow("API Key 未配置");
    expect(invokeState.calls).toHaveLength(0);
  });

  it("严格模式下空结果给明确提示而非静默成功", async () => {
    setCfg({ provider: "baidu", apiKey: "k" });
    invokeState.impl = () => Promise.resolve([]);
    await expect(searchLocation("不存在的地方xyz", { strict: true })).rejects.toThrow("没有返回结果");
  });

  it("严格模式下后端返回结果时正常通过", async () => {
    setCfg({ provider: "amap", apiKey: "k" });
    invokeState.impl = () =>
      Promise.resolve([{ name: "北京", longitude: 116.4, latitude: 39.9, timezone: 8, source: "amap" }]);
    const r = await searchLocation("北京", { strict: true });
    expect(r).toHaveLength(1);
    expect(r[0].source).toBe("amap");
    expect(r[0].timezone).toBe(8);
  });

  it("本地库模式走后端 local 分支，严格模式同样可用", async () => {
    setCfg({ provider: "local", apiKey: "" });
    invokeState.impl = () => Promise.resolve([]);
    const r = await searchLocation("北京", { strict: true });
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].source).toBe("local");
  });

  it("配置读写往返保持 provider 与 Key", () => {
    setCfg({ provider: "baidu", apiKey: "abc" });
    const cfg = loadLocationConfig();
    expect(cfg.provider).toBe("baidu");
    expect(cfg.apiKey).toBe("abc");
  });
});
