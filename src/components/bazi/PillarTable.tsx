import type { BaziChartResult, Pillar } from "mingyu-core/bazi";
import { charWuxingClass } from "@/lib/wuxing";
import TermTip from "@/components/common/TermTip";
import { SealStamp } from "@/components/classical/Ornament";
import { TEN_GOD_EXPLAIN, LIFE_STAGE_EXPLAIN, NAYIN_EXPLAIN, SHENSHA_EXPLAIN, explainOf } from "@/lib/explain";

type Position = "year" | "month" | "day" | "hour";

interface PillarTableProps {
  chart: BaziChartResult;
}

const POSITION_LABELS: Record<Position, string> = {
  year: "年柱",
  month: "月柱",
  day: "日柱",
  hour: "时柱",
};

const POSITION_SUB: Record<Position, string> = {
  year: "根苗 · 祖上",
  month: "提纲 · 父母",
  day: "本元 · 己身",
  hour: "归宿 · 子嗣",
};

function classifyShenSha(name: string): "auspicious" | "inauspicious" | "neutral" {
  const auspicious = ["天乙", "天德", "月德", "天赦", "禄神", "驿马", "太极", "将星", "学堂", "词馆", "国印", "天德合", "月德合", "文昌", "华盖", "天医", "金舆", "天厨", "福星", "德秀", "拱禄", "天喜", "红鸾", "三奇"];
  const inauspicious = ["灾煞", "劫煞", "亡神", "羊刃", "飞刃", "血刃", "流霞", "天罗", "地网", "孤辰", "寡宿", "勾绞", "红艳", "十恶大败", "元辰", "披麻", "丧门", "吊客", "金神", "孤鸾", "阴差阳错", "天转", "地转", "童子煞", "九丑", "四废"];
  for (const k of auspicious) if (name.includes(k)) return "auspicious";
  for (const k of inauspicious) if (name.includes(k)) return "inauspicious";
  return "neutral";
}

function shenShaBadgeClass(t: "auspicious" | "inauspicious" | "neutral"): string {
  if (t === "auspicious") return "border-gold-500/40 bg-gold-500/10 text-gold-300";
  if (t === "inauspicious") return "border-cinnabar-500/40 bg-cinnabar-500/10 text-cinnabar-400";
  return "border-paper-500/25 bg-paper-500/5 text-paper-300";
}

export default function PillarTable({ chart }: PillarTableProps) {
  const positions: Position[] = ["year", "month", "day", "hour"];
  const { pillars, hiddenStems, hiddenTenGods, tenGods, nayin, lifeStages, ziZuo, kongWang, shenShaAnalysis } = chart;
  const genderSeal = chart.gender === "male" ? "乾造" : chart.gender === "female" ? "坤造" : "命造";

  const kongWangSet = new Set<string>([
    ...(kongWang?.day ?? []),
    ...(kongWang?.year ?? []),
  ]);

  const globalShenSha = shenShaAnalysis?.global ?? [];

  return (
    <section className="card-xuan relative rounded-sm p-4 outline outline-1 outline-offset-[-5px] outline-gold-500/15 sm:p-6">
      <span aria-hidden className="pointer-events-none absolute left-1.5 top-1.5 h-2.5 w-2.5 border-l border-t border-gold-400/45" />
      <span aria-hidden className="pointer-events-none absolute right-1.5 top-1.5 h-2.5 w-2.5 border-r border-t border-gold-400/45" />
      <span aria-hidden className="pointer-events-none absolute bottom-1.5 left-1.5 h-2.5 w-2.5 border-b border-l border-gold-400/45" />
      <span aria-hidden className="pointer-events-none absolute bottom-1.5 right-1.5 h-2.5 w-2.5 border-b border-r border-gold-400/45" />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-gold-500/20 pb-3">
        <div className="flex items-center gap-3">
          <SealStamp size="lg" className="anim-seal">{genderSeal}</SealStamp>
          <div>
            <h2 className="font-song text-xl font-bold tracking-[0.2em] text-gold-200">四柱命帖</h2>
            <p className="mt-0.5 font-song text-xs tracking-widest text-paper-400">子平四柱 · 天干地支 · 藏干十神</p>
          </div>
        </div>
        <span className="writing-vertical hidden h-16 border-l border-gold-500/25 pl-2 font-kai text-xs text-gold-400/80 sm:block">
          乾造坤造定终身
        </span>
      </div>

      <div className="grid gap-3 sm:gap-4 md:grid-cols-4">
        {positions.map((pos, posIdx) => {
          const p: Pillar = pillars[pos];
          const hidden = hiddenStems[pos] ?? [];
          const hiddenTGs = hidden.map((_, idx) => hiddenTenGods?.[pos]?.[idx] ?? "");
          const shenSha = shenShaAnalysis?.[pos] ?? [];
          const inKongWang = kongWangSet.has(p.zhi);
          const isDay = pos === "day";
          const colDelay = 140 * (posIdx + 1);

          return (
            <div
              key={pos}
              className={`anim-fade-up relative rounded-sm border p-3.5 outline outline-1 outline-offset-[-4px] sm:p-4 ${
                isDay
                  ? "border-cinnabar-500/45 bg-[#1e150f] outline-cinnabar-500/15"
                  : "border-gold-500/20 bg-ink-900/50 outline-gold-500/10"
              }`}
              style={{ animationDelay: `${colDelay}ms` }}
            >
              <div className="flex items-center justify-between border-b border-gold-500/15 pb-2">
                <span className="font-song text-sm font-bold tracking-[0.2em] text-gold-200">
                  {POSITION_LABELS[pos]}
                  {isDay ? <span className="ml-1.5 font-kai text-xs font-normal text-cinnabar-400">日主</span> : null}
                </span>
                {inKongWang ? (
                  <TermTip
                    term="空亡"
                    className="rounded-sm border border-cinnabar-500/50 bg-cinnabar-500/10 px-1.5 py-0.5 text-[10px] text-cinnabar-400"
                  />
                ) : (
                  <span className="font-song text-[10px] tracking-wider text-paper-500">{POSITION_SUB[pos]}</span>
                )}
              </div>

              <div className="mt-3 text-center">
                <div className="font-kai text-xs tracking-widest text-cinnabar-400">
                  <TermTip term={tenGods?.[pos] ?? ""} text={explainOf(TEN_GOD_EXPLAIN, tenGods?.[pos] ?? "")} />
                </div>
                <div
                  className={`gz-char anim-pop relative mx-auto mt-1 flex h-16 w-16 items-center justify-center !text-[2.6rem] ${charWuxingClass(p.gan)}`}
                  style={{ animationDelay: `${colDelay + 100}ms` }}
                >
                  {p.gan}
                  {isDay && <span aria-hidden className="pointer-events-none absolute -inset-1 rounded-full border border-cinnabar-500/50" />}
                </div>

                <div className="my-2 flex items-center justify-center gap-2">
                  <span className="h-px w-8 bg-gold-500/25" />
                  <span className="text-[10px] text-gold-500/60">❖</span>
                  <span className="h-px w-8 bg-gold-500/25" />
                </div>

                <div
                  className={`gz-char anim-pop mx-auto text-[2.6rem] ${charWuxingClass(p.zhi)}`}
                  style={{ animationDelay: `${colDelay + 200}ms` }}
                >
                  {p.zhi}
                </div>
                <div className="mt-1 text-xs text-gold-300/90">
                  主气 · <TermTip term={hiddenTenGods?.[pos]?.[0] ?? "—"} text={explainOf(TEN_GOD_EXPLAIN, hiddenTenGods?.[pos]?.[0] ?? "")} />
                </div>
              </div>

              <div className="mt-3 rounded-sm border border-gold-500/15 bg-ink-950/35 px-2.5 py-2">
                <div className="mb-1.5 text-center font-song text-[11px] tracking-[0.25em] text-paper-400">藏干</div>
                <div className="flex flex-col items-center gap-1">
                  {hidden.length === 0 && <span className="text-xs text-paper-500">—</span>}
                  {hidden.map((h, idx) => {
                    const tg = hiddenTGs[idx];
                    return (
                      <div key={`${h}-${idx}`} className="flex items-center justify-center gap-2 font-song text-xs">
                        <span className={`text-sm font-bold ${charWuxingClass(h)}`}>{h}</span>
                        <span className="w-9 text-[11px] text-paper-400">
                          <TermTip term={tg ?? ""} text={explainOf(TEN_GOD_EXPLAIN, tg ?? "")} />
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <dl className="mt-3 space-y-1 font-song text-[11px] text-paper-300">
                <div className="flex items-center justify-between border-b border-gold-500/10 pb-1">
                  <dt className="text-paper-400">纳音</dt>
                  <dd><TermTip term={nayin?.[pos] ?? "—"} text={explainOf(NAYIN_EXPLAIN, nayin?.[pos] ?? "")} /></dd>
                </div>
                <div className="flex items-center justify-between border-b border-gold-500/10 pb-1">
                  <dt className="text-paper-400">星运</dt>
                  <dd><TermTip term={lifeStages?.[`${pos}Pillar`] ?? lifeStages?.[`${pos}`] ?? "—"} text={explainOf(LIFE_STAGE_EXPLAIN, lifeStages?.[`${pos}Pillar`] ?? lifeStages?.[`${pos}`] ?? "")} /></dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-paper-400">自坐</dt>
                  <dd><TermTip term={ziZuo?.[pos] ?? "—"} text={explainOf(LIFE_STAGE_EXPLAIN, ziZuo?.[pos] ?? "")} /></dd>
                </div>
              </dl>

              {shenSha.length > 0 && (
                <div className="mt-3 border-t border-gold-500/15 pt-2">
                  <div className="mb-1.5 font-song text-[11px] tracking-widest text-paper-400">神煞</div>
                  <div className="flex flex-wrap gap-1">
                    {shenSha.map((s, sIdx) => (
                      <TermTip
                        key={`${s}-${sIdx}`}
                        term={s}
                        text={explainOf(SHENSHA_EXPLAIN, s)}
                        className={`anim-pop rounded-[2px] border px-1.5 py-0.5 text-[10px] ${shenShaBadgeClass(classifyShenSha(s))}`}
                        style={{ animationDelay: `${Math.min(colDelay + 300 + sIdx * 50, 900)}ms` }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {globalShenSha.length > 0 && (
        <div className="mt-4 rounded-sm border border-gold-500/15 bg-ink-900/30 p-3">
          <div className="mb-2 font-song text-xs tracking-widest text-paper-300">全局神煞 · 不在四柱本位</div>
          <div className="flex flex-wrap gap-1.5">
            {globalShenSha.map((s, sIdx) => (
              <TermTip
                key={`${s}-${sIdx}`}
                term={s}
                text={explainOf(SHENSHA_EXPLAIN, s)}
                className={`anim-pop rounded-[2px] border px-2 py-0.5 text-[11px] ${shenShaBadgeClass(classifyShenSha(s))}`}
                style={{ animationDelay: `${Math.min(600 + sIdx * 60, 1100)}ms` }}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
