import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { loadSettings, saveSettings } from "@/lib/settings";
import { confirmAction, toast } from "@/lib/dialog";
import SectionCard from "./SectionCard";

export default function DreamSection() {
  const navigate = useNavigate();
  const [enabled, setEnabled] = useState(() => loadSettings().dreamAiParse);
  const [stats, setStats] = useState({ total: 0, lastUpdate: 0 });
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    const refresh = async () => {
      setEnabled(loadSettings().dreamAiParse);
      try {
        const { dbStats } = await import("@/lib/dream");
        setStats(dbStats());
      } catch { /* ignore */ }
    };
    refresh();
    const onChange = () => refresh();
    window.addEventListener("mx-settings-changed", onChange);
    window.addEventListener("mx-dream-changed", onChange);
    return () => {
      window.removeEventListener("mx-settings-changed", onChange);
      window.removeEventListener("mx-dream-changed", onChange);
    };
  }, []);

  function toggle(v: boolean) {
    setEnabled(v);
    saveSettings({ dreamAiParse: v });
  }

  async function clearDreamDb() {
    const ok = await confirmAction("清空自定义解梦条目、删除记录与解梦历史，并恢复纯净默认典籍？（收藏夹保留）", {
      title: "重置资料库",
      okLabel: "重置",
      danger: true,
    });
    if (!ok) return;
    setClearing(true);
    try {
      const { resetDreamUserData, flushDreamStorage } = await import("@/lib/dream");
      resetDreamUserData();
      await flushDreamStorage().catch(() => {});
      const { dbStats } = await import("@/lib/dream");
      setStats(dbStats());
      toast("资料库已恢复默认", "success");
    } finally {
      setClearing(false);
    }
  }

  return (
    <SectionCard
      title="周公解梦"
      desc="支持自然语言描述梦境（如「梦见自己飞起来」）、AI 智能解析、关键字检索本地资料库。"
    >
      <label className="flex items-center gap-2 text-sm text-paper-300">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => toggle(e.target.checked)}
          className="accent-gold-500"
        />
        启用 AI 解析（结合本地资料 + 大模型做综合解读）
      </label>

      <div className="mt-4 flex items-center justify-between rounded-lg border border-gold-500/15 bg-ink-900/40 p-3">
        <div className="text-xs text-paper-400">
          本地资料库：<b className="text-gold-300">{stats.total}</b> 条 · 最近更新：{stats.lastUpdate ? new Date(stats.lastUpdate).toLocaleString() : "从未"}
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost !px-3 !py-1 text-xs" onClick={() => navigate("/dream")}>
            打开解梦
          </button>
          <button type="button" className="btn-ghost !px-3 !py-1 text-xs hover:!border-cinnabar-500 hover:!text-cinnabar-400" onClick={clearDreamDb} disabled={clearing}>
            <Trash2 className="h-3 w-3" />恢复默认库
          </button>
        </div>
      </div>

      <p className="mt-4 rounded-sm border border-gold-500/15 bg-ink-900/40 p-3 text-xs leading-relaxed text-paper-500">
        说明：内置典籍常驻内存随取随用，不落本地缓存；仅你的自定义导入、修改与解梦历史独立持久化保存，可在「通用」页导出全量备份。
      </p>
    </SectionCard>
  );
}
