import { useEffect, useId, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { CultureFxKind, CultureFxOptions } from "@/lib/culture-fx";
import ParticleCanvas from "./ParticleCanvas";
import {
  BaguaCompassSvg,
  ButterflyArt,
  CloudArt,
  Coin3D,
  CoinFaceArt,
  SealArt,
  StickTubeArt,
  TaijiSymbol,
  BrushPenArt,
  LanternArt,
} from "./svgArt";

const vars = (o: Record<string, string | number>): CSSProperties => o as CSSProperties;

export const FX_DEFAULT_TEXT: Record<CultureFxKind, { text: string; sub: string; seal: string }> = {
  seal: { text: "玄", sub: "朱砂落印 · 言而有信", seal: "玄" },
  ink: { text: "墨染玄机", sub: "落笔生烟 · 万象更新", seal: "墨" },
  bagua: { text: "太极生两仪", sub: "一阴一阳之谓道 · 四象八卦定乾坤", seal: "卦" },
  coins: { text: "爻成卦定", sub: "三钱筮法 · 六爻成卦", seal: "爻" },
  sticks: { text: "灵签已降", sub: "云开雾散见青天 · 清风明月送好音", seal: "签" },
  petals: { text: "落英缤纷", sub: "疏影横斜水清浅 · 暗香浮动月黄昏", seal: "梅" },
  butterfly: { text: "蝶梦庄周", sub: "不知周之梦为胡蝶与 · 胡蝶之梦为周与", seal: "梦" },
  taiji: { text: "一阴一阳之谓道", sub: "太极生两仪 · 两仪生四象 · 四象生八卦", seal: "易" },
  scroll: { text: "紫气东来", sub: "黄绢赐福 · 诸事顺遂", seal: "吉" },
  stars: { text: "吉星高照", sub: "紫微垂象 · 二十八宿列张", seal: "星" },
  brush: { text: "道", sub: "笔落惊风雨", seal: "书" },
  wuxing: { text: "五行流转", sub: "木火土金水 · 相生不息 · 相克有衡", seal: "行" },
  "coins-rain": { text: "招财进宝", sub: "金玉满堂 · 财源滚滚", seal: "财" },
  lantern: { text: "诸事顺遂", sub: "明灯祈福 · 所愿皆成", seal: "福" },
  clouds: { text: "紫气东来", sub: "祥云瑞霭 · 万象更新", seal: "云" },
};

function FxAnchor({ x, y, children, className = "" }: { x: number; y: number; children: ReactNode; className?: string }) {
  return (
    <div className={`pointer-events-none fixed ${className}`} style={{ left: x, top: y }}>
      <div className="-translate-x-1/2 -translate-y-1/2">{children}</div>
    </div>
  );
}

function FadeWrapper({ duration, children, className = "" }: { duration: number; children: ReactNode; className?: string }) {
  return (
    <div className={`pointer-events-none fixed inset-0 ${className}`} style={vars({ "--fx-dur": `${duration}ms` })}>
      <div className="mx-fx-fadeout h-full w-full">{children}</div>
    </div>
  );
}

const GOLD_DROPLETS = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * Math.PI * 2 + (i % 3) * 0.17;
  const dist = 95 + ((i * 37) % 110);
  return { tx: Math.cos(angle) * dist, ty: Math.sin(angle) * dist, r: 2.5 + (i % 4) * 1.8 };
});

function SealScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const x = Math.min(window.innerWidth - 130, Math.max(130, opts.x ?? window.innerWidth / 2));
  const y = Math.min(window.innerHeight - 130, Math.max(130, opts.y ?? window.innerHeight / 2));
  const defaults = FX_DEFAULT_TEXT.seal;
  if (reduced) return <SimpleReduced x={x} y={y} text={opts.text || defaults.text} subtitle={opts.subtitle} />;

  return (
    <FadeWrapper duration={duration}>
      <FxAnchor x={x} y={y}>
        <div className="mx-tremor relative flex flex-col items-center">
          <div className="absolute -inset-16 rounded-full bg-cinnabar-500/15 blur-2xl" />
          {GOLD_DROPLETS.map((d, i) => (
            <span
              key={i}
              className="mx-ink-splat absolute rounded-full"
              style={vars({
                width: d.r * 2,
                height: d.r * 2,
                background: i % 4 === 0 ? "#d8b46a" : "#c8402a",
                "--tx": `${d.tx}px`,
                "--ty": `${d.ty}px`,
              })}
            />
          ))}
          <div className="mx-seal-drop relative drop-shadow-[0_14px_34px_rgba(192,63,43,0.45)]">
            <SealArt text={opts.text || defaults.text} size={172} />
          </div>
          <div className="mx-fx-caption mt-5 whitespace-nowrap rounded-sm border border-gold-500/35 bg-ink-950/85 px-4 py-1.5 text-xs tracking-[0.3em] text-gold-300">
            {opts.subtitle || defaults.sub}
          </div>
        </div>
      </FxAnchor>
    </FadeWrapper>
  );
}

function SimpleReduced({ x, y, text, subtitle }: { x: number; y: number; text: string; subtitle?: string }) {
  return (
    <FxAnchor x={x} y={y}>
      <div className="mx-fx-reduced-card card-xuan flex items-center gap-3 px-5 py-3 shadow-2xl">
        <SealArt text={Array.from(text)[0] || "吉"} size={42} />
        <div>
          <div className="font-kai text-lg font-bold tracking-widest text-gold-300">{text}</div>
          {subtitle && <div className="mt-0.5 text-xs tracking-widest text-paper-300">{subtitle}</div>}
        </div>
      </div>
    </FxAnchor>
  );
}

function InkBlob({ seed, delay, scale }: { seed: number; delay: number; scale: number }) {
  const uid = useId().replace(/:/g, "");
  const d = useMemo(() => {
    const pts: string[] = [];
    const n = 20;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = 92 + Math.sin(a * 3 + seed) * 14 + Math.cos(a * 5 + seed * 2) * 11 + Math.sin(a * 7) * 6;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      pts.push(`${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`);
    }
    return `${pts.join(" ")} Z`;
  }, [seed]);

  return (
    <g className="mx-ink-bloom" style={vars({ animationDelay: `${delay}ms`, "--bloom-scale": scale })}>
      <defs>
        <filter id={`bleed-${uid}`} x="-40%" y="-40%" width="180%" height="180%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={4} seed={seed * 5} result="t" />
          <feDisplacementMap in="SourceGraphic" in2="t" scale={38} />
          <feGaussianBlur stdDeviation={1.6} />
        </filter>
        <radialGradient id={`inkg-${uid}`} cx="45%" cy="45%" r="58%">
          <stop offset="0%" stopColor="#0e0b08" stopOpacity={0.96} />
          <stop offset="72%" stopColor="#1b1814" stopOpacity={0.9} />
          <stop offset="92%" stopColor="#2b2519" stopOpacity={0.6} />
          <stop offset="100%" stopColor="#2b2519" stopOpacity={0} />
        </radialGradient>
      </defs>
      <path d={d} fill={`url(#inkg-${uid})`} filter={`url(#bleed-${uid})`} />
    </g>
  );
}

function InkScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const x = Math.min(window.innerWidth - 200, Math.max(200, opts.x ?? window.innerWidth / 2));
  const y = Math.min(window.innerHeight - 160, Math.max(160, opts.y ?? window.innerHeight / 2));
  const defaults = FX_DEFAULT_TEXT.ink;
  if (reduced) return <SimpleReduced x={x} y={y} text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />;

  return (
    <FadeWrapper duration={duration}>
      <ParticleCanvas mode="ink" duration={duration} originX={x} originY={y} />
      <FxAnchor x={x} y={y}>
        <div className="relative flex items-center justify-center">
          <div className="mx-ink-bloom absolute h-[340px] w-[340px] rounded-full bg-[radial-gradient(circle,rgba(244,236,216,0.42)_0%,rgba(216,180,106,0.18)_45%,transparent_72%)]" />
          <svg viewBox="-160 -160 320 320" className="pointer-events-none absolute h-[520px] w-[520px] overflow-visible">
            <InkBlob seed={1} delay={0} scale={1.45} />
            <InkBlob seed={3} delay={160} scale={1.05} />
            <InkBlob seed={7} delay={320} scale={0.72} />
          </svg>
          <div className="mx-ink-text relative z-10 flex flex-col items-center px-8 text-center">
            <div className="font-kai text-4xl font-bold tracking-[0.2em] text-[#f4ecd8] drop-shadow-[0_2px_20px_rgba(0,0,0,0.95)] sm:text-6xl">
              {opts.text || defaults.text}
            </div>
            <div className="mt-4 h-px w-40 bg-gradient-to-r from-transparent via-gold-400/80 to-transparent" />
            <div className="mt-3 text-sm tracking-[0.35em] text-gold-300">{opts.subtitle || defaults.sub}</div>
          </div>
        </div>
      </FxAnchor>
    </FadeWrapper>
  );
}

function BaguaScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const defaults = FX_DEFAULT_TEXT.bagua;
  if (reduced) return <SimpleReduced x={window.innerWidth / 2} y={window.innerHeight / 2} text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />;

  return (
    <div className="pointer-events-none fixed inset-0 flex items-center justify-center" style={vars({ "--fx-dur": `${duration}ms` })}>
      <div className="mx-fx-fadeout relative flex flex-col items-center justify-center">
        <div className="absolute h-[min(96vmin,680px)] w-[min(96vmin,680px)] rounded-full bg-[radial-gradient(circle,rgba(201,164,92,0.22)_0%,rgba(27,24,20,0.28)_45%,transparent_72%)]" />
        <div className="mx-rays-spin absolute h-[min(96vmin,640px)] w-[min(96vmin,640px)] opacity-45" style={{
          background: "repeating-conic-gradient(from 0deg, rgba(240,212,148,0.24) 0deg 3deg, transparent 3deg 15deg)",
          maskImage: "radial-gradient(circle, transparent 42%, black 58%, transparent 74%)",
          WebkitMaskImage: "radial-gradient(circle, transparent 42%, black 58%, transparent 74%)",
        }} />
        <div className="mx-compass-entrance relative flex items-center justify-center drop-shadow-[0_0_45px_rgba(216,180,106,0.35)]">
          <BaguaCompassSvg mode="burst" className="h-[min(84vmin,540px)] w-[min(84vmin,540px)]" />
        </div>
        <div className="mx-fx-caption absolute -bottom-6 flex flex-col items-center whitespace-nowrap rounded border border-gold-500/40 bg-ink-950/90 px-7 py-2.5 shadow-2xl">
          <div className="font-kai text-2xl font-bold tracking-[0.25em] text-gold-300 sm:text-3xl">{opts.text || defaults.text}</div>
          <div className="mt-1 text-xs tracking-[0.28em] text-paper-300">{opts.subtitle || defaults.sub}</div>
        </div>
      </div>
    </div>
  );
}

const COIN_NAMES = ["乾隆通宝", "开元通宝", "康熙通宝"];

function CoinsScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const x = Math.min(window.innerWidth - 210, Math.max(210, opts.x ?? window.innerWidth / 2));
  const y = Math.min(window.innerHeight - 180, Math.max(170, opts.y ?? window.innerHeight / 2));
  const toss = useMemo(() => {
    const backs = [0, 1, 2].map(() => Math.random() < 0.5);
    const sum = backs.reduce((acc, b) => acc + (b ? 3 : 2), 0);
    const labels: Record<number, string> = { 6: "老阴 · 六", 7: "少阳 · 七", 8: "少阴 · 八", 9: "老阳 · 九" };
    return { backs, label: labels[sum] || "少阳 · 七", isYang: sum % 2 === 1, moving: sum === 6 || sum === 9 };
  }, []);
  const defaults = FX_DEFAULT_TEXT.coins;

  if (reduced) return <SimpleReduced x={x} y={y} text={opts.text || toss.label} subtitle={opts.subtitle || defaults.sub} />;

  return (
    <FadeWrapper duration={duration}>
      <FxAnchor x={x} y={y}>
        <div className="relative flex flex-col items-center">
          <div className="absolute h-72 w-96 rounded-full bg-[radial-gradient(circle,rgba(216,180,106,0.2),transparent_70%)] blur-xl" />
          <div className="flex items-center gap-6 sm:gap-12">
            {COIN_NAMES.map((name, i) => {
              const isBack = toss.backs[i];
              const spins = 360 * 5 + (isBack ? 180 : 0) + i * 360;
              return (
                <div key={name} className="flex flex-col items-center" style={{ perspective: "900px" }}>
                  <div className="mx-coin-toss relative h-24 w-24 sm:h-28 sm:w-28" style={vars({ "--spin-x": `${spins}deg`, animationDelay: `${i * 90}ms` })}>
                    <Coin3D text={name} className="h-full w-full drop-shadow-[0_18px_22px_rgba(0,0,0,0.55)]" />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mx-fx-caption mt-8 flex flex-col items-center rounded border border-gold-500/40 bg-ink-950/90 px-7 py-3 shadow-2xl">
            <div className="flex items-center gap-4">
              <span className="flex flex-col items-center gap-1.5">
                <span className={`block h-2 w-12 ${toss.isYang ? "bg-gold-300" : "flex justify-between"} `}>
                  {!toss.isYang && (<><i className="block h-2 w-[21px] bg-gold-300" /><i className="block h-2 w-[21px] bg-gold-300" /></>)}
                </span>
              </span>
              <div className="font-kai text-2xl font-bold tracking-[0.2em] text-gold-300 sm:text-3xl">{opts.text || toss.label}</div>
            </div>
            <div className="mt-1.5 text-xs tracking-[0.25em] text-paper-300">
              {opts.subtitle || defaults.sub}
            </div>
          </div>
        </div>
      </FxAnchor>
    </FadeWrapper>
  );
}

function SticksScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const cx = Math.min(window.innerWidth - 220, Math.max(220, opts.x ?? window.innerWidth / 2));
  const cy = Math.min(window.innerHeight - 150, Math.max(280, opts.y ?? window.innerHeight * 0.56));
  const defaults = FX_DEFAULT_TEXT.sticks;
  const confetti = Array.from({ length: 30 }, (_, i) => {
    const a = (i / 30) * Math.PI * 2;
    const d = 160 + ((i * 53) % 190);
    return { tx: Math.cos(a) * d, ty: Math.sin(a) * d - 60 };
  });

  if (reduced) return <SimpleReduced x={cx} y={cy} text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />;

  return (
    <FadeWrapper duration={duration}>
      <FxAnchor x={cx} y={cy}>
        <div className="relative flex h-[420px] w-[min(92vw,680px)] items-end justify-center">
          <div className="mx-stick-tube absolute bottom-0 w-52 sm:w-60">
            <StickTubeArt className="h-auto w-full drop-shadow-[0_20px_30px_rgba(0,0,0,0.55)]" />
          </div>

          <div className="mx-lucky-stick absolute bottom-28 z-10">
            <svg viewBox="0 0 24 150" className="h-36 w-6 drop-shadow-lg">
              <rect x={4} y={0} width={16} height={150} rx={4} fill="#e8cf9a" stroke="#9a742e" />
              <rect x={4} y={0} width={16} height={36} rx={4} fill="#d4452f" />
              <text x={12} y={72} textAnchor="middle" fill="#a53120" fontSize={12} fontFamily='var(--font-kai), serif'>灵</text>
              <text x={12} y={92} textAnchor="middle" fill="#a53120" fontSize={12} fontFamily='var(--font-kai), serif'>签</text>
            </svg>
          </div>

          <div className="mx-stick-banner absolute bottom-28 z-20 w-[min(90vw,620px)]">
            <div className="relative border-y-[10px] border-[#2f5066] bg-[#f4ecd8] px-6 py-6 text-center shadow-[0_20px_50px_rgba(0,0,0,0.5)] sm:px-12">
              <div className="pointer-events-none absolute inset-0 border-y-2 border-gold-500/80 bg-[radial-gradient(ellipse_at_center,rgba(216,180,106,0.18),transparent_70%)]" />
              <div className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2">
                <SealArt text="灵签" size={50} />
              </div>
              <div className="font-kai text-3xl font-bold tracking-[0.25em] text-[#8e271a] sm:text-4xl">{opts.text || defaults.text}</div>
              <div className="mt-3 font-kai text-base tracking-[0.14em] text-[#2b2519] sm:text-lg">{opts.subtitle || defaults.sub}</div>
              <div className="mx-auto mt-3 h-0.5 w-32 bg-gradient-to-r from-transparent via-gold-600 to-transparent" />
            </div>
          </div>

          {confetti.map((c, i) => (
            <span
              key={i}
              className="mx-confetti absolute bottom-36 h-2.5 w-1.5 bg-gold-300"
              style={vars({ "--tx": `${c.tx}px`, "--ty": `${c.ty}px`, animationDelay: `${1050 + (i % 8) * 45}ms` })}
            />
          ))}
        </div>
      </FxAnchor>
    </FadeWrapper>
  );
}

function PoemOverlay({ text, subtitle, subText }: { text: string; subtitle: string; subText?: string }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[16%] flex justify-center px-6 text-center">
      <div className="plaque mx-fx-caption px-8 py-5 sm:px-12 sm:py-6">
        <div className="font-kai text-3xl font-bold tracking-[0.3em] text-[#fdf3e3] sm:text-4xl">{text}</div>
        <div className="mt-3 flex items-center justify-center gap-3 text-xs tracking-[0.24em] text-gold-300 sm:text-sm">
          <span className="h-px w-8 bg-gold-400/60" />
          <span>{subtitle}</span>
          <span className="h-px w-8 bg-gold-400/60" />
        </div>
        {subText && <div className="mt-2 text-xs tracking-[0.2em] text-paper-300">{subText}</div>}
      </div>
    </div>
  );
}

function PetalsScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const defaults = FX_DEFAULT_TEXT.petals;
  if (reduced) return <SimpleReduced x={window.innerWidth / 2} y={window.innerHeight / 2} text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />;
  return (
    <FadeWrapper duration={duration}>
      <ParticleCanvas mode="petals" duration={duration} count={115} />
      <PoemOverlay text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />
    </FadeWrapper>
  );
}

function ButterflyScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const defaults = FX_DEFAULT_TEXT.butterfly;
  const flies = useMemo(
    () =>
      Array.from({ length: 13 }, (_, i) => ({
        path: (i % 5) + 1,
        size: 52 + ((i * 19) % 68),
        dur: 3.1 + (i % 4) * 0.35,
        delay: i * 0.14,
        top: 12 + ((i * 17) % 68),
        wingDelay: `${(i * 0.07) % 0.4}s`,
      })),
    []
  );

  if (reduced) return <SimpleReduced x={window.innerWidth / 2} y={window.innerHeight / 2} text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />;

  return (
    <FadeWrapper duration={duration}>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(63,100,125,0.14),rgba(27,24,20,0.08)_45%,transparent_75%)]" />
      {flies.map((b, i) => (
        <div
          key={i}
          className={`mx-butterfly-fly-${b.path} absolute left-0`}
          style={{ top: `${b.top}%`, animationDuration: `${b.dur}s`, animationDelay: `${b.delay}s` }}
        >
          <ButterflyArt style={{ width: b.size, height: b.size }} delay={b.wingDelay} />
        </div>
      ))}
      <PoemOverlay text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />
    </FadeWrapper>
  );
}

function TaijiScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const x = opts.x ?? window.innerWidth / 2;
  const y = opts.y ?? window.innerHeight / 2;
  const defaults = FX_DEFAULT_TEXT.taiji;
  const sixiang = [
    { name: "青龙", tx: -170, ty: -150 },
    { name: "朱雀", tx: 170, ty: -150 },
    { name: "白虎", tx: 170, ty: 150 },
    { name: "玄武", tx: -170, ty: 150 },
  ];

  if (reduced) return <SimpleReduced x={x} y={y} text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />;

  return (
    <FadeWrapper duration={duration}>
      <FxAnchor x={x} y={y}>
        <div className="relative flex flex-col items-center justify-center">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="mx-halo-burst absolute h-64 w-64 rounded-full border-2"
              style={vars({
                borderColor: i === 0 ? "rgba(216,180,106,0.7)" : i === 1 ? "rgba(200,64,42,0.45)" : "rgba(90,155,125,0.4)",
                animationDelay: `${i * 160}ms`,
              })}
            />
          ))}
          {sixiang.map((s, i) => (
            <div
              key={s.name}
              className="mx-sixiang-burst absolute flex h-14 w-14 items-center justify-center rounded-full border border-gold-400/70 bg-ink-950/90 font-kai text-base font-bold text-gold-300 shadow-lg"
              style={vars({ "--tx": `${s.tx}px`, "--ty": `${s.ty}px`, animationDelay: `${260 + i * 80}ms` })}
            >
              {s.name}
            </div>
          ))}
          <div className="mx-taiji-emerge relative drop-shadow-[0_0_40px_rgba(216,180,106,0.38)]">
            <TaijiSymbol size={240} />
            <svg viewBox="-120 -120 240 240" className="mx-spin-cw-taiji absolute inset-0 m-auto h-[288px] w-[288px]">
              <circle r={114} fill="none" stroke="#d8b46a" strokeOpacity={0.7} strokeWidth={1.2} strokeDasharray="4 7" />
              <circle r={118} fill="none" stroke="#d8b46a" strokeOpacity={0.35} strokeWidth={0.8} />
            </svg>
          </div>
          <div className="mx-fx-caption absolute -bottom-32 flex flex-col items-center whitespace-nowrap rounded border border-gold-500/30 bg-ink-950/90 px-7 py-3 text-center shadow-xl">
            <div className="font-kai text-2xl font-bold tracking-[0.24em] text-gold-300 sm:text-3xl">
              {opts.text || defaults.text}
            </div>
            <div className="mt-2 text-xs tracking-[0.28em] text-paper-200">{opts.subtitle || defaults.sub}</div>
          </div>
        </div>
      </FxAnchor>
    </FadeWrapper>
  );
}

function ScrollScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const cx = opts.x ?? window.innerWidth / 2;
  const cy = opts.y ?? window.innerHeight / 2;
  const defaults = FX_DEFAULT_TEXT.scroll;
  if (reduced) return <SimpleReduced x={cx} y={cy} text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />;

  return (
    <FadeWrapper duration={duration}>
      <FxAnchor x={cx} y={cy}>
        <div className="flex w-[min(90vw,740px)] items-center justify-center">
          <div className="mx-scroll-unroll relative h-52 overflow-hidden sm:h-60" style={{ width: "100%" }}>
            <div className="relative mx-auto flex h-full w-[min(90vw,740px)] flex-col items-center justify-center border-y-[12px] border-[#2b4d5c] bg-gradient-to-b from-[#efe3c4] via-[#f6efe0] to-[#e9dbb8] px-10 text-center shadow-[0_25px_60px_rgba(0,0,0,0.55)]">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[6px] bg-[repeating-linear-gradient(90deg,#d8b46a_0_10px,transparent_10px_18px)] opacity-80" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[6px] bg-[repeating-linear-gradient(90deg,#d8b46a_0_10px,transparent_10px_18px)] opacity-80" />
              <div className="pointer-events-none absolute inset-3 border border-gold-600/45" />
              <div className="font-kai text-4xl font-bold tracking-[0.28em] text-[#241d14] sm:text-6xl">{opts.text || defaults.text}</div>
              <div className="mt-4 font-song text-xs tracking-[0.35em] text-[#9e2a1c] sm:text-sm">{opts.subtitle || defaults.sub}</div>
              <div className="absolute bottom-4 right-5 opacity-95">
                <SealArt text={defaults.seal} size={44} />
              </div>
            </div>
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center">
              <div className="h-full w-5 bg-gradient-to-r from-[#2b1a0e] via-[#7c522c] to-[#2b1a0e] shadow-md" />
              <div className="absolute -left-1.5 top-[-14px] h-3.5 w-8 rounded-full bg-gradient-to-b from-[#e8f0e2] to-[#7fa38c] shadow" />
              <div className="absolute -left-1.5 bottom-[-14px] h-3.5 w-8 rounded-full bg-gradient-to-b from-[#e8f0e2] to-[#7fa38c] shadow" />
            </div>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center">
              <div className="h-full w-5 bg-gradient-to-r from-[#2b1a0e] via-[#7c522c] to-[#2b1a0e] shadow-md" />
              <div className="absolute -right-1.5 top-[-14px] h-3.5 w-8 rounded-full bg-gradient-to-b from-[#e8f0e2] to-[#7fa38c] shadow" />
              <div className="absolute -right-1.5 bottom-[-14px] h-3.5 w-8 rounded-full bg-gradient-to-b from-[#e8f0e2] to-[#7fa38c] shadow" />
            </div>
          </div>
        </div>
      </FxAnchor>
    </FadeWrapper>
  );
}

const CONSTELLATIONS = [
  { name: "东方苍龙", stars: [[110, 140], [168, 110], [222, 136], [265, 186], [318, 175], [362, 232], [404, 296]], labelPos: [120, 92] },
  { name: "北方玄武", stars: [[430, 96], [485, 72], [538, 104], [588, 78], [642, 116], [695, 92], [742, 128]], labelPos: [540, 42] },
  { name: "西方白虎", stars: [[838, 170], [886, 210], [864, 262], [902, 316], [856, 372], [892, 424], [836, 472]], labelPos: [902, 140] },
  { name: "南方朱雀", stars: [[214, 524], [276, 488], [338, 532], [404, 500], [472, 548], [536, 512], [598, 556]], labelPos: [355, 466] },
];

function StarsScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const defaults = FX_DEFAULT_TEXT.stars;
  if (reduced) return <SimpleReduced x={window.innerWidth / 2} y={window.innerHeight / 2} text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />;

  return (
    <FadeWrapper duration={duration}>
      <ParticleCanvas mode="stars" duration={duration} count={110} />
      <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_center,rgba(18,22,34,0.62),rgba(18,22,34,0.2)_55%,transparent_85%)]">
        <svg viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
          {CONSTELLATIONS.map((c, ci) => (
            <g key={c.name}>
              <polyline
                points={c.stars.map(([px, py]) => `${px},${py}`).join(" ")}
                fill="none"
                stroke="#d8b46a"
                strokeWidth={1.4}
                strokeOpacity={0.75}
                pathLength={1}
                className="mx-constellation-draw"
                style={{ animationDelay: `${ci * 220}ms` }}
              />
              {c.stars.map(([px, py], si) => (
                <g key={si} className="mx-star-ignite" style={{ animationDelay: `${ci * 220 + si * 90}ms` }}>
                  <circle cx={px} cy={py} r={9} fill="#f0d494" opacity={0.18} />
                  <circle cx={px} cy={py} r={2.8} fill="#fff3cf" />
                </g>
              ))}
              <text
                x={c.labelPos[0]}
                y={c.labelPos[1]}
                fill="#e8cf9a"
                fontSize={16}
                letterSpacing={4}
                fontFamily='var(--font-kai), serif'
                className="mx-fx-caption"
              >
                {c.name}
              </text>
            </g>
          ))}
          <g transform="translate(500 320)">
            <g className="mx-ziwei-glow">
              <circle r={66} fill="#d8b46a" opacity={0.1} />
              <circle r={44} fill="#f0d494" opacity={0.14} />
              <path d="M0 -52 L6 -6 L52 0 L6 6 L0 52 L-6 6 L-52 0 L-6 -6 Z" fill="#fff3cf" className="mx-spin-cw-slow" />
              <circle r={10} fill="#fffbe8" />
            </g>
            <text y={84} textAnchor="middle" fill="#f0d494" fontSize={18} fontFamily='var(--font-kai), serif' letterSpacing={6}>紫微星</text>
          </g>
        </svg>
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-[7%] flex justify-center px-4 text-center">
        <div className="plaque mx-fx-caption px-8 py-4">
          <div className="font-kai text-2xl font-bold tracking-[0.3em] text-gold-300 sm:text-3xl">{opts.text || defaults.text}</div>
          <div className="mt-2 text-xs tracking-[0.28em] text-paper-200">{opts.subtitle || defaults.sub}</div>
        </div>
      </div>
    </FadeWrapper>
  );
}

function BrushScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const uid = useId().replace(/:/g, "");
  const raw = (opts.text || FX_DEFAULT_TEXT.brush.text).trim() || "道";
  const chars = Array.from(raw).slice(0, 4).join("");
  const isLong = Array.from(chars).length > 2;
  const defaults = FX_DEFAULT_TEXT.brush;

  if (reduced) return <SimpleReduced x={opts.x ?? window.innerWidth / 2} y={opts.y ?? window.innerHeight / 2} text={chars} subtitle={opts.subtitle || defaults.sub} />;

  return (
    <FadeWrapper duration={duration}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="mx-paper-in relative w-[min(86vw,560px)] -rotate-2 rounded-[3px] bg-gradient-to-br from-[#faf4e4] to-[#efe3c4] p-7 shadow-[0_30px_80px_rgba(0,0,0,0.6)] sm:p-10">
          <div className="pointer-events-none absolute inset-2 border border-gold-600/25" />
          <svg viewBox="0 0 440 260" className="h-auto w-full">
            <defs>
              <filter id={`dry-${uid}`} x="-10%" y="-10%" width="120%" height="120%">
                <feTurbulence type="fractalNoise" baseFrequency="0.18" numOctaves={2} result="t" />
                <feDisplacementMap in="SourceGraphic" in2="t" scale={4.5} />
              </filter>
              <mask id={`mask-${uid}`} maskUnits="userSpaceOnUse" x={0} y={0} width={440} height={260}>
                {[
                  "M20 70 Q150 45 420 78",
                  "M60 130 Q220 105 410 135",
                  "M40 196 Q210 165 425 192",
                  "M120 20 Q90 130 70 248",
                  "M240 18 Q215 130 198 248",
                  "M350 20 Q330 130 315 248",
                ].map((d, i) => (
                  <path
                    key={i}
                    d={d}
                    fill="none"
                    stroke="#fff"
                    strokeWidth={110}
                    strokeLinecap="round"
                    pathLength={600}
                    className="mx-brush-stroke-mask"
                    style={{ animationDelay: `${180 + i * 170}ms` }}
                  />
                ))}
              </mask>
            </defs>
            <g mask={`url(#mask-${uid})`}>
              {isLong ? (
                <text
                  x={210}
                  y={110}
                  textAnchor="middle"
                  fill="#1b1814"
                  fontSize={86}
                  fontWeight={700}
                  fontFamily='var(--font-kai), "KaiTi", serif'
                  filter={`url(#dry-${uid})`}
                >
                  {Array.from(chars).slice(0, 2).join("")}
                  {Array.from(chars).length > 2 && (
                    <tspan x={210} dy={100}>{Array.from(chars).slice(2, 4).join("")}</tspan>
                  )}
                </text>
              ) : (
                <text
                  x={200}
                  y={Array.from(chars).length === 1 ? 205 : 178}
                  textAnchor="middle"
                  fill="#1b1814"
                  fontSize={Array.from(chars).length === 1 ? 210 : 152}
                  fontWeight={700}
                  fontFamily='var(--font-kai), "KaiTi", serif'
                  filter={`url(#dry-${uid})`}
                >
                  {chars}
                </text>
              )}
            </g>
            <path d="M44 226 Q120 218 196 224" stroke="#1b1814" strokeWidth={3} opacity={0.55} className="mx-ink-underline" />
          </svg>
          <div className="writing-vertical absolute right-4 top-8 font-song text-xs tracking-[0.3em] text-[#6b5738]">
            {opts.subtitle || "丙午 · 明玄谨识"}
          </div>
          <div className="mx-seal-late absolute bottom-5 left-6">
            <SealArt text={defaults.seal} size={52} />
          </div>
          <div className="mx-brush-pen absolute left-0 top-0">
            <BrushPenArt className="h-32 w-10 -rotate-12 drop-shadow-[0_10px_12px_rgba(0,0,0,0.35)]" />
          </div>
        </div>
      </div>
    </FadeWrapper>
  );
}

const WUXING_ITEMS = [
  { name: "金", color: "#d4af37", glow: "rgba(212,175,55,0.55)", label: "锐金" },
  { name: "水", color: "#3a6ea5", glow: "rgba(58,110,165,0.6)", label: "润水" },
  { name: "木", color: "#4a7c59", glow: "rgba(74,124,89,0.6)", label: "生木" },
  { name: "火", color: "#c8402a", glow: "rgba(200,64,42,0.6)", label: "炎火" },
  { name: "土", color: "#b8860b", glow: "rgba(184,134,11,0.55)", label: "厚土" },
];

function WuxingCenter() {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setIdx((v) => (v + 1) % WUXING_ITEMS.length), 560);
    return () => window.clearInterval(t);
  }, []);
  const item = WUXING_ITEMS[idx];
  return (
    <div className="relative flex h-24 w-24 items-center justify-center rounded-full border border-gold-400/50 bg-ink-950/95 shadow-[0_0_40px_rgba(216,180,106,0.3)]">
      <div key={idx} className="mx-pop font-kai text-5xl font-bold" style={{ color: item.color, textShadow: `0 0 24px ${item.glow}` }}>
        {item.name}
      </div>
    </div>
  );
}

function WuxingScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const defaults = FX_DEFAULT_TEXT.wuxing;
  const order = [
    { name: "金", color: "#d4af37", angle: -90 },
    { name: "水", color: "#3a6ea5", angle: -18 },
    { name: "木", color: "#4a7c59", angle: 54 },
    { name: "火", color: "#d4452f", angle: 126 },
    { name: "土", color: "#b8860b", angle: 198 },
  ];

  if (reduced) return <SimpleReduced x={opts.x ?? window.innerWidth / 2} y={opts.y ?? window.innerHeight / 2} text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />;

  return (
    <FadeWrapper duration={duration}>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="relative flex h-[min(88vw,420px)] w-[min(88vw,420px)] items-center justify-center">
          <svg viewBox="-215 -215 430 430" className="absolute inset-0 h-full w-full">
            <circle r={208} fill="none" stroke="#d8b46a" strokeOpacity={0.35} strokeWidth={1.2} />
            <circle r={198} fill="none" stroke="#d8b46a" strokeOpacity={0.6} strokeWidth={1.4} strokeDasharray="6 6" className="mx-dash-flow" />
            {[0, 1, 2, 3, 4].map((i) => {
              const a1 = ((order[i].angle + 13) * Math.PI) / 180;
              const a2 = ((order[(i + 1) % 5].angle - 13 + 360) * Math.PI) / 180;
              const x1 = Math.cos(a1) * 172, y1 = Math.sin(a1) * 172;
              const x2 = Math.cos(a2) * 172, y2 = Math.sin(a2) * 172;
              return (
                <path
                  key={i}
                  d={`M${x1.toFixed(1)} ${y1.toFixed(1)} A172 172 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`}
                  fill="none"
                  stroke="#d8b46a"
                  strokeWidth={2.4}
                  strokeOpacity={0.8}
                  markerEnd={`url(#wx-arrow)`}
                />
              );
            })}
            <defs>
              <marker id="wx-arrow" viewBox="0 0 10 10" refX={6} refY={5} markerWidth={5} markerHeight={5} orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 Z" fill="#f0d494" />
              </marker>
            </defs>
            {[0, 1, 2, 3, 4].map((i) => {
              const target = (i + 2) % 5;
              const a1 = (order[i].angle * Math.PI) / 180;
              const a2 = (order[target].angle * Math.PI) / 180;
              return (
                <line
                  key={i}
                  x1={Math.cos(a1) * 128}
                  y1={Math.sin(a1) * 128}
                  x2={Math.cos(a2) * 128}
                  y2={Math.sin(a2) * 128}
                  stroke="#c8402a"
                  strokeOpacity={0.4}
                  strokeWidth={1.3}
                  strokeDasharray="4 5"
                  className="mx-dash-flow"
                />
              );
            })}
          </svg>
          {order.map((o, i) => {
            const rad = (o.angle * Math.PI) / 180;
            const left = 50 + Math.cos(rad) * 40;
            const top = 50 + Math.sin(rad) * 40;
            return (
              <div
                key={o.name}
                className="mx-orb-float absolute flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-gold-200/50 font-kai text-2xl font-bold text-[#fff8e7]"
                style={{
                  left: `${left}%`,
                  top: `${top}%`,
                  background: `radial-gradient(circle at 34% 30%, #ffffff66, ${o.color} 45%, #120e09ee 100%)`,
                  boxShadow: `0 0 28px ${o.color}88`,
                  animationDelay: `${i * 0.3}s`,
                }}
              >
                {o.name}
              </div>
            );
          })}
          <WuxingCenter />
          <div className="mx-fx-caption absolute -bottom-20 flex flex-col items-center whitespace-nowrap rounded border border-gold-500/30 bg-ink-950/90 px-7 py-3 text-center shadow-xl">
            <div className="font-kai text-2xl font-bold tracking-[0.25em] text-gold-300">{opts.text || defaults.text}</div>
            <div className="mt-2 text-xs tracking-[0.2em] text-paper-200">{opts.subtitle || defaults.sub}</div>
          </div>
        </div>
      </div>
    </FadeWrapper>
  );
}

function CoinsRainScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const defaults = FX_DEFAULT_TEXT["coins-rain"];
  const coins = useMemo(
    () =>
      Array.from({ length: 32 }, (_, i) => ({
        left: `${(i * 37 + 11) % 97}%`,
        size: 46 + ((i * 17) % 32),
        dur: `${2.6 + (i % 7) * 0.31}s`,
        delay: `${-((i % 13) * 0.41 + i * 0.13).toFixed(2)}s`,
        spinDur: `${1.05 + (i % 6) * 0.23}s`,
        spinDelay: `${-((i * 0.67) % 1.6).toFixed(2)}s`,
        drift: `${(i % 2 === 0 ? 1 : -1) * (24 + (i % 5) * 14)}px`,
      })),
    []
  );

  if (reduced) return <SimpleReduced x={window.innerWidth / 2} y={window.innerHeight / 2} text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />;

  return (
    <FadeWrapper duration={duration}>
      <div className="absolute inset-x-0 bottom-0 h-2/3 bg-[radial-gradient(ellipse_at_bottom,rgba(216,180,106,0.28),transparent_68%)]" />
      <ParticleCanvas mode="gold" duration={duration} count={90} />
      {coins.map((c, i) => (
        <div
          key={i}
          className="mx-coin-rain-fall fixed top-[-90px]"
          style={{ left: c.left, animationDuration: c.dur, animationDelay: c.delay, "--drift": c.drift } as CSSProperties}
        >
          <div
            className="mx-coin-rain-spin drop-shadow-[0_6px_12px_rgba(0,0,0,0.5)]"
            style={{ width: c.size, height: c.size, animationDuration: c.spinDur, animationDelay: c.spinDelay }}
          >
            <CoinFaceArt text={i % 2 === 0 ? "招财进宝" : "乾隆通宝"} />
          </div>
        </div>
      ))}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="plaque mx-fx-caption flex flex-col items-center px-10 py-7 sm:px-14">
          <div className="text-shimmer-gold font-kai text-4xl font-bold tracking-[0.26em] sm:text-6xl">{opts.text || defaults.text}</div>
          <div className="mt-3 text-xs tracking-[0.4em] text-gold-300/90 sm:text-sm">{opts.subtitle || defaults.sub}</div>
        </div>
      </div>
    </FadeWrapper>
  );
}

function LanternScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const defaults = FX_DEFAULT_TEXT.lantern;
  const lanterns = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        left: `${4 + ((i * 23) % 88)}%`,
        size: 54 + ((i * 17) % 58),
        dur: `${5.2 + (i % 4) * 0.6}s`,
        delay: `${-((i * 0.47) % 4.2).toFixed(2)}s`,
        swayDur: `${2.6 + (i % 3) * 0.5}s`,
        palace: i % 4 === 2,
      })),
    []
  );

  if (reduced) return <SimpleReduced x={window.innerWidth / 2} y={window.innerHeight / 2} text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />;

  return (
    <FadeWrapper duration={duration}>
      {lanterns.map((l, i) => (
        <div
          key={i}
          className="mx-lantern-rise fixed bottom-[-200px]"
          style={{ left: l.left, animationDuration: l.dur, animationDelay: l.delay }}
        >
          <div className="mx-lantern-sway" style={{ animationDuration: l.swayDur }}>
            <div className="mx-lantern-glow">
              <LanternArt palace={l.palace} className="h-auto drop-shadow-[0_0_28px_rgba(255,190,90,0.65)]" style={{ width: l.size }} />
            </div>
          </div>
        </div>
      ))}
      <PoemOverlay text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />
    </FadeWrapper>
  );
}

function CloudsScene({ opts, duration, reduced }: { opts: CultureFxOptions; duration: number; reduced: boolean }) {
  const defaults = FX_DEFAULT_TEXT.clouds;
  if (reduced) return <SimpleReduced x={window.innerWidth / 2} y={window.innerHeight / 2} text={opts.text || defaults.text} subtitle={opts.subtitle || defaults.sub} />;

  const rows = [
    { top: "12%", h: 130, dur: "24s", color: "#d8b46a", scale: 0.9, cls: "text-gold-400" },
    { top: "38%", h: 170, dur: "32s", color: "#5a9b7d", scale: 1.25, cls: "text-jade-400" },
    { top: "68%", h: 190, dur: "20s", color: "#7fa3b8", scale: 1.4, cls: "text-cyber-300" },
  ];

  return (
    <FadeWrapper duration={duration}>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(244,236,216,0.06),transparent_70%)]" />
      {rows.map((r, idx) => (
        <div key={idx} className={`absolute left-0 w-[200%] ${r.cls}`} style={{ top: r.top }}>
          <div className="mx-cloud-drift flex items-center justify-around" style={{ animationDuration: r.dur }}>
            {Array.from({ length: 12 }, (_, i) => (
              <CloudArt key={i} color={r.color} className="shrink-0" style={{ width: 200 * r.scale, height: 95 * r.scale, opacity: 0.55 - idx * 0.1 }} />
            ))}
          </div>
        </div>
      ))}
      <div className="absolute inset-0 flex items-center justify-center px-4">
        <div className="mx-fx-caption flex flex-col items-center rounded border border-gold-500/45 bg-ink-950/85 px-10 py-6 text-center shadow-2xl sm:px-14">
          <div className="font-kai text-4xl font-bold tracking-[0.28em] text-gold-300 sm:text-5xl">{opts.text || defaults.text}</div>
          <div className="mt-3 text-xs tracking-[0.34em] text-paper-300 sm:text-sm">{opts.subtitle || defaults.sub}</div>
        </div>
      </div>
    </FadeWrapper>
  );
}

export default function SceneEffects({
  kind,
  opts,
  duration,
  reduced,
}: {
  kind: CultureFxKind;
  opts: CultureFxOptions;
  duration: number;
  reduced: boolean;
}) {
  switch (kind) {
    case "seal":
      return <SealScene opts={opts} duration={duration} reduced={reduced} />;
    case "ink":
      return <InkScene opts={opts} duration={duration} reduced={reduced} />;
    case "bagua":
      return <BaguaScene opts={opts} duration={duration} reduced={reduced} />;
    case "coins":
      return <CoinsScene opts={opts} duration={duration} reduced={reduced} />;
    case "sticks":
      return <SticksScene opts={opts} duration={duration} reduced={reduced} />;
    case "petals":
      return <PetalsScene opts={opts} duration={duration} reduced={reduced} />;
    case "butterfly":
      return <ButterflyScene opts={opts} duration={duration} reduced={reduced} />;
    case "taiji":
      return <TaijiScene opts={opts} duration={duration} reduced={reduced} />;
    case "scroll":
      return <ScrollScene opts={opts} duration={duration} reduced={reduced} />;
    case "stars":
      return <StarsScene opts={opts} duration={duration} reduced={reduced} />;
    case "brush":
      return <BrushScene opts={opts} duration={duration} reduced={reduced} />;
    case "wuxing":
      return <WuxingScene opts={opts} duration={duration} reduced={reduced} />;
    case "coins-rain":
      return <CoinsRainScene opts={opts} duration={duration} reduced={reduced} />;
    case "lantern":
      return <LanternScene opts={opts} duration={duration} reduced={reduced} />;
    case "clouds":
      return <CloudsScene opts={opts} duration={duration} reduced={reduced} />;
  }
}
