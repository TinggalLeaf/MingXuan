import { describe, expect, it } from "vitest";
import { calculateBaziFromBirthProfile } from "mingyu-core";
import type { BaziChartResult } from "mingyu-core/bazi";
import { computeKLine } from "./engine";
import { branchRelation, isTianKeDiChong } from "./relations";

function singleYearPoint(natalZhis: string[], daYunGanZhi: string, liuGanZhi: string) {
  const base = calculateBaziFromBirthProfile({
    year: 2000,
    month: 6,
    day: 15,
    timeIndex: 6,
    gender: "male",
    calendarType: "solar",
  });
  const pillar = (key: "year" | "month" | "day" | "hour", gan: string, zhi: string) => ({
    ...base.pillars[key],
    ganZhi: gan + zhi,
    zhi,
  });
  const pillars = {
    year: pillar("year", "甲", natalZhis[0]),
    month: pillar("month", "乙", natalZhis[1]),
    day: pillar("day", "丙", natalZhis[2]),
    hour: pillar("hour", "丁", natalZhis[3]),
  };
  const chart = {
    ...base,
    solarDate: { ...base.solarDate, year: 2000 },
    pillars,
    luckInfo: {
      ...base.luckInfo!,
      cycles: [{
        age: 1,
        year: 2000,
        ganZhi: daYunGanZhi,
        isXiaoyun: false,
        type: "大运",
        years: [{ year: 2000, age: 1, ganZhi: liuGanZhi, tenGod: "", tenGodZhi: "" }],
      }],
    },
  } as BaziChartResult;
  return computeKLine({ chart, years: 1 }).points[0];
}

describe("computeKLine 大运分段与基线", () => {
  it("过滤童限小运条目，基线按喜忌五行分档且大运十神正确", () => {
    const chart = calculateBaziFromBirthProfile({
      year: 1995,
      month: 6,
      day: 15,
      timeIndex: 6,
      gender: "male",
      calendarType: "solar",
    });
    expect(chart.luckInfo!.cycles[0].isXiaoyun).toBe(true);

    const result = computeKLine({ chart, years: 100 });
    expect(result.daYun).toHaveLength(12);
    expect(result.daYun.every((d) => d.ganZhi.length === 2 && d.ganZhi !== "小运")).toBe(true);
    expect(new Set(result.daYun.map((d) => d.baseline)).size).toBeGreaterThan(1);
    expect(result.daYun.some((d) => d.baseline !== 50)).toBe(true);
    expect(new Set(result.daYun.map((d) => d.tenGod)).size).toBeGreaterThan(1);

    const first = result.daYun[0];
    const second = result.daYun[1];
    expect(result.points[first.startAge - 1].daYun).toBe(first.ganZhi);
    expect(result.points[first.endAge - 1].daYun).toBe(first.ganZhi);
    expect(result.points[first.endAge].daYun).toBe(second.ganZhi);
    for (let age = 1; age < first.startAge; age++) {
      expect(result.points[age - 1].daYun).toBe("童限");
    }

    const liunianByYear = new Map<number, string>();
    for (const c of chart.luckInfo!.cycles) {
      const list = c.resolvedYears?.length ? c.resolvedYears : c.years;
      for (const ln of list) {
        if (!liunianByYear.has(ln.year)) liunianByYear.set(ln.year, ln.ganZhi);
      }
    }
    for (const p of result.points) {
      expect(p.ganZhi).toBe(liunianByYear.get(p.year));
    }
  });

  it("起运较晚的命盘前几个起运年前不把小运或首步大运当大运", () => {
    const chart = calculateBaziFromBirthProfile({
      year: 1988,
      month: 3,
      day: 20,
      timeIndex: 8,
      gender: "male",
      calendarType: "solar",
    });
    const result = computeKLine({ chart, years: 40 });
    const first = result.daYun[0];
    expect(first.startAge).toBeGreaterThan(4);
    expect(result.points.slice(0, first.startAge - 1).every((p) => p.daYun === "童限")).toBe(true);
    expect(result.points[first.startAge - 1].daYun).toBe(first.ganZhi);
  });
});

describe("干支关系", () => {
  it("辰午酉亥自刑生效，其他相同地支不算刑", () => {
    for (const z of ["辰", "午", "酉", "亥"]) expect(branchRelation(z, z)).toBe("三刑");
    for (const z of ["子", "丑", "寅", "卯", "巳", "未", "申", "戌"]) expect(branchRelation(z, z)).toBeNull();
  });

  it("天克地冲包含同阴阳十组天干相克且地支必须六冲", () => {
    const pairs = ["甲戊", "乙己", "丙庚", "丁辛", "戊壬", "己癸", "庚甲", "辛乙", "壬丙", "癸丁"];
    for (const pair of pairs) {
      const a = pair.charAt(0);
      const b = pair.charAt(1);
      expect(isTianKeDiChong(a, "子", b, "午")).toBe(true);
      expect(isTianKeDiChong(b, "子", a, "午")).toBe(true);
    }
    expect(isTianKeDiChong("甲", "子", "己", "午")).toBe(false);
    expect(isTianKeDiChong("戊", "子", "乙", "午")).toBe(false);
    expect(isTianKeDiChong("甲", "子", "庚", "丑")).toBe(false);
  });

  it("三合三会要求补入原局所缺地支，原局自成局或重复运岁支不重复加分", () => {
    expect(singleYearPoint(["申", "子", "辰", "午"], "己酉", "丙申").relations.map((r) => r.kind)).not.toContain("三合");
    expect(singleYearPoint(["申", "子", "寅", "戌"], "己酉", "壬辰").relations.map((r) => r.kind)).toContain("三合");
    expect(singleYearPoint(["申", "子", "卯", "亥"], "己酉", "庚午").relations.map((r) => r.kind)).not.toContain("三合");

    expect(singleYearPoint(["寅", "卯", "辰", "未"], "己酉", "己酉").relations.map((r) => r.kind)).not.toContain("三会");
    expect(singleYearPoint(["寅", "卯", "巳", "午"], "己酉", "庚辰").relations.map((r) => r.kind)).toContain("三会");
  });
});
