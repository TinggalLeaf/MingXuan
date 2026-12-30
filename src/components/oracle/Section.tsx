import type { ReactNode } from "react";
import Reveal from "@/components/motion/Reveal";
import { toCnNum, toCnSeq } from "@/components/classical/Ornament";

export interface SectionProps {
  title: string;
  subtitle?: string;
  tone?: "gold" | "cinnabar" | "paper";
  seq?: string;
  children: ReactNode;
  className?: string;
  padded?: boolean;
  reveal?: boolean;
  revealDelay?: number;
}

const TONE_BAR: Record<NonNullable<SectionProps["tone"]>, string> = {
  gold: "bg-gold-500",
  cinnabar: "bg-cinnabar-500",
  paper: "bg-paper-300",
};

export default function Section({
  title,
  subtitle,
  tone = "gold",
  seq,
  children,
  className = "",
  padded = true,
  reveal = true,
  revealDelay = 0,
}: SectionProps) {
  const seqLabel = seq ? toCnSeq(seq) : undefined;
  const card = (
    <section className={`card-xuan relative rounded-sm outline outline-1 outline-offset-[-5px] outline-gold-500/15 ${className}`}>
      <span aria-hidden className="pointer-events-none absolute left-1.5 top-1.5 h-2.5 w-2.5 border-l border-t border-gold-400/45" />
      <span aria-hidden className="pointer-events-none absolute right-1.5 top-1.5 h-2.5 w-2.5 border-r border-t border-gold-400/45" />
      <header className="flex flex-wrap items-baseline gap-3 border-b border-gold-500/15 px-5 py-3.5 sm:px-6">
        <h2 className="flex flex-1 flex-wrap items-center gap-2.5 font-song text-base font-bold tracking-wider text-gold-200">
          {seqLabel ? (
            <span className="font-kai text-xs font-normal tracking-widest text-cinnabar-400">{seqLabel}</span>
          ) : (
            <span className={`inline-block h-2 w-2 rotate-45 ${TONE_BAR[tone]}`} />
          )}
          <span>{title}</span>
        </h2>
        {subtitle && <span className="font-song text-xs text-paper-400">{subtitle}</span>}
      </header>
      <div className={padded ? "px-5 py-4 sm:px-6" : ""}>{children}</div>
    </section>
  );
  if (!reveal) return card;
  return (
    <Reveal variant="up" delay={revealDelay}>
      {card}
    </Reveal>
  );
}

export interface KeyValueGridProps {
  items: ReadonlyArray<{ label: string; value: ReactNode; tone?: "default" | "gold" | "cinnabar" | "paper" }>;
  columns?: 2 | 3 | 4;
  className?: string;
}

const TONE_TEXT: Record<NonNullable<KeyValueGridProps["items"][number]["tone"]>, string> = {
  default: "text-paper-100",
  gold: "text-gold-300",
  cinnabar: "text-cinnabar-400",
  paper: "text-paper-200",
};

const COLS_CLASS: Record<2 | 3 | 4, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
};

export function KeyValueGrid({ items, columns = 3, className }: KeyValueGridProps) {
  return (
    <div className={`grid grid-cols-1 gap-x-6 gap-y-3 font-song text-sm ${COLS_CLASS[columns]} ${className ?? ""}`}>
      {items.map((it, i) => (
        <div key={i} className="flex flex-col border-l border-gold-500/15 pl-3">
          <span className="text-xs tracking-wider text-paper-400">{it.label}</span>
          <span className={`mt-1 ${TONE_TEXT[it.tone ?? "default"]}`}>{it.value ?? "—"}</span>
        </div>
      ))}
    </div>
  );
}

export interface NumberedListProps {
  items: ReadonlyArray<{ title: string; subtitle?: string; body?: ReactNode }>;
  className?: string;
}

export function NumberedList({ items, className }: NumberedListProps) {
  return (
    <ol className={`space-y-3 ${className ?? ""}`}>
      {items.map((it, i) => (
        <li
          key={i}
          className="anim-fade-up flex gap-3 rounded-sm border border-gold-500/15 bg-ink-900/40 px-3.5 py-2.5"
          style={{ animationDelay: `${Math.min(i * 80, 480)}ms` }}
        >
          <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-cinnabar-500/40 bg-cinnabar-500/10 font-kai text-xs text-cinnabar-400">
            {toCnNum(i + 1)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-song font-bold text-paper-100">{it.title}</span>
              {it.subtitle && <span className="font-song text-xs text-paper-400">{it.subtitle}</span>}
            </div>
            {it.body != null && <div className="mt-1 text-xs leading-relaxed text-paper-300">{it.body}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}
