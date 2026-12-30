import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteProfile,
  flushProfiles,
  importProfiles,
  initProfilesStore,
  loadProfiles,
  profileSummary,
  saveProfile,
} from "./profiles";
import type { SavedProfile } from "./profiles";
import { flushStorage } from "./storage";

const envState = vi.hoisted(() => ({ isTauri: false }));
const invokeMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/env", () => ({
  get isTauri() {
    return envState.isTauri;
  },
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));

function makeEntry(label: string) {
  return {
    label,
    relation: "本人" as const,
    profile: {
      calendarType: "solar",
      gender: "male",
      year: 1990,
      month: 5,
      day: 20,
      hour: 8,
      minute: 30,
    } as unknown as SavedProfile["profile"],
  };
}

beforeEach(async () => {
  await flushStorage().catch(() => {});
  envState.isTauri = false;
  invokeMock.mockReset();
  invokeMock.mockResolvedValue("[]");
  localStorage.clear();
  importProfiles([]);
});

afterEach(() => {
  envState.isTauri = false;
});

describe("saveProfile / loadProfiles / deleteProfile", () => {
  it("新增后排在最前，删除后移除", () => {
    const a = saveProfile(makeEntry("甲"));
    const b = saveProfile(makeEntry("乙"));
    let list = loadProfiles();
    expect(list.map((p) => p.id)).toEqual([b.id, a.id]);

    deleteProfile(a.id);
    list = loadProfiles();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(b.id);
  });

  it("保存时生成 id 与 createdAt，并广播变更事件", () => {
    let fired = false;
    window.addEventListener("mx-profiles-changed", () => { fired = true; });
    const p = saveProfile(makeEntry("测试"));
    expect(p.id).toMatch(/^p_/);
    expect(p.createdAt).toBeGreaterThan(0);
    expect(fired).toBe(true);
  });

  it("localStorage 持久化", () => {
    saveProfile(makeEntry("持久"));
    const raw = localStorage.getItem("mingxuan.profiles");
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!)).toHaveLength(1);
  });
});

describe("importProfiles", () => {
  it("整体替换并返回条数", () => {
    saveProfile(makeEntry("旧"));
    const n = importProfiles([
      { id: "p_1", label: "新1", relation: "家人", profile: makeEntry("").profile, createdAt: 1 },
      { id: "p_2", label: "新2", relation: "朋友", profile: makeEntry("").profile, createdAt: 2 },
    ]);
    expect(n).toBe(2);
    expect(loadProfiles().map((p) => p.label)).toEqual(["新1", "新2"]);
  });

  it("过滤掉缺字段的脏数据", () => {
    const n = importProfiles([
      { id: "p_1", label: "有效", profile: makeEntry("").profile },
      { label: "缺 id" },
      null,
      "junk",
    ]);
    expect(n).toBe(1);
    expect(loadProfiles()[0].label).toBe("有效");
    expect(loadProfiles()[0].relation).toBe("其他");
  });

  it("非数组输入抛错", () => {
    expect(() => importProfiles({ a: 1 })).toThrow("格式不正确");
  });
});

describe("initProfilesStore 合并迁移", () => {
  it("Tauri 下按 id 合并本地、KV 磁盘与旧 profiles.json，不丢本地新增且保留较新版本", async () => {
    const sharedProfile = makeEntry("共享").profile;
    const localOnly = saveProfile(makeEntry("本地独有"));
    importProfiles([
      { ...localOnly, label: "本地新版", updatedAt: 200, createdAt: 100 },
    ]);
    const kvList = [
      { id: localOnly.id, label: "磁盘旧版", relation: "本人", profile: sharedProfile, createdAt: 100, updatedAt: 150 },
      { id: "p_kv", label: "KV 独有", relation: "家人", profile: sharedProfile, createdAt: 10, updatedAt: 10 },
    ];
    const legacyList = [
      { id: "p_legacy", label: "旧文件独有", relation: "朋友", profile: sharedProfile, createdAt: 20 },
    ];
    envState.isTauri = true;
    invokeMock.mockImplementation((cmd: string) => {
      if (cmd === "kv_load_all") return Promise.resolve([["mingxuan.profiles", JSON.stringify(kvList)]]);
      if (cmd === "kv_read") return Promise.resolve(JSON.stringify(kvList));
      if (cmd === "read_profiles") return Promise.resolve(JSON.stringify(legacyList));
      return Promise.resolve(undefined);
    });

    await initProfilesStore();
    await flushProfiles();
    const list = loadProfiles();
    expect(list.find((p) => p.id === localOnly.id)?.label).toBe("本地新版");
    expect(list.find((p) => p.id === "p_kv")?.label).toBe("KV 独有");
    expect(list.find((p) => p.id === "p_legacy")?.label).toBe("旧文件独有");
    expect(invokeMock).toHaveBeenCalledWith("write_profiles", expect.objectContaining({ json: expect.any(String) }));
    expect(invokeMock).toHaveBeenCalledWith("kv_write", expect.objectContaining({ key: "mingxuan.profiles" }));
  });
});

describe("profileSummary", () => {
  it("拼接性别 / 历法 / 日期 / 时间", () => {
    const p = makeEntry("x").profile;
    expect(profileSummary(p)).toBe("乾 · 公历 1990-5-20 08:30");
  });
});
