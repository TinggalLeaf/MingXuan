import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  CULTURE_FX_EVENT,
  CULTURE_FX_KINDS,
  CULTURE_FX_DEFAULT_DURATION,
  isCultureFxReducedMotion,
  type CultureFxKind,
  type CultureFxOptions,
} from "@/lib/culture-fx";
import SceneEffects from "./SceneEffects";
import { MICRO_COUNT, MicroEffect, RouteWash, type MicroSpec } from "./MicroFx";

const MAX_BIG_SCENES = 6;
const MAX_MICRO = 28;

interface SceneItem {
  id: number;
  kind: CultureFxKind;
  opts: CultureFxOptions;
  duration: number;
  reduced: boolean;
}

interface MicroItem {
  id: number;
  spec: MicroSpec;
  reduced: boolean;
}

const CLICK_SELECTOR = 'button, a, [role="button"], .tab-chip, summary';

export default function CultureEffectsHost() {
  const { pathname } = useLocation();
  const pathnameRef = useRef(pathname);
  const prevPathRef = useRef(pathname);
  const seqRef = useRef(0);
  const clickCounterRef = useRef(0);
  const lastKindAtRef = useRef<Partial<Record<CultureFxKind, number>>>({});
  const timersRef = useRef<Set<number>>(new Set());

  const [scenes, setScenes] = useState<SceneItem[]>([]);
  const [micros, setMicros] = useState<MicroItem[]>([]);
  const [routeFx, setRouteFx] = useState<{ key: number } | null>(null);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
  }, []);

  const removeScene = useCallback((id: number) => {
    setScenes((list) => list.filter((s) => s.id !== id));
  }, []);

  const addScene = useCallback(
    (kind: CultureFxKind, opts: CultureFxOptions = {}) => {
      const now = Date.now();
      const last = lastKindAtRef.current[kind] ?? 0;
      if (now - last < 140) return;
      lastKindAtRef.current[kind] = now;

      const reduced = isCultureFxReducedMotion();
      const duration = opts.duration ?? (reduced ? 1100 : CULTURE_FX_DEFAULT_DURATION[kind]);
      const item: SceneItem = { id: ++seqRef.current, kind, opts, duration, reduced };

      setScenes((list) => {
        const next = [...list, item];
        return next.length > MAX_BIG_SCENES ? next.slice(next.length - MAX_BIG_SCENES) : next;
      });

      schedule(() => removeScene(item.id), Math.max(200, duration));
    },
    [schedule, removeScene]
  );

  const addSceneRef = useRef(addScene);
  addSceneRef.current = addScene;
  pathnameRef.current = pathname;

  useEffect(() => {
    const onFxEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ kind?: CultureFxKind } & CultureFxOptions>).detail;
      if (!detail || !detail.kind || !CULTURE_FX_KINDS.includes(detail.kind)) return;
      const { kind, ...opts } = detail;
      addSceneRef.current(kind, opts);
    };

    const onClickCapture = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const target = e.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      const el = target.closest(CLICK_SELECTOR) as HTMLElement | null;
      if (!el) return;
      if ((el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") return;

      let cx = e.clientX;
      let cy = e.clientY;
      if ((cx === 0 && cy === 0) || typeof cx !== "number") {
        const rect = el.getBoundingClientRect();
        cx = rect.left + rect.width / 2;
        cy = rect.top + rect.height / 2;
      }

      const reduced = isCultureFxReducedMotion();
      const routeSeed = Array.from(pathnameRef.current).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const step = clickCounterRef.current++;
      const variant = reduced ? 0 : (step * 5 + routeSeed) % MICRO_COUNT;
      const item: MicroItem = { id: ++seqRef.current, spec: { variant, x: cx, y: cy }, reduced };

      setMicros((list) => [...list.slice(-(MAX_MICRO - 1)), item]);
      schedule(() => setMicros((list) => list.filter((m) => m.id !== item.id)), reduced ? 720 : 920);
    };

    // 表单提交的大场景专属动画由各业务 handler 触发；这里仅在提交按钮处给轻量微反馈，
    // 避免与页面自身的八卦盘/铜钱/毛笔字等主特效叠加重影。Toast 印章由 ToastHost 签札自绘。
    const onSubmitCapture = (e: Event) => {
      const form = e.target as HTMLFormElement | null;
      const btn = form?.querySelector?.('button[type="submit"], button:not([type])') as HTMLElement | null;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const reduced = isCultureFxReducedMotion();
      const variant = reduced ? 0 : (clickCounterRef.current++ % (MICRO_COUNT - 1)) + 1;
      const item: MicroItem = {
        id: ++seqRef.current,
        spec: { variant, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
        reduced,
      };
      setMicros((list) => [...list.slice(-(MAX_MICRO - 1)), item]);
      schedule(() => setMicros((list) => list.filter((m) => m.id !== item.id)), 920);
    };

    window.addEventListener(CULTURE_FX_EVENT, onFxEvent);
    window.addEventListener("click", onClickCapture, true);
    window.addEventListener("submit", onSubmitCapture, true);

    return () => {
      window.removeEventListener(CULTURE_FX_EVENT, onFxEvent);
      window.removeEventListener("click", onClickCapture, true);
      window.removeEventListener("submit", onSubmitCapture, true);
    };
  }, [schedule]);

  useEffect(() => {
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;
    const key = ++seqRef.current;
    setRouteFx({ key });
    schedule(() => setRouteFx((cur) => (cur && cur.key === key ? null : cur)), 720);
  }, [pathname, schedule]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-[200] overflow-hidden" aria-hidden="true">
      {scenes.map((s) => (
        <SceneEffects key={s.id} kind={s.kind} opts={s.opts} duration={s.duration} reduced={s.reduced} />
      ))}
      {micros.map((m) => (
        <MicroEffect key={m.id} spec={m.spec} reduced={m.reduced} />
      ))}
      {routeFx && <RouteWash key={routeFx.key} />}
    </div>
  );
}
