/**
 * 明玄 · 周公解梦
 *
 * 功能：
 * - 清洗典籍（去 SEO 标题后缀/网站话术前言），干净标题与真实释义摘要展示
 * - 领域词典分词 + 同义词扩展 + 多意象覆盖度的关键字/自然语言检索
 * - 本地综合解梦签文（无需配置 AI 即时生成）+ 多意象 RAG AI 综合参详
 * - 收藏（O(1) 索引查找）、搜索与参详历史（真实落盘最终文本）、详情复制
 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search, Star, Clock, ChevronRight, Loader2,
  RefreshCw, BookOpen, Heart, Tag, Feather,
} from "lucide-react";
import { triggerCultureFx } from "@/lib/culture-fx";
import { SealStamp, CloudDivider } from "@/components/classical/Ornament";
import {
  searchByKeyword, searchByNatural, getAllDreams, getDreamById,
  getFavorites, toggleFavorite, isFavorite, getDreamHistory, pushDreamHistory,
  cleanTitleOf, cleanSummaryOf, cleanBodyOf, analyzeDream, buildDreamAiContext,
  dbStats, type DreamAnalysis, type DreamEntry,
} from "@/lib/dream";
import { chatStream, resolveUsableSettings, type ChatMessage } from "@/lib/ai";
import { loadSettings } from "@/lib/settings";
import { toast } from "@/lib/dialog";
import { MarkdownLite } from "@/components/ai/markdownLite";

const CATS = ["全部", "人物", "动物", "植物", "物品", "活动", "生活", "自然", "鬼神", "建筑", "其它"] as const;

type Mode = "keyword" | "natural" | "ai";

const DREAM_SYSTEM = `你是一位融会中华传统释梦文化与现代心理学的解梦顾问。
要求：
1. 先用 2–3 句温和复述用户的梦境脉络与梦中情绪，准确回应梦者关切。
2. 以提供的「多意象典籍资料」为依据参解关键意象（引用时写明对应意象名称，不得编造资料之外不存在的典籍原文）；不同意象之间有组合关系（如蛇+水、飞+害怕）时做联立合参，不要逐条孤立复述。
3. 结合梦中情绪与现代心理学常识给出可能的心理映射，语气温和，不做绝对化断言（禁用「必定」「一定」「必有大祸」等措辞），不使用恐吓性语言；涉及健康、投资、重大人生决策时提醒仅供参考。
4. 用中文 Markdown 输出，严格使用以下 H2 结构：
   - ## 梦境梳理
   - ## 典籍意象参详
   - ## 心理与现实映照
   - ## 近期启示与建议
5. 篇幅 600–950 字，语言清雅自然、条理分明，避免空泛套话。`;

export default function Dream() {
  const [tick, setTick] = useState(0);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<typeof CATS[number]>("全部");
  const [tab, setTab] = useState<"browse" | "favorites" | "history">("browse");
  const [selected, setSelected] = useState<DreamEntry | null>(null);
  const [mode, setMode] = useState<Mode>("natural");

  useEffect(() => {
    const refresh = () => setTick((t) => t + 1);
    refresh();
    window.addEventListener("mx-dream-changed", refresh);
    return () => window.removeEventListener("mx-dream-changed", refresh);
  }, []);

  const stats = useMemo(() => dbStats(), [tick]);

  function recordCurrentSearch(searchMode: "keyword" | "natural") {
    const text = q.trim();
    if (text.length < 2) return;
    const matched = searchMode === "keyword" ? searchByKeyword(text).slice(0, 8) : searchByNatural(text, 8);
    pushDreamHistory({
      id: `h_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      query: text,
      matchedIds: matched.map((e) => e.id),
    });
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <header className="relative mb-7 overflow-hidden rounded-sm border border-gold-500/20 bg-gradient-to-br from-ink-900 via-[#15131a] to-ink-950 px-6 py-8 text-center outline outline-1 outline-offset-[-5px] outline-gold-500/15">
        <span aria-hidden className="anim-float pointer-events-none absolute left-6 top-6 font-kai text-4xl text-gold-500/15">蝶</span>
        <span aria-hidden className="anim-float pointer-events-none absolute bottom-5 right-8 font-kai text-5xl text-cinnabar-500/10" style={{ animationDelay: "1.2s" }}>梦</span>
        <div className="mb-2 flex items-center justify-center gap-2 font-song text-xs tracking-[0.3em] text-paper-400">
          <span className="inline-block h-1.5 w-1.5 rotate-45 bg-cinnabar-400/85" />
          庄周梦蝶 · 枕中秘笈
          <span className="inline-block h-1.5 w-1.5 rotate-45 bg-cinnabar-400/85" />
        </div>
        <div className="flex items-center justify-center gap-3">
          <h1 className="title-ornament justify-center font-song text-3xl font-black tracking-[0.18em] text-gold-200">
            周公解梦
          </h1>
          <SealStamp className="anim-seal -rotate-6">梦</SealStamp>
        </div>
        <p className="mx-auto mt-3 max-w-xl font-kai text-sm italic leading-relaxed text-paper-300">
          「昔者庄周梦为胡蝶，栩栩然胡蝶也。」——《庄子·齐物论》
        </p>
        <p className="mt-3 font-song text-xs leading-relaxed text-paper-400">
          典籍资料库收录 <b className="text-gold-300">{stats.total}</b> 条梦境释义 · 支持字义检索、意象归类与综合参详
        </p>
      </header>

      {/* 搜索栏 */}
      <div className="card-xuan mb-5 rounded-sm p-4 outline outline-1 outline-offset-[-5px] outline-gold-500/15">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-paper-500" />
            <input
              className="input-xuan w-full pl-9"
              placeholder="输入关键字（如 蛇 / 牙齿 / 飞）或描述梦境（如 梦见自己在天空中飞）"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setMode("natural");
                  recordCurrentSearch("natural");
                  triggerCultureFx("butterfly", {
                    text: q.trim() || "庄周梦蝶",
                    subtitle: "蝶梦寻踪 · 意象检索",
                  });
                }
              }}
            />
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              className={`tab-chip text-sm ${mode === "natural" ? "is-active" : ""}`}
              onClick={() => {
                setMode("natural");
                recordCurrentSearch("natural");
                if (q.trim()) triggerCultureFx("butterfly", { text: q.trim(), subtitle: "庄周梦蝶 · 观象取义" });
              }}
              title="意象检索：拆解梦境关键词取象"
            >
              <span aria-hidden className="mr-1 font-kai">蝶</span>意象检索
            </button>
            <button
              type="button"
              className={`tab-chip text-sm ${mode === "keyword" ? "is-active" : ""}`}
              onClick={() => {
                setMode("keyword");
                recordCurrentSearch("keyword");
                triggerCultureFx("butterfly", { text: q.trim() || "庄周梦蝶", subtitle: "字义寻踪" });
              }}
              title="按字义检索典籍条目"
            >
              <Tag className="mr-1 inline h-3.5 w-3.5" />关键字
            </button>
            <button
              type="button"
              className={`tab-chip text-sm ${mode === "ai" ? "is-active" : ""}`}
              onClick={() => setMode("ai")}
              title="综合解读：参合典籍与心意"
            >
              <span aria-hidden className="mr-1 font-kai">梦</span>综合参详
            </button>
          </div>
        </div>

        {/* 类别标签 */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {CATS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`rounded-sm px-3 py-1 font-song text-xs transition-all ${
                cat === c
                  ? "border border-gold-500 bg-gold-500/15 text-gold-300"
                  : "border border-gold-500/20 text-paper-300 hover:border-gold-500/50 hover:text-gold-300"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Tab 切换 */}
        <div className="mt-3 flex border-b border-gold-500/15">
          {(
            [
              { id: "browse", label: "全部", icon: BookOpen },
              { id: "favorites", label: "收藏", icon: Heart },
              { id: "history", label: "历史", icon: Clock },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`-mb-px flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm transition-colors ${
                tab === t.id
                  ? "border-gold-400 font-bold text-gold-300"
                  : "border-transparent text-paper-400 hover:text-paper-100"
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_400px]">
        {/* 左侧结果列表 */}
        <div>
          {tab === "browse" && (
            <Results
              query={q}
              mode={mode}
              cat={cat}
              onSelect={(e) => {
                setSelected(e);
                triggerCultureFx("butterfly", { text: cleanTitleOf(e), subtitle: "庄周梦蝶 · 典籍释义" });
              }}
              selectedId={selected?.id}
            />
          )}
          {tab === "favorites" && (
            <FavoritesList onSelect={(e) => {
                setSelected(e);
                triggerCultureFx("butterfly", { text: cleanTitleOf(e), subtitle: "庄周梦蝶 · 典籍释义" });
              }} selectedId={selected?.id} />
          )}
          {tab === "history" && <HistoryList onSelect={(e) => {
                setSelected(e);
                triggerCultureFx("butterfly", { text: cleanTitleOf(e), subtitle: "庄周梦蝶 · 典籍释义" });
              }} />}
        </div>

        {/* 右侧详情 */}
        <aside className="lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
          {selected ? (
            <DetailView key={selected.id} entry={selected} initialQuery={q.trim() || cleanTitleOf(selected)} onClose={() => setSelected(null)} />
          ) : (
            <div className="card-xuan flex flex-col items-center gap-3 p-8 text-center text-paper-400">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border border-gold-500/30 font-kai text-3xl text-gold-400/60">梦</div>
              <p className="text-sm">从左卷择一梦象点阅，或在上方写下梦境描述以检索参详。</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

// ============== 结果列表 ==============

function Results({
  query, mode, cat, onSelect, selectedId,
}: {
  query: string;
  mode: Mode;
  cat: typeof CATS[number];
  onSelect: (e: DreamEntry) => void;
  selectedId?: string;
}) {
  const results = useMemo(() => {
    if (mode === "keyword") {
      let r = query.trim() ? searchByKeyword(query) : getAllDreams();
      if (cat !== "全部") r = r.filter((d) => d.category === cat);
      return r.slice(0, 80);
    }
    if (mode === "natural") {
      let r = query.trim() ? searchByNatural(query, 30) : getAllDreams();
      if (cat !== "全部") r = r.filter((d) => d.category === cat);
      return r.slice(0, 30);
    }
    // ai 模式下，结果列表展示自然语言匹配的条目，右侧详情做 AI 解读
    let r = query.trim() ? searchByNatural(query, 30) : getAllDreams();
    if (cat !== "全部") r = r.filter((d) => d.category === cat);
    return r.slice(0, 30);
  }, [query, mode, cat]);

  if (results.length === 0) {
    return (
      <div className="card-xuan p-6 text-center text-paper-400">
        没有匹配的梦境。试试别的关键字，或直接在上方描述你的梦境。
      </div>
    );
  }

  return (
    <div>
      {query.trim() && (
        <p className="mb-2.5 font-song text-xs tracking-wider text-paper-500">
          按意象契合度精选 {results.length} 条 · 点击参看干净释义或启梦解签
        </p>
      )}
      <ul className="space-y-2">
        {results.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => onSelect(e)}
              className={`flex w-full items-start gap-3 rounded-sm border p-3.5 text-left transition-all ${
                selectedId === e.id
                  ? "border-gold-500/60 bg-gold-500/10"
                  : "border-gold-500/15 bg-ink-900/40 hover:border-gold-500/40 hover:bg-ink-800/60"
              }`}
            >
              <span className="mt-0.5 rounded-sm border border-gold-500/25 px-2 py-0.5 font-kai text-xs text-gold-400">{e.category}</span>
              <div className="min-w-0 flex-1">
                <div className="font-song font-bold tracking-wider text-paper-100">{cleanTitleOf(e)}</div>
                <div className="mt-1 line-clamp-2 text-xs leading-relaxed text-paper-400">{cleanSummaryOf(e)}</div>
              </div>
              <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-paper-500" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FavoritesList({ onSelect, selectedId }: { onSelect: (e: DreamEntry) => void; selectedId?: string }) {
  const [ids, setIds] = useState<string[]>(getFavorites());
  useEffect(() => {
    const onChange = () => setIds(getFavorites());
    window.addEventListener("mx-dream-changed", onChange);
    return () => window.removeEventListener("mx-dream-changed", onChange);
  }, []);
  const list = ids.map((id) => getDreamById(id)).filter((e): e is DreamEntry => Boolean(e));
  if (list.length === 0)
    return <div className="card-xuan p-6 text-center text-paper-400">暂无收藏。在详情页点击星标收藏感兴趣的梦境。</div>;
  return (
    <ul className="space-y-2">
      {list.map((e) => (
        <li key={e.id}>
          <button
            type="button"
            onClick={() => onSelect(e)}
            className={`flex w-full items-start gap-3 rounded-sm border p-3 text-left transition-all ${
              selectedId === e.id ? "border-gold-500/60 bg-gold-500/10" : "border-gold-500/15 bg-ink-900/40 hover:border-gold-500/40"
            }`}
          >
            <Star className="mt-1 h-4 w-4 shrink-0 text-gold-400" />
            <div className="min-w-0 flex-1">
              <div className="font-bold text-paper-100">{cleanTitleOf(e)}</div>
              <div className="mt-1 line-clamp-2 text-xs leading-relaxed text-paper-400">{cleanSummaryOf(e)}</div>
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}

function HistoryList({ onSelect }: { onSelect: (e: DreamEntry) => void }) {
  const [list, setList] = useState(getDreamHistory());
  useEffect(() => {
    const onChange = () => setList(getDreamHistory());
    window.addEventListener("mx-dream-changed", onChange);
    return () => window.removeEventListener("mx-dream-changed", onChange);
  }, []);
  if (list.length === 0)
    return <div className="card-xuan p-6 text-center text-paper-400">暂无历史。点击检索、或生成解梦签文后，会自动记录在此处。</div>;
  return (
    <ul className="space-y-2">
      {list.map((h) => {
        const snippet = h.aiAnswer ? h.aiAnswer.replace(/[#*>\-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 100) : "";
        return (
          <li key={h.id} className="rounded-sm border border-gold-500/15 bg-ink-900/40 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-paper-100">{h.query}</div>
              <span className="shrink-0 text-[10px] text-paper-500">{new Date(h.createdAt).toLocaleString()}</span>
            </div>
            {snippet && <p className="mt-1 line-clamp-2 font-song text-xs leading-relaxed text-paper-400">{snippet}…</p>}
            {h.matchedIds.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {h.matchedIds.map((mid) => {
                  const e = getDreamById(mid);
                  if (!e) return null;
                  return (
                    <button
                      key={mid}
                      type="button"
                      onClick={() => onSelect(e)}
                      className="rounded-sm border border-gold-500/30 px-2 py-0.5 text-[11px] text-gold-300 transition-colors hover:border-gold-500/60"
                    >
                      {cleanTitleOf(e)}
                    </button>
                  );
                })}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// ============== 详情面板 ==============

function DetailView({ entry, initialQuery, onClose }: { entry: DreamEntry; initialQuery: string; onClose: () => void }) {
  const [fav, setFav] = useState(isFavorite(entry.id));
  const [aiStreaming, setAiStreaming] = useState(false);
  const [aiContent, setAiContent] = useState("");
  const [aiError, setAiError] = useState("");
  const [userQuery, setUserQuery] = useState(initialQuery);
  const [localReport, setLocalReport] = useState("");
  const [localAnalysis, setLocalAnalysis] = useState<DreamAnalysis | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setFav(isFavorite(entry.id));
  }, [entry.id]);

  function onFav() {
    toggleFavorite(entry.id);
    setFav(!fav);
  }

  function runLocal() {
    const text = userQuery.trim() || cleanTitleOf(entry);
    const analysis = analyzeDream(text, 6);
    setLocalAnalysis(analysis);
    setLocalReport(analysis.reportMarkdown);
    setAiContent("");
    setAiError("");
    pushDreamHistory({
      id: `h_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      query: text,
      matchedIds: analysis.imageries.map((i) => i.entry.id).slice(0, 10),
      aiAnswer: analysis.reportMarkdown,
    });
    triggerCultureFx("butterfly", { text: analysis.symbols[0] || "庄周梦蝶", subtitle: "本地解梦签文 · 即时参成" });
  }

  async function startAi() {
    const text = userQuery.trim() || cleanTitleOf(entry);
    const settings = loadSettings();
    if (!settings.dreamAiParse) {
      setAiError("AI 参详未启用：可点「本地解梦签文」立即生成，或到「设置 → 解梦功能」开启。");
      return;
    }
    setAiStreaming(true);
    triggerCultureFx("butterfly", { text: "庄周梦蝶", subtitle: "多象合参 · 启梦解签" });
    setAiError("");
    setAiContent("");
    setLocalReport("");
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const s = await resolveUsableSettings();
      if (!s.model) {
        throw new Error("尚未配置模型名称：可到「模型接口」选择模型后重试，或先用「本地解梦签文」即时参解。");
      }
      const analysis = analyzeDream(text, 6);
      const rag = buildDreamAiContext(analysis, 5, 280);
      const currentExcerpt = cleanBodyOf(entry).replace(/\s+/g, " ").slice(0, 260);
      const extraCurrent = `\n\n【当前点阅典籍条目：${cleanTitleOf(entry)}】\n${currentExcerpt}`;
      const messages: ChatMessage[] = [
        { role: "system", content: DREAM_SYSTEM },
        {
          role: "user",
          content:
            `【用户梦境描述】\n${text}\n\n` +
            `【梦中情绪线索】\n${analysis.emotions.join("、") || "未特别注明"}\n\n` +
            `【本地主题参引】\n${analysis.themes.join("、") || "综合参看"}\n\n` +
            `【本地多意象典籍资料（已精选清洗，供引用依据）】\n${rag}${extraCurrent}\n\n` +
            `请按指定结构给出综合参详。`,
        },
      ];
      const full = await chatStream(s, messages, (_d, f) => setAiContent(f), ctrl.signal);
      if (!ctrl.signal.aborted) {
        triggerCultureFx("ink", { text: "庄周梦蝶", subtitle: "解梦书成 · 墨韵初干" });
        const ids = Array.from(new Set([entry.id, ...analysis.imageries.map((i) => i.entry.id)])).slice(0, 10);
        pushDreamHistory({
          id: `h_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          query: text,
          matchedIds: ids,
          aiAnswer: full,
        });
      }
    } catch (e) {
      if (!ctrl.signal.aborted) setAiError(e instanceof Error ? e.message : "解梦参详未竟，请稍后再试");
    } finally {
      setAiStreaming(false);
    }
  }

  useEffect(() => () => abortRef.current?.abort(), []);

  return (
    <div className="card-xuan anim-unroll rounded-sm p-5 outline outline-1 outline-offset-[-5px] outline-gold-500/15">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <span className="rounded-sm border border-gold-500/25 px-2 py-0.5 font-kai text-xs text-gold-400">{entry.category}</span>
          <h2 className="mt-2 font-song text-xl font-bold tracking-wider text-gold-300">{cleanTitleOf(entry)}</h2>
        </div>
        <button type="button" onClick={onClose} className="text-paper-500 hover:text-paper-100" aria-label="关闭详情">
          ×
        </button>
      </div>

      {/* 清洗后典籍释义 */}
      <div className="mb-4 max-h-[40vh] overflow-y-auto rounded-sm border border-gold-500/15 bg-ink-950/50 p-4 font-song">
        <MarkdownLite text={cleanBodyOf(entry)} />
      </div>

      {/* 操作 */}
      <div className="mb-3 flex gap-2">
        <button
          type="button"
          onClick={onFav}
          className={`btn-ghost !px-3 !py-1.5 text-sm ${fav ? "!border-gold-500 !text-gold-300" : ""}`}
        >
          <Star className={`h-3.5 w-3.5 ${fav ? "fill-current" : ""}`} />
          {fav ? "已收藏" : "收藏"}
        </button>
        <button
          type="button"
          className="btn-ghost !px-3 !py-1.5 text-sm"
          onClick={() => {
            navigator.clipboard?.writeText(`${cleanTitleOf(entry)}\n\n${cleanBodyOf(entry)}`);
            toast("典籍释义已复制", "success");
          }}
        >
          复制
        </button>
      </div>

      <CloudDivider glyph="蝶" label="梦蝶参详" className="my-5" />
      <div className="rounded-sm border border-gold-500/20 bg-ink-950/45 p-4 outline outline-1 outline-offset-[-4px] outline-gold-500/10">
        <h3 className="mb-2 flex items-center gap-2 font-song text-sm font-bold tracking-widest text-gold-200">
          <SealStamp size="sm">梦</SealStamp> 解梦参详
        </h3>
        <p className="mb-3 text-xs leading-relaxed text-paper-500">
          写下梦中场景与心绪，可先免费秒出「本地解梦签文」拆解多意象，或用「AI 综合参详」做深度联立解读。
        </p>
        <textarea
          className="input-xuan mb-3 min-h-[88px] w-full resize-y text-sm"
          placeholder="例：我梦见一条大蛇在水里游，后来飞起来了，心里有点害怕……"
          value={userQuery}
          onChange={(e) => setUserQuery(e.target.value)}
          disabled={aiStreaming}
        />
        <div className="flex flex-wrap gap-2">
          {!aiStreaming ? (
            <>
              <button type="button" onClick={runLocal} className="btn-ghost !px-4 !py-1.5 text-sm">
                <Feather className="h-3.5 w-3.5" />本地解梦签文
              </button>
              <button type="button" onClick={startAi} className="btn-gold !px-4 !py-1.5 text-sm">
                <span aria-hidden className="font-kai">梦</span> AI 综合参详
              </button>
            </>
          ) : (
            <button type="button" onClick={() => abortRef.current?.abort()} className="btn-ghost !px-4 !py-1.5 text-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />停止生成
            </button>
          )}
          {(aiContent || localReport) && !aiStreaming && (
            <button
              type="button"
              onClick={() => {
                setAiContent("");
                setLocalReport("");
                setLocalAnalysis(null);
                setAiError("");
              }}
              className="btn-ghost !px-3 !py-1.5 text-sm"
            >
              <RefreshCw className="h-3.5 w-3.5" />清空
            </button>
          )}
        </div>

        {aiError && <p className="mt-3 text-xs leading-relaxed text-cinnabar-400">{aiError}</p>}

        {localReport && (
          <div className="anim-fade-up mt-4 rounded-sm border border-gold-500/20 bg-ink-900/60 p-4">
            {localAnalysis && localAnalysis.symbols.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-1.5 border-b border-gold-500/15 pb-2.5">
                <span className="mr-1 font-song text-xs text-paper-400">取象：</span>
                {localAnalysis.symbols.map((sym) => (
                  <span key={sym} className="rounded-sm bg-gold-500/12 px-2 py-0.5 font-kai text-xs text-gold-300">{sym}</span>
                ))}
              </div>
            )}
            <MarkdownLite text={localReport} />
          </div>
        )}

        {aiContent && (
          <div className="mt-4 rounded-sm border border-gold-500/20 bg-ink-900/60 p-4">
            <MarkdownLite text={aiContent} />
          </div>
        )}
      </div>
    </div>
  );
}
