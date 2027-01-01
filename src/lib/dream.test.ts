import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_DREAM_DB } from "./dream-db";
import {
  clearDreamStorage,
  dbStats,
  getAllDreams,
  getDreamById,
  getDreamHistory,
  getFavorites,
  initDreamDb,
  isFavorite,
  mergeDreams,
  pushDreamHistory,
  replaceAllDreams,
  resetDreamUserData,
  searchByKeyword,
  searchByNatural,
  toggleFavorite,
} from "./dream";

beforeEach(() => {
  localStorage.clear();
  clearDreamStorage();
});

describe("梦境资料库存储优化", () => {
  it("initDreamDb 不把内置巨型默认库写进 localStorage", () => {
    initDreamDb();
    expect(localStorage.getItem("mingxuan.dream.db")).toBeNull();
    expect(localStorage.getItem("mingxuan.dream.custom")).toBeNull();
    expect(getAllDreams().length).toBeGreaterThan(9000);
    expect(dbStats().total).toBe(getAllDreams().length);
  });

  it("mergeDreams 只持久化增量 custom 且重读可读、可搜索", () => {
    const beforeCount = getAllDreams().length;
    mergeDreams([
      { title: "测试梦见量子鲲鹏", category: "动物", summary: "定制梦境条目", content: "测试内容鲲鹏展翅", tags: ["鲲鹏"] },
    ]);
    expect(localStorage.getItem("mingxuan.dream.db")).toBeNull();
    const customRaw = localStorage.getItem("mingxuan.dream.custom");
    expect(customRaw).toBeTruthy();
    expect(customRaw!.length).toBeLessThan(5000);

    initDreamDb();
    expect(searchByKeyword("量子鲲鹏").some((e) => e.title === "测试梦见量子鲲鹏")).toBe(true);
    expect(getAllDreams().length).toBe(beforeCount + 1);
  });

  it("收藏与历史持久化，历史上限 50 条", () => {
    const id = getAllDreams()[0].id;
    toggleFavorite(id);
    expect(isFavorite(id)).toBe(true);
    expect(JSON.parse(localStorage.getItem("mingxuan.dream.favorites")!)).toContain(id);

    for (let i = 0; i < 60; i++) {
      pushDreamHistory({ id: `h_${i}`, query: `梦${i}`, matchedIds: [id] });
    }
    expect(getDreamHistory()).toHaveLength(50);
    expect(JSON.parse(localStorage.getItem("mingxuan.dream.history")!)).toHaveLength(50);

    initDreamDb();
    expect(isFavorite(id)).toBe(true);
    expect(getDreamHistory()).toHaveLength(50);
  });

  it("历史按查询去重且保留最新一条", () => {
    const id = getAllDreams()[0].id;
    pushDreamHistory({ id: "h_1", query: "梦见蛇", matchedIds: [id] });
    pushDreamHistory({ id: "h_2", query: "梦见蛇", matchedIds: [id], aiAnswer: "新解" });
    pushDreamHistory({ id: "h_3", query: "梦见水", matchedIds: [id] });
    expect(getDreamHistory().map((h) => h.id)).toEqual(["h_3", "h_2"]);
    initDreamDb();
    expect(getDreamHistory().map((h) => h.id)).toEqual(["h_3", "h_2"]);
  });

  it("mergeDreams 遇到哈希碰撞时保留不同标题条目并可重复合入", () => {
    const beforeCount = getAllDreams().length;
    const make = (title: string, content: string) => ({ title, category: "其它" as const, summary: "", content, tags: [] });
    mergeDreams([make("梦见Aa", "条目一"), make("梦见BB", "条目二")]);
    expect(getAllDreams().length).toBe(beforeCount + 2);
    mergeDreams([make("梦见Aa", "条目一更新"), make("梦见BB", "条目二更新")]);
    expect(getAllDreams().length).toBe(beforeCount + 2);
    expect(searchByKeyword("条目一更新").some((e) => e.title === "梦见Aa")).toBe(true);
    expect(searchByKeyword("条目二更新").some((e) => e.title === "梦见BB")).toBe(true);
  });

  it("旧版巨型 mingxuan.dream.db 迁移 custom 后删除，损坏 JSON 也安全清理", () => {
    const def = DEFAULT_DREAM_DB[0];
    const legacy = [
      { ...def, title: `${def.title}（用户改）` },
      { id: "custom_old_1", title: "旧版导入梦境", category: "自然", summary: "s", content: "c", tags: ["旧"], source: "import", updatedAt: 123 },
      def,
    ];
    localStorage.setItem("mingxuan.dream.db", JSON.stringify(legacy));
    initDreamDb();
    expect(localStorage.getItem("mingxuan.dream.db")).toBeNull();
    expect(localStorage.getItem("mingxuan.dream.db.version")).toBeNull();
    expect(getDreamById(def.id)?.title).toBe(`${def.title}（用户改）`);
    expect(getDreamById("custom_old_1")?.title).toBe("旧版导入梦境");

    localStorage.setItem("mingxuan.dream.db", "{broken json");
    expect(() => initDreamDb()).not.toThrow();
    expect(localStorage.getItem("mingxuan.dream.db")).toBeNull();
  });

  it("replaceAllDreams 以差异+排除 id 保存，resetDreamUserData 恢复默认库并保留收藏", () => {
    const baseline = getAllDreams().length;
    const keep = getAllDreams().slice(0, 5);
    toggleFavorite(keep[0].id);
    replaceAllDreams(keep);
    expect(getAllDreams()).toHaveLength(5);

    resetDreamUserData();
    expect(getAllDreams().length).toBe(baseline);
    expect(getAllDreams().length).toBeGreaterThan(9000);
    expect(localStorage.getItem("mingxuan.dream.custom")).toBeNull();
    expect(localStorage.getItem("mingxuan.dream.deleted")).toBeNull();
    expect(getDreamHistory()).toEqual([]);
      expect(isFavorite(keep[0].id)).toBe(true);
    expect(getFavorites()).toEqual([keep[0].id]);
  });

  it("keyword 与 natural 搜索正常且按 id O(1) 命中", () => {
    const sample = DEFAULT_DREAM_DB[0];
    expect(getDreamById(sample.id)?.id).toBe(sample.id);
    expect(searchByKeyword(sample.title).length).toBeGreaterThan(0);
    const coreWord = sample.title.replace(/^梦见/, '').replace(/是什么意思.*$/, '').slice(0, 2);
    const natural = searchByNatural(`梦见${coreWord}`, 5);
    expect(natural.length).toBeGreaterThan(0);
    expect(natural.length).toBeLessThanOrEqual(5);
  });
});
