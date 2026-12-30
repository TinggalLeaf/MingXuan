import { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import AiConfigForm, { useAiConfigForm } from "./AiConfigForm";

export function AiConfigDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const form = useAiConfigForm();

  useEffect(() => {
    if (!open) return;
    form.reload();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-950/80 p-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="card-xuan anim-scale-in max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6">
        <div className="mb-5 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-lg font-bold text-gold-300">
            <Sparkles className="h-5 w-5" />
            接口设置
          </h3>
          <button
            type="button"
            onClick={onClose}
            title="关闭"
            className="text-paper-400 transition-colors hover:text-paper-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <AiConfigForm form={form} onSaved={onClose} saveLabel="保存配置" />
      </div>
    </div>
  );
}

export default function AiSettingsButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="AI 接口设置"
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-gold-500/30 text-gold-400 transition-all hover:border-gold-500 hover:bg-gold-500/10 hover:text-gold-300"
      >
        <Sparkles className="h-4 w-4" />
      </button>
      <AiConfigDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
