import type { ReactNode } from "react";

interface MethodChipsProps<T extends string> {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string; desc?: string }>;
  extra?: ReactNode;
}

export default function MethodChips<T extends string>({
  label,
  value,
  onChange,
  options,
  extra,
}: MethodChipsProps<T>) {
  return (
    <section className="card-xuan rounded-sm p-4 outline outline-1 outline-offset-[-5px] outline-gold-500/15 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-song text-sm font-bold tracking-widest text-gold-200">
          <span aria-hidden className="inline-block h-2 w-2 rotate-45 bg-cinnabar-500" />
          {label}
        </span>
        {extra}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              type="button"
              key={opt.value}
              className={`rounded-sm border px-3.5 py-1.5 font-song text-xs transition-all ${
                active
                  ? "border-gold-500/70 bg-gold-500/15 font-bold text-gold-200 shadow-[inset_0_0_0_1px_rgba(201,164,92,0.18)]"
                  : "border-gold-500/20 bg-ink-900/40 text-paper-300 hover:border-gold-500/45 hover:text-gold-300"
              }`}
              onClick={() => onChange(opt.value)}
              title={opt.desc}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
