import { Download, RefreshCw, Trash2, Upload } from "lucide-react";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "@/lib/settings";
import { AI_DEFAULTS, loadAiSettings, migrateAiSettings, saveAiSettings } from "@/lib/ai";
import { importProfiles, loadProfiles } from "@/lib/profiles";
import {
  exportAllStorage,
  flushStorage,
  importAllStorage,
  storageRemove,
} from "@/lib/storage";
import { isTauri } from "@/lib/env";
import { triggerCultureFx } from "@/lib/culture-fx";
import { alertInfo, confirmAction, toast } from "@/lib/dialog";
import SectionCard from "./SectionCard";
import type { SectionProps } from "./index";

export default function GeneralSection({ settings, update }: SectionProps) {
  async function clearChat() {
    const ok = await confirmAction("清空全部问玄对话历史？", {
      title: "清空对话",
      okLabel: "清空",
      danger: true,
    });
    if (!ok) return;
    storageRemove("mingxuan.ai.chat");
    await flushStorage().catch(() => {});
    toast("对话历史已清空", "success");
  }

  async function exportAll() {
    await flushStorage().catch(() => {});
    const dump: Record<string, unknown> = {
      version: 2,
      exportedAt: Date.now(),
      settings: loadSettings(),
      ai: loadAiSettings(),
      profiles: loadProfiles(),
      kv: exportAllStorage(),
    };
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mingxuan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    triggerCultureFx("scroll", { text: "典籍归档", subtitle: "全量备份已导出" });
    toast("备份已导出", "success");
  }

  function importAll(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!data || typeof data !== "object") throw new Error("备份文件不是有效的 JSON 对象");
        if (data.kv && typeof data.kv === "object" && !Array.isArray(data.kv)) {
          importAllStorage(data.kv as Record<string, unknown>);
        }
        if (data.settings) saveSettings(data.settings);
        if (data.ai) saveAiSettings(migrateAiSettings(data.ai));
        if (data.profiles) importProfiles(data.profiles);
        await flushStorage().catch(() => {});
        triggerCultureFx("seal", { text: "合璧", subtitle: "备份恢复完成" });
        toast("备份已导入并保存", "success");
      } catch (e) {
        alertInfo(`导入失败：${(e as Error).message}`, { title: "导入备份", kind: "error" });
      }
    };
    reader.readAsText(file);
  }

  async function resetAll() {
    const ok = await confirmAction("恢复全部设置为默认值？命盘档案与问玄对话历史不会被清除。", {
      title: "恢复默认设置",
      okLabel: "恢复默认",
      danger: true,
    });
    if (!ok) return;
    saveSettings(DEFAULT_SETTINGS);
    saveAiSettings({ ...AI_DEFAULTS, cachedModels: [] });
    await flushStorage().catch(() => {});
    toast("已恢复默认设置", "success");
  }

  return (
    <SectionCard
      title="通用与典藏存储"
      desc="动效偏好、全量备份与恢复、持久化存储说明。"
    >
      <label className="flex items-center gap-2 text-sm text-paper-300">
        <input
          type="checkbox"
          checked={settings.reduceMotion}
          onChange={(e) => update({ reduceMotion: e.target.checked })}
          className="accent-cinnabar-500"
        />
        减弱动效（关闭全屏文化动画、粒子与大幅位移，仅保留简约提示）
      </label>

      <div className="mt-5 rounded-sm border border-gold-500/20 bg-ink-900/50 p-4 text-xs leading-relaxed text-paper-300">
        <div className="mb-1 font-bold text-gold-300">本地持久化存储</div>
        <p className="text-paper-400">
          当前模式：{isTauri
            ? "桌面端 · 应用数据目录原子文件存储（临时文件写入后原子替换，防止断电半写损坏）+ 本地缓存双写"
            : "浏览器端 · localStorage 本地缓存与跨标签同步（容量超限时自动保护内存数据）"}
          。所有设置、命盘档案、模型配置、问玄对话、解梦收藏与自定义条目均自动持久化保存。
        </p>
        <p className="mt-1 text-paper-500">
          周公解梦内置典籍仅驻留内存，本地只存用户增量数据，不再重复写入数千条默认条目，避免存储配额耗尽与启动卡顿。
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-2.5">
        <button type="button" className="btn-ghost !px-3 text-sm" onClick={exportAll}>
          <Download className="h-4 w-4" />导出全量备份
        </button>
        <label className="btn-ghost !px-3 text-sm cursor-pointer">
          <Upload className="h-4 w-4" />导入备份
          <input type="file" accept="application/json" className="hidden" onChange={importAll} />
        </label>
        <button type="button" className="btn-ghost !px-3 text-sm" onClick={clearChat}>
          <Trash2 className="h-4 w-4" />清空问玄对话
        </button>
        <button type="button" className="btn-ghost !px-3 text-sm hover:!border-cinnabar-500 hover:!text-cinnabar-400" onClick={resetAll}>
          <RefreshCw className="h-4 w-4" />恢复默认设置
        </button>
      </div>

      <p className="mt-4 text-xs text-paper-500">
        明玄 · 全部数据仅存于本机，不上传任何第三方服务器（除你主动配置的模型接口与地点服务请求）。
      </p>
    </SectionCard>
  );
}
