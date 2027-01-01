/**
 * 明玄 · 起名
 *
 * 精选雅名（源自开源项目 yzh-7/naming-app）+ 三才五格：
 * 七部典籍与真实人名候选自带原句、今译、字义、读音声调与音律避坑。
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Search, RefreshCw, AlertCircle, Download, ChevronRight } from "lucide-react";
import { triggerCultureFx } from "@/lib/culture-fx";
import { ClassicalPageHeader, SealStamp } from "@/components/classical/Ornament";
import {
  checkNamingDb,
  generateNames,
  getNamingStats,
  lookupName,
  SOURCE_LABELS,
  type NameCandidate,
  type NamingStats,
  type SourceId,
  type WugeResult,
} from "@/lib/naming";
import { openPrintWindow } from "@/lib/pdf";
import Select from "@/components/classical/Select";

const SOURCE_OPTIONS: Array<{ id: SourceId | "all"; label: string; desc: string }> = [
  { id: "all", label: "全部", desc: "七部典籍雅名 + 真实人名" },
  { id: "shijing", label: "诗经", desc: "思无邪" },
  { id: "chuci", label: "楚辞", desc: "香草美人" },
  { id: "lunyu", label: "论语", desc: "中正平和" },
  { id: "tangshi", label: "唐诗", desc: "雍容气象" },
  { id: "songci", label: "宋词", desc: "婉约清扬" },
  { id: "yuefu", label: "乐府", desc: "汉魏清音" },
  { id: "daofa", label: "道法", desc: "道德经 · 周易 · 清静经" },
  { id: "real", label: "真实人名", desc: "真实姓名语料 · 非典籍出处" },
];

const GRID_COLOR: Record<string, string> = {
  大吉: "border-jade-400/40 bg-jade-400/10 text-jade-300",
  中吉: "border-gold-500/40 bg-gold-500/10 text-gold-300",
  凶: "border-cinnabar-500/40 bg-cinnabar-500/10 text-cinnabar-300",
  "": "border-ink-600 bg-ink-900/30 text-paper-400",
};

const ELEMENT_COLOR: Record<string, string> = {
  木: "text-[color:var(--color-wuxing-mu)]",
  火: "text-[color:var(--color-wuxing-huo)]",
  土: "text-[color:var(--color-wuxing-tu)]",
  金: "text-[color:var(--color-wuxing-jin)]",
  水: "text-[color:var(--color-wuxing-shui)]",
};

const SAMPLE_SURNAMES = ["李", "王", "张", "刘", "陈", "杨", "赵", "黄", "周", "吴", "徐", "孙", "马", "朱", "胡", "林", "何", "高"];

export default function Naming() {
  const [surname, setSurname] = useState("李");
  const [source, setSource] = useState<SourceId | "all">("all");
  const [gender, setGender] = useState<"" | "男" | "女">("");
  const [allowGeneral, setAllowGeneral] = useState(false);
  const [wordOnly, setWordOnly] = useState(true);
  const [dislike, setDislike] = useState("");
  const [minStroke, setMinStroke] = useState(3);
  const [maxStroke, setMaxStroke] = useState(30);
  const [limit, setLimit] = useState(60);

  const [results, setResults] = useState<NameCandidate[]>([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<WugeResult | null>(null);
  const [detailInput, setDetailInput] = useState("");
  const [dbInfo, setDbInfo] = useState<{ ok: boolean; msg: string } | null>(null);
  const [stats, setStats] = useState<NamingStats | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const generatingRef = useRef(false);
  const detailBusyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void checkNamingDb().then((st) => {
      if (!cancelled) setDbInfo({ ok: st.available, msg: st.message });
    });
    void getNamingStats()
      .then((s) => {
        if (!cancelled) setStats(s);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const dislikeChars = useMemo(
    () => Array.from(new Set(dislike.split("").filter((c) => c.trim()))).filter((c) => /[一-鿿]/.test(c)),
    [dislike],
  );

  async function doGenerate() {
    if (!surname.trim() || surname.length !== 1) {
      setError("请输入单字姓氏（1 个汉字）");
      return;
    }
    if (!/^[一-鿿]$/.test(surname)) {
      setError("请输入有效的汉字姓氏");
      return;
    }
    if (generatingRef.current) return;
    generatingRef.current = true;
    setError("");
    setGenerating(true);
    setResults([]);
    setSelected(null);
    try {
      const list = await generateNames({
        surname,
        source,
        gender,
        allowGeneral,
        wordOnly,
        dislikeChars: dislikeChars,
        minStroke,
        maxStroke,
        limit,
      });
      setResults(list);
      if (list.length) {
        triggerCultureFx("brush", {
          text: list[0].fullName,
          subtitle: "诗书取名 · 三才五格",
        });
      }
      if (!list.length) {
        setError("没有匹配的候选名。试着放宽笔画范围、允许中吉，或取消「只看成词」。");
      }
    } catch (e) {
      setError(`生成失败：${e instanceof Error ? e.message : "请稍后重试"}`);
    } finally {
      generatingRef.current = false;
      setGenerating(false);
    }
  }

  async function queryDetail(name: string) {
    if (detailBusyRef.current) return;
    detailBusyRef.current = true;
    setDetailLoading(true);
    setError("");
    try {
      const r = await lookupName(name);
      setSelected(r);
      triggerCultureFx("brush", {
        text: r.name,
        subtitle: "诗书取名 · 三才五格",
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "查询失败");
    } finally {
      detailBusyRef.current = false;
      setDetailLoading(false);
    }
  }

  async function checkExistingName() {
    if (detailInput.length !== 3) {
      setError("请输入 3 个汉字（单姓 + 双字名）");
      return;
    }
    await queryDetail(detailInput);
  }

  function exportPdf() {
    if (!results.length) return;
    const sections = [
      { heading: "查询条件", body: `<p>姓氏：${surname}</p><p>来源：${SOURCE_LABELS[source]}</p><p>性别：${gender || "不限"}</p><p>笔画范围：${minStroke}–${maxStroke}</p><p>允许中吉：${allowGeneral ? "是" : "否"}</p><p>只看成词：${wordOnly ? "是" : "否"}</p><p>忌用字：${dislike || "无"}</p>` },
      ...results.map((r, i) => ({
        heading: `${i + 1}. ${r.fullName}（${r.pinyin} · ${r.stroke1}+${r.stroke2} 画）`,
        body: `<p>来源：<b>${r.sourceLabel}</b>${r.title ? ` · ${r.title}` : ""}${r.author ? ` · ${r.author}` : ""}</p>${r.seg ? `<blockquote>${r.seg}</blockquote>` : r.sentence ? `<blockquote>${r.sentence}</blockquote>` : ""}${r.sentence && r.seg && r.sentence !== r.seg ? `<p>原句：${r.sentence}</p>` : ""}${r.translation ? `<p>今译：${r.translation}</p>` : ""}<p>性别倾向：${r.gender || "—"} · 评分：${r.score}</p>`,
      })),
    ];
    openPrintWindow(
      sections.map((s) => `<section class="mx-print-section"><h2>${s.heading}</h2>${s.body}</section>`).join(""),
      { title: "起名报告", subtitle: `姓 ${surname} · ${SOURCE_LABELS[source]} · ${results.length} 条候选`, autoPrint: true },
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <ClassicalPageHeader
        title="诗书起名"
        kicker="女诗经 · 男楚辞 · 文论语 · 武周易"
        sealText="名"
        subtitle="单姓双字名 · 三才五格筛选 · 精选典籍雅名，每名附原句今译、逐字字义与音律避坑。"
        tags={["精选雅名", "三才五格", "出处今译", "音律字形"]}
      />
      {dbInfo && (
        <p className={`-mt-3 mb-6 text-center font-song text-xs ${dbInfo.ok ? "text-jade-400" : "text-cinnabar-400"}`}>
          {dbInfo.msg}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
        <div className="space-y-5">
          {/* 输入区 */}
          <div className="card-xuan space-y-4 rounded-sm p-5 outline outline-1 outline-offset-[-5px] outline-gold-500/15">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="font-song text-xs tracking-wider mb-1 block">姓氏</span>
                <input
                  className="input-xuan w-full text-2xl text-center"
                  maxLength={1}
                  value={surname}
                  onChange={(e) => setSurname(e.target.value.slice(-1))}
                  placeholder="李"
                />
                <div className="mt-1 flex flex-wrap gap-1">
                  {SAMPLE_SURNAMES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSurname(s)}
                      className="rounded border border-gold-500/20 px-2 py-0.5 text-[10px] text-paper-300 transition-colors hover:border-gold-500/60 hover:text-gold-300"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </label>
              <label className="block">
                <span className="font-song text-xs tracking-wider mb-1 block">性别倾向</span>
                <Select className="input-xuan w-full" value={gender} onChange={(e) => setGender(e.target.value as "" | "男" | "女")}>
                  <option value="">不限</option>
                  <option value="男">偏男</option>
                  <option value="女">偏女</option>
                </Select>
              </label>
              <label className="block">
                <span className="font-song text-xs tracking-wider mb-1 block">候选之数</span>
                <Select className="input-xuan w-full" value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                  <option value={20}>20 条</option>
                  <option value={60}>60 条</option>
                  <option value={100}>100 条</option>
                  <option value={200}>200 条</option>
                </Select>
              </label>
            </div>

            <div>
              <span className="font-song text-xs tracking-wider mb-2 block">典籍出处</span>
              <div className="flex flex-wrap gap-1.5">
                {SOURCE_OPTIONS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSource(s.id)}
                    className={`rounded-sm px-3 py-1 font-song text-xs transition-all ${
                      source === s.id
                        ? "border border-gold-500 bg-gold-500/15 text-gold-300"
                        : "border border-gold-500/20 text-paper-300 hover:border-gold-500/50 hover:text-gold-300"
                    }`}
                    title={s.desc}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="font-song text-xs tracking-wider mb-1 block">最少笔画</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  className="input-xuan w-full"
                  value={minStroke}
                  onChange={(e) => setMinStroke(Number(e.target.value))}
                />
              </label>
              <label className="block">
                <span className="font-song text-xs tracking-wider mb-1 block">最多笔画</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  className="input-xuan w-full"
                  value={maxStroke}
                  onChange={(e) => setMaxStroke(Number(e.target.value))}
                />
              </label>
              <label className="block">
                <span className="font-song text-xs tracking-wider mb-1 block">忌用字</span>
                <input
                  className="input-xuan w-full"
                  value={dislike}
                  onChange={(e) => setDislike(e.target.value)}
                  placeholder="如：丑、病、死"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-sm text-paper-300">
                <input
                  type="checkbox"
                  checked={wordOnly}
                  onChange={(e) => setWordOnly(e.target.checked)}
                  className="accent-gold-500"
                />
                只看成词雅名（排除从诗句中跨字拼出的组合；真实人名不受影响）
              </label>
              <label className="flex items-center gap-2 text-sm text-paper-300">
                <input
                  type="checkbox"
                  checked={allowGeneral}
                  onChange={(e) => setAllowGeneral(e.target.checked)}
                  className="accent-gold-500"
                />
                允许中吉（除"大吉"外，再加"中吉"组合；不勾选则仅大吉）
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={doGenerate} disabled={generating} className="btn-gold rounded-sm !px-4 !py-2 text-sm">
                <span aria-hidden className="font-kai text-base">{generating ? "…" : "诗"}</span>
                {generating ? "笔墨推敲中…" : "赋诗取名"}
              </button>
              <button type="button" onClick={() => { setResults([]); setError(""); setSelected(null); }} className="btn-ghost !px-3 !py-2 text-sm">
                <RefreshCw className="h-4 w-4" />清空
              </button>
              {results.length > 0 && (
                <button type="button" onClick={exportPdf} className="btn-ghost ml-auto !px-3 !py-2 text-sm">
                  <Download className="h-4 w-4" />导出 PDF
                </button>
              )}
            </div>

            {error && (
              <p className="rounded-sm border border-cinnabar-500/30 bg-cinnabar-500/10 px-3 py-2 text-xs text-cinnabar-400">
                <AlertCircle className="mr-1 inline h-3 w-3" />{error}
              </p>
            )}
          </div>

          {/* 候选结果 */}
          {results.length > 0 && (
            <div className="card-xuan rounded-sm p-5 outline outline-1 outline-offset-[-5px] outline-gold-500/15">
              <h3 className="flex items-center gap-1.5 font-song font-bold text-gold-200 mb-3 text-sm">
                <span className="mr-1 font-kai text-xs font-normal text-cinnabar-400">·</span>候选名（{results.length}）
              </h3>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {results.map((r, i) => (
                  <li key={r.id || i}>
                    <button
                      type="button"
                      disabled={detailLoading}
                      onClick={() => void queryDetail(r.fullName)}
                      className="group flex w-full items-start gap-3 rounded-lg border border-gold-500/15 bg-ink-900/40 p-3 text-left transition-all hover:border-gold-500/50 hover:bg-ink-800/60"
                    >
                      <div className="shrink-0">
                        <div className="font-kai text-2xl font-bold tracking-wider text-gold-200">{r.fullName}</div>
                        <div className="mt-0.5 text-[10px] tracking-wide text-paper-500">{r.pinyin}</div>
                      </div>
                      <div className="min-w-0 flex-1 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5 text-paper-300">
                          <span className={`rounded px-1.5 py-0.5 ${r.source === "real" ? "bg-ink-700/70 text-paper-300" : "bg-gold-500/15 text-gold-300"}`}>
                            {r.sourceLabel}
                          </span>
                          <span className="text-paper-400">
                            {r.stroke1}+{r.stroke2}
                          </span>
                          <span className="text-paper-500">{r.gender}</span>
                          {r.famous && (
                            <span className="rounded border border-jade-400/30 px-1 py-0.5 text-[10px] text-jade-300">名句</span>
                          )}
                          {r.redup && (
                            <span className="rounded border border-gold-500/30 px-1 py-0.5 text-[10px] text-gold-300">叠字</span>
                          )}
                          {r.flags.slice(0, 2).map((f, fi) => (
                            <span key={fi} className="rounded border border-cinnabar-500/30 px-1 py-0.5 text-[10px] text-cinnabar-300">
                              {f}
                            </span>
                          ))}
                        </div>
                        {r.title ? (
                          <div className="mt-1 truncate font-song text-paper-300">
                            {r.title}
                            {r.author ? ` · ${r.author}` : ""}
                          </div>
                        ) : (
                          <div className="mt-1 text-paper-500">真实姓名语料 · 非典籍出处</div>
                        )}
                        {r.seg && (
                          <div className="mt-0.5 truncate font-kai text-[11px] text-paper-400" title={r.translation || r.sentence}>
                            {r.seg}
                          </div>
                        )}
                      </div>
                      <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-paper-500 group-hover:text-gold-300" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* 详情面板 */}
        <aside className="lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
          <div className="card-xuan rounded-sm p-5 outline outline-1 outline-offset-[-5px] outline-gold-500/15">
            <h3 className="flex items-center gap-1.5 font-song font-bold text-gold-200 mb-3 text-sm">
              <span className="mr-1 font-kai text-xs font-normal text-cinnabar-400">·</span>三才五格详解
            </h3>

            {/* 手动查询 */}
            <div className="mb-4 flex gap-2">
              <input
                className="input-xuan flex-1"
                value={detailInput}
                onChange={(e) => setDetailInput(e.target.value.slice(0, 3))}
                placeholder="如：李清照"
                maxLength={3}
              />
              <button type="button" onClick={checkExistingName} disabled={detailLoading} className="btn-ghost !px-3 !py-1.5 text-sm disabled:opacity-50">
                <Search className="h-4 w-4" />{detailLoading ? "查…" : "查"}
              </button>
            </div>

            {selected ? (
              <div className="anim-fade-up space-y-3">
                <div className="text-center">
                  <div className="flex items-center justify-center gap-3"><span className="font-kai text-4xl font-bold tracking-[0.2em] text-gold-200">{selected.name}</span><SealStamp className="-rotate-6" size="sm">名</SealStamp></div>
                  {selected.pinyin && (
                    <div className="mt-1 text-[11px] tracking-wide text-paper-400">{selected.pinyin}</div>
                  )}
                  <div className="mt-1 text-[11px] text-paper-400">
                    {selected.strokes[0]} + {selected.strokes[1]} + {selected.strokes[2]} ={" "}
                    {selected.strokes[0] + selected.strokes[1] + selected.strokes[2]} 画
                    {selected.validGender ? ` · ${selected.validGender}` : ""}
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-1.5 text-center text-[11px]">
                  <Grid label="天格" item={selected.tian} />
                  <Grid label="人格" item={selected.ren} />
                  <Grid label="地格" item={selected.di} />
                  <Grid label="外格" item={selected.wai} />
                  <Grid label="总格" item={selected.zong} />
                </div>

                <div className="rounded-sm border border-gold-500/20 bg-ink-900/40 p-3">
                  <div className="font-song text-xs tracking-wider mb-1">三才配置</div>
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-bold">
                      {selected.sancai.split("").map((c, i) => (
                        <span key={i} className={ELEMENT_COLOR[c] ?? "text-paper-100"}>{c}</span>
                      ))}
                    </div>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-bold ${
                        GRID_COLOR[selected.sancaiKind] ?? GRID_COLOR[""]
                      }`}
                    >
                      {selected.sancaiKind || "—"}
                    </span>
                  </div>
                </div>

                {selected.gloss && selected.gloss.length > 0 && (
                  <div>
                    <div className="font-song text-xs tracking-wider mb-1.5">逐字字义</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {selected.gloss.map((g, i) => (
                        <div key={i} className="rounded border border-gold-500/15 bg-ink-900/30 p-2 text-center">
                          <div className="font-kai text-lg text-gold-200">{g.ch}</div>
                          <div className="mt-0.5 text-[10px] leading-snug text-paper-400">{g.meaning || "—"}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selected.resources.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between font-song text-xs tracking-wider mb-1.5">
                      <span>名源典故</span>
                      {selected.altCount && selected.altCount > 0 ? (
                        <span className="text-[10px] font-normal text-paper-500">
                          {selected.altCount + 1} 处出处
                          {selected.resources.length < selected.altCount + 1
                            ? ` · 展示前 ${selected.resources.length} 处`
                            : ""}
                        </span>
                      ) : null}
                    </div>
                    <ul className="space-y-1.5">
                      {selected.resources.map((r, i) => {
                        const sid = r.source_type as SourceId;
                        return (
                          <li key={i} className="rounded border border-gold-500/15 bg-ink-900/30 p-2 text-xs">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded-sm border border-cinnabar-500/35 bg-cinnabar-500/10 px-1.5 py-0.5 font-kai text-cinnabar-400">《{SOURCE_LABELS[sid] ?? r.source_type}》</span>
                              {r.title && <span className="font-song text-paper-200">{r.title}</span>}
                            </div>
                            {r.author && <div className="mt-0.5 text-paper-400">{r.author}</div>}
                            {r.sentence && (
                              <blockquote className="mt-1.5 border-l-2 border-cinnabar-500/70 bg-cinnabar-500/[0.03] py-1 pl-2.5 font-kai text-paper-100">
                                {r.segment || r.sentence}
                              </blockquote>
                            )}
                            {r.sentence && r.segment && r.sentence !== r.segment && (
                              <details className="mt-1 text-[10px] text-paper-500">
                                <summary className="cursor-pointer select-none hover:text-paper-300">
                                  查看完整原句（{r.sentence.length} 字）
                                </summary>
                                <p className="mt-1 max-h-32 overflow-y-auto rounded bg-ink-900/40 p-1.5 font-kai leading-relaxed text-paper-400">
                                  {r.sentence}
                                </p>
                              </details>
                            )}
                            {r.translation && (
                              <p className="mt-1 text-[11px] leading-relaxed text-paper-400">今译：{r.translation}</p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {selected.resources.length === 0 && selected.realCount ? (
                  <div className="rounded-sm border border-gold-500/15 bg-ink-900/30 p-3 text-xs text-paper-400">
                    真实姓名语料中出现约 {selected.realCount} 次，无典籍出处。
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-center text-xs text-paper-500">
                点击候选名或手动输入 3 字姓名查看三才五格详解
              </p>
            )}
          </div>

          {/* 词库统计 */}
          <div className="card-xuan mt-4 rounded-sm p-5 outline outline-1 outline-offset-[-5px] outline-gold-500/15">
            <h3 className="flex items-center gap-1.5 font-song font-bold text-gold-200 mb-2 text-sm">
              <span className="mr-1 font-kai text-xs font-normal text-cinnabar-400">·</span>雅名词库辑录
            </h3>
            <div className="space-y-1 text-xs text-paper-300">
              <div className="flex items-center justify-between">
                <span>诗经 / 楚辞 / 论语 / 道法 / 乐府</span>
                <span className="text-paper-500">
                  {stats ? `${(stats.bySource.shijing ?? 0) + (stats.bySource.chuci ?? 0) + (stats.bySource.lunyu ?? 0) + (stats.bySource.daofa ?? 0) + (stats.bySource.yuefu ?? 0)} 条` : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>唐诗</span>
                <span className="text-paper-500">{stats ? `${stats.bySource.tangshi ?? 0} 条` : "—"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>宋词</span>
                <span className="text-paper-500">{stats ? `${stats.bySource.songci ?? 0} 条` : "—"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>典籍雅名（含成词层）</span>
                <span className="text-paper-500">
                  {stats ? `${stats.poeticCount} 条 · 成词 ${stats.wordLayerCount}` : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>真实人名语料</span>
                <span className="text-paper-500">{stats ? `${stats.realCount} 条` : "—"}</span>
              </div>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-paper-500">
              雅名取词、今译、字义与音律数据整理自开源项目{" "}
              <span className="text-paper-400">yzh-7/naming-app</span>（MIT）；每条候选均附可核对的原句与出处。
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Grid({ label, item }: { label: string; item: { value: number; kind: string } }) {
  return (
    <div className={`rounded border px-1.5 py-1.5 ${GRID_COLOR[item.kind] ?? GRID_COLOR[""]}`}>
      <div className="font-song text-xs tracking-wider">{label}</div>
      <div className="text-base font-bold">{item.value}</div>
      <div className="text-[9px] opacity-70">{item.kind || "—"}</div>
    </div>
  );
}
