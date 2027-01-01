import { useEffect, useState, type ReactNode } from "react";

export interface ActionBarProps {
  year: number;
  onYearChange: (year: number) => void;
  onSubmit: () => void;
  loading?: boolean;
  submitLabel?: string;
  yearRange?: { min: number; max: number };
  extra?: ReactNode;
  loadingLabel?: string;
}

export default function ActionBar({
  year,
  onYearChange,
  onSubmit,
  loading,
  submitLabel = "起课推演",
  loadingLabel = "布盘推演中…",
  yearRange,
  extra,
}: ActionBarProps) {
  const min = yearRange?.min ?? 1900;
  const max = yearRange?.max ?? 2100;
  const [draft, setDraft] = useState(String(year));

  useEffect(() => {
    setDraft(String(year));
  }, [year]);

  return (
    <section
      className="card-xuan anim-fade-up relative mx-auto mt-2 flex max-w-5xl flex-col items-stretch gap-3 rounded-sm px-5 py-4 outline outline-1 outline-offset-[-5px] outline-gold-500/15 sm:flex-row sm:items-center sm:px-6"
      style={{ animationDelay: "180ms" }}
    >
      <label className="flex items-center gap-2 font-song text-sm text-paper-200">
        <span className="shrink-0 text-xs tracking-widest text-gold-300">流年干支</span>
        <input
          type="number"
          min={min}
          max={max}
          value={draft}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            const v = Number(raw);
            if (raw.trim() !== "" && Number.isFinite(v) && v >= min && v <= max) {
              onYearChange(Math.round(v));
            }
          }}
          onBlur={() => setDraft(String(year))}
          className="input-xuan w-28 rounded-sm text-center tabular-nums"
        />
        <span className="text-xs text-paper-400">公元年份</span>
      </label>
      {extra}
      <div className="flex-1" />
      <button
        type="button"
        className="btn-gold rounded-sm"
        disabled={loading}
        onClick={onSubmit}
      >
        {loading ? loadingLabel : submitLabel}
      </button>
    </section>
  );
}
