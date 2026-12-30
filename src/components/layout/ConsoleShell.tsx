import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Menu, X, Settings as Cog } from "lucide-react";
import { siteConfig } from "@/lib/config";
import AiChatDock from "@/components/ai/AiChatDock";
import GanzhiClock from "@/components/layout/GanzhiClock";
import { SealArt } from "@/components/effects/svgArt";

const NAV_SECTIONS = [
  {
    branch: "子",
    label: "子平星命",
    items: [
      { to: "/paipan/bazi", label: "八字排盘" },
      { to: "/paipan/ziwei", label: "紫微斗数" },
      { to: "/paipan/astrolabe", label: "西洋星盘" },
      { to: "/paipan/qizheng", label: "七政四余" },
      { to: "/paipan/fengshui", label: "住宅风水" },
    ],
  },
  {
    branch: "丑",
    label: "合璧参详",
    items: [{ to: "/hepan", label: "双人合盘" }],
  },
  {
    branch: "寅",
    label: "蓍龟占卜",
    items: [
      { to: "/zhanbu/liuyao", label: "六爻" },
      { to: "/zhanbu/meihua", label: "梅花易数" },
      { to: "/zhanbu/qimen", label: "奇门遁甲" },
      { to: "/zhanbu/liuren", label: "大六壬" },
      { to: "/zhanbu/taiyi", label: "太乙神数" },
      { to: "/zhanbu/huangji", label: "皇极经世" },
      { to: "/zhanbu/wuyun", label: "五运六气" },
      { to: "/zhanbu/tarot", label: "塔罗牌" },
      { to: "/zhanbu/lingqian", label: "灵签" },
    ],
  },
  {
    branch: "卯",
    label: "黄历择吉",
    items: [{ to: "/zeri", label: "黄历择日" }],
  },
  {
    branch: "辰",
    label: "运势长河",
    items: [{ to: "/kline", label: "人生K线" }],
  },
  {
    branch: "巳",
    label: "梦占解颐",
    items: [{ to: "/dream", label: "周公解梦" }],
  },
  {
    branch: "午",
    label: "名正言顺",
    items: [{ to: "/naming", label: "起名 · 三才五格" }],
  },
  {
    branch: "未",
    label: "内务典藏",
    items: [{ to: "/settings", label: "设置中心" }],
  },
];

const EXTRA_TITLES: Record<string, string> = {
  "/": "卷首 · 术数总纲",
  "/paipan": "子平星命 · 排盘诸式",
  "/hepan": "合璧参详 · 双人合盘",
  "/zhanbu": "蓍龟占卜 · 卜筮诸术",
  "/zeri": "黄历择吉 · 通书选日",
  "/kline": "运势长河 · 人生 K 线",
  "/dream": "梦占解颐 · 周公解梦",
  "/naming": "名正言顺 · 起名测字",
  "/settings": "内务典藏 · 设置中心",
};

function currentPageTitle(pathname: string): string {
  if (EXTRA_TITLES[pathname]) return EXTRA_TITLES[pathname];
  for (const sec of NAV_SECTIONS) {
    const hit = sec.items.find((it) => it.to === pathname);
    if (hit) return `${sec.label} · ${hit.label}`;
  }
  if (pathname.startsWith("/paipan")) return "子平星命 · 命籍";
  if (pathname.startsWith("/zhanbu")) return "蓍龟占卜 · 灵筮";
  return "明玄 · 术数典籍";
}

export default function ConsoleShell() {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);

  const nav = (
    <nav className="flex h-full flex-col">
      {/* 古籍函套题签品牌区 */}
      <Link
        to="/"
        onClick={() => setMobileOpen(false)}
        className="group flex items-center gap-3 border-b border-gold-500/20 px-4 py-4 transition-colors hover:bg-gold-500/5"
      >
        <div className="transition-transform duration-300 group-hover:rotate-[-4deg]">
          <SealArt text={siteConfig.name} size={50} />
        </div>
        <div>
          <div className="font-kai text-2xl font-bold tracking-[0.24em] text-gold-300">{siteConfig.name}</div>
          <div className="mt-0.5 whitespace-nowrap text-[10px] tracking-[0.12em] text-paper-400">观象知著 · 以古鉴今</div>
        </div>
      </Link>

      {/* 卷帙导航 */}
      <div className="flex-1 overflow-y-auto px-3 py-3.5">
        {NAV_SECTIONS.map((sec) => (
          <div key={sec.branch} className="mb-4 last:mb-1">
            <div className="mb-1.5 flex items-center gap-2 px-2">
              <span className="flex h-[18px] w-[18px] items-center justify-center rounded-[2px] border border-cinnabar-500/55 bg-cinnabar-500/12 font-kai text-[11px] font-bold text-cinnabar-400">
                {sec.branch}
              </span>
              <span className="text-xs font-bold tracking-[0.26em] text-paper-200">{sec.label}</span>
              <span className="h-px flex-1 bg-gradient-to-r from-gold-500/25 to-transparent" />
            </div>
            {sec.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `group relative mb-0.5 flex items-center justify-between rounded-r-[3px] border-l-2 px-3 py-1.5 text-[13px] transition-all duration-200 ${
                    isActive
                      ? "border-cinnabar-500 bg-gradient-to-r from-gold-500/15 to-transparent font-bold text-gold-300 shadow-[inset_0_0_0_1px_rgba(216,180,106,0.08)]"
                      : "border-transparent text-paper-400 hover:bg-gold-500/7 hover:text-paper-100"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="tracking-wider">{item.label}</span>
                    <span
                      className={`block transition-all duration-200 ${
                        isActive
                          ? "h-2 w-2 rounded-[1px] bg-cinnabar-500 shadow-[0_0_8px_rgba(200,64,42,0.5)]"
                          : "h-1 w-1 rotate-45 border border-gold-500/35 group-hover:border-gold-400"
                      }`}
                      aria-hidden
                    />
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </div>

      {/* 底部干支牌 */}
      <div className="border-t border-gold-500/20 bg-ink-950/30 px-4 py-3">
        <GanzhiClock />
      </div>
    </nav>
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {/* 匾额檐下横梁顶栏 */}
      <header className="z-40 flex h-14 shrink-0 items-center justify-between border-b border-gold-500/25 bg-ink-950/90 px-4 shadow-[0_2px_16px_rgba(0,0,0,0.25)]">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-sm border border-gold-500/25 text-paper-300 transition-colors hover:border-gold-500/60 hover:text-gold-300 lg:hidden"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="开合导航函套"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <Link to="/" className="hidden items-center gap-2 sm:flex" aria-label="返回明玄卷首">
            <span className="seal h-7 w-7 !p-0 text-xs">明玄</span>
          </Link>
          <span className="hidden h-4 w-px bg-gold-500/25 sm:block" aria-hidden />
          <h2 className="truncate font-song text-sm font-bold tracking-[0.2em] text-gold-200 sm:text-base">
            {currentPageTitle(pathname)}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <GanzhiClock compact />
          <button
            type="button"
            onClick={() => setAiOpen((v) => !v)}
            title="AI 问盘 · 问玄"
            aria-label="AI 问盘"
            className={`flex items-center gap-2 rounded-[3px] border px-2.5 py-1.5 text-xs font-bold tracking-[0.18em] transition-all ${
              aiOpen
                ? "border-cinnabar-500 bg-cinnabar-500 text-[#fdf3e3] shadow-[0_0_16px_rgba(200,64,42,0.35)]"
                : "border-gold-500/45 text-gold-300 hover:border-gold-400 hover:bg-gold-500/10"
            }`}
          >
            <span className={`font-kai text-sm leading-none ${aiOpen ? "text-[#fdf3e3]" : "text-cinnabar-400"}`}>问</span>
            <span className="hidden font-kai sm:inline">问玄</span>
          </button>
          <Link
            to="/settings"
            title="设置中心"
            aria-label="设置中心"
            className="flex items-center gap-1.5 rounded-[3px] border border-gold-500/30 px-2.5 py-1.5 text-xs tracking-widest text-gold-400 transition-all hover:border-gold-500 hover:bg-gold-500/10 hover:text-gold-300"
          >
            <Cog className="h-3.5 w-3.5" />
            <span className="hidden font-song md:inline">设置</span>
          </Link>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* 桌面函套侧栏 */}
        <aside className="hidden w-56 shrink-0 border-r border-gold-500/20 bg-ink-900/40 lg:block">
          {nav}
        </aside>
        {/* 窄屏函套抽屉 */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-ink-950/70" onClick={() => setMobileOpen(false)} />
            <aside className="anim-fade-right absolute left-0 top-0 h-full w-72 max-w-[85vw] border-r-2 border-gold-500/35 bg-ink-950 shadow-2xl">
              {nav}
            </aside>
          </div>
        )}

        <main className="hud-grid min-w-0 flex-1 overflow-y-auto">
          <Outlet />
        </main>

        <AiChatDock open={aiOpen} onToggle={() => setAiOpen((v) => !v)} />
      </div>

      {/* 页脚落款 */}
      <footer className="flex min-h-7 shrink-0 items-center justify-between gap-4 border-t border-gold-500/15 bg-ink-950/90 px-4 py-1 font-song text-[11px] tracking-[0.16em] text-paper-500">
        <span className="hidden truncate md:inline">观乎天文，以察时变；观乎人文，以化成天下</span>
        <span className="truncate text-paper-500 md:hidden">明玄 · 观象知著</span>
        <span className="shrink-0">仅供传统文化研究与娱乐参考</span>
      </footer>
    </div>
  );
}
