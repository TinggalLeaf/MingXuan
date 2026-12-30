/**
 * OpenAI 兼容接口配置表单。
 * 同时用于「设置中心」与排盘页的接口设置弹窗。
 */

import { useId, useState } from "react";
import { Check, Eye, EyeOff, Loader2, RefreshCw, XCircle } from "lucide-react";
import {
  fetchAiModels,
  loadAiSettings,
  normalizeBaseUrl,
  saveAiSettings,
  testAiConnection,
  type AiConnectionTestResult,
  type AiSettings,
} from "@/lib/ai";
import { toast } from "@/lib/dialog";

const BASE_URL_PRESETS: { label: string; url: string }[] = [
  { label: "OpenAI", url: "https://api.openai.com/v1" },
  { label: "DeepSeek", url: "https://api.deepseek.com/v1" },
  { label: "Moonshot", url: "https://api.moonshot.cn/v1" },
  { label: "通义千问", url: "https://dashscope.aliyuncs.com/compatible-mode/v1" },
  { label: "Ollama 本地", url: "http://localhost:11434/v1" },
  { label: "vLLM 本地", url: "http://localhost:8000/v1" },
];

export interface AiConfigFormState {
  draft: AiSettings;
  models: string[];
  testing: boolean;
  fetching: boolean;
  testResult: AiConnectionTestResult | null;
  error: string;
  patchConfig: (patch: Partial<AiSettings>) => void;
  fetchModels: () => Promise<void>;
  applyModels: (list: string[]) => void;
  test: () => Promise<void>;
  save: () => boolean;
  reload: () => void;
}

function validateBaseUrl(baseUrl: string): string {
  const raw = baseUrl.trim();
  if (!raw) return "请填写接口地址";
  if (!/^https?:\/\/\S+/i.test(raw)) return "接口地址需以 http:// 或 https:// 开头";
  if (!normalizeBaseUrl(raw)) return "接口地址无效，请检查后重试";
  return "";
}

export function useAiConfigForm(): AiConfigFormState {
  const [draft, setDraft] = useState<AiSettings>(() => loadAiSettings());
  const [models, setModels] = useState<string[]>(() => loadAiSettings().cachedModels);
  const [testing, setTesting] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [testResult, setTestResult] = useState<AiConnectionTestResult | null>(null);
  const [error, setError] = useState("");

  function patchConfig(patch: Partial<AiSettings>) {
    setDraft((d) => ({ ...d, ...patch }));
    if (patch.baseUrl !== undefined || patch.apiKey !== undefined) setTestResult(null);
  }

  function applyModels(list: string[]) {
    setModels(list);
    setDraft((d) => ({ ...d, cachedModels: list }));
  }

  async function fetchModels() {
    const v = validateBaseUrl(draft.baseUrl);
    if (v) {
      setError(v);
      return;
    }
    setFetching(true);
    setError("");
    try {
      const list = await fetchAiModels(draft);
      applyModels(list);
      if (!draft.model.trim() && list.length > 0) {
        setDraft((d) => ({ ...d, model: list[0] }));
      }
      if (list.length === 0) {
        toast("服务未返回模型，可手动填写模型名称", "info");
      } else {
        toast(`已获取 ${list.length} 个模型`, "success");
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "获取模型列表失败";
      setError(msg);
      toast(msg, "error");
    } finally {
      setFetching(false);
    }
  }

  async function test() {
    const v = validateBaseUrl(draft.baseUrl);
    if (v) {
      setError(v);
      setTestResult({ ok: false, message: v, latencyMs: 0 });
      return;
    }
    setTesting(true);
    setError("");
    try {
      const result = await testAiConnection(draft);
      setTestResult(result);
      if (result.ok) {
        if (result.models && result.models.length > 0) applyModels(result.models);
        if (!draft.model.trim() && result.models && result.models.length > 0) {
          setDraft((d) => ({ ...d, model: result.models![0] }));
        }
      } else {
        setError(result.message);
      }
    } finally {
      setTesting(false);
    }
  }

  function save(): boolean {
    const v = validateBaseUrl(draft.baseUrl);
    if (v) {
      setError(v);
      return false;
    }
    saveAiSettings({
      ...draft,
      baseUrl: draft.baseUrl.trim(),
      model: draft.model.trim(),
      cachedModels: models,
    });
    toast("AI 接口配置已保存", "success");
    return true;
  }

  function reload() {
    const s = loadAiSettings();
    setDraft(s);
    setModels(s.cachedModels);
    setTestResult(null);
    setError("");
  }

  return {
    draft, models, testing, fetching, testResult, error,
    patchConfig, fetchModels, applyModels, test, save, reload,
  };
}

export default function AiConfigForm({
  form,
  onSaved,
  saveLabel = "保存配置",
}: {
  form: AiConfigFormState;
  onSaved?: () => void;
  saveLabel?: string;
}) {
  const {
    draft, models, testing, fetching, testResult, error,
    patchConfig, fetchModels, applyModels, test, save,
  } = form;
  const [showKey, setShowKey] = useState(false);
  const datalistId = useId();

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-gold-500/20 bg-ink-900/20 p-4 space-y-4">
        <p className="text-xs leading-relaxed text-paper-300">
          支持 OpenAI 兼容 Chat Completions 接口的各类云端服务与本地推理服务，保存后全局生效。
        </p>

        <div>
          <span className="console-label mb-1.5 block text-gold-300">接口地址</span>
          <input
            className="input-xuan w-full"
            value={draft.baseUrl}
            onChange={(e) => patchConfig({ baseUrl: e.target.value })}
            placeholder="https://api.openai.com/v1"
            autoComplete="off"
            spellCheck={false}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {BASE_URL_PRESETS.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => patchConfig({ baseUrl: preset.url })}
                className={`rounded border px-2 py-0.5 text-xs transition-colors ${
                  draft.baseUrl === preset.url
                    ? "border-gold-500/60 bg-gold-500/15 text-gold-300"
                    : "border-gold-500/20 text-paper-300 hover:border-gold-500/50 hover:text-gold-300"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-paper-400">上方预设仅用于快捷填入地址，支持带或不带 /v1 后缀。</p>
        </div>

        <div>
          <label className="console-label mb-1.5 block text-gold-300" htmlFor={`${datalistId}-key`}>密钥</label>
          <div className="relative">
            <input
              id={`${datalistId}-key`}
              type={showKey ? "text" : "password"}
              className="input-xuan w-full pr-10"
              value={draft.apiKey}
              onChange={(e) => patchConfig({ apiKey: e.target.value })}
              placeholder="sk-..."
              autoComplete="off"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              title={showKey ? "隐藏密钥" : "显示密钥"}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-paper-400 hover:text-gold-300"
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-paper-400">使用本地 Ollama、vLLM 等免密服务时可留空。</p>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="console-label text-gold-300">模型</span>
            {models.length > 0 && (
              <span className="text-[11px] text-paper-400">已缓存 {models.length} 个候选模型</span>
            )}
          </div>
          <div className="flex gap-2">
            <input
              className="input-xuan flex-1"
              list={datalistId}
              value={draft.model}
              onChange={(e) => patchConfig({ model: e.target.value })}
              placeholder="选择或直接输入模型名称"
              autoComplete="off"
              spellCheck={false}
            />
            <button type="button" onClick={fetchModels} disabled={fetching} className="btn-ghost shrink-0 text-xs">
              {fetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              获取模型列表
            </button>
          </div>
          <datalist id={datalistId}>
            {models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          {models.length > 0 && (
            <div className="mt-2 flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
              {models.slice(0, 20).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => patchConfig({ model: m })}
                  className={`rounded border px-2 py-0.5 text-[11px] transition-colors ${
                    draft.model === m
                      ? "border-gold-500/60 bg-gold-500/15 text-gold-300"
                      : "border-gold-500/15 text-paper-300 hover:border-gold-500/40"
                  }`}
                >
                  {m}
                </button>
              ))}
              {models.length > 20 && (
                <span className="text-[11px] text-paper-400">…可在输入框内筛选其余 {models.length - 20} 个</span>
              )}
            </div>
          )}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="console-label text-gold-300">温度</span>
            <span className="text-sm text-paper-200">{draft.temperature.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={2}
            step={0.1}
            value={draft.temperature}
            onChange={(e) => patchConfig({ temperature: Number(e.target.value) })}
            className="w-full accent-gold-500"
          />
          <div className="flex justify-between text-[11px] text-paper-400">
            <span>0 · 严谨收敛</span>
            <span>2 · 发散灵动</span>
          </div>
        </div>
      </div>

      {testResult && (
        <div
          className={`rounded-lg border p-3 text-xs leading-relaxed ${
            testResult.ok
              ? "border-jade-500/30 bg-jade-500/10 text-jade-300"
              : "border-cinnabar-500/40 bg-cinnabar-500/10 text-cinnabar-300"
          }`}
        >
          <div className="flex items-start gap-2">
            {testResult.ok ? (
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : (
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <p>{testResult.message}</p>
              <p className="mt-0.5 opacity-80">本次检测耗时 {testResult.latencyMs} ms</p>
            </div>
          </div>
          {testResult.models && testResult.models.length > 0 && (
            <button
              type="button"
              onClick={() => {
                applyModels(testResult.models!);
                toast("已将模型列表填入候选", "success");
              }}
              className="btn-ghost mt-2 text-xs"
            >
              填入模型候选（{testResult.models.length} 个）
            </button>
          )}
        </div>
      )}

      {error && !testResult && (
        <p className="rounded-lg border border-cinnabar-500/40 bg-cinnabar-500/10 px-3 py-2 text-xs text-cinnabar-300">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button type="button" onClick={test} disabled={testing} className="btn-ghost text-sm">
          {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          {testing ? "正在测试…" : "测试连接"}
        </button>
        <button
          type="button"
          onClick={() => {
            if (save()) onSaved?.();
          }}
          className="btn-gold ml-auto text-sm"
        >
          {saveLabel}
        </button>
      </div>

      <p className="rounded-lg border border-gold-500/20 p-3 text-[11px] leading-relaxed text-paper-300">
        排盘数据仅发送至你填写的接口地址；密钥与对话记录保存在本地设备中。
      </p>
    </div>
  );
}
