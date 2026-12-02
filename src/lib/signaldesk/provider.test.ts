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

  it("rejects insecure remote URLs and URLs containing credentials or query data", () => {
    const base = { AI_API_KEY: "test-key", AI_MODEL: "test-model" };
    expect(() => readProviderConfig(providerEnv({ ...base, AI_BASE_URL: "http://provider.example/v1" }))).toThrow(ProviderError);
    expect(() => readProviderConfig(providerEnv({ ...base, AI_BASE_URL: "https://user:pass@provider.example/v1" }))).toThrow(ProviderError);
    expect(() => readProviderConfig(providerEnv({ ...base, AI_BASE_URL: "https://provider.example/v1?key=test" }))).toThrow(ProviderError);
  });
});

describe("structured provider responses", () => {
  it("parses a valid response and reports token usage", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(completion('{"answer":"ready"}')));

    await expect(request()).resolves.toEqual({
      output: { answer: "ready" },
      usage: { inputTokens: 11, outputTokens: 7, totalTokens: 18 },
    });
  });

  it("maps HTTP 429 to a safe provider error without returning the response body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("private provider detail", { status: 429 })));

    await expect(request()).rejects.toMatchObject({
      code: "PROVIDER_REQUEST_FAILED",
      message: "The configured AI provider returned HTTP 429.",
    });
  });

  it.each([
    ["invalid JSON", "not json"],
    ["schema-invalid JSON", '{"unexpected":"value"}'],
  ])("rejects %s model output", async (_label, content) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(completion(content)));
    await expect(request()).rejects.toMatchObject({ code: "PROVIDER_RESPONSE_INVALID" });
  });

  it("rejects an unexpected provider envelope", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"choices":[]}', {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })));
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
