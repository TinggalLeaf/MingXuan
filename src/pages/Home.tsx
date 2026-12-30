import { useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import Title from "@/components/Title";
import { features, siteConfig } from "@/lib/config";
import Reveal from "@/components/motion/Reveal";
import Stagger from "@/components/motion/Stagger";
import CharsRise from "@/components/motion/CharsRise";
import Starfield from "@/components/motion/Starfield";
import GanzhiClock from "@/components/layout/GanzhiClock";
import { triggerCultureFx, type CultureFxKind, type CultureFxOptions } from "@/lib/culture-fx";
import { BaguaCompassSvg, SealArt } from "@/components/effects/svgArt";

const SECTIONS: {
  href: string;
  name: string;
  subtitle: string;
  desc: string;
  seal: string;
  vol: string;
  fx: CultureFxKind;
  fxOpts: CultureFxOptions;
}[] = [
  {
    href: "/paipan",
    name: "排盘",
    subtitle: "子平 · 斗数 · 七政",
    desc: "四柱八字、紫微斗数、西洋星盘、七政四余与住宅风水，排定乾坤宫位。",
    seal: "排",
    vol: "卷壹",
    fx: "taiji",
    fxOpts: { text: "太极生两仪", subtitle: "四柱排定 · 乾坤在握", duration: 2400 },
  },
  {
    href: "/hepan",
    name: "合盘",
    subtitle: "合婚 · 参详",
    desc: "八字合婚、星盘合参，以五行生克与星曜交辉，观二人缘分深浅。",
    seal: "合",
    vol: "卷贰",
    fx: "petals",
    fxOpts: { text: "珠联璧合", subtitle: "红丝相牵 · 鸾凤和鸣", duration: 2800 },
  },
  {
    href: "/zhanbu",
    name: "占卜",
    subtitle: "蓍龟 · 三式",
    desc: "六爻纳甲、梅花易数、奇门遁甲、大六壬、太乙皇极与灵签塔罗。",
    seal: "占",
    vol: "卷叁",
    fx: "coins",
    fxOpts: { text: "爻成卦定", subtitle: "三钱筮法 · 诚心则灵", duration: 2600 },
  },
  {
    href: "/zeri",
    name: "择日",
    subtitle: "通书 · 择吉",
    desc: "黄历宜忌、神煞吉凶，为婚嫁乔迁、开市动土遴选良辰吉日。",
    seal: "择",
    vol: "卷肆",
    fx: "scroll",
    fxOpts: { text: "黄道吉日", subtitle: "诸事皆宜 · 顺天应人", duration: 2600 },
  },
];

const MODULES: {
  name: string;
  href: string;
  on: boolean;
  tag: string;
  fx?: { kind: CultureFxKind; text: string; sub: string };
}[] = [
  { name: "八字排盘", href: "/paipan/bazi", on: features.bazi, tag: "子平" },
  { name: "紫微斗数", href: "/paipan/ziwei", on: features.ziwei, tag: "斗数" },
  { name: "西洋星盘", href: "/paipan/astrolabe", on: features.astrolabe, tag: "星盘" },
  { name: "七政四余", href: "/paipan/qizheng", on: features.qizheng, tag: "七政" },
  { name: "住宅风水", href: "/paipan/fengshui", on: features.fengshui, tag: "堪舆", fx: { kind: "clouds", text: "藏风聚气", sub: "山环水抱 · 明堂开阔" } },
  { name: "人生K线", href: "/kline", on: features.kline, tag: "流年" },
  { name: "八字合盘", href: "/hepan", on: features.hepan, tag: "合婚" },
  { name: "六爻", href: "/zhanbu/liuyao", on: features.liuyao, tag: "纳甲" },
  { name: "梅花易数", href: "/zhanbu/meihua", on: features.meihua, tag: "象数", fx: { kind: "petals", text: "梅花易数", sub: "观梅占断 · 体用生克" } },
  { name: "奇门遁甲", href: "/zhanbu/qimen", on: features.qimen, tag: "三式" },
  { name: "大六壬", href: "/zhanbu/liuren", on: features.liuren, tag: "三式" },
  { name: "太乙神数", href: "/zhanbu/taiyi", on: features.taiyi, tag: "三式" },
  { name: "皇极经世", href: "/zhanbu/huangji", on: features.huangji, tag: "元会" },
  { name: "五运六气", href: "/zhanbu/wuyun", on: features.wuyun, tag: "运气" },
  { name: "塔罗牌", href: "/zhanbu/tarot", on: features.tarot, tag: "星牌" },
  { name: "三山国王灵签", href: "/zhanbu/lingqian", on: features.lingqian, tag: "签诗" },
  { name: "黄历择日", href: "/zeri", on: features.zeri, tag: "通书", fx: { kind: "lantern", text: "良辰吉日", sub: "明灯引路 · 诸事顺遂" } },
];

const CN_NUM = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二", "十三", "十四", "十五", "十六", "十七"];

const COMPASS_CYCLE: { kind: CultureFxKind; text: string; sub: string }[] = [
  { kind: "bagua", text: "太极生两仪", sub: "阴阳判而万物生" },
  { kind: "coins", text: "爻成卦定", sub: "乾隆通宝 · 三钱筮法" },
  { kind: "wuxing", text: "五行流转", sub: "相生相克 · 周而复始" },
  { kind: "ink", text: "墨染乾坤", sub: "一墨一点 · 自有天机" },
  { kind: "stars", text: "紫气东来", sub: "星宿列张 · 吉星高照" },
];

export default function Home() {
  const compassClickRef = useRef(0);
  const [compassTurn, setCompassTurn] = useState(0);

  function onCompassClick() {
    const idx = compassClickRef.current++;
    const item = COMPASS_CYCLE[idx % COMPASS_CYCLE.length];
    triggerCultureFx(item.kind, { text: item.text, subtitle: item.sub });
    setCompassTurn((v) => v + 90);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
      <Title />

      {/* 卷首题签与对联 */}
      <section className="relative overflow-hidden py-10 sm:py-14">
        <Starfield count={44} />
        <div className="pointer-events-none absolute inset-x-8 top-4 bottom-4 hidden rounded-sm border border-gold-500/12 md:block" />

        <div className="relative grid items-center gap-6 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
          <div className="hidden justify-end lg:flex">
            <div className="couplet-vertical anim-fade-down text-lg" style={{ animationDelay: "0.15s" }}>
              探赜索隐钩深致远
            </div>
          </div>

          <div className="flex flex-col items-center text-center">
            <div className="plaque anim-fade-down mb-6 px-5 py-1.5 text-[11px] tracking-[0.42em]">
              中华术数 · 总纲卷首
            </div>

            <div className="flex items-center justify-center gap-5 sm:gap-8">
              <h1 className="font-kai text-6xl font-black tracking-[0.12em] sm:text-8xl">
                <CharsRise text={siteConfig.name} step={220} className="text-shimmer-gold" />
              </h1>
              <div className="anim-seal" style={{ animationDelay: "0.45s" }}>
                <SealArt text="观象" size={66} className="rotate-6" />
              </div>
            </div>

            <p className="anim-fade-up mt-4 font-song text-sm tracking-[0.36em] text-gold-300 sm:text-lg" style={{ animationDelay: "0.4s" }}>
              仰观天文 · 俯察地理 · 中通人事
            </p>
            <p className="anim-fade-up mt-4 max-w-xl text-xs leading-loose text-paper-300 sm:text-sm" style={{ animationDelay: "0.55s" }}>
              汇子平八字、紫微斗数、奇门六壬、太乙皇极、星盘塔罗于一炉；
              独创人生百年运势 K 线，于阴阳消长间观人生起伏，在星辰干支中见天地节奏。
            </p>

            {/* 可交互太极八卦罗盘 */}
            <button
              type="button"
              onClick={onCompassClick}
              aria-label="转动太极八卦罗盘"
              title="轻叩罗盘 · 推演玄机"
              className="group relative my-8 flex h-64 w-64 cursor-pointer items-center justify-center rounded-full transition-transform duration-500 hover:scale-[1.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 sm:h-80 sm:w-80"
            >
              <span className="absolute -inset-5 rounded-full bg-[radial-gradient(circle,rgba(216,180,106,0.16),transparent_70%)] blur-xl transition-opacity group-hover:opacity-100" />
              <span
                className="block h-full w-full transition-transform duration-700 ease-out"
                style={{ transform: `rotate(${compassTurn}deg)` } as CSSProperties}
              >
                <BaguaCompassSvg mode="slow" className="h-full w-full drop-shadow-[0_16px_36px_rgba(0,0,0,0.55)]" />
              </span>
            </button>

            <div className="anim-fade-up flex flex-wrap items-center justify-center gap-4" style={{ animationDelay: "0.65s" }}>
              <Link
                to="/paipan/bazi"
                className="btn-gold px-8 py-3 text-base"
                onClick={() =>
                  triggerCultureFx("bagua", { text: "排盘开运", subtitle: "四柱精排 · 洞见命局", duration: 2200 })
                }
              >
                立即排盘
              </Link>
              <Link
                to="/zhanbu"
                className="btn-ghost px-8 py-3 text-base"
                onClick={() =>
                  triggerCultureFx("coins", { text: "心诚则灵", subtitle: "蓍卦问卜 · 爻象自明", duration: 2500 })
                }
              >
                蓍卦问卜
              </Link>
            </div>

            <div className="anim-fade-up mt-9 flex flex-col items-center gap-2.5 text-xs tracking-[0.24em] text-paper-400 sm:flex-row sm:gap-4" style={{ animationDelay: "0.85s" }}>
              <span className="flex items-center gap-2">
                <span className="hud-dot" aria-hidden />
                今值干支 · 顺时而为
              </span>
              <GanzhiClock compact />
            </div>
          </div>

          <div className="hidden justify-start lg:flex">
            <div className="couplet-vertical anim-fade-down text-lg" style={{ animationDelay: "0.3s" }}>
              观变阴阳立体知著
            </div>
          </div>
        </div>
      </section>

      <div className="paper-divider mb-10" aria-hidden>
        <span className="rotate-45 h-2 w-2 bg-cinnabar-500" />
        <span className="font-song text-xs tracking-[0.4em] text-gold-400">四部函套</span>
        <span className="rotate-45 h-2 w-2 bg-cinnabar-500" />
      </div>

      {/* 四大函套册页 */}
      <section className="grid gap-5 pb-16 sm:grid-cols-2 lg:grid-cols-4">
        <Stagger step={120}>
          {SECTIONS.map((s) => (
            <Link
              key={s.href}
              to={s.href}
              onClick={() => triggerCultureFx(s.fx, s.fxOpts)}
              className="panel-console hud-frame group relative flex h-full flex-col p-6 transition-all duration-300 hover:-translate-y-1.5"
            >
              <div className="mb-5 flex items-start justify-between">
                <span className="font-song text-xs tracking-[0.24em] text-paper-400">{s.vol}</span>
                <span className="text-[11px] tracking-[0.2em] text-cinnabar-400/90">{s.subtitle}</span>
              </div>
              <div className="flex items-center gap-4">
                <span className="seal h-14 w-14 shrink-0 text-2xl transition-transform duration-300 group-hover:rotate-[-6deg] group-hover:scale-105">
                  {s.seal}
                </span>
                <h2 className="font-kai text-3xl font-bold tracking-[0.2em] text-gold-300">{s.name}</h2>
              </div>
              <p className="mt-4 flex-1 text-xs leading-relaxed tracking-wide text-paper-400">{s.desc}</p>
              <div className="mt-5 flex items-center justify-between border-t border-gold-500/15 pt-3 text-xs text-gold-400/85">
                <span className="tracking-[0.2em] transition-colors group-hover:text-gold-300">展卷观览</span>
                <span className="font-song text-sm transition-transform duration-300 group-hover:translate-x-1">→</span>
              </div>
            </Link>
          ))}
        </Stagger>
      </section>

      {/* 术数大观 · 十七门 */}
      <section className="pb-12">
        <Reveal variant="up">
          <div className="mb-8 text-center">
            <h2 className="console-title justify-center text-2xl">
              <span className="seq">览</span>术数大观 · 十七门
            </h2>
            <p className="mt-2.5 text-xs tracking-[0.28em] text-paper-400">诸术备览 · 各擅其妙 · 触类旁通</p>
          </div>
        </Reveal>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Stagger step={45}>
            {MODULES.filter((m) => m.on).map((m, i) => (
              <Link
                key={m.name}
                to={m.href}
                onClick={() => {
                  if (m.fx) {
                    triggerCultureFx(m.fx.kind, { text: m.fx.text, subtitle: m.fx.sub, duration: 2400 });
                  }
                }}
                className="card-xuan group relative flex items-center gap-3 px-3.5 py-3.5 hover:-translate-y-0.5"
              >
                <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-[2px] border border-cinnabar-500/40 bg-cinnabar-500/10 px-1 font-kai text-xs font-bold text-cinnabar-400">
                  {CN_NUM[i] ?? i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate font-song text-sm font-bold tracking-wider text-paper-100 transition-colors group-hover:text-gold-300">
                  {m.name}
                </span>
                <span className="console-value shrink-0 rounded-[2px] border border-gold-500/25 bg-gold-500/8 px-1.5 py-0.5 text-[10px] tracking-widest">
                  {m.tag}
                </span>
              </Link>
            ))}
          </Stagger>
        </div>
      </section>
    </div>
  );
}
