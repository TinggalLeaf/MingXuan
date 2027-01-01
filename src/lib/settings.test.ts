import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_SETTINGS,
  applySettings,
  listAvailableFonts,
  loadSettings,
  saveSettings,
} from "./settings";

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("loadSettings", () => {
  it("无存储时返回默认值", () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it("存储损坏时回落默认值", () => {
    localStorage.setItem("mingxuan.settings", "{not json");
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it("与已存数据合并（缺失字段用默认补齐）并校验非法字段", () => {
    localStorage.setItem("mingxuan.settings", JSON.stringify({ themeMode: "light" }));
    const s = loadSettings();
    expect(s.themeMode).toBe("light");
    expect(s.fontFamily).toBe(DEFAULT_SETTINGS.fontFamily);

    localStorage.setItem("mingxuan.settings", JSON.stringify({ themeMode: "neon", fontScale: 9 }));
    const fixed = loadSettings();
    expect(fixed.themeMode).toBe("dark");
    expect(fixed.fontScale).toBe(1.3);
    localStorage.setItem("mingxuan.settings", JSON.stringify({ fontScale: 0.5 }));
    expect(loadSettings().fontScale).toBe(0.85);
  });
});

describe("saveSettings", () => {
  it("合并 patch、持久化并广播事件", () => {
    saveSettings({ themeMode: "light" });
    let detail: unknown = null;
    window.addEventListener("mx-settings-changed", (e) => {
      detail = (e as CustomEvent).detail;
    });
    const next = saveSettings({ fontScale: 1.1 });
    expect(next.themeMode).toBe("light"); // 之前的保存不丢
    expect(next.fontScale).toBe(1.1);
    expect(loadSettings().fontScale).toBe(1.1);
    expect((detail as typeof next).fontScale).toBe(1.1);
  });
});

describe("applySettings", () => {
  it("写入主题 / 字体 / 缩放到 documentElement", () => {
    applySettings({ ...DEFAULT_SETTINGS, themeMode: "light", fontScale: 1.2, reduceMotion: true });
    const root = document.documentElement;
    expect(root.dataset.theme).toBe("light");
    expect(root.dataset.themeMode).toBe("light");
    expect(root.dataset.fontScale).toBe("1.2");
    expect(root.dataset.reduceMotion).toBe("true");
    expect(root.style.getPropertyValue("--font-scale")).toBe("1.2");
  });

  it("dark 主题映射为 dark", () => {
    applySettings({ ...DEFAULT_SETTINGS, themeMode: "dark" });
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("自定义字体名被引号包裹并带系统兜底", () => {
    applySettings({ ...DEFAULT_SETTINGS, fontFamily: "custom", customFontName: "LXGW WenKai" });
    const stack = document.documentElement.style.getPropertyValue("--font-app");
    expect(stack).toContain('"LXGW WenKai"');
    expect(stack).toContain("system-ui");
  });
});

describe("跟随系统主题", () => {
  it("运行中切到 system 后监听 OS 换肤，切走 themeMode 后移除监听", () => {
    let dark = false;
    const listeners = new Set<(ev: MediaQueryListEvent) => void>();
    const mql = {
      get matches() { return dark; },
      media: "(prefers-color-scheme: dark)",
      onchange: null,
      addEventListener: (_type: string, cb: (ev: MediaQueryListEvent) => void) => { listeners.add(cb); },
      removeEventListener: (_type: string, cb: (ev: MediaQueryListEvent) => void) => { listeners.delete(cb); },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => true,
    };
    vi.spyOn(window, "matchMedia").mockImplementation(() => mql as unknown as MediaQueryList);

    saveSettings({ themeMode: "light" });
    expect(listeners.size).toBe(0);

    saveSettings({ themeMode: "system" });
    expect(listeners.size).toBe(1);
    expect(document.documentElement.dataset.theme).toBe("light");

    dark = true;
    for (const cb of listeners) cb({ matches: true } as MediaQueryListEvent);
    expect(document.documentElement.dataset.theme).toBe("dark");

    saveSettings({ themeMode: "light" });
    expect(listeners.size).toBe(0);
    dark = false;
    expect(document.documentElement.dataset.theme).toBe("light");
  });
});

describe("listAvailableFonts", () => {
  it("候选字体与基准字体同名时按通用基准宽度比对，不误过滤微软雅黑和 Segoe UI", () => {
    const installed: Record<string, number> = {
      "Microsoft YaHei": 520,
      "Segoe UI": 515,
    };
    const genericWidths: Record<string, number> = { monospace: 400, serif: 460, "sans-serif": 500 };
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const ff = this.style.fontFamily;
      const quoted = ff.match(/^"([^"]+)"/)?.[1];
      const fallback = ff.includes(",") ? ff.split(",")[1].trim() : ff;
      const width = quoted && installed[quoted] ? installed[quoted] : genericWidths[fallback] ?? 500;
      return { width } as DOMRect;
    });

    const fonts = listAvailableFonts();
    expect(fonts).toContain("Microsoft YaHei");
    expect(fonts).toContain("Segoe UI");
    expect(fonts).not.toContain("Noto Serif SC");
    expect(new Set(fonts).size).toBe(fonts.length);
  });
});
