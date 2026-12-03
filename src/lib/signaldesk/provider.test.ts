import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  generateStructuredOutput,
  ProviderError,
  providerReadiness,
  readProviderConfig,
  type OpenAICompatibleConfig,
} from "./provider";

const outputSchema = z.object({ answer: z.string() }).strict();

const config: OpenAICompatibleConfig = {
  provider: "openai-compatible",
  apiKey: "test-only-key",
  model: "test-model",
  baseUrl: "https://provider.example/v1",
  timeoutMs: 1_000,
};

function providerEnv(values: Record<string, string> = {}): NodeJS.ProcessEnv {
  return { NODE_ENV: "test", ...values };
}

function completion(content: string | null, status = 200): Response {
  return new Response(JSON.stringify({
    choices: [{ message: { content } }],
    usage: { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 },
  }), { status, headers: { "Content-Type": "application/json" } });
}

/** A fetch mock that returns each reply once, in order (Response bodies are single-use). */
function replies(...items: Array<string | Response>) {
  const queue = [...items];
  const fetchMock = vi.fn<typeof fetch>(async () => {
    const next = queue.shift();
    if (next === undefined) throw new Error("Unexpected extra provider call");
    return typeof next === "string" ? completion(next) : next;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function sentBody(fetchMock: ReturnType<typeof replies>, call: number) {
  return JSON.parse(String(fetchMock.mock.calls[call]?.[1]?.body)) as {
    messages: Array<{ role: string; content: string }>;
    response_format?: { type: string };
    max_tokens?: number;
  };
}

function request() {
  return generateStructuredOutput({
    config,
    agentId: "test-agent",
    systemPrompt: "Return the requested object.",
    context: { signal: "synthetic" },
    schema: outputSchema,
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("provider configuration", () => {
  it("reports missing configuration without falling back to a secret or default key", () => {
    expect(readProviderConfig(providerEnv())).toBeNull();
    expect(providerReadiness(providerEnv())).toBe("missing");
  });

  it("normalizes a valid compatible endpoint and clamps its timeout", () => {
    expect(readProviderConfig(providerEnv({
      AI_PROVIDER: "openai-compatible",
      AI_API_KEY: "test-key",
      AI_MODEL: "test-model",
      AI_BASE_URL: "https://provider.example/v1/",
      AI_TIMEOUT_MS: "999999",
    }))).toMatchObject({
      provider: "openai-compatible",
      model: "test-model",
      baseUrl: "https://provider.example/v1",
      timeoutMs: 90_000,
    });
    expect(providerReadiness(providerEnv({ AI_API_KEY: "partial" }))).toBe("invalid");
  });

  it("reads output-token and response-format settings and rejects unknown formats", () => {
    const base = { AI_API_KEY: "test-key", AI_MODEL: "test-model" };
    expect(readProviderConfig(providerEnv(base))).toMatchObject({ maxOutputTokens: 3_000, responseFormat: "json_object" });
    expect(readProviderConfig(providerEnv({ ...base, AI_MAX_OUTPUT_TOKENS: "50", AI_RESPONSE_FORMAT: "JSON_SCHEMA" })))
      .toMatchObject({ maxOutputTokens: 500, responseFormat: "json_schema" });
    expect(() => readProviderConfig(providerEnv({ ...base, AI_RESPONSE_FORMAT: "xml" }))).toThrow(ProviderError);
  });

  it("rejects insecure remote URLs and URLs containing credentials or query data", () => {
    const base = { AI_API_KEY: "test-key", AI_MODEL: "test-model" };
    expect(() => readProviderConfig(providerEnv({ ...base, AI_BASE_URL: "http://provider.example/v1" }))).toThrow(ProviderError);
    expect(() => readProviderConfig(providerEnv({ ...base, AI_BASE_URL: "https://user:pass@provider.example/v1" }))).toThrow(ProviderError);
    expect(() => readProviderConfig(providerEnv({ ...base, AI_BASE_URL: "https://provider.example/v1?key=test" }))).toThrow(ProviderError);
  });
});

describe("structured provider responses", () => {
  it("parses a valid response and reports token usage", async () => {
    replies('{"answer":"ready"}');

    await expect(request()).resolves.toEqual({
      output: { answer: "ready" },
      usage: { inputTokens: 11, outputTokens: 7, totalTokens: 18 },
      repairAttempts: 0,
    });
  });

  it("sends the agent's JSON Schema so the model sees exact field names", async () => {
    const fetchMock = replies('{"answer":"ready"}');
    await request();

    const body = sentBody(fetchMock, 0);
    expect(body.messages[0]?.role).toBe("system");
    expect(body.messages[0]?.content).toContain("OUTPUT CONTRACT");
    expect(body.messages[0]?.content).toContain('"answer"');
    expect(body.messages[0]?.content).toContain('"additionalProperties":false');
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.max_tokens).toBe(3_000);
  });

  it("repairs one schema-invalid answer and sums usage across both calls", async () => {
    const fetchMock = replies('{"unexpected":"value"}', '{"answer":"fixed"}');

    await expect(request()).resolves.toEqual({
      output: { answer: "fixed" },
      usage: { inputTokens: 22, outputTokens: 14, totalTokens: 36 },
      repairAttempts: 1,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const repair = sentBody(fetchMock, 1);
    expect(repair.messages.map((message) => message.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(repair.messages[2]?.content).toBe('{"unexpected":"value"}');
    expect(repair.messages[3]?.content).toMatch(/repairRequest/);
    expect(repair.messages[3]?.content).toMatch(/answer/);
  });

  it("runs extra validation and repairs the problems it reports", async () => {
    const fetchMock = replies('{"answer":"LOG-999"}', '{"answer":"LOG-001"}');

    const result = await generateStructuredOutput({
      config,
      agentId: "test-agent",
      systemPrompt: "Return the requested object.",
      context: {},
      schema: outputSchema,
      validate: (output) => output.answer === "LOG-001" ? [] : ["Cite only LOG-001."],
    });
    expect(result).toMatchObject({ output: { answer: "LOG-001" }, repairAttempts: 1 });
    expect(sentBody(fetchMock, 1).messages[3]?.content).toContain("Cite only LOG-001.");
  });

  it("stops after one repair attempt", async () => {
    const fetchMock = replies('{"unexpected":"value"}', '{"still":"wrong"}');

    await expect(request()).rejects.toMatchObject({ code: "PROVIDER_RESPONSE_INVALID" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("explains a truncated answer in the repair request", async () => {
    const fetchMock = replies(
      new Response(JSON.stringify({ choices: [{ message: { content: '{"answer":"cut' }, finish_reason: "length" }] }), { status: 200 }),
      '{"answer":"short"}',
    );

    await expect(request()).resolves.toMatchObject({ output: { answer: "short" }, repairAttempts: 1 });
    expect(sentBody(fetchMock, 1).messages[3]?.content).toMatch(/cut off at the output limit/);
  });

  it.each([
    ["json_schema", "json_schema"],
    ["none", undefined],
  ] as const)("supports the %s response format", async (format, expectedType) => {
    const fetchMock = replies('{"answer":"ready"}');
    await generateStructuredOutput({
      config: { ...config, responseFormat: format },
      agentId: "test-agent",
      systemPrompt: "Return the requested object.",
      context: {},
      schema: outputSchema,
    });
    const body = sentBody(fetchMock, 0);
    if (expectedType) expect(body.response_format?.type).toBe(expectedType);
    else expect(body).not.toHaveProperty("response_format");
  });

  it("maps HTTP 429 to a safe provider error without returning the response body", async () => {
    replies(new Response("private provider detail", { status: 429 }));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(request()).rejects.toMatchObject({
      code: "PROVIDER_REQUEST_FAILED",
      message: "The configured AI provider returned HTTP 429.",
    });
  });

  it("points a rejected request at model settings without echoing the provider body", async () => {
    replies(new Response('{"error":{"message":"Unsupported parameter: max_tokens"}}', { status: 400 }));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const error = await request().catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "PROVIDER_REQUEST_FAILED" });
    expect((error as Error).message).toMatch(/HTTP 400/);
    expect((error as Error).message).not.toMatch(/max_tokens/);
    expect(String(log.mock.calls[0]?.[0])).toMatch(/Unsupported parameter/);
  });

  it.each([
    ["invalid JSON", "not json"],
    ["schema-invalid JSON", '{"unexpected":"value"}'],
  ])("rejects %s model output after the bounded repair", async (_label, content) => {
    const fetchMock = replies(content, content);
    await expect(request()).rejects.toMatchObject({ code: "PROVIDER_RESPONSE_INVALID" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects an unexpected provider envelope", async () => {
    replies(new Response('{"choices":[]}', {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));
    await expect(request()).rejects.toMatchObject({ code: "PROVIDER_RESPONSE_INVALID" });
  });

  it("maps a timed-out request to a bounded timeout error", async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal as AbortSignal;
        const rejectFromSignal = () => reject(signal.reason);
        signal.addEventListener("abort", rejectFromSignal, { once: true });
        if (signal.aborted) rejectFromSignal();
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateStructuredOutput({
      config: { ...config, timeoutMs: 5 },
      agentId: "test-agent",
      systemPrompt: "Return the requested object.",
      context: {},
      schema: outputSchema,
    })).rejects.toMatchObject({ code: "PROVIDER_TIMEOUT" });
  });
});
