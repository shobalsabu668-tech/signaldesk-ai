import { z } from "zod";

export type ProviderName = "openai" | "openai-compatible";

export interface OpenAICompatibleConfig {
  provider: ProviderName;
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
}

export class ProviderError extends Error {
  readonly code:
    | "PROVIDER_NOT_CONFIGURED"
    | "PROVIDER_CONFIGURATION_INVALID"
    | "PROVIDER_TIMEOUT"
    | "PROVIDER_REQUEST_FAILED"
    | "PROVIDER_RESPONSE_INVALID";

  constructor(
    code: ProviderError["code"],
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ProviderError";
    this.code = code;
  }
}

export function readProviderConfig(
  env: NodeJS.ProcessEnv = process.env,
): OpenAICompatibleConfig | null {
  const providerInput = env.AI_PROVIDER?.trim().toLowerCase();
  const apiKey = env.AI_API_KEY?.trim();
  const model = env.AI_MODEL?.trim();
  const baseUrlInput = env.AI_BASE_URL?.trim();
  const hasAnySetting = Boolean(providerInput || apiKey || model || baseUrlInput);

  if (!hasAnySetting) return null;

  const provider: ProviderName | undefined = providerInput
    ? providerInput === "openai" || providerInput === "openai-compatible"
      ? providerInput
      : undefined
    : baseUrlInput
      ? "openai-compatible"
      : "openai";

  if (!provider || !apiKey || !model) {
    throw new ProviderError(
      "PROVIDER_CONFIGURATION_INVALID",
      "AI provider settings are incomplete or unsupported. Configure AI_PROVIDER, AI_API_KEY, AI_MODEL, and AI_BASE_URL when required.",
    );
  }

  const baseUrl = baseUrlInput || (provider === "openai" ? "https://api.openai.com/v1" : "");
  if (!baseUrl) {
    throw new ProviderError(
      "PROVIDER_CONFIGURATION_INVALID",
      "AI_BASE_URL is required for an OpenAI-compatible provider.",
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(baseUrl);
  } catch {
    throw new ProviderError(
      "PROVIDER_CONFIGURATION_INVALID",
      "AI_BASE_URL must be a valid HTTPS URL (localhost may use HTTP for development).",
    );
  }

  const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
  if (parsedUrl.protocol !== "https:" && !(parsedUrl.protocol === "http:" && localHosts.has(parsedUrl.hostname))) {
    throw new ProviderError(
      "PROVIDER_CONFIGURATION_INVALID",
      "AI_BASE_URL must use HTTPS except for a local development server.",
    );
  }
  if (parsedUrl.username || parsedUrl.password || parsedUrl.search || parsedUrl.hash) {
    throw new ProviderError(
      "PROVIDER_CONFIGURATION_INVALID",
      "AI_BASE_URL must not contain credentials, query parameters, or a fragment.",
    );
  }

  const timeoutCandidate = Number(env.AI_TIMEOUT_MS ?? 45_000);
  const timeoutMs = Number.isFinite(timeoutCandidate)
    ? Math.min(Math.max(Math.floor(timeoutCandidate), 1_000), 90_000)
    : 45_000;

  return {
    provider,
    apiKey,
    model,
    baseUrl: parsedUrl.toString().replace(/\/$/, ""),
    timeoutMs,
  };
}

export function providerReadiness(env: NodeJS.ProcessEnv = process.env): "configured" | "missing" | "invalid" {
  try {
    return readProviderConfig(env) ? "configured" : "missing";
  } catch {
    return "invalid";
  }
}

function completionUrl(baseUrl: string): string {
  const url = new URL(baseUrl);
  const normalizedPath = url.pathname.replace(/\/+$/, "");
  url.pathname = normalizedPath.endsWith("/chat/completions")
    ? normalizedPath
    : `${normalizedPath}/chat/completions`;
  return url.toString();
}

const CompletionEnvelopeSchema = z
  .object({
    choices: z
      .array(
        z.object({
          message: z.object({ content: z.string().nullable() }).passthrough(),
        }),
      )
      .min(1),
    usage: z
      .object({
        prompt_tokens: z.number().int().nonnegative().optional(),
        completion_tokens: z.number().int().nonnegative().optional(),
        total_tokens: z.number().int().nonnegative().optional(),
      })
      .optional(),
  })
  .passthrough();

function parseContent(content: string): unknown {
  const trimmed = content.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(unfenced) as unknown;
  } catch (error) {
    throw new ProviderError(
      "PROVIDER_RESPONSE_INVALID",
      "The model did not return valid JSON for the requested agent contract.",
      { cause: error },
    );
  }
}

export interface StructuredCompletionOptions<TSchema extends z.ZodType> {
  config: OpenAICompatibleConfig;
  agentId: string;
  systemPrompt: string;
  context: unknown;
  schema: TSchema;
  signal?: AbortSignal;
}

export interface StructuredCompletionResult<T> {
  output: T;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
}

export async function generateStructuredOutput<TSchema extends z.ZodType>(
  options: StructuredCompletionOptions<TSchema>,
): Promise<StructuredCompletionResult<z.output<TSchema>>> {
  const timeoutSignal = AbortSignal.timeout(options.config.timeoutMs);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeoutSignal])
    : timeoutSignal;
  let response: Response;

  try {
    response = await fetch(completionUrl(options.config.baseUrl), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: options.config.model,
        temperature: 0.1,
        max_tokens: 2_500,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: options.systemPrompt },
          {
            role: "user",
            content: JSON.stringify({ agent: options.agentId, context: options.context }),
          },
        ],
      }),
      signal,
      cache: "no-store",
    });
  } catch (error) {
    if (signal.aborted) {
      const timedOut = !options.signal?.aborted;
      throw new ProviderError(
        timedOut ? "PROVIDER_TIMEOUT" : "PROVIDER_REQUEST_FAILED",
        timedOut
          ? "The model request timed out. Try again with a smaller incident or shorter logs."
          : "The model request was cancelled.",
        { cause: error },
      );
    }
    throw new ProviderError(
      "PROVIDER_REQUEST_FAILED",
      "Could not reach the configured AI provider.",
      { cause: error },
    );
  }

  if (!response.ok) {
    throw new ProviderError(
      "PROVIDER_REQUEST_FAILED",
      `The configured AI provider returned HTTP ${response.status}.`,
    );
  }

  let envelope: z.infer<typeof CompletionEnvelopeSchema>;
  try {
    envelope = CompletionEnvelopeSchema.parse(await response.json());
  } catch (error) {
    throw new ProviderError(
      "PROVIDER_RESPONSE_INVALID",
      "The configured AI provider returned an unexpected response shape.",
      { cause: error },
    );
  }

  const content = envelope.choices[0]?.message.content;
  if (!content) {
    throw new ProviderError(
      "PROVIDER_RESPONSE_INVALID",
      "The configured AI provider returned an empty agent response.",
    );
  }

  const parsed = options.schema.safeParse(parseContent(content));
  if (!parsed.success) {
    throw new ProviderError(
      "PROVIDER_RESPONSE_INVALID",
      `The ${options.agentId} agent response did not match its required schema.`,
      { cause: parsed.error },
    );
  }

  const usage = envelope.usage
    ? {
        inputTokens: envelope.usage.prompt_tokens,
        outputTokens: envelope.usage.completion_tokens,
        totalTokens: envelope.usage.total_tokens,
      }
    : undefined;

  return { output: parsed.data, usage };
}
