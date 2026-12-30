import type { CSSProperties, ReactNode } from "react";
import { ButterflyArt, CloudArt, Coin3D, SealArt } from "./svgArt";

const vars = (o: Record<string, string | number>): CSSProperties => o as CSSProperties;

export const MICRO_COUNT = 12;

const GLYPHS = ["玄", "道", "吉", "瑞", "灵", "福", "禧", "顺", "安", "和"];
const SEAL_WORDS = ["吉", "玄", "福", "灵", "吉", "瑞", "道", "祥"];

export interface MicroSpec {
  variant: number;
  x: number;
  y: number;
  char?: string;
}

export function MicroEffect({ spec, reduced = false }: { spec: MicroSpec; reduced?: boolean }) {
  const { variant: v, x, y } = spec;
  const glyph = spec.char || GLYPHS[Math.floor((x + y) / 13) % GLYPHS.length];
  const sealChar = SEAL_WORDS[variantSeed(v, x)];

  if (reduced) {
    return (
      <div className="pointer-events-none fixed" style={{ left: x, top: y }}>
        <div className="mx-micro-fade -translate-x-1/2 -translate-y-1/2">
          <div className="seal h-8 w-8 text-xs">{sealChar}</div>
        </div>
      </div>
    );
  }

  const wrap = (node: ReactNode) => (
    <div className="pointer-events-none fixed" style={{ left: x, top: y }}>
      <div className="-translate-x-1/2 -translate-y-1/2">{node}</div>
    </div>
  );

  switch (v % MICRO_COUNT) {
    case 0:
      return wrap(
        <div className="mx-micro-stamp drop-shadow-[0_4px_14px_rgba(192,63,43,0.4)]">
          <SealArt text={sealChar} size={46} />
        </div>
      );
    case 1:
      return wrap(
        <div className="relative flex h-2 w-2 items-center justify-center">
          <span className="mx-micro-ripple absolute rounded-full border-2 border-[#1b1814]/70 shadow-[0_0_0_1px_rgba(216,180,106,0.35)]" />
          <span className="mx-micro-ripple absolute rounded-full border border-gold-400/60" style={{ animationDelay: "90ms" }} />
          <span className="h-2 w-2 rounded-full bg-cinnabar-500" />
        </div>
      );
    case 2:
      return wrap(
        <div className="relative h-1 w-1">
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2;
            const d = 34 + (i % 3) * 12;
            return (
              <span
                key={i}
                className="mx-micro-spark absolute h-1.5 w-1.5 rounded-full bg-gold-300 shadow-[0_0_6px_#f0d494]"
                style={vars({ "--tx": `${Math.cos(a) * d}px`, "--ty": `${Math.sin(a) * d}px` })}
              />
            );
          })}
          <span className="mx-micro-glyph block font-kai text-lg font-bold text-gold-300">福</span>
        </div>
      );
    case 3:
      return wrap(
        <div className="mx-micro-coin h-11 w-11 drop-shadow-[0_8px_12px_rgba(0,0,0,0.4)]" style={{ perspective: "500px" }}>
          <Coin3D text="乾隆通宝" className="h-full w-full" />
        </div>
      );
    case 4:
      return wrap(
        <div className="relative h-1 w-1">
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2 + 0.3;
            const d = 32 + (i % 2) * 16;
            return (
              <span
                key={i}
                className="mx-micro-petal absolute block h-3 w-2 rounded-full bg-gradient-to-br from-[#fbc7d4] to-[#d94f70]"
                style={vars({ "--tx": `${Math.cos(a) * d}px`, "--ty": `${Math.sin(a) * d + 18}px`, transform: `rotate(${i * 45}deg)` })}
              />
            );
          })}
        </div>
      );
    case 5:
      return wrap(
        <div className="mx-micro-glyph font-kai text-3xl font-bold text-gold-300 drop-shadow-[0_0_14px_rgba(240,212,148,0.85)]">
          {glyph}
        </div>
      );
    case 6:
      return wrap(
        <div className="mx-micro-round-seal flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#fdf3e3]/90 bg-[#c03f2b] font-kai text-xl font-bold text-[#fdf3e3] shadow-[0_0_0_2px_#c03f2b,0_6px_18px_rgba(192,63,43,0.4)]">
          {sealChar}
        </div>
      );
    case 7:
      return wrap(
        <div className="mx-micro-butterfly">
          <ButterflyArt className="h-12 w-12" />
        </div>
      );
    case 8:
      return wrap(
        <div className="mx-micro-cloud text-gold-300">
          <CloudArt className="h-14 w-28" />
        </div>
      );
    case 9:
      return wrap(
        <div className="mx-micro-star relative flex h-14 w-14 items-center justify-center">
          <svg viewBox="-30 -30 60 60" className="h-full w-full drop-shadow-[0_0_10px_rgba(240,212,148,0.9)]">
            <path d="M0 -26 L4 -4 L26 0 L4 4 L0 26 L-4 4 L-26 0 L-4 -4 Z" fill="#f0d494" />
            <circle r={16} fill="none" stroke="#d8b46a" strokeOpacity={0.6} strokeWidth={1} />
          </svg>
        </div>
      );
    case 10:
      return wrap(
        <div className="relative flex h-14 w-14 items-center justify-center">
          <span className="mx-micro-ring-a absolute inset-0 rounded-full border-2 border-cinnabar-500/85" />
          <span className="mx-micro-ring-b absolute inset-2 rounded-full border border-gold-300/90" />
          <span className="font-kai text-xs font-bold text-gold-300">{glyph}</span>
        </div>
      );
    default:
      return wrap(
        <div className="mx-micro-stick relative flex h-24 w-5 flex-col items-center rounded-sm bg-gradient-to-r from-[#d8b980] via-[#efe0b5] to-[#b99a58] pt-1 shadow-lg">
          <div className="absolute -top-0.5 h-5 w-full rounded-t-sm bg-cinnabar-500" />
          <span className="mt-4 font-kai text-xs font-bold text-cinnabar-600">{glyph}</span>
        </div>
      );
  }
}

function variantSeed(v: number, x: number) {
  return Math.abs(v * 7 + Math.round(x)) % SEAL_WORDS.length;
}

export function ToastStamp({ kind, text }: { kind: "success" | "info" | "error"; text: string }) {
  const ch = kind === "success" ? "吉" : kind === "error" ? "察" : "玄";
  return (
    <div className="pointer-events-none fixed bottom-24 left-1/2 z-[205] -translate-x-1/2">
      <div className="mx-seal-mini relative flex flex-col items-center">
        <SealArt text={ch} size={62} />
        {text && <span className="mt-1.5 max-w-[240px] truncate rounded bg-ink-950/85 px-2 py-0.5 text-[11px] tracking-widest text-gold-200">{text}</span>}
      </div>
    </div>
  );
}

export function RouteWash() {
  return (
    <div className="pointer-events-none fixed inset-0 z-[190]" aria-hidden>
      <div className="mx-route-ink absolute inset-0" />
      <div className="mx-route-thread absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-gold-300 to-cinnabar-500" />
      <div className="mx-route-tag absolute right-[8%] top-16 flex items-center gap-2 rounded-sm border border-gold-500/40 bg-ink-950/90 px-3 py-1.5 shadow-lg">
        <span className="h-2 w-2 rounded-full bg-cinnabar-500" />
        <span className="font-kai text-sm tracking-[0.3em] text-gold-300">明玄</span>
      </div>
    </div>
  );
}
