import { describe, expect, it } from "vitest";
import {
  calcWuge,
  checkNamingDb,
  generateNames,
  getNamingStats,
  getStroke,
  lookupName,
} from "./naming";

const baseOpts = {
  surname: "李",
  source: "all" as const,
  gender: "" as const,
  allowGeneral: false,
  dislikeChars: [] as string[],
  minStroke: 3,
  maxStroke: 30,
  limit: 60,
};

describe("雅名起名引擎", () => {
  it("离线雅名库来自 yzh-7/naming-app，计数与来源完整", async () => {
    const stats = await getNamingStats();
    expect(stats.poeticCount).toBe(1461);
    expect(stats.realCount).toBe(5159);
    expect(stats.bySource.shijing).toBe(153);
    expect(stats.bySource.chuci).toBe(301);
    expect(stats.bySource.lunyu).toBe(90);
    expect(stats.bySource.tangshi).toBe(152);
    expect(stats.bySource.songci).toBe(709);
    expect(stats.bySource.daofa).toBe(32);
    expect(stats.bySource.yuefu).toBe(24);
    expect(stats.bySource.real).toBe(5159);
    expect(stats.upstream.repo).toBe("yzh-7/naming-app");
    expect(stats.upstream.license).toBe("MIT");
  });

  it("词库状态可直接在非桌面环境就绪", async () => {
    const st = await checkNamingDb();
    expect(st.available).toBe(true);
    expect(st.indexesReady).toBe(true);
    expect(st.message).toContain("1461");
    expect(st.message).toContain("5159");
  });

  it("为李某生成三才五格大吉、带拼音字义与成词层标记的候选", async () => {
    const list = await generateNames(baseOpts);
    expect(list.length).toBe(60);
    for (const c of list) {
      expect(c.fullName).toBe(`李${c.firstName}`);
      expect(c.firstName).toHaveLength(2);
      expect(c.pinyin.length).toBeGreaterThan(0);
      expect(c.gloss).toHaveLength(2);
      expect(c.wordTier).not.toBe("none");
      expect(c.sourceLabel.length).toBeGreaterThan(0);
      expect(c.stroke1).toBe(getStroke(c.firstName[0]));
      expect(c.stroke2).toBe(getStroke(c.firstName[1]));
      const w = calcWuge(c.fullName);
      expect(w.ren.kind).toBe("大吉");
      expect(w.di.kind).toBe("大吉");
      expect(w.zong.kind).toBe("大吉");
      expect(w.wai.kind).toBe("大吉");
      expect(w.sancaiKind).toBe("大吉");
    }
    for (let i = 1; i < list.length; i++) {
      expect(list[i - 1].score).toBeGreaterThanOrEqual(list[i].score);
    }
  });

  it("支持按出处、性别、忌用字筛选；容许中吉后候选不减少", async () => {
    const shijing = await generateNames({
      ...baseOpts,
      source: "shijing",
      allowGeneral: true,
      wordOnly: false,
      limit: 100,
    });
    expect(shijing.length).toBeGreaterThan(0);
    expect(shijing.every((c) => c.source === "shijing" && c.sourceLabel === "诗经")).toBe(true);

    const female = await generateNames({
      ...baseOpts,
      gender: "女",
      allowGeneral: true,
      wordOnly: false,
      limit: 200,
    });
    expect(female.length).toBeGreaterThan(0);
    expect(female.every((c) => c.genderSide === "f" || c.genderSide === "n")).toBe(true);

    const avoided = await generateNames({
      ...baseOpts,
      allowGeneral: true,
      wordOnly: false,
      dislikeChars: ["思"],
      limit: 500,
    });
    expect(avoided.length).toBeGreaterThan(0);
    expect(avoided.every((c) => !c.firstName.includes("思"))).toBe(true);

    const strict = await generateNames({ ...baseOpts, allowGeneral: false, limit: 500 });
    const general = await generateNames({ ...baseOpts, allowGeneral: true, limit: 500 });
    expect(general.length).toBeGreaterThanOrEqual(strict.length);
  });

  it("只看成词开关会过滤掉跨字拼出的组合，关闭后池子变大", async () => {
    const wordy = await generateNames({
      ...baseOpts,
      allowGeneral: true,
      wordOnly: true,
      limit: 500,
    });
    const all = await generateNames({
      ...baseOpts,
      allowGeneral: true,
      wordOnly: false,
      limit: 500,
    });
    expect(wordy.every((c) => c.wordTier !== "none")).toBe(true);
    expect(all.length).toBeGreaterThan(wordy.length);
    expect(all.some((c) => c.wordTier === "none")).toBe(true);
  });

  it("谐音避坑会给出提示（钱维海 → 危害）", async () => {
    const list = await generateNames({
      ...baseOpts,
      surname: "钱",
      source: "real",
      allowGeneral: false,
      wordOnly: true,
      limit: 500,
    });
    const hit = list.find((c) => c.firstName === "维海");
    expect(hit).toBeTruthy();
    expect(hit?.flags.some((f) => f.includes("危害"))).toBe(true);
  });

  it("查名返回典籍出处、今译、字义与三才五格", async () => {
    const [sample] = await generateNames({
      ...baseOpts,
      source: "shijing",
      allowGeneral: true,
      wordOnly: false,
      limit: 10,
    });
    expect(sample).toBeTruthy();
    const detail = await lookupName(sample.fullName);
    expect(detail.name).toBe(sample.fullName);
    expect(detail.resources.length).toBeGreaterThan(0);
    expect(detail.resources[0].sentence.length).toBeGreaterThan(0);
    expect(detail.resources[0].translation?.length).toBeGreaterThan(0);
    expect(detail.pinyin).toBeTruthy();
    expect(detail.gloss).toHaveLength(3);
    expect(detail.validGender).toBeTruthy();

    const manual = await lookupName("李清照");
    expect(manual.strokes[0]).toBe(7);
    expect(manual.sancai.length).toBe(3);
    expect(manual.resources).toEqual([]);
    expect(manual.pinyin).toContain("qīng");
  });

  it("真实人名没有典籍出处，但带性别与用名记录", async () => {
    const [real] = await generateNames({
      ...baseOpts,
      source: "real",
      allowGeneral: true,
      limit: 1,
    });
    expect(real).toBeTruthy();
    expect(real.source).toBe("real");
    expect(real.sourceLabel).toBe("真实人名");
    expect(real.wordTier).toBe("real");
    const detail = await lookupName(real.fullName);
    expect(detail.resources).toEqual([]);
    expect(detail.realCount).toBeGreaterThan(0);
    expect(detail.validGender).toBeTruthy();
  });
});
