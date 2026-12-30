import { Link } from "react-router-dom";
import Title from "@/components/Title";
import { features } from "@/lib/config";
import Stagger from "@/components/motion/Stagger";
import { ClassicalPageHeader, toCnSeq } from "@/components/classical/Ornament";

const MODULES = [
  { name: "八字排盘", glyph: "☰", href: "/paipan/bazi", on: features.bazi, desc: "四柱十神 · 大运流年 · 神煞纳音 · 格局用神", tag: "子平四柱" },
  { name: "紫微斗数", glyph: "✦", href: "/paipan/ziwei", on: features.ziwei, desc: "十二宫位 · 星曜四化 · 大限流年", tag: "斗数星垣" },
  { name: "西洋星盘", glyph: "☉", href: "/paipan/astrolabe", on: features.astrolabe, desc: "行星宫位 · 相位行运 · 太阳返照", tag: "西洋占星" },
  { name: "七政四余", glyph: "☽", href: "/paipan/qizheng", on: features.qizheng, desc: "十一星曜 · 二十八宿 · 星命合参", tag: "果老星命" },
  { name: "住宅风水", glyph: "☷", href: "/paipan/fengshui", on: features.fengshui, desc: "八宅命卦 · 玄空飞星 · 方位吉凶", tag: "堪舆阳宅" },
];

export const metadata = { title: "排盘" };

export default function PaipanPage() {
  const list = MODULES.filter((m) => m.on);
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <Title title="排盘" />
      <ClassicalPageHeader
        title="排盘定命"
        kicker="仰观天文 · 俯察地理"
        sealText="命帖"
        subtitle="出生时刻，天人合一。选择术数体系，推演你的本命星盘与四柱命帖。"
        tags={["四柱八字", "紫微斗数", "星命堪舆"]}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Stagger step={110}>
          {list.map((m, i) => (
            <Link
              key={m.href}
              to={m.href}
              className="card-xuan group relative flex h-full flex-col rounded-sm p-6 pl-9 outline outline-1 outline-offset-[-5px] outline-gold-500/15 transition-all hover:-translate-y-1 hover:outline-gold-500/40"
            >
              <span aria-hidden className="writing-vertical absolute bottom-4 left-2.5 text-[10px] text-gold-500/40">
                明玄排盘
              </span>
              <div className="flex items-center justify-between">
                <span className="font-song text-xs tracking-widest text-cinnabar-400">{toCnSeq(String(i + 1))}</span>
                <span className="rounded-sm border border-gold-500/30 bg-gold-500/[0.06] px-2 py-0.5 font-song text-xs text-gold-300">
                  {m.tag}
                </span>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <span className="text-2xl text-gold-400/80 transition-colors group-hover:text-gold-300">{m.glyph}</span>
                <h2 className="font-song text-xl font-bold tracking-wider text-paper-50 group-hover:text-gold-300">
                  {m.name}
                </h2>
              </div>
              <p className="mt-2 font-song text-xs leading-relaxed text-paper-400">{m.desc}</p>
            </Link>
          ))}
        </Stagger>
      </div>
    </div>
  );
}
