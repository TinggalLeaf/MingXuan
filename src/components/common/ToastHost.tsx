/**
 * Toast 宿主：监听 src/lib/dialog.ts 的 toast() 事件，在窗口下方浮出中式小签札。
 * 挂载一次（App.tsx），全局可用。
 */

import { useEffect, useRef, useState } from "react";
import { TOAST_EVENT, type ToastDetail, type ToastKind } from "@/lib/dialog";

interface ToastItem extends ToastDetail {
  id: number;
}

const SEAL_CHAR: Record<ToastKind, string> = {
  info: "知",
  success: "吉",
  error: "慎",
};

const SEAL_TONE: Record<ToastKind, string> = {
  info: "bg-gold-600 text-[#fdf3e3]",
  success: "bg-cinnabar-500 text-[#fdf3e3]",
  error: "bg-cinnabar-600 text-[#fdf3e3]",
};

const AUTO_DISMISS_MS = 2800;

export default function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    let seq = 0;
    const timers = timersRef.current;
    function onToast(e: Event) {
      const detail = (e as CustomEvent<ToastDetail>).detail;
      if (!detail || typeof detail.text !== "string") return;
      const id = ++seq;
      setItems((list) => [...list.slice(-3), { ...detail, id }]);
      const t = window.setTimeout(() => {
        timers.delete(t);
        setItems((list) => list.filter((item) => item.id !== id));
      }, AUTO_DISMISS_MS);
      timers.add(t);
    }
    window.addEventListener(TOAST_EVENT, onToast);
    return () => {
      window.removeEventListener(TOAST_EVENT, onToast);
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-8 left-1/2 z-[190] flex -translate-x-1/2 flex-col items-center gap-2.5">
      {items.map((t) => (
        <div
          key={t.id}
          role="status"
          className="card-xuan anim-fade-up pointer-events-auto flex max-w-[min(90vw,460px)] items-center gap-3 border-gold-500/40 px-4 py-2.5 shadow-2xl"
        >
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] font-kai text-sm font-bold ${SEAL_TONE[t.kind]}`}>
            {SEAL_CHAR[t.kind]}
          </span>
          <span className="text-sm tracking-wide text-paper-100">{t.text}</span>
        </div>
      ))}
    </div>
  );
}
