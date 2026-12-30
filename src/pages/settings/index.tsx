/**
 * 明玄 · 设置中心（内务典藏）
 *
 * 一个页面管理所有用户偏好：
 * - 命盘档案（CRUD、关系标签、设为默认）
 * - 模型接口（渠道、模型、测试连接）
 * - 解读模板、解梦、主题、字体、地点与通用偏好
 *
 * 各区块实现见同目录 *.tsx；交互反馈统一走 src/lib/dialog.ts。
 */

import { useState } from "react";
import {
  Sparkles, User, Palette, Type, Brain, Moon, Settings as Cog, MapPin,
} from "lucide-react";
import {
  AppSettings, loadSettings, saveSettings,
} from "@/lib/settings";
import ProfilesSection from "./ProfilesSection";
import AiSection from "./AiSection";
import AiTemplateSection from "./AiTemplateSection";
import DreamSection from "./DreamSection";
import ThemeSection from "./ThemeSection";
import FontSection from "./FontSection";
import LocationSection from "./LocationSection";
import GeneralSection from "./GeneralSection";
import { SealArt } from "@/components/effects/svgArt";

const SECTIONS = [
  { id: "profiles", label: "命盘档案", icon: User },
  { id: "ai", label: "模型接口", icon: Sparkles },
  { id: "aiTemplate", label: "解读模板", icon: Brain },
  { id: "dream", label: "解梦功能", icon: Moon },
  { id: "theme", label: "主题与外观", icon: Palette },
  { id: "font", label: "字体设置", icon: Type },
  { id: "location", label: "地点服务", icon: MapPin },
  { id: "general", label: "通用", icon: Cog },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

export interface SectionProps {
  settings: AppSettings;
  update: (p: Partial<AppSettings>) => void;
}

export default function Settings() {
  const [active, setActive] = useState<SectionId>("profiles");
  const [settings, setSettings] = useState<AppSettings>(loadSettings());

  function update(patch: Partial<AppSettings>) {
    const next = saveSettings(patch);
    setSettings(next);
  }

  const sectionProps: SectionProps = { settings, update };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-8 border-b border-gold-500/20 pb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
          <div className="shrink-0">
            <SealArt text="典藏" size={56} />
          </div>
          <div>
            <div className="mb-1.5 flex items-center gap-2 text-xs tracking-[0.3em] text-cinnabar-400">
              <span className="h-1.5 w-1.5 rotate-45 bg-cinnabar-500" aria-hidden />
              内务典藏 · 器具调校
            </div>
            <h1 className="console-title text-2xl sm:text-3xl">
              <span className="seq">典</span>设置中心
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed tracking-wide text-paper-400">
              管理命盘档案、模型接口、外观与通用偏好。所有改动自动保存于本地。
            </p>
          </div>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[210px_1fr]">
        {/* 典藏侧栏 */}
        <nav className="panel-console flex gap-1 overflow-x-auto p-2.5 lg:sticky lg:top-2 lg:flex-col lg:overflow-visible">
          {SECTIONS.map((s) => {
            const isActive = active === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setActive(s.id)}
                className={`group flex shrink-0 items-center gap-2.5 rounded-[3px] border-l-2 px-3 py-2.5 text-left text-sm transition-all ${
                  isActive
                    ? "border-cinnabar-500 bg-gold-500/12 font-bold text-gold-300"
                    : "border-transparent text-paper-400 hover:bg-gold-500/7 hover:text-paper-100"
                }`}
              >
                <s.icon className={`h-4 w-4 shrink-0 ${isActive ? "text-cinnabar-400" : "text-gold-500/70"}`} />
                <span className="tracking-wider whitespace-nowrap">{s.label}</span>
                {isActive && <span className="ml-auto hidden h-1.5 w-1.5 rounded-full bg-cinnabar-500 lg:block" aria-hidden />}
              </button>
            );
          })}
        </nav>

        {/* 内容区 */}
        <div className="min-w-0 space-y-6">
          {active === "profiles" && <ProfilesSection />}
          {active === "ai" && <AiSection />}
          {active === "aiTemplate" && <AiTemplateSection {...sectionProps} />}
          {active === "dream" && <DreamSection />}
          {active === "theme" && <ThemeSection {...sectionProps} />}
          {active === "font" && <FontSection {...sectionProps} />}
          {active === "location" && <LocationSection />}
          {active === "general" && <GeneralSection {...sectionProps} />}
        </div>
      </div>
    </div>
  );
}
