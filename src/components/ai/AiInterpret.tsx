import { useEffect, useMemo, useRef, useState } from "react";
import { Sparkles, Square, RotateCcw, Settings } from "lucide-react";
import {
  AI_SETTINGS_EVENT,
  buildInterpretMessages,
  calcConfidence,
  chatStream,
  loadAiSettings,
  resolveUsableSettings,
  type InterpretMeta,
} from "@/lib/ai";
import { loadSettings } from "@/lib/settings";
import { registerAiContext } from "./aiContext";
import { MarkdownLite } from "./markdownLite";
import { AiConfigDialog } from "./AiSettingsButton";

export interface AiInterpretProps {
  topic: string;
  data: unknown;
  question?: string;
  className?: string;
}

export default function AiInterpret({ topic, data, question, className = "" }: AiInterpretProps) {
  const [started, setStarted] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  const [hasModel, setHasModel] = useState(() => Boolean(loadAiSettings().model.trim()));
  const [configOpen, setConfigOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return registerAiContext({ topic, data, question });
  }, [topic, data, question]);

  useEffect(() => {
    const refresh = () => setHasModel(Boolean(loadAiSettings().model.trim()));
    window.addEventListener(AI_SETTINGS_EVENT, refresh);
    return () => window.removeEventListener(AI_SETTINGS_EVENT, refresh);
  }, []);

  const meta: InterpretMeta = useMemo(() => calcConfidence(topic, data), [topic, data]);

  useEffect(() => () => {
    requestIdRef.current++;
    abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (streaming && bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [content, streaming]);

  async function start() {
    const id = ++requestIdRef.current;
    setStarted(true);
    setStreaming(true);
    setError("");
    setContent("");
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const settings = await resolveUsableSettings();
      if (controller.signal.aborted || id !== requestIdRef.current) return;
      if (settings.model.trim()) setHasModel(true);
      await chatStream(
        settings,
        buildInterpretMessages(topic, question, data, loadSettings()),
        (_delta, full) => {
          if (id === requestIdRef.current && !controller.signal.aborted) setContent(full);
        },
        controller.signal
      );
    } catch (e) {
      if (id === requestIdRef.current && !controller.signal.aborted) {
        setError(e instanceof Error ? e.message : "AI 解读失败");
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      if (id === requestIdRef.current) setStreaming(false);
    }
  }

  function stop() {
    requestIdRef.current++;
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  }

  function reset() {
    requestIdRef.current++;
    abortRef.current?.abort();
    abortRef.current = null;
    setStarted(false);
    setStreaming(false);
    setContent("");
    setError("");
  }

  return (
    <section className={`card-xuan anim-fade-up p-5 ${className}`}>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-base font-bold text-gold-300">
          <Sparkles className="h-4 w-4" />
          AI 解读
          <span className="rounded border border-gold-500/30 px-1.5 py-0.5 text-[10px] font-normal tracking-widest text-gold-300">
            {topic}
          </span>
        </h3>
        {started && (
          <div className="flex gap-2">
            {streaming && (
              <button type="button" onClick={stop} className="btn-ghost !px-3 !py-1 text-xs">
                <Square className="h-3 w-3" /> 停止
              </button>
            )}
            {!streaming && (
              <button type="button" onClick={reset} className="btn-ghost !px-3 !py-1 text-xs">
                <RotateCcw className="h-3 w-3" /> 重新解读
              </button>
            )}
          </div>
        )}
      </div>

      {started && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-gold-500/20 bg-ink-900/40 p-3 text-xs">
          <span className="console-label">依据维度</span>
          {meta.sources.map((s) => (
            <span
              key={s}
              className="rounded border border-gold-500/25 bg-gold-500/8 px-2 py-0.5 text-paper-300"
            >
              {s}
            </span>
          ))}
          <span className="ml-auto flex items-center gap-2">
            <span className="console-label">参考完整度</span>
            <span
              className={`rounded px-2 py-0.5 font-bold ${
                meta.confidence === "high"
                  ? "border border-jade-400/40 bg-jade-400/15 text-jade-300"
                  : meta.confidence === "medium"
                    ? "border border-gold-500/40 bg-gold-500/15 text-gold-300"
                    : "border border-cinnabar-500/40 bg-cinnabar-500/15 text-cinnabar-300"
              }`}
              title={`按排盘数据丰富程度估算：${(meta.confidenceValue * 100).toFixed(0)}%`}
            >
              {meta.confidence === "high" ? "高" : meta.confidence === "medium" ? "中" : "低"}
              <span className="ml-1 text-[10px] opacity-70">{(meta.confidenceValue * 100).toFixed(0)}%</span>
            </span>
          </span>
        </div>
      )}

      {!started && (
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <p className="text-xs leading-relaxed text-paper-400">
            将以上排盘数据交由你配置的 OpenAI 兼容接口生成白话解读，请求仅发送至所填接口地址。
          </p>
          {!hasModel && (
            <p className="text-xs text-gold-300">尚未指定模型，可先配置接口，也可直接尝试自动选用服务首个模型。</p>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={start} className="btn-gold">
              <Sparkles className="h-4 w-4" />
              开始 AI 解读
            </button>
            <button type="button" onClick={() => setConfigOpen(true)} className="btn-ghost">
              <Settings className="h-4 w-4" />
              接口设置
            </button>
          </div>
        </div>
      )}

      {started && (
        <div
          ref={bodyRef}
          className="max-h-[28rem] overflow-y-auto rounded-lg border border-gold-500/20 bg-ink-900/40 p-4 text-sm text-paper-200"
        >
          {content ? (
            <>
              <MarkdownLite text={content} />
              {streaming && <span className="anim-flicker ml-0.5 inline-block h-4 w-2 bg-gold-400/80" />}
            </>
          ) : (
            streaming && (
              <p className="flex items-center gap-2 text-paper-400">
                <span className="anim-twinkle inline-block h-2 w-2 rounded-full bg-gold-400" />
                正在请求 AI 解读…
              </p>
            )
          )}
          {error && (
            <div className="space-y-2 text-cinnabar-400">
              <p>{error}</p>
              <button type="button" onClick={() => setConfigOpen(true)} className="btn-ghost text-xs">
                <Settings className="h-3.5 w-3.5" /> 检查接口设置
              </button>
            </div>
          )}
        </div>
      )}

      <AiConfigDialog open={configOpen} onClose={() => setConfigOpen(false)} />
    </section>
  );
}
