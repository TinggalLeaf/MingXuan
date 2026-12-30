import type { ReactNode } from "react";
import { toCnSeq } from "@/components/classical/Ornament";

interface ResultCardProps {
  title: string;
  subtitle?: ReactNode;
  badge?: ReactNode;
  seq?: string;
  children: ReactNode;
}

export default function ResultCard({ title, subtitle, badge, seq, children }: ResultCardProps) {
  const seqText = seq ? toCnSeq(seq) : undefined;
  return (
    <section className="card-xuan anim-unroll relative rounded-sm p-4 outline outline-1 outline-offset-[-5px] outline-gold-500/15 sm:p-6">
      <span aria-hidden className="pointer-events-none absolute left-1.5 top-1.5 h-2.5 w-2.5 border-l border-t border-gold-400/45" />
      <span aria-hidden className="pointer-events-none absolute right-1.5 top-1.5 h-2.5 w-2.5 border-r border-t border-gold-400/45" />
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-gold-500/15 pb-3">
        <div>
          <h2 className="flex items-center gap-2 font-song text-lg font-bold tracking-wider text-gold-200 sm:text-xl">
            {seqText ? <span className="font-kai text-xs font-normal tracking-widest text-cinnabar-400">{seqText}</span> : <span aria-hidden className="inline-block h-2.5 w-2.5 rotate-45 bg-cinnabar-500/85" />}
            {title}
          </h2>
          {subtitle && <p className="mt-1 font-song text-xs text-paper-400">{subtitle}</p>}
        </div>
        {badge && <div className="flex flex-wrap items-center gap-2">{badge}</div>}
      </header>
      {children}
    </section>
  );
}
