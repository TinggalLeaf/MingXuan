/**
 * AI 解读核心：统一使用 OpenAI 兼容的 Chat Completions 接口。
 * 桌面端经 Tauri 后端转发请求，浏览器开发态直接 fetch。
 */

import { invoke, Channel } from "@tauri-apps/api/core";
import { isTauri } from "./env";
import { storageGet, storageSet } from "./storage";
import type { AppSettings } from "./settings";

export { isTauri };

const LS_KEY = "mingxuan.ai.settings";

export const AI_SETTINGS_EVENT = "mx-ai-settings-changed";

export interface AiSettings {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  cachedModels: string[];
}

export const AI_DEFAULTS: AiSettings = {
  baseUrl: import.meta.env?.VITE_AI_BASE_URL || "https://api.openai.com/v1",
  apiKey: import.meta.env?.VITE_AI_API_KEY || "",
  model: import.meta.env?.VITE_AI_MODEL || "",
  temperature: 0.7,
  cachedModels: [],
};

export interface AiConnectionTestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
  models?: string[];
}

const LEGACY_BLOCKED_HOSTS = ["kilo" + ".ai", "cherry-" + "ai.com"];

function hasBlockedHost(url: string): boolean {
  const lower = url.toLowerCase();
  return LEGACY_BLOCKED_HOSTS.some((host) => lower.includes(host));
}

function freshDefaults(): AiSettings {
  return { ...AI_DEFAULTS, cachedModels: [] };
}

function cleanTemperature(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(n)) return AI_DEFAULTS.temperature;
  return Math.round(Math.min(2, Math.max(0, n)) * 10) / 10;
}

function cleanModels(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.filter((m): m is string => typeof m === "string" && m.trim().length > 0)));
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/**
 * 将历史存储结构规整为单一 OpenAI 兼容配置。
 * 兼容早期平铺字段以及多配置并存时代的 providers.custom。
 */
export function migrateAiSettings(raw: unknown): AiSettings {
  const out = freshDefaults();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const r = raw as Record<string, unknown>;

  out.temperature = cleanTemperature(r.temperature ?? AI_DEFAULTS.temperature);
  out.cachedModels = cleanModels(r.cachedModels);

  const providers = r.providers && typeof r.providers === "object" && !Array.isArray(r.providers)
    ? (r.providers as Record<string, unknown>)
    : null;
  const customRaw = providers?.custom;
  const custom = customRaw && typeof customRaw === "object" && !Array.isArray(customRaw)
    ? (customRaw as Record<string, unknown>)
    : null;

  const customBase = custom ? nonEmptyString(custom.baseUrl) : undefined;
  const customKey = custom ? nonEmptyString(custom.apiKey) : undefined;
  const customModel = custom ? nonEmptyString(custom.model) : undefined;
  const hasCustom = Boolean(customBase || customKey || customModel);

  if (!hasCustom) {
    const legacyKind = r.provider;
    if (legacyKind === "builtin" || legacyKind === "kilo" || legacyKind === "kimi") {
      return out;
    }
  }

  const topBase = nonEmptyString(r.baseUrl);
  const topKey = typeof r.apiKey === "string" ? r.apiKey.trim() : undefined;
  const topModel = nonEmptyString(r.model);

  const baseUrl = customBase ?? topBase ?? AI_DEFAULTS.baseUrl;
  const apiKey = custom?.apiKey !== undefined && typeof custom.apiKey === "string"
    ? custom.apiKey
    : customKey ?? (topKey !== undefined ? topKey : AI_DEFAULTS.apiKey);
  const model = customModel ?? topModel ?? AI_DEFAULTS.model;

  out.baseUrl = hasBlockedHost(baseUrl) ? AI_DEFAULTS.baseUrl : baseUrl;
  out.apiKey = apiKey;
  out.model = model;
  return out;
}

export function loadAiSettings(): AiSettings {
  try {
    const rawStr = localStorage.getItem(LS_KEY);
    if (rawStr) return migrateAiSettings(JSON.parse(rawStr));
  } catch {
    /* 继续尝试统一存储 */
  }
  try {
    const cached = storageGet<unknown>(LS_KEY, null);
    if (cached != null) {
      const obj = typeof cached === "string" ? JSON.parse(cached) : cached;
      return migrateAiSettings(obj);
    }
  } catch {
    /* ignore */
  }
  return freshDefaults();
}

export function saveAiSettings(s: AiSettings) {
  const clean = migrateAiSettings(s);
  try {
    storageSet(LS_KEY, clean);
  } catch {
    /* ignore */
  }
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(clean));
  } catch {
    /* ignore */
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(AI_SETTINGS_EVENT, { detail: clean }));
  }
}

export function normalizeBaseUrl(url: string): string {
  let s = (url ?? "").trim().replace(/\/+$/, "");
  let prev = "";
  while (s && s !== prev) {
    prev = s;
    s = s
      .replace(/\/(chat\/completions|models)$/i, "")
      .replace(/\/v1$/i, "")
      .replace(/\/+$/, "");
  }
  return s;
}

function requireBaseUrl(url: string | undefined): string {
  const raw = (url ?? "").trim();
  if (!raw) throw new Error("请填写接口地址（Base URL）");
  if (!/^https?:\/\/\S+/i.test(raw)) {
    throw new Error("接口地址格式不正确，需以 http:// 或 https:// 开头");
  }
  const normalized = normalizeBaseUrl(raw);
  if (!normalized || !/^https?:\/\/[^\s/]+/i.test(normalized)) {
    throw new Error("接口地址格式不正确，需以 http:// 或 https:// 开头");
  }
  return normalized;
}

function requireModel(model: string | undefined): string {
  const m = (model ?? "").trim();
  if (!m) throw new Error("请先在 AI 设置中选择或填写模型名称");
  return m;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

function extractApiErrorMessage(text: string): string {
  if (!text) return "";
  try {
    const json = JSON.parse(text);
    const msg = json?.error?.message ?? json?.message;
    if (typeof msg === "string" && msg.trim()) return msg.trim();
  } catch {
    /* 非 JSON 文本 */
  }
  return text.trim().slice(0, 200);
}

async function httpError(res: Response, prefix: string): Promise<Error> {
  const text = await res.text().catch(() => "");
  const detail = extractApiErrorMessage(text);
  let hint = "";
  if (res.status === 401 || res.status === 403) hint = "（请检查密钥是否正确或有访问权限）";
  else if (res.status === 404) hint = "（请核对接口地址与模型名称）";
  else if (res.status >= 500) hint = "（服务端异常，请稍后重试）";
  return new Error(`${prefix}（HTTP ${res.status}）${hint}${detail ? `：${detail}` : ""}`);
}

function parseDelta(payload: string): string {
  try {
    const json = JSON.parse(payload);
    const content = json?.choices?.[0]?.delta?.content ?? json?.choices?.[0]?.message?.content;
    return typeof content === "string" ? content : "";
  } catch {
    return "";
  }
}

// ===== 模型列表 =====

export async function fetchAiModels(s: AiSettings): Promise<string[]> {
  const base = requireBaseUrl(s.baseUrl);
  const apiKey = (s.apiKey ?? "").trim();
  if (isTauri) {
    const list = await invoke<string[]>("ai_models", { baseUrl: base, apiKey });
    return Array.isArray(list) ? list.filter((m): m is string => typeof m === "string" && Boolean(m)) : [];
  }
  const res = await fetch(`${base}/v1/models`, {
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw await httpError(res, "获取模型列表失败");
  const json = await res.json().catch(() => null);
  const arr: unknown[] = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
  return arr
    .map((item) => (item && typeof item === "object" ? (item as { id?: unknown }).id : undefined))
    .filter((id): id is string => typeof id === "string" && id.trim().length > 0);
}

// ===== 流式对话 =====

export async function chatStream(
  s: AiSettings,
  messages: ChatMessage[],
  onChunk: (delta: string, full: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const base = requireBaseUrl(s.baseUrl);
  const model = requireModel(s.model);
  const apiKey = (s.apiKey ?? "").trim();
  const temperature = typeof s.temperature === "number" && Number.isFinite(s.temperature) ? s.temperature : 0.7;

  if (isTauri) {
    return streamViaRust(
      { baseUrl: base, apiKey, model, messages },
      onChunk,
      signal
    );
  }

  const res = await fetch(`${base}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream, application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify({ model, messages, stream: true, temperature }),
    signal,
  });
  if (!res.ok) throw await httpError(res, "AI 请求失败");
  return readBrowserResponse(res, temperature, onChunk, signal);
}

async function streamViaRust(
  args: { baseUrl: string; apiKey: string; model: string; messages: ChatMessage[] },
  onChunk: (delta: string, full: string) => void,
  signal?: AbortSignal
): Promise<string> {
  let full = "";
  let stopped = Boolean(signal?.aborted);
  const channel = new Channel<string>();
  channel.onmessage = (payload) => {
    if (stopped || signal?.aborted) return;
    const text = String(payload ?? "").trim();
    if (!text || text === "[DONE]" || text.startsWith(":")) return;
    const body = text.startsWith("data:") ? text.slice(5).trim() : text;
    if (!body || body === "[DONE]") return;
    const delta = parseDelta(body);
    if (delta) {
      full += delta;
      onChunk(delta, full);
    }
  };

  const task = invoke<void>("ai_chat_stream", { ...args, onEvent: channel });
  try {
    if (signal) {
      await new Promise<void>((resolve, reject) => {
        const onAbort = () => {
          stopped = true;
          reject(new DOMException("已停止生成", "AbortError"));
        };
        if (signal.aborted) return onAbort();
        signal.addEventListener("abort", onAbort, { once: true });
        task.then(
          () => {
            signal.removeEventListener("abort", onAbort);
            resolve();
          },
          (err) => {
            signal.removeEventListener("abort", onAbort);
            reject(err);
          }
        );
      });
    } else {
      await task;
    }
  } catch (e) {
    if (signal?.aborted) throw new DOMException("已停止生成", "AbortError");
    throw e instanceof Error ? e : new Error(typeof e === "string" ? e : "AI 请求失败");
  }
  return full;
}

async function readBrowserResponse(
  res: Response,
  _temperature: number,
  onChunk: (delta: string, full: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json") && !contentType.includes("text/event-stream")) {
    const json = await res.json().catch(() => null);
    const content = json?.choices?.[0]?.message?.content ?? json?.choices?.[0]?.delta?.content;
    if (typeof content === "string") {
      if (content && !signal?.aborted) onChunk(content, content);
      return content;
    }
    throw new Error("AI 服务返回格式异常：缺少 choices 内容");
  }

  if (!res.body) {
    const text = await res.text().catch(() => "");
    if (text.trim().startsWith("{")) {
      try {
        const json = JSON.parse(text);
        const content = json?.choices?.[0]?.message?.content;
        if (typeof content === "string") {
          if (content && !signal?.aborted) onChunk(content, content);
          return content;
        }
      } catch {
        /* fallthrough */
      }
    }
    throw new Error("AI 服务未返回数据流");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let full = "";
  let mode: "unknown" | "sse" | "json" = "unknown";
  let dataLines: string[] = [];
  let finished = false;

  const emitDelta = (delta: string) => {
    if (!delta || signal?.aborted) return;
    full += delta;
    onChunk(delta, full);
  };

  const flushEvent = (): boolean => {
    if (dataLines.length === 0) return false;
    const payload = dataLines.join("\n").trim();
    dataLines = [];
    if (!payload) return false;
    if (payload === "[DONE]") return true;
    const delta = parseDelta(payload);
    if (delta) emitDelta(delta);
    return false;
  };

  const handleLine = (line: string): boolean => {
    const clean = line.endsWith("\r") ? line.slice(0, -1) : line;
    const trimmed = clean.trim();
    if (!trimmed) return flushEvent();
    if (trimmed.startsWith(":")) return false;
    if (clean.startsWith("data:") || trimmed.startsWith("data:")) {
      const value = (trimmed.startsWith("data:") ? trimmed.slice(5) : clean.slice(5)).replace(/^ /, "");
      if (value.trim() === "[DONE]") {
        flushEvent();
        return true;
      }
      dataLines.push(value);
    }
    return false;
  };

  try {
    while (!finished) {
      if (signal?.aborted) {
        reader.cancel().catch(() => {});
        break;
      }
      const { done, value } = await reader.read();
      if (done) {
        pending += decoder.decode();
        break;
      }
      const text = decoder.decode(value, { stream: true });

      if (mode === "unknown") {
        const probe = (pending + text).trimStart();
        if (contentType.includes("application/json") || probe.startsWith("{")) {
          mode = "json";
        } else if (probe.length > 0) {
          mode = "sse";
        }
      }

      if (mode === "json") {
        pending += text;
        continue;
      }
      if (mode === "unknown") {
        pending += text;
        continue;
      }

      pending += text;
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        if (handleLine(line)) {
          finished = true;
          break;
        }
      }
    }

    if (finished) {
      reader.cancel().catch(() => {});
      return full;
    }

    if (mode === "json" || (mode === "unknown" && pending.trimStart().startsWith("{"))) {
      const raw = pending.trim();
      if (raw) {
        try {
          const json = JSON.parse(raw);
          const content = json?.choices?.[0]?.message?.content ?? json?.choices?.[0]?.delta?.content;
          if (typeof content === "string") {
            emitDelta(content);
            return full;
          }
        } catch {
          /* 尝试按 SSE 兜底处理 */
        }
      }
    }

    if (pending.trim()) handleLine(pending);
    flushEvent();
    return full;
  } finally {
    reader.releaseLock();
  }
}

/** 加载可用配置：模型为空时尝试拉取模型列表自动选用首个模型 */
export async function resolveUsableSettings(): Promise<AiSettings> {
  const s = loadAiSettings();
  if (s.model.trim()) return s;
  try {
    const models = await fetchAiModels(s);
    if (models.length > 0) {
      const next: AiSettings = { ...s, model: models[0], cachedModels: models };
      saveAiSettings(next);
      return next;
    }
  } catch {
    /* 拉取失败时静默返回本地设置，由调用方报错 */
  }
  return s;
}

/** 测试连接：拉模型列表 + 最小非流式对话测试，绝不向调用方抛出异常 */
export async function testAiConnection(s: AiSettings): Promise<AiConnectionTestResult> {
  const started = Date.now();
  const elapsed = () => Math.max(0, Date.now() - started);

  try {
    let base: string;
    try {
      base = requireBaseUrl(s.baseUrl);
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : "接口地址无效", latencyMs: elapsed() };
    }

    let models: string[] | undefined;
    let modelsError = "";
    try {
      models = await fetchAiModels({ ...s, baseUrl: s.baseUrl, apiKey: s.apiKey ?? "" });
    } catch (e) {
      modelsError = e instanceof Error ? e.message : "获取模型列表失败";
    }

    let model = (s.model ?? "").trim();
    if (!model) {
      if (models && models.length > 0) model = models[0];
      else {
        return {
          ok: false,
          latencyMs: elapsed(),
          models,
          message: modelsError
            ? `尚未填写模型名称，且获取模型列表失败：${modelsError}。请手动填写模型名称后重试。`
            : "服务未返回可用模型，请手动填写模型名称后重试。",
        };
      }
    }

    const apiKey = (s.apiKey ?? "").trim();
    try {
      if (isTauri) {
        await invoke<string>("ai_chat_test", { baseUrl: base, apiKey, model });
      } else {
        const res = await fetch(`${base}/v1/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          },
          body: JSON.stringify({
            model,
            stream: false,
            max_tokens: 8,
            messages: [{ role: "user", content: "请只回复「通」" }],
          }),
          signal: AbortSignal.timeout(20000),
        });
        if (!res.ok) throw await httpError(res, "对话测试未通过");
      }
      const latencyMs = elapsed();
      const modelNote = models
        ? `，可用模型列表共 ${models.length} 个`
        : `（注：${modelsError || "模型列表接口不可用"}，但不影响对话）`;
      return {
        ok: true,
        latencyMs,
        models,
        message: `连接成功：模型「${model}」响应正常，耗时 ${latencyMs} ms${modelNote}`,
      };
    } catch (e) {
      const reason = e instanceof Error ? e.message : typeof e === "string" ? e : "网络或服务异常";
      const tip = /401|403/.test(reason)
        ? "建议检查密钥是否填写正确。"
        : /404/.test(reason)
          ? "建议检查接口地址是否填写到正确的服务根路径，以及模型名称是否存在。"
          : "建议检查网络连接、接口地址是否可达，或本地服务是否已启动。";
      return {
        ok: false,
        latencyMs: elapsed(),
        models,
        message: `对话测试失败：${reason}。${tip}`,
      };
    }
  } catch (e) {
    return {
      ok: false,
      message: `连接测试异常：${e instanceof Error ? e.message : "未知错误"}`,
      latencyMs: elapsed(),
    };
  }
}

// ===== 解读提示词 =====

export const STYLE_PROMPTS: Record<AppSettings["aiTemplate"], string> = {
  concise: `采用「极简版」排版：仅输出 1) 一句话总览，2) 三条要点（用 - 列表），3) 一句行动建议。
整段控制在 150 字内，语言干净、不堆砌形容词。`,
  standard: `采用「标准版」排版：使用 H2 标题分块（建议板块：「总览」「性格与天赋」「事业财运」「感情人际」「健康与作息」「近期提示」）。
每个标题下用 1–3 段白话 + 关键信息用 **加粗** 凸显。篇幅 400–700 字。`,
  detailed: `采用「详尽版」排版：除「总览」外，依次输出
1) 性格与天赋（含具体依据）
2) 事业与财运（行业倾向、节奏）
3) 感情与人际（相处方式、注意事项）
4) 健康与作息（体质倾向、宜忌）
5) 时运节点（近期 3–6 个月要点）
6) 三条具体建议
每节用 H2 标题，行间适当用 - 列表；篇幅 800–1500 字。`,
  classical: `采用「文言版」风格：用半文半白的语气解读，避免口语化词。
输出结构：1) 总论（文言短句），2) 分项赋文（每项一两句四字对仗），3) 启示（白话一段）。
保留文言之美又不失可读性，篇幅 500–900 字。`,
};

const TOPIC_SOURCES: Record<string, string[]> = {
  八字命盘: ["四柱", "十神", "藏干", "纳音", "神煞", "大运"],
  紫微命盘: ["主星", "四化", "宫位", "神煞"],
  西洋星盘: ["行星", "相位", "宫位", "上升"],
  七政四余: ["七政", "四余", "恒星"],
  住宅风水: ["峦头", "理气", "八宅"],
  六爻: ["卦象", "世应", "动爻", "用神"],
  梅花易数: ["体卦", "用卦", "变卦", "互卦"],
  奇门遁甲: ["三奇", "八门", "九星", "天盘"],
  大六壬: ["天乙", "月将", "神煞"],
  太乙神数: ["四计", "十六神"],
  皇极经世: ["元会运世"],
  五运六气: ["主运", "客运", "客气"],
  塔罗牌: ["牌面", "正逆位"],
  解梦: ["梦境意象", "心理学"],
  周公解梦: ["意象", "传统释义"],
};

export interface InterpretMeta {
  topic: string;
  sources: string[];
  confidence: "high" | "medium" | "low";
  confidenceValue: number;
  hasStructuredData: boolean;
}

export function calcConfidence(topic: string, data: unknown): InterpretMeta {
  const sources = TOPIC_SOURCES[topic] ?? [topic];
  let hasStructuredData = false;
  let size = 0;
  try {
    const json = JSON.stringify(data);
    size = json?.length ?? 0;
    hasStructuredData = Array.isArray(data) || (typeof data === "object" && data !== null && Object.keys(data).length > 2);
  } catch { /* ignore */ }

  let confidenceValue: number;
  if (size > 6000) confidenceValue = 0.92;
  else if (size > 3000) confidenceValue = 0.78;
  else if (size > 1000) confidenceValue = 0.62;
  else if (size > 200) confidenceValue = 0.45;
  else confidenceValue = 0.25;

  if (!hasStructuredData) confidenceValue *= 0.7;

  const confidence: InterpretMeta["confidence"] =
    confidenceValue >= 0.75 ? "high" : confidenceValue >= 0.5 ? "medium" : "low";

  return { topic, sources, confidence, confidenceValue, hasStructuredData };
}

const SYSTEM_PROMPT_BASE = `你是一位精通中华传统术数（八字、紫微斗数、奇门遁甲、大六壬、六爻、梅花易数、太乙神数、皇极经世、五运六气、风水堪舆）与西方占星、塔罗的资深命理解读师。
要求：
1. 严格基于用户提供的结构化排盘数据进行解读，引用其中具体信息（干支、十神、星曜、卦象、牌面等）作为依据，不得编造数据之外的事实。
2. 语言通俗温和、条理清晰；不做绝对化断言（如「必定」「一定」），不使用恐吓性措辞；涉及健康、重大财务决策时提醒仅供参考。
3. 中文输出，标题用 H2 或 H3（## 或 ###），关键信息用 **加粗** 凸显；需要时可使用 - 列表、> 引用、| 表格。`;

export function buildInterpretMessages(
  topic: string,
  question: string | undefined,
  data: unknown,
  settings?: AppSettings,
): ChatMessage[] {
  let json: string;
  try {
    json = JSON.stringify(data, null, 1) ?? "";
  } catch {
    json = String(data);
  }
  if (json.length > 14000) json = json.slice(0, 14000) + "\n…（数据过长已截断）";
  const style = STYLE_PROMPTS[settings?.aiTemplate ?? "standard"];
  const user =
    `【解读主题】${topic}\n` +
    (question ? `【所问之事】${question}\n` : "") +
    `【排盘数据】\n${json}\n\n` +
    style +
    `\n\n请基于以上数据进行解读。`;
  return [
    { role: "system", content: SYSTEM_PROMPT_BASE },
    { role: "user", content: user },
  ];
}
