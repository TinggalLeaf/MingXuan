import { describe, expect, it, vi } from "vitest";
import {
  CULTURE_FX_EVENT,
  CULTURE_FX_KINDS,
  triggerCultureFx,
  type CultureFxKind,
} from "./culture-fx";

describe("culture-fx 动画事件总线", () => {
  it("包含全部 15 种中华文化特效 kind", () => {
    expect(CULTURE_FX_KINDS).toHaveLength(15);
    expect(new Set(CULTURE_FX_KINDS).size).toBe(15);
    expect(CULTURE_FX_EVENT).toBe("mx-culture-fx");
  });

  it("dispatch CustomEvent 且 detail 合并 kind 与全部选项", () => {
    const seen: CustomEvent[] = [];
    const listener = (e: Event) => seen.push(e as CustomEvent);
    window.addEventListener(CULTURE_FX_EVENT, listener);
    try {
      triggerCultureFx("coins", { x: 120, y: 240, text: "爻成卦定", subtitle: "三钱筮法", duration: 1500 });
      expect(seen).toHaveLength(1);
      expect(seen[0]).toBeInstanceOf(CustomEvent);
      expect(seen[0].detail).toEqual({
        kind: "coins",
        x: 120,
        y: 240,
        text: "爻成卦定",
        subtitle: "三钱筮法",
        duration: 1500,
      });
    } finally {
      window.removeEventListener(CULTURE_FX_EVENT, listener);
    }
  });

  it("省略 options 时 detail 仅携带 kind，默认不传 x/y", () => {
    const handler = vi.fn();
    window.addEventListener(CULTURE_FX_EVENT, handler);
    try {
      triggerCultureFx("bagua");
      expect(handler).toHaveBeenCalledTimes(1);
      const ev = handler.mock.calls[0][0] as CustomEvent;
      expect(ev.detail).toEqual({ kind: "bagua" });
      expect(ev.detail.x).toBeUndefined();
      expect(ev.detail.y).toBeUndefined();
    } finally {
      window.removeEventListener(CULTURE_FX_EVENT, handler);
    }
  });

  it("所有 15 种 kind 均可正常派发", () => {
    const received: CultureFxKind[] = [];
    const listener = (e: Event) => received.push((e as CustomEvent).detail.kind);
    window.addEventListener(CULTURE_FX_EVENT, listener);
    try {
      for (const kind of CULTURE_FX_KINDS) triggerCultureFx(kind, { text: kind });
      expect(received).toEqual(CULTURE_FX_KINDS);
    } finally {
      window.removeEventListener(CULTURE_FX_EVENT, listener);
    }
  });

  it("非浏览器环境（无 window）安全 no-op", () => {
    vi.stubGlobal("window", undefined);
    try {
      expect(() => triggerCultureFx("seal", { text: "吉" })).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
