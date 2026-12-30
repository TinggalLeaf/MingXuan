import type { ReactNode } from "react";
import CharsRise from "@/components/motion/CharsRise";

export const TRIGRAM_GLYPHS = ["☰", "☱", "☲", "☳", "☴", "☵", "☶", "☷"] as const;

const CN_DIGITS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

export function toCnNum(n: number): string {
  if (!Number.isFinite(n) || n < 0 || n > 999) return String(n);
  if (n < 10) return CN_DIGITS[n];
  if (n < 20) return n === 10 ? "十" : `十${CN_DIGITS[n - 10]}`;
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    return `${CN_DIGITS[tens]}十${ones ? CN_DIGITS[ones] : ""}`;
  }
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return `${CN_DIGITS[h]}百${rest ? (rest < 10 ? `零${CN_DIGITS[rest]}` : toCnNum(rest)) : ""}`;
}

export function toCnSeq(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    return n >= 1 && n <= 99 ? `其${toCnNum(n)}` : toCnNum(n);
  }
  return trimmed;
}

export function SealStamp({
  children,
  className = "",
  size = "md",
}: {
  children: ReactNode;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const dim =
    size === "sm"
      ? "px-1.5 py-0.5 text-xs"
      : size === "lg"
        ? "px-2.5 py-1.5 text-xl leading-none"
        : "px-2 py-1 text-sm leading-none";
  return (
    <span
      className={`inline-flex select-none items-center justify-center rounded-[3px] border border-cinnabar-400/70 bg-cinnabar-600/90 font-kai font-bold text-paper-50 shadow-[0_2px_10px_rgba(200,64,42,0.3)] outline outline-1 outline-offset-[-3px] outline-paper-50/35 ${dim} ${className}`}
    >
      {children}
    </span>
  );
}

export function CloudDivider({
  glyph = "☯",
  label,
  className = "",
}: {
  glyph?: string;
  label?: string;
  className?: string;
}) {
  return (
    <div className={`flex items-center justify-center gap-3 text-gold-500/70 ${className}`}>
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-gold-500/35 to-gold-500/60" />
      <span className="flex items-center gap-2 text-xs tracking-[0.3em]">
        <span className="text-cinnabar-400/80">◆</span>
        {label ? <span className="font-song text-paper-300">{label}</span> : null}
        <span className="text-base text-gold-400">{glyph}</span>
        <span className="text-cinnabar-400/80">◆</span>
      </span>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-gold-500/35 to-gold-500/60" />
    </div>
  );
}

export function ClassicalPageHeader({
  title,
  subtitle,
  kicker,
  tags,
  source,
  sealText,
  trigrams = true,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  kicker?: string;
  tags?: string[];
  source?: string;
  sealText?: string;
  trigrams?: boolean;
  children?: ReactNode;
}) {
  return (
    <header className="mx-auto max-w-5xl px-4 pb-6 pt-10 text-center sm:px-6 sm:pt-12">
      {kicker ? (
        <div className="anim-fade-down mb-3 flex items-center justify-center gap-2.5 text-xs tracking-[0.28em] text-paper-400">
          <span className="inline-block h-1.5 w-1.5 rotate-45 border border-gold-500/70 bg-gold-500/30" />
          <span className="font-song">{kicker}</span>
          <span className="inline-block h-1.5 w-1.5 rotate-45 border border-gold-500/70 bg-gold-500/30" />
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <h1 className="title-ornament justify-center font-song text-3xl font-black tracking-[0.12em] text-gold-200 sm:text-4xl">
          <CharsRise text={title} step={110} className="text-shimmer-gold" />
        </h1>
        {sealText ? (
          <SealStamp className="anim-seal -rotate-6" size="sm">
            {sealText}
          </SealStamp>
        ) : null}
      </div>
      {subtitle ? (
        <p
          className="anim-fade-up mx-auto mt-3 max-w-2xl font-song text-sm leading-relaxed text-paper-300 sm:text-base"
          style={{ animationDelay: "240ms" }}
        >
          {subtitle}
        </p>
      ) : null}
      {tags && tags.length > 0 ? (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {tags.map((tag, i) => (
            <span
              key={`${tag}-${i}`}
              className="anim-pop rounded-sm border border-gold-500/25 bg-gold-500/[0.06] px-2.5 py-0.5 font-song text-xs text-gold-300"
              style={{ animationDelay: `${Math.min(320 + i * 60, 620)}ms` }}
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}
      {source ? (
        <p className="anim-fade-in mt-3 font-song text-xs tracking-wider text-paper-400" style={{ animationDelay: "420ms" }}>
          典出 · {source}
        </p>
      ) : null}
      {trigrams ? (
        <div className="anim-fade-in mx-auto mt-5 flex max-w-md items-center justify-center gap-2 text-[11px] text-gold-500/55 sm:gap-3" style={{ animationDelay: "480ms" }}>
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-gold-500/30" />
          <span className="tracking-[0.45em]">{TRIGRAM_GLYPHS.join(" ")}</span>
          <span className="h-px flex-1 bg-gradient-to-l from-transparent to-gold-500/30" />
        </div>
      ) : null}
      {children}
    </header>
  );
}

export interface ClassicalCardProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  seq?: string;
  right?: ReactNode;
  tone?: "gold" | "cinnabar" | "jade" | "paper";
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  padded?: boolean;
}

const TONE_TEXT: Record<NonNullable<ClassicalCardProps["tone"]>, string> = {
  gold: "text-gold-200",
  cinnabar: "text-cinnabar-400",
  jade: "text-jade-400",
  paper: "text-paper-100",
};

export function ClassicalCard({
  title,
  subtitle,
  seq,
  right,
  tone = "gold",
  children,
  className = "",
  bodyClassName = "",
  padded = true,
}: ClassicalCardProps) {
  return (
    <section
      className={`card-xuan relative rounded-sm outline outline-1 outline-offset-[-5px] outline-gold-500/15 ${className}`}
    >
      <span aria-hidden className="pointer-events-none absolute left-1.5 top-1.5 h-2.5 w-2.5 border-l border-t border-gold-400/45" />
      <span aria-hidden className="pointer-events-none absolute right-1.5 top-1.5 h-2.5 w-2.5 border-r border-t border-gold-400/45" />
      <span aria-hidden className="pointer-events-none absolute bottom-1.5 left-1.5 h-2.5 w-2.5 border-b border-l border-gold-400/45" />
      <span aria-hidden className="pointer-events-none absolute bottom-1.5 right-1.5 h-2.5 w-2.5 border-b border-r border-gold-400/45" />
      {title != null || right != null ? (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gold-500/15 px-5 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            {seq ? (
              <span className="font-kai text-xs tracking-widest text-cinnabar-400">{seq}</span>
            ) : (
              <span aria-hidden className="inline-block h-2 w-2 rotate-45 bg-cinnabar-500/80" />
            )}
            <h3 className={`font-song text-base font-bold tracking-wider ${TONE_TEXT[tone]}`}>{title}</h3>
            {subtitle ? <span className="font-song text-xs text-paper-400">{subtitle}</span> : null}
          </div>
          {right}
        </header>
      ) : null}
      <div className={padded ? `px-5 py-4 sm:px-6 ${bodyClassName}` : bodyClassName}>{children}</div>
    </section>
  );
}

export function YiJiScroll({
  yi,
  ji,
  className = "",
}: {
  yi: string[];
  ji: string[];
  className?: string;
}) {
  const sides = [
    { mark: "宜", items: yi },
    { mark: "忌", items: ji },
  ] as const;
  return (
    <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${className}`}>
      {sides.map(({ mark, items }) => (
        <div
          key={mark}
          className="rounded-sm border-2 border-cinnabar-500/40 bg-[#1c1310]/85 p-3.5 outline outline-1 outline-offset-[-5px] outline-cinnabar-500/15"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 select-none items-center justify-center rounded-full border-2 border-cinnabar-400 bg-cinnabar-600 font-kai text-2xl font-bold text-paper-50 shadow-[inset_0_0_0_2px_rgba(253,243,227,0.3),0_2px_12px_rgba(200,64,42,0.35)]">
              {mark}
            </div>
            {items.length > 0 ? (
              <div
                className="flex h-24 min-w-0 flex-1 flex-row-reverse items-start gap-3 overflow-x-auto py-0.5"
                title={items.join("、")}
              >
                {items.map((t, i) => (
                  <span
                    key={`${t}-${i}`}
                    className="writing-vertical shrink-0 border-r border-cinnabar-500/15 pr-1.5 font-song text-sm tracking-[0.2em] text-paper-100"
                    style={{ height: "auto" }}
                  >
                    {t}
                  </span>
                ))}
              </div>
            ) : (
              <span className="font-song text-xs text-paper-400">余事勿取</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
