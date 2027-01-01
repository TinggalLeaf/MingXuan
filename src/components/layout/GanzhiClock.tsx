import { useEffect, useState } from "react";
import { SolarTime } from "tyme4ts";

interface GanzhiData {
  pillars: { label: string; gz: string }[];
  gzText: string;
  lunar: string;
  hourBranch: string;
}

let cachedSecondKey = "";
let cachedGanzhiData: GanzhiData | null = null;

function computeGanzhi(now: Date): GanzhiData | null {
  const key = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}-${now.getSeconds()}`;
  if (key === cachedSecondKey) return cachedGanzhiData;
  cachedSecondKey = key;
  try {
    const st = SolarTime.fromYmdHms(
      now.getFullYear(), now.getMonth() + 1, now.getDate(),
      now.getHours(), now.getMinutes(), now.getSeconds()
    );
    const lh = st.getLunarHour();
    const ec = lh.getEightChar();
    const hourGz = String(ec.getHour());
    const pillars = [
      { label: "年柱", gz: String(ec.getYear()) },
      { label: "月柱", gz: String(ec.getMonth()) },
      { label: "日柱", gz: String(ec.getDay()) },
      { label: "时柱", gz: hourGz },
    ];
    cachedGanzhiData = {
      pillars,
      gzText: pillars.map((p) => p.gz).join(" "),
      lunar: `农历${lh.getLunarDay().getLunarMonth().getName()}${lh.getLunarDay().getName()}`,
      hourBranch: `${hourGz.slice(1)}时`,
    };
  } catch {
    cachedGanzhiData = null;
  }
  return cachedGanzhiData;
}

export default function GanzhiClock({ compact = false }: { compact?: boolean }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const data = computeGanzhi(now);

  const pad = (n: number) => String(n).padStart(2, "0");
  const clock = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  if (compact) {
    return (
      <div
        className="hidden items-center gap-2.5 rounded-sm border border-gold-500/25 bg-gold-500/5 px-3 py-1 font-song text-xs text-paper-300 md:flex"
        title={data ? `${data.lunar} · ${data.gzText}` : "干支纪时"}
      >
        <span className="h-1.5 w-1.5 rotate-45 bg-cinnabar-500" aria-hidden />
        {data && <span className="tracking-widest text-gold-300">{data.gzText}</span>}
        <span className="text-paper-500">·</span>
        <span className="tracking-wider text-paper-200 tabular-nums">{clock}</span>
        {data && (
          <span className="rounded-sm border border-cinnabar-500/40 bg-cinnabar-500/10 px-1.5 py-0 text-[10px] text-cinnabar-400">
            {data.hourBranch}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="font-song">
      <div className="mb-2 flex items-center justify-between text-[11px] text-paper-400">
        <span className="tracking-[0.2em]">干支时令</span>
        <span className="tabular-nums text-paper-300">{clock}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {(data?.pillars ?? [
          { label: "年柱", gz: "甲子" },
          { label: "月柱", gz: "丙寅" },
          { label: "日柱", gz: "戊辰" },
          { label: "时柱", gz: "庚午" },
        ]).map((p, i) => (
          <div
            key={p.label}
            className={`flex flex-col items-center rounded-[3px] border py-1.5 ${
              i === 3 ? "border-cinnabar-500/40 bg-cinnabar-500/10" : "border-gold-500/20 bg-ink-950/30"
            }`}
          >
            <span className="mb-1 text-[9px] tracking-widest text-paper-500">{p.label}</span>
            {Array.from(p.gz).map((ch, ci) => (
              <span
                key={ci}
                className={`font-kai text-base font-bold leading-[1.2] ${ci === 0 && i === 2 ? "text-cinnabar-400" : "text-gold-300"}`}
              >
                {ch}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-paper-400">
        <span>{data?.lunar ?? "顺时而为"}</span>
        {data && <span className="text-gold-400/90">{data.hourBranch}</span>}
      </div>
    </div>
  );
}
