import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { triggerCultureFx } from "@/lib/culture-fx";
import { toCnNum } from "@/components/classical/Ornament";

interface LiuYaoThrowProps {
  /** 当前已得到的爻值数组（6/7/8/9），按初爻到上爻 */
  yaos: number[];
  setYaos: (v: number[]) => void;
  /** 投掷记录，按初爻到上爻 */
  coinThrows: Array<{ coins: [2 | 3, 2 | 3, 2 | 3]; total: 6 | 7 | 8 | 9 }>;
  setCoinThrows: (v: Array<{ coins: [2 | 3, 2 | 3, 2 | 3]; total: 6 | 7 | 8 | 9 }>) => void;
  /** 投满六爻后回调（用于立即起卦） */
  onComplete?: () => void;
}

const TOTAL_NAME: Record<number, string> = {
  6: "老阴",
  7: "少阳",
  8: "少阴",
  9: "老阳",
};

const TOTAL_LABEL: Record<number, string> = {
  6: "老阴 ⚋ ✕",
  7: "少阳 ⚊",
  8: "少阴 ⚋",
  9: "老阳 ⚊ ○",
};

const POS_NAME = ["初", "二", "三", "四", "五", "上"];

function rollOnce(): { coins: [2 | 3, 2 | 3, 2 | 3]; total: 6 | 7 | 8 | 9 } {
  const coins: [2 | 3, 2 | 3, 2 | 3] = [
    Math.random() < 0.5 ? 2 : 3,
    Math.random() < 0.5 ? 2 : 3,
    Math.random() < 0.5 ? 2 : 3,
  ];
  const total = (coins[0] + coins[1] + coins[2]) as 6 | 7 | 8 | 9;
  return { coins, total };
}

function TongBaoCoin({ face, spinning = false, delay = 0 }: { face: 2 | 3; spinning?: boolean; delay?: number }) {
  return (
    <div
      className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-gold-600/85 shadow-[inset_0_0_0_2px_rgba(217,184,118,0.28),0_3px_10px_rgba(0,0,0,0.45)] ${
        spinning ? "anim-shake" : "anim-pop"
      } ${face === 3 ? "bg-gradient-to-br from-[#e2c278] via-[#b78f44] to-[#7a5a24]" : "bg-gradient-to-br from-[#9b9a72] via-[#6f734f] to-[#4a4d34]"}`}
      style={spinning ? { animationDelay: `${delay}ms` } : undefined}
      title={face === 3 ? "字（三）" : "背（二）"}
    >
      <span className="pointer-events-none absolute inset-[3px] rounded-full border border-gold-300/30" />
      <span className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 text-[8px] font-bold leading-none text-ink-950/85">明</span>
      <span className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 text-[8px] font-bold leading-none text-ink-950/85">宝</span>
      <span className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 text-[8px] font-bold leading-none text-ink-950/85">通</span>
      <span className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-[8px] font-bold leading-none text-ink-950/85">玄</span>
      <span className="relative z-10 h-3 w-3 border border-gold-800/60 bg-ink-950 shadow-[inset_0_0_2px_rgba(0,0,0,0.9)]" />
    </div>
  );
}

export default function LiuYaoThrow({
  yaos,
  setYaos,
  coinThrows,
  setCoinThrows,
  onComplete,
}: LiuYaoThrowProps) {
  const [rolling, setRolling] = useState(false);
  const timerRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    return () => {
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
      if (completeTimerRef.current != null) window.clearTimeout(completeTimerRef.current);
    };
  }, []);

  const handleRoll = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (yaos.length >= 6 || rolling) return;
    const pos = yaos.length;
    setRolling(true);
    timerRef.current = window.setTimeout(() => {
      const r = rollOnce();
      setYaos([...yaos, r.total]);
      setCoinThrows([...coinThrows, r]);
      setRolling(false);
      triggerCultureFx("coins", {
        x: e.clientX || undefined,
        y: e.clientY || undefined,
        text: TOTAL_NAME[r.total],
        subtitle: `${POS_NAME[pos] ?? toCnNum(pos + 1)}爻 · ${r.total === 6 || r.total === 9 ? "动爻" : "静爻"}落定`,
        duration: 1800,
      });
      if (yaos.length + 1 === 6 && onCompleteRef.current) {
        completeTimerRef.current = window.setTimeout(() => onCompleteRef.current?.(), 250);
      }
    }, 380);
  };

  const handleReset = () => {
    if (completeTimerRef.current != null) {
      window.clearTimeout(completeTimerRef.current);
      completeTimerRef.current = null;
    }
    setYaos([]);
    setCoinThrows([]);
  };

  const finished = yaos.length >= 6;
  const lastThrow = coinThrows.length > 0 ? coinThrows[coinThrows.length - 1] : null;

  return (
    <section className="card-xuan relative rounded-sm p-4 outline outline-1 outline-offset-[-5px] outline-gold-500/15 sm:p-6">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 font-song text-sm font-bold tracking-widest text-gold-200">
          <span aria-hidden className="inline-block h-2 w-2 rotate-45 bg-cinnabar-500" />
          三钱摇卦
          <span className="font-song text-xs font-normal tracking-normal text-paper-400">自初爻而起，至上爻成卦</span>
        </span>
        <span className="font-song text-xs text-paper-400">已摇 {toCnNum(yaos.length)} / 六爻</span>
      </div>

      <div className="mt-4 flex flex-col items-center justify-center gap-3 rounded-sm border border-gold-500/15 bg-ink-950/40 px-4 py-4 sm:flex-row sm:justify-between">
        <div className="flex items-center gap-3">
          {[0, 1, 2].map((i) => {
            const face = lastThrow && !rolling ? lastThrow.coins[i] : ((i + yaos.length) % 2 === 0 ? 3 : 2);
            return (
              <TongBaoCoin
                key={`${yaos.length}-${i}-${rolling ? "r" : face}`}
                face={face as 2 | 3}
                spinning={rolling}
                delay={i * 70}
              />
            );
          })}
        </div>
        <div className="text-center font-song text-xs text-paper-400 sm:text-right">
          <p className="text-gold-300">{rolling ? "铜钱摇卦中…" : lastThrow ? `上掷三钱：${lastThrow.coins.map((c) => (c === 3 ? "字" : "背")).join(" · ")}` : "三枚铜钱，合掌默念所问"}</p>
          <p className="mt-1 text-paper-500">一字二背为少阳 · 二背一字为少阴 · 三背老阳 · 三字老阴</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {[...Array(6)].map((_, idx) => {
          const v = yaos[idx];
          const isLast = v != null && idx === yaos.length - 1;
          return (
            <div
              key={`${idx}-${v ?? "empty"}`}
              className={`flex h-20 flex-col items-center justify-center rounded-sm border text-center text-xs transition-colors ${
                v
                  ? `anim-pop bg-ink-900/50 text-paper-100 ${isLast ? "border-cinnabar-400/50" : "border-gold-500/25"}`
                  : "border-dashed border-gold-500/15 text-paper-500"
              } ${rolling && idx === yaos.length ? "anim-shake border-gold-400/50" : ""}`}
            >
              <div className="font-kai text-[11px] tracking-widest text-paper-400">
                {POS_NAME[idx]}爻
              </div>
              <div className={`mt-1.5 font-song text-sm font-bold ${v === 6 || v === 9 ? "text-cinnabar-400" : "text-gold-200"}`}>
                {v ? TOTAL_LABEL[v] : "未摇"}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          className={`btn-gold rounded-sm text-sm disabled:cursor-not-allowed disabled:opacity-50 ${rolling ? "anim-shake" : ""}`}
          onClick={handleRoll}
          disabled={rolling || finished}
        >
          <span aria-hidden className="font-kai text-base leading-none">钱</span>
          {rolling ? "铜钱摇卦中…" : finished ? "六爻已备" : `摇第${toCnNum(yaos.length + 1)}爻`}
        </button>
        {yaos.length > 0 && (
          <button
            type="button"
            className="btn-ghost rounded-sm text-sm"
            onClick={handleReset}
            disabled={rolling}
          >
            <RotateCcw className="h-4 w-4" />
            重摇六爻
          </button>
        )}
      </div>
    </section>
  );
}
