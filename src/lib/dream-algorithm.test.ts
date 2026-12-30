import { beforeAll, describe, expect, it } from "vitest";
import type { DreamEntry } from "./dream";
import {
  DreamSearchEngine,
  cleanDreamBody,
  cleanDreamEntryText,
  tokenizeDreamQuery,
} from "./dream-algorithm";
import {
  analyzeDream,
  buildDreamAiContext,
  cleanSummaryOf,
  cleanTitleOf,
  initDreamDb,
  searchByKeyword,
  searchByNatural,
} from "./dream";

function mk(title: string, content: string, category: DreamEntry["category"] = "其它", tags: string[] = []): DreamEntry {
  return { id: title, title, category, summary: "做梦梦见" + title + "好不好", content, tags, source: "seed", updatedAt: 1 };
}

describe("解梦数据清洗", () => {
  it("剥离标题 SEO 后缀并拆分别名", () => {
    const e = mk("梦见爱人 恋人是什么意思？好不好？", "## 梦见爱人 恋人是什么意思？好不好？\n\n梦见爱人 恋人是什么意思？做梦梦见爱人恋人好不好？以下是由(周公解梦网-www.jiemengwang.net)编辑为您精心整理的详细解说。\n\n梦见恋人，预示感情顺利，生活和睦。\n\n心理学解梦梦见爱人\n\n梦境解说：爱人代表亲密关系。");
    const c = cleanDreamEntryText(e);
    expect(c.corePhrase).toBe("爱人 恋人");
    expect(c.aliases).toEqual(["爱人", "恋人"]);
    expect(c.cleanTitle).toBe("梦见爱人 · 恋人");
    expect(c.summary).toContain("感情顺利");
    expect(c.summary).not.toContain("周公解梦网");
    expect(c.body).not.toContain("jiemengwang");
    expect(c.body.includes("心理分析") || c.body.includes("梦境解说")).toBe(true);
  });

  it("cleanDreamBody 过滤杂讯但保留正文段落", () => {
    const body = cleanDreamBody("## 梦见蛇\n\nSEO (周公解梦网-www.jiemengwang.net) 编辑精心整理\n\n梦见蛇咬自己，是祥兆，预示财运亨通。");
    expect(body).toBe("梦见蛇咬自己，是祥兆，预示财运亨通。");
  });
});

describe("DreamSearchEngine 精确排序与分词", () => {
  const corpus: DreamEntry[] = [
    mk("梦见蛇是什么意思？好不好？", "梦见蛇，多主变化与机遇。", "动物"),
    mk("梦见蛇在水里游是什么意思？好不好？", "梦见蛇在水里游，主财运流动，处境渐入佳境。", "动物"),
    mk("梦见龙是什么意思？好不好？", "龙为尊贵之象。古书有龙蛇之变一说，此处仅顺带提及一次。", "动物"),
    mk("梦见牙掉了 牙齿掉了是什么意思？好不好？", "梦见牙齿掉落，多与人际沟通或长辈健康牵挂有关。", "其它"),
    mk("梦见飞翔是什么意思？好不好？", "梦见自己在天空飞翔，象征自由与志向舒展。", "活动"),
    mk("梦见怀孕是什么意思？好不好？", "梦见怀孕，有孕育新计划之意。", "生活"),
  ];
  const engine = new DreamSearchEngine(corpus);

  it("核心词命中压过正文顺带提及", () => {
    const r = engine.keyword("蛇").map((e) => e.title);
    expect(r[0]).toBe("梦见蛇是什么意思？好不好？");
    expect(r.findIndex((t) => t.startsWith("梦见龙")) === -1 || r.findIndex((t) => t.startsWith("梦见蛇")) < r.findIndex((t) => t.startsWith("梦见龙"))).toBe(true);
  });

  it("组合梦境短语与多意象覆盖排序置顶对应条目", () => {
    const r = engine.natural("我昨晚梦见蛇在水里游，是什么意思好不好", 3);
    expect(r[0].title).toContain("蛇在水里游");
  });

  it("同义词扩展覆盖俗称（牙掉了 / 牙齿脱落）", () => {
    const r = engine.natural("我牙齿掉了，特别慌", 3);
    expect(r.some((e) => e.title.includes("牙掉"))).toBe(true);
    const t = tokenizeDreamQuery("牙掉了", engine.lexicon);
    expect(t.symbols.length).toBeGreaterThan(0);
  });

  it("本地 analyze 拆解多意象且无 SEO 杂质", () => {
    const a = engine.analyze("我梦见蛇在水里游，后来牙掉了，心里特别害怕");
    expect(a.imageries.length).toBeGreaterThanOrEqual(2);
    expect(a.emotions.length).toBeGreaterThan(0);
    expect(a.reportMarkdown).toContain("## 一、梦境取象");
    expect(a.reportMarkdown).toContain("## 二、典籍参详");
    expect(a.reportMarkdown).not.toContain("jiemengwang");
    const rag = engine.buildAiRagContext(a);
    expect(rag).not.toContain("周公解梦网");
    expect(rag).toContain("【意象");
  });
});

describe("真实典籍库集成检索与本地解梦", () => {
  beforeAll(() => {
    localStorage.clear();
    initDreamDb();
  });

  it("展示标题与摘要不再含网站 SEO 杂质", () => {
    const first = searchByKeyword("蛇")[0];
    expect(cleanTitleOf(first)).not.toContain("是什么意思");
    expect(cleanSummaryOf(first)).not.toContain("周公解梦网");
    expect(cleanSummaryOf(first)).not.toContain("好不好");
  });

  it("自然语言检索常见梦境置顶结果符合主题", () => {
    const cases = [
      ["梦见蛇在水里游", /蛇|水里游|游水|游泳/],
      ["梦见自己飞起来了", /飞|翔/],
      ["我梦到自己牙掉了", /牙/],
      ["梦见天上掉下很多钱", /钱|财|金|宝/],
    ] as const;
    const debug: string[] = [];
    for (const [q, re] of cases) {
      const r = searchByNatural(q, 5);
      debug.push(`${q} => ${r.map((x) => cleanTitleOf(x)).join(" | ")}`);
      expect(r.length).toBeGreaterThan(0);
      const hits = r.filter((x) => re.test(cleanTitleOf(x)) || re.test(cleanSummaryOf(x))).length;
      expect(hits, debug.join("\n")).toBeGreaterThanOrEqual(2);
    }
  });

  it("analyzeDream 真实描述生成完整本地签文与 RAG", () => {
    const a = analyzeDream("我昨晚梦见一条大蛇在水里游，后来又梦见自己飞上天，有点害怕又很兴奋");
    console.log("[ANALYZE SYMBOLS]", a.symbols, "tendency:", a.tendency, "emotions:", a.emotions);
    expect(a.imageries.length).toBeGreaterThanOrEqual(3);
    expect(a.symbols.some((s) => s.includes("蛇"))).toBe(true);
    expect(a.symbols.some((s) => s.includes("飞"))).toBe(true);
    expect(a.emotions.length).toBeGreaterThan(0);
    expect(a.reportMarkdown.length).toBeGreaterThan(300);
    expect(a.reportMarkdown).not.toContain("周公解梦网");
    const rag = buildDreamAiContext(a, 5, 280);
    expect(rag.length).toBeLessThan(2600);
    expect((rag.match(/【意象/g) || []).length).toBeGreaterThanOrEqual(3);
  });

  it("检索性能：索引一次构建后查询毫秒级完成", () => {
    const queries = ["蛇", "飞", "掉牙", "水里有鱼", "结婚下雨", "考试迟到", "被狗追", "掉头发", "捡到钱", "着火"];
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) searchByNatural(queries[i % queries.length], 10);
    const elapsed = performance.now() - t0;
    console.log(`100 natural queries elapsed: ${elapsed.toFixed(1)}ms (avg ${(elapsed / 100).toFixed(2)}ms)`);
    expect(elapsed).toBeLessThan(3000);
  });
});
