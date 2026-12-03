import { z } from "zod";
import { redactSecrets } from "./redaction";

export type ProviderName = "openai" | "openai-compatible";

/**
 * How the request asks for JSON. `json_object` works with most
 * OpenAI-compatible servers; `json_schema` also sends the agent schema in the
 * provider's structured-output field; `none` omits response_format for servers
 * that reject it. The schema is always included in the system prompt.
 */
export type ResponseFormatMode = "json_object" | "json_schema" | "none";

export interface OpenAICompatibleConfig {
  provider: ProviderName;
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
  maxOutputTokens?: number;
  responseFormat?: ResponseFormatMode;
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

  const tokensCandidate = Number(env.AI_MAX_OUTPUT_TOKENS ?? DEFAULT_MAX_OUTPUT_TOKENS);
  const maxOutputTokens = Number.isFinite(tokensCandidate)
    ? Math.min(Math.max(Math.floor(tokensCandidate), 500), 16_000)
    : DEFAULT_MAX_OUTPUT_TOKENS;

  const formatInput = env.AI_RESPONSE_FORMAT?.trim().toLowerCase() || "json_object";
  if (formatInput !== "json_object" && formatInput !== "json_schema" && formatInput !== "none") {
    throw new ProviderError(
      "PROVIDER_CONFIGURATION_INVALID",
      "AI_RESPONSE_FORMAT must be json_object, json_schema, or none.",
    );
  }

  return {
    provider,
    apiKey,
    model,
    baseUrl: parsedUrl.toString().replace(/\/$/, ""),
    timeoutMs,
    maxOutputTokens,
    responseFormat: formatInput,
  };
}

const DEFAULT_MAX_OUTPUT_TOKENS = 3_000;
/** One extra call per agent at most: enough to fix a field name, never an open-ended loop. */
export const MAX_OUTPUT_REPAIR_ATTEMPTS = 1;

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
          finish_reason: z.string().nullable().optional(),
        }).passthrough(),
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

const schemaTextCache = new WeakMap<z.ZodType, object | null>();

/** The agent's output contract as JSON Schema, so the model sees exact field names and enums. */
export function outputJsonSchema(schema: z.ZodType): object | null {
  if (schemaTextCache.has(schema)) return schemaTextCache.get(schema) ?? null;
  let converted: object | null;
  try {
    const { $schema: _ignored, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
    void _ignored;
    converted = rest;
  } catch {
    converted = null;
  }
  schemaTextCache.set(schema, converted);
  return converted;
}

function contractInstruction(schema: z.ZodType): string {
  const jsonSchema = outputJsonSchema(schema);
  if (!jsonSchema) return "Return one JSON object for the requested agent contract.";
  return [
    "OUTPUT CONTRACT:",
    "Return exactly one JSON object that validates against this JSON Schema.",
    "Use these property names exactly, include every required property, respect enum and const values, and add no other properties.",
    JSON.stringify(jsonSchema),
  ].join("\n");
}

class OutputRejected extends Error {
  constructor(readonly problems: string[], options?: ErrorOptions) {
    super(problems.join("; "), options);
  }
}

function parseContent(content: string, truncated: boolean): unknown {
  const trimmed = content.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(unfenced) as unknown;
  } catch (error) {
    throw new OutputRejected([
      truncated
        ? "The previous response was cut off at the output limit. Return a shorter but complete JSON object."
        : "The previous response was not valid JSON. Return only one JSON object, without prose or code fences.",
    ], { cause: error });
  }
}

function issueList(error: z.ZodError): string[] {
  return error.issues.slice(0, 12).map((issue) => {
    const path = issue.path.length ? issue.path.map(String).join(".") : "(root)";
    return `${path}: ${issue.message}`;
  });
}

export interface StructuredCompletionOptions<TSchema extends z.ZodType> {
  config: OpenAICompatibleConfig;
  agentId: string;
  systemPrompt: string;
  context: unknown;
  schema: TSchema;
  signal?: AbortSignal;
  /**
   * Extra checks on a schema-valid output (for example, citation IDs). Return
   * the problems found; an empty list accepts the output. Problems trigger the
   * bounded repair request.
   */
  validate?: (output: z.output<TSchema>) => string[];
}

export interface StructuredCompletionResult<T> {
  output: T;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
  /** Extra calls made to fix an invalid output (0 when the first answer was valid). */
  repairAttempts: number;
}

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

function responseFormat(
  config: OpenAICompatibleConfig,
  agentId: string,
  schema: z.ZodType,
): Record<string, unknown> | undefined {
  const mode = config.responseFormat ?? "json_object";
  if (mode === "none") return undefined;
  const jsonSchema = mode === "json_schema" ? outputJsonSchema(schema) : null;
  if (jsonSchema) {
    return {
      type: "json_schema",
      json_schema: { name: `${agentId.replace(/[^a-zA-Z0-9_-]/g, "_")}_output`, schema: jsonSchema, strict: false },
    };
  }
  return { type: "json_object" };
}

async function requestCompletion(
  options: StructuredCompletionOptions<z.ZodType>,
  messages: ChatMessage[],
): Promise<{ content: string | null; truncated: boolean; usage?: z.infer<typeof CompletionEnvelopeSchema>["usage"] }> {
  const timeoutSignal = AbortSignal.timeout(options.config.timeoutMs);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeoutSignal])
    : timeoutSignal;
  const format = responseFormat(options.config, options.agentId, options.schema);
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
        max_tokens: options.config.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
        ...(format ? { response_format: format } : {}),
        messages,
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
    // The provider's explanation stays in server logs (redacted); the client
    // only receives the status so provider internals never reach the browser.
    try {
      const detail = redactSecrets((await response.text()).slice(0, 600)).text;
      console.error(`[signaldesk] ${options.agentId} provider HTTP ${response.status}: ${detail}`);
    } catch {
      // The status code alone is enough for the client error.
    }
    throw new ProviderError(
      "PROVIDER_REQUEST_FAILED",
      response.status === 400
        ? "The configured AI provider rejected the request (HTTP 400). Check AI_MODEL and AI_RESPONSE_FORMAT; the server log has the provider's reason."
        : `The configured AI provider returned HTTP ${response.status}.`,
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

  const choice = envelope.choices[0];
  return {
    content: choice?.message.content ?? null,
    truncated: choice?.finish_reason === "length",
    usage: envelope.usage,
  };
}

export async function generateStructuredOutput<TSchema extends z.ZodType>(
  options: StructuredCompletionOptions<TSchema>,
): Promise<StructuredCompletionResult<z.output<TSchema>>> {
  const messages: ChatMessage[] = [
    { role: "system", content: `${options.systemPrompt}\n\n${contractInstruction(options.schema)}` },
    {
      role: "user",
      content: JSON.stringify({ agent: options.agentId, context: options.context }),
    },
  ];
  const totals = { inputTokens: 0, outputTokens: 0, totalTokens: 0, reported: false };
  let lastProblems: string[] = [];
  let lastCause: unknown;

  for (let attempt = 0; attempt <= MAX_OUTPUT_REPAIR_ATTEMPTS; attempt += 1) {
    const completion = await requestCompletion(options as StructuredCompletionOptions<z.ZodType>, messages);
    if (completion.usage) {
      totals.reported = true;
      totals.inputTokens += completion.usage.prompt_tokens ?? 0;
      totals.outputTokens += completion.usage.completion_tokens ?? 0;
      totals.totalTokens += completion.usage.total_tokens ?? 0;
    }

    try {
      if (!completion.content) throw new OutputRejected(["The previous response was empty. Return the JSON object."]);
      const parsed = options.schema.safeParse(parseContent(completion.content, completion.truncated));
      if (!parsed.success) throw new OutputRejected(issueList(parsed.error), { cause: parsed.error });
      const problems = options.validate?.(parsed.data) ?? [];
      if (problems.length > 0) throw new OutputRejected(problems.slice(0, 12));
      return {
        output: parsed.data,
        usage: totals.reported
          ? { inputTokens: totals.inputTokens, outputTokens: totals.outputTokens, totalTokens: totals.totalTokens }
          : undefined,
        repairAttempts: attempt,
      };
    } catch (error) {
      if (!(error instanceof OutputRejected)) throw error;
      lastProblems = error.problems;
      lastCause = error.cause ?? error;
      if (attempt >= MAX_OUTPUT_REPAIR_ATTEMPTS) break;
      messages.push(
        { role: "assistant", content: (completion.content ?? "").slice(0, 12_000) },
        {
          role: "user",
          content: JSON.stringify({
            repairRequest: true,
            problems: error.problems,
            instruction:
              "Your previous output was rejected for the problems listed. Return the complete corrected JSON object only. Follow the output contract and cite only evidence IDs supplied in the context.",
          }),
        },
      );
    }
  }

  throw new ProviderError(
    "PROVIDER_RESPONSE_INVALID",
    `The ${options.agentId} agent response did not match its required contract after ${MAX_OUTPUT_REPAIR_ATTEMPTS} repair attempt. ${lastProblems.slice(0, 3).join("; ")}`.slice(0, 480),
    { cause: lastCause },
  );
}
