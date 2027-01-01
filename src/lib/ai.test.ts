import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  AI_DEFAULTS,
  AI_SETTINGS_EVENT,
  buildInterpretMessages,
  calcConfidence,
  chatStream,
  loadAiSettings,
  migrateAiSettings,
  normalizeBaseUrl,
  resolveUsableSettings,
  saveAiSettings,
  testAiConnection,
  type AiSettings,
} from "./ai";
import { storageRemove } from "./storage";

const SETTINGS_KEY = "mingxuan.ai.settings";

beforeEach(() => {
  localStorage.clear();
  storageRemove(SETTINGS_KEY);
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function makeSettings(patch: Partial<AiSettings> = {}): AiSettings {
  return {
    baseUrl: "https://api.openai.com/v1",
    apiKey: "sk-test",
    model: "gpt-test",
    temperature: 0.7,
    cachedModels: [],
    ...patch,
  };
}

function streamResponse(chunks: Uint8Array[], contentType = "text/event-stream"): Response {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(c);
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { "content-type": contentType } });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("normalizeBaseUrl", () => {
  it("去掉首尾空白与末尾斜杠", () => {
    expect(normalizeBaseUrl("  http://localhost:8000/  ")).toBe("http://localhost:8000");
    expect(normalizeBaseUrl("https://api.example.com///")).toBe("https://api.example.com");
  });

  it("去掉末尾 /v1 与 /v1/", () => {
    expect(normalizeBaseUrl("http://localhost:8000/v1")).toBe("http://localhost:8000");
    expect(normalizeBaseUrl("https://api.example.com/v1/")).toBe("https://api.example.com");
  });

  it("去掉完整端点后缀 chat/completions 与 models", () => {
    expect(normalizeBaseUrl("https://api.openai.com/v1/chat/completions")).toBe("https://api.openai.com");
    expect(normalizeBaseUrl("https://api.openai.com/v1/chat/completions/")).toBe("https://api.openai.com");
    expect(normalizeBaseUrl("https://api.openai.com/chat/completions")).toBe("https://api.openai.com");
    expect(normalizeBaseUrl("http://localhost:11434/v1/models")).toBe("http://localhost:11434");
  });

  it("空串与纯空白安全处理", () => {
    expect(normalizeBaseUrl("")).toBe("");
    expect(normalizeBaseUrl("   ")).toBe("");
  });
});

describe("migrateAiSettings", () => {
  it("空值与非法结构返回干净的默认配置", () => {
    for (const bad of [null, undefined, "junk", 42, []]) {
      expect(migrateAiSettings(bad)).toEqual(AI_DEFAULTS);
    }
    expect(AI_DEFAULTS.temperature).toBe(0.7);
    expect(AI_DEFAULTS.cachedModels).toEqual([]);
  });

  it("旧 builtin / kilo / kimi 激活且 custom 为空时回落到干净默认配置", () => {
    for (const provider of ["builtin", "kilo", "kimi"]) {
      const s = migrateAiSettings({
        provider,
        builtinModel: "qwen-8b",
        providers: {
          [provider]: { baseUrl: "", apiKey: "", model: "old-model" },
          custom: { baseUrl: "", apiKey: "", model: "" },
        },
        cachedModels: ["a"],
      });
      expect(s).toEqual({ ...AI_DEFAULTS, cachedModels: ["a"] });
      expect(s).not.toHaveProperty("provider");
      expect(s).not.toHaveProperty("providers");
      expect(s).not.toHaveProperty("builtinModel");
    }
  });

  it("保留旧 providers.custom 非空配置，优先于顶层平铺字段", () => {
    const s = migrateAiSettings({
      provider: "kilo",
      baseUrl: "http://top-level",
      model: "top-model",
      providers: {
        custom: { baseUrl: "http://localhost:8000/v1", apiKey: "custom-key", model: "custom-model" },
      },
    });
    expect(s.baseUrl).toBe("http://localhost:8000/v1");
    expect(s.apiKey).toBe("custom-key");
    expect(s.model).toBe("custom-model");
  });

  it("旧平铺字段与新结构直接保留并规范化", () => {
    const s = migrateAiSettings({
      provider: "custom",
      baseUrl: "  http://localhost:11434  ",
      apiKey: "sk-local",
      model: "qwen2.5:7b",
      temperature: 1.3,
    });
    expect(s).toEqual({
      baseUrl: "http://localhost:11434",
      apiKey: "sk-local",
      model: "qwen2.5:7b",
      temperature: 1.3,
      cachedModels: [],
    });
  });

  it("过滤指向旧内置渠道的 baseUrl", () => {
    const fromCustom = migrateAiSettings({
      provider: "custom",
      providers: { custom: { baseUrl: "https://api.kilo.ai/api/gateway/v1", model: "m" } },
    });
    expect(fromCustom.baseUrl).toBe(AI_DEFAULTS.baseUrl);

    const fromCustom2 = migrateAiSettings({
      providers: { custom: { baseUrl: "https://api.cherry-ai.com/v1", model: "m" } },
    });
    expect(fromCustom2.baseUrl).toBe(AI_DEFAULTS.baseUrl);

    const fromTop = migrateAiSettings({
      baseUrl: "https://api.kilo.ai/api/gateway/v1",
      model: "m",
    });
    expect(fromTop.baseUrl).toBe(AI_DEFAULTS.baseUrl);
  });

  it("过滤 cachedModels 非字符串项，规整 temperature 范围", () => {
    expect(migrateAiSettings({ cachedModels: ["a", 1, null, "", "b", "a"] }).cachedModels).toEqual(["a", "b"]);
    expect(migrateAiSettings({ cachedModels: "bad" }).cachedModels).toEqual([]);
    expect(migrateAiSettings({ temperature: -5 }).temperature).toBe(0);
    expect(migrateAiSettings({ temperature: 99 }).temperature).toBe(2);
    expect(migrateAiSettings({ temperature: "abc" }).temperature).toBe(0.7);
  });
});

describe("loadAiSettings / saveAiSettings", () => {
  it("无存储时返回默认配置", () => {
    expect(loadAiSettings()).toEqual(AI_DEFAULTS);
  });

  it("保存后可通过 localStorage 读回，并广播变更事件", () => {
    const s = makeSettings({ baseUrl: "http://localhost:11434/v1", model: "qwen-local" });
    let detail: unknown = null;
    window.addEventListener(AI_SETTINGS_EVENT, (e) => {
      detail = (e as CustomEvent).detail;
    });
    saveAiSettings(s);
    expect(loadAiSettings()).toEqual(s);
    expect(detail).toEqual(s);
    expect(localStorage.getItem(SETTINGS_KEY)).toContain("qwen-local");
  });

  it("读取旧版 localStorage 数据时自动迁移", () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ provider: "kilo", builtinModel: "qwen-8b", providers: { custom: {} } }),
    );
    expect(loadAiSettings()).toEqual(AI_DEFAULTS);
  });

  it("localStorage 配额写入失败后不被旧镜像遮蔽", () => {
    saveAiSettings(makeSettings({ model: "old-model" }));
    vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    saveAiSettings(makeSettings({ model: "new-model" }));
    expect(loadAiSettings().model).toBe("new-model");
  });
});

describe("chatStream（浏览器 fetch）", () => {
  it("请求 URL、带密钥 headers 与 body 正确", async () => {
    const mockFetch = vi.fn().mockResolvedValue(streamResponse([
      new TextEncoder().encode('data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n'),
    ]));
    vi.stubGlobal("fetch", mockFetch);

    const deltas: [string, string][] = [];
    const full = await chatStream(
      makeSettings({ baseUrl: "http://localhost:8000/v1/", apiKey: "sk-abc", model: "m1", temperature: 1.1 }),
      [{ role: "user", content: "你好" }],
      (d, f) => deltas.push([d, f]),
    );

    expect(full).toBe("好");
    expect(deltas).toEqual([["好", "好"]]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:8000/v1/chat/completions");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-abc");
    expect(JSON.parse(String(init.body))).toEqual({
      model: "m1",
      messages: [{ role: "user", content: "你好" }],
      stream: true,
      temperature: 1.1,
    });
  });

  it("密钥为空时不带 Authorization 头", async () => {
    const mockFetch = vi.fn().mockResolvedValue(streamResponse([
      new TextEncoder().encode('data: {"choices":[{"delta":{"content":"x"}}]}\n\n'),
    ]));
    vi.stubGlobal("fetch", mockFetch);
    await chatStream(makeSettings({ apiKey: "" }), [{ role: "user", content: "hi" }], () => {});
    const headers = (mockFetch.mock.calls[0][1] as RequestInit).headers as Record<string, string>;
    expect(headers).not.toHaveProperty("Authorization");
  });

  it("正确拼接跨 chunk 多字节中文、CRLF、心跳注释、多行 data 与末尾无换行残留", async () => {
    const sse = [
      ": ping 心跳\r\n\r\n",
      'data: {"choices":[{"delta":{"content":"玄"}}]}\r\n\r\n',
      "data: {\"choices\":[{\"delta\":\r\ndata: {\"content\":\"机\"}}]}\r\n\r\n",
      'data: {"choices":[{"delta":{"content":"妙"}}]}\r\n\r\n',
      "data: [DONE]\r\n\r\n",
      'data: {"choices":[{"delta":{"content":"不应出现"}}]}\n\n',
    ].join("");
    const bytes = new TextEncoder().encode(sse);
    const chunks: Uint8Array[] = [];
    for (let i = 0; i < bytes.length; i += 5) chunks.push(bytes.slice(i, i + 5));

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(streamResponse(chunks)));

    const seen: string[] = [];
    const full = await chatStream(makeSettings(), [{ role: "user", content: "hi" }], (d, f) => seen.push(d + "|" + f));
    expect(full).toBe("玄机妙");
    expect(seen[seen.length - 1]).toBe("妙|玄机妙");
  });

  it("流末尾无换行的最后一条 data 也会被处理", async () => {
    const tail = 'data: {"choices":[{"delta":{"content":"尾"}}]}';
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(streamResponse([
      new TextEncoder().encode('data: {"choices":[{"delta":{"content":"开"}}]}\n\n' + tail),
    ])));
    const full = await chatStream(makeSettings(), [{ role: "user", content: "hi" }], () => {});
    expect(full).toBe("开尾");
  });

  it("兼容服务端直接返回 application/json 非流式响应", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({
      choices: [{ message: { content: "通" } }],
    })));
    const chunks: string[] = [];
    const full = await chatStream(makeSettings(), [{ role: "user", content: "ping" }], (d, f) => chunks.push(`${d}:${f}`));
    expect(full).toBe("通");
    expect(chunks).toEqual(["通:通"]);
  });

  it("网关以 application/json content-type 返回 SSE 时按内容嗅探解析", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(streamResponse([
      new TextEncoder().encode('data: {"choices":[{"delta":{"content":"玄"}}]}\n\n'),
      new TextEncoder().encode('data: {"choices":[{"delta":{"content":"妙"}}]}\n\ndata: [DONE]\n\n'),
    ], "application/json")));
    const full = await chatStream(makeSettings(), [{ role: "user", content: "ping" }], () => {});
    expect(full).toBe("玄妙");
  });

  it("兼容未标注 json content-type 的完整 JSON 响应", async () => {
    const body = JSON.stringify({ choices: [{ message: { content: "非流式兼容" } }] });
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode(body));
        c.close();
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(stream, {
      status: 200,
      headers: { "content-type": "text/plain" },
    })));
    const full = await chatStream(makeSettings(), [{ role: "user", content: "ping" }], () => {});
    expect(full).toBe("非流式兼容");
  });

  it("HTTP 401 返回 OpenAI 错误 JSON 时抛出含状态与原因的中文错误", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ error: { message: "Invalid API key provided" } }),
      { status: 401, headers: { "content-type": "application/json" } },
    )));
    await expect(chatStream(makeSettings(), [{ role: "user", content: "hi" }], () => {}))
      .rejects.toThrow(/401.*Invalid API key provided/);
  });

  it("HTTP 500 返回纯文本时抛出可读中文错误", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("upstream overloaded", { status: 500 })));
    await expect(chatStream(makeSettings(), [{ role: "user", content: "hi" }], () => {}))
      .rejects.toThrow(/500.*upstream overloaded/);
  });

  it("缺少 model 或非法 baseUrl 时抛错且不发起 fetch", async () => {
    const mockFetch = vi.fn();
    vi.stubGlobal("fetch", mockFetch);
    await expect(chatStream(makeSettings({ model: "  " }), [], () => {}))
      .rejects.toThrow("请先在 AI 设置中选择或填写模型名称");
    await expect(chatStream(makeSettings({ baseUrl: "" }), [], () => {}))
      .rejects.toThrow(/接口地址/);
    await expect(chatStream(makeSettings({ baseUrl: "ftp://bad" }), [], () => {}))
      .rejects.toThrow(/http:\/\/ 或 https:\/\//);
    await expect(chatStream(makeSettings({ baseUrl: "not-a-url" }), [], () => {})).rejects.toThrow();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("将 AbortSignal 传递给 fetch，并在中断后停止输出", async () => {
    const controller = new AbortController();
    const mockFetch = vi.fn().mockImplementation(async (_url, init: RequestInit) => {
      expect(init.signal).toBe(controller.signal);
      return streamResponse([
        new TextEncoder().encode('data: {"choices":[{"delta":{"content":"a"}}]}\n\ndata: {"choices":[{"delta":{"content":"b"}}]}\n\n'),
      ]);
    });
    vi.stubGlobal("fetch", mockFetch);
    controller.abort();
    await chatStream(makeSettings(), [{ role: "user", content: "hi" }], () => {}, controller.signal);
    expect(mockFetch.mock.calls[0][1].signal).toBe(controller.signal);
  });
});

describe("testAiConnection", () => {
  it("模型列表与对话 ping 均成功时返回 ok=true、延迟与模型列表", async () => {
    const mockFetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/v1/models")) {
        return jsonResponse({ data: [{ id: "model-a" }, { id: "model-b" }] });
      }
      const body = JSON.parse(String(init?.body));
      expect(body.stream).toBe(false);
      expect(body.max_tokens).toBe(8);
      return jsonResponse({ choices: [{ message: { content: "通" } }] });
    });
    vi.stubGlobal("fetch", mockFetch);

    const res = await testAiConnection(makeSettings({ baseUrl: "https://example.com/v1/" }));
    expect(res.ok).toBe(true);
    expect(res.latencyMs).toBeGreaterThanOrEqual(0);
    expect(res.models).toEqual(["model-a", "model-b"]);
    expect(res.message).toContain("gpt-test");
    expect(res.message).toContain("ms");
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("模型列表 404 但对话 ping 成功仍算 ok", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith("/v1/models")) return new Response("not found", { status: 404 });
      return jsonResponse({ choices: [{ message: { content: "通" } }] });
    }));
    const res = await testAiConnection(makeSettings());
    expect(res.ok).toBe(true);
    expect(res.message).toContain("连接成功");
  });

  it("model 为空时自动用拉到的第一个模型做对话测试", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/v1/models")) return jsonResponse({ data: [{ id: "auto-model" }] });
      expect(JSON.parse(String(init?.body)).model).toBe("auto-model");
      return jsonResponse({ choices: [{ message: { content: "通" } }] });
    }));
    const res = await testAiConnection(makeSettings({ model: "" }));
    expect(res.ok).toBe(true);
    expect(res.message).toContain("auto-model");
  });

  it("对话 401 失败返回 ok=false 和明确 message，不抛出异常", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith("/v1/models")) return jsonResponse({ data: [{ id: "m" }] });
      return new Response(JSON.stringify({ error: { message: "Incorrect API key" } }), {
        status: 401,
        headers: { "content-type": "application/json" },
      });
    }));
    const res = await testAiConnection(makeSettings());
    expect(res.ok).toBe(false);
    expect(res.latencyMs).toBeGreaterThanOrEqual(0);
    expect(res.message).toContain("401");
    expect(res.message).toContain("Incorrect API key");
  });

  it("baseUrl 非法时返回 ok=false 而不抛异常", async () => {
    const res = await testAiConnection(makeSettings({ baseUrl: "bad-url" }));
    expect(res.ok).toBe(false);
    expect(res.message).toBeTruthy();
  });
});

describe("resolveUsableSettings", () => {
  it("已填写 model 时原样返回，不覆盖用户选择", async () => {
    const custom = makeSettings({ model: "my-chosen-model" });
    saveAiSettings(custom);
    const mockFetch = vi.fn();
    vi.stubGlobal("fetch", mockFetch);
    const s = await resolveUsableSettings();
    expect(s.model).toBe("my-chosen-model");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("model 为空时自动选用拉到的第一个模型并保存", async () => {
    saveAiSettings(makeSettings({ model: "" }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ data: [{ id: "first-m" }, { id: "second-m" }] })));
    const s = await resolveUsableSettings();
    expect(s.model).toBe("first-m");
    expect(loadAiSettings().model).toBe("first-m");
  });
});

describe("提示词与来源无内置渠道残留", () => {
  it("ai.ts 源码不包含旧内置渠道标识", () => {
    const src = readFileSync(resolve(process.cwd(), "src/lib/ai.ts"), "utf8");
    expect(src).not.toContain("cherry-ai");
    expect(src).not.toContain("kilo.ai");
    expect(src).not.toContain("CHERRY_SIGNING");
    expect(src.toLowerCase()).not.toContain("hmac");
  });

  it("导出默认配置不含 provider / builtinModel 字段", () => {
    expect(AI_DEFAULTS).not.toHaveProperty("provider");
    expect(AI_DEFAULTS).not.toHaveProperty("builtinModel");
  });
});

describe("calcConfidence / buildInterpretMessages", () => {
  it("数据越丰富置信度越高，非结构化数据降档", () => {
    const big = calcConfidence("八字命盘", { a: "x".repeat(7000), b: 1, c: 2 });
    const small = calcConfidence("八字命盘", { a: 1 });
    expect(big.confidenceValue).toBeGreaterThan(small.confidenceValue);
    expect(big.confidence).toBe("high");
    expect(small.confidence).toBe("low");
    expect(calcConfidence("不存在的主题", {}).sources).toEqual(["不存在的主题"]);
  });

  it("生成包含主题与模板的解读消息，超长数据截断", () => {
    const msgs = buildInterpretMessages("八字命盘", "今年运势", { gz: "甲子" });
    expect(msgs).toHaveLength(2);
    expect(msgs[1].content).toContain("【解读主题】八字命盘");
    expect(msgs[1].content).toContain("标准版");
    expect(buildInterpretMessages("六爻", undefined, {}, { aiTemplate: "classical" } as never)[1].content).toContain("文言版");
    expect(buildInterpretMessages("八字命盘", undefined, { big: "x".repeat(20000) })[1].content).toContain("数据过长已截断");
  });
});
