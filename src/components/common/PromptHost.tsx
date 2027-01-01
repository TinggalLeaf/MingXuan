/**
 * Prompt 宿主：为 src/lib/dialog.ts 的 promptText() 提供应用内输入对话框。
 * 原生系统对话框没有文本输入能力，因此统一用此组件渲染（桌面端与浏览器一致）。
 * 挂载一次（App.tsx），全局可用。
 */

import { useEffect, useRef, useState } from "react";
import { PROMPT_EVENT, type PromptRequest } from "@/lib/dialog";

export default function PromptHost() {
  const [req, setReq] = useState<PromptRequest | null>(null);
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const reqRef = useRef<PromptRequest | null>(null);

  useEffect(() => {
    function onPrompt(e: Event) {
      const detail = (e as CustomEvent<PromptRequest>).detail;
      if (!detail || typeof detail.resolve !== "function") return;
      reqRef.current?.resolve(null);
      reqRef.current = detail;
      setValue(detail.defaultValue ?? "");
      setReq(detail);
    }
    window.addEventListener(PROMPT_EVENT, onPrompt);
    return () => {
      window.removeEventListener(PROMPT_EVENT, onPrompt);
      reqRef.current?.resolve(null);
      reqRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!req) return;
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }, [req]);

  if (!req) return null;

  function close(result: string | null) {
    const current = reqRef.current;
    reqRef.current = null;
    current?.resolve(result);
    setReq(null);
  }

  return (
    <div
      className="fixed inset-0 z-[210] flex items-center justify-center bg-ink-950/75"
      onClick={() => close(null)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={req.title}
        className="card-xuan panel-console anim-fade-up hud-frame w-[min(92vw,430px)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center gap-3 border-b border-gold-500/20 pb-3">
          <span className="seal h-9 w-9 text-base">问</span>
          <h2 className="font-song text-lg font-bold tracking-[0.18em] text-gold-300">{req.title}</h2>
        </div>
        {req.message && <p className="mb-3 text-sm leading-relaxed text-paper-300">{req.message}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            close(value.trim() || null);
          }}
        >
          <input
            ref={inputRef}
            className="input-xuan w-full text-base"
            value={value}
            placeholder={req.placeholder}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") close(null);
            }}
          />
          <div className="mt-5 flex justify-end gap-3">
            <button type="button" className="btn-ghost !px-4 text-sm" onClick={() => close(null)}>
              {req.cancelLabel ?? "取消"}
            </button>
            <button type="submit" className="btn-gold !px-5 text-sm">
              {req.okLabel ?? "确定"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
