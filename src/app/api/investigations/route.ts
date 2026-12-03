import { InvestigationInputSchema, providerReadiness, runInvestigation, type InvestigationEvent } from "@/lib/signaldesk";
import { isSupabaseConfigured, getWorkspaceContext } from "@/lib/db/supabase";
import { persistInvestigation } from "@/lib/db/persist-investigation";
import { checkRateLimit } from "@/lib/rate-limit";
import { hasValidWriteOrigin } from "@/lib/security/origin";
import { consumeDailyModelRun, hasValidAiAccessCode } from "@/lib/security/ai-access";

// A model-backed run makes 7-9 sequential calls; allow it to finish on hosts
// whose default function limit is shorter.
export const maxDuration = 300;

function frame(value: unknown): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(value)}\n\n`);
}

export async function POST(request: Request) {
  if (!hasValidWriteOrigin(request)) return Response.json({ error: { code: "INVALID_ORIGIN", message: "This request origin is not allowed." } }, { status: 403 });
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return Response.json({ error: { code: "INVALID_CONTENT_TYPE", message: "Send the investigation as JSON." } }, { status: 415 });
  }
  const limit = checkRateLimit(request, "investigations", 6);
  if (!limit.allowed) {
    return Response.json(
      { error: { code: "RATE_LIMITED", message: "Too many investigations. Please wait and try again." } },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: { code: "INVALID_JSON", message: "The investigation request must contain valid JSON." } }, { status: 400 });
  }
  const parsed = InvestigationInputSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: { code: "INVALID_INPUT", message: "Check the required incident fields and input length limits.", issues: parsed.error.issues.map((issue) => ({ path: issue.path, code: issue.code })) } }, { status: 400 });
  }

  // Cost guards apply only when this request would call the model.
  const usesModel = parsed.data.mode !== "demo" && providerReadiness() === "configured";
  if (usesModel && !hasValidAiAccessCode(request)) {
    return Response.json({ error: { code: "AI_ACCESS_CODE_REQUIRED", message: "Live AI on this deployment needs an access code. Enter it, or choose Demo only." } }, { status: 401 });
  }
  if (usesModel) {
    const budget = consumeDailyModelRun();
    if (!budget.allowed) {
      return Response.json({ error: { code: "AI_DAILY_LIMIT_REACHED", message: `Today's live AI budget of ${budget.limit} ${budget.limit === 1 ? "investigation" : "investigations"} is used up. Demo mode is still available.` } }, { status: 429 });
    }
  }

  const context = isSupabaseConfigured() ? await getWorkspaceContext() : null;
  if (context && !context.ok) {
    return Response.json({ error: { code: context.error.code, message: context.error.message } }, { status: context.error.code === "unauthenticated" ? 401 : 503 });
  }

  const input = { ...parsed.data, incidentId: undefined };
  const investigationAbort = new AbortController();
  const abortFromRequest = () => investigationAbort.abort(request.signal.reason);
  if (request.signal.aborted) abortFromRequest();
  else request.signal.addEventListener("abort", abortFromRequest, { once: true });
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (value: unknown) => {
        if (!cancelled) {
          try { controller.enqueue(frame(value)); } catch { cancelled = true; }
        }
      };
      const events: InvestigationEvent[] = [];
      try {
        const result = await runInvestigation(input, {
          mode: input.mode,
          signal: investigationAbort.signal,
          onEvent(event) {
            events.push(event);
            send({ type: "progress", event });
          },
        });
        // A finished report is never thrown away because the workspace save
        // failed: the browser keeps its copy and shows this warning.
        let persistence: { saved: boolean; message?: string } | undefined;
        if (context?.ok) {
          try {
            await persistInvestigation(context, result, events);
            persistence = { saved: true };
          } catch {
            persistence = { saved: false, message: "The report finished, but it could not be saved to your workspace. This browser kept a copy; export it if you need to share it." };
          }
        }
        send({ type: "complete", result, persistence });
        if (!cancelled) controller.close();
      } catch (error) {
        const code = error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : "INVESTIGATION_FAILED";
        const message = error instanceof Error && error.message.length < 500
          ? error.message
          : "The investigation could not complete safely. Review the input and try again.";
        send({ type: "error", code, message });
        if (!cancelled) controller.close();
      } finally {
        request.signal.removeEventListener("abort", abortFromRequest);
      }
    },
    cancel() {
      cancelled = true;
      investigationAbort.abort(new DOMException("Client cancelled the investigation", "AbortError"));
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
