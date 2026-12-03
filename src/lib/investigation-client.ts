import type { InvestigationEvent, InvestigationInput, InvestigationResult } from "@/lib/signaldesk";

export type InvestigationStreamMessage =
  | { type: "progress"; event: InvestigationEvent }
  | { type: "complete"; result: InvestigationResult; persistence?: PersistenceStatus }
  | { type: "error"; code: string; message: string };

export type PersistenceStatus = { saved: boolean; message?: string };

type StreamHandlers = {
  onEvent: (event: InvestigationEvent) => void;
  signal?: AbortSignal;
  /** Shared code a public deployment may require for live-model runs. */
  accessCode?: string;
  /** Called when a signed-in workspace save succeeded or failed. */
  onPersistence?: (status: PersistenceStatus) => void;
};

function parseMessage(data: string): InvestigationStreamMessage | null {
  try {
    const parsed: unknown = JSON.parse(data);
    if (typeof parsed !== "object" || parsed === null || !("type" in parsed)) return null;
    const message = parsed as InvestigationStreamMessage;
    if (message.type === "progress" || message.type === "complete" || message.type === "error") return message;
    return null;
  } catch {
    return null;
  }
}

function readSseData(frame: string): string | null {
  const lines = frame.split(/\r?\n/);
  const data = lines.filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart());
  return data.length > 0 ? data.join("\n") : null;
}

export async function streamInvestigation(
  input: InvestigationInput,
  handlers: StreamHandlers,
): Promise<InvestigationResult> {
  const response = await fetch("/api/investigations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      ...(handlers.accessCode?.trim() ? { "x-signaldesk-access-code": handlers.accessCode.trim() } : {}),
    },
    body: JSON.stringify(input),
    signal: handlers.signal,
  });

  if (!response.ok) {
    let message = `Investigation request failed (${response.status}).`;
    try {
      const body: unknown = await response.json();
      if (typeof body === "object" && body !== null && "error" in body) {
        const error = body.error;
        if (typeof error === "string") message = error;
        else if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") message = error.message;
      }
    } catch {
      // Keep the safe status-based message when the response is not JSON.
    }
    throw new Error(message);
  }

  if (!response.body) throw new Error("The investigation stream did not start. Please try again.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: InvestigationResult | undefined;

  const consumeFrame = (frame: string) => {
    const data = readSseData(frame);
    if (!data) return;
    const message = parseMessage(data);
    if (!message) return;
    if (message.type === "progress") handlers.onEvent(message.event);
    else if (message.type === "complete") {
      finalResult = message.result;
      if (message.persistence) handlers.onPersistence?.(message.persistence);
    }
    else throw new Error(message.message || "The investigation could not be completed.");
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf("\n\n");
      while (boundary >= 0) {
        consumeFrame(buffer.slice(0, boundary));
        buffer = buffer.slice(boundary + 2);
        boundary = buffer.indexOf("\n\n");
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) consumeFrame(buffer);
  } finally {
    reader.releaseLock();
  }

  if (!finalResult) throw new Error("The investigation ended before a report was returned.");
  return finalResult;
}
