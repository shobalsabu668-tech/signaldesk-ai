import "server-only";
import type { WorkspaceContext } from "./supabase";
import type { InvestigationEvent, InvestigationResult } from "@/lib/signaldesk";
import { buildPersistencePayload } from "./persistence-payload";

/**
 * Saves the orchestrator's sanitized result in one database transaction
 * (`public.persist_investigation`, run with the user's own RLS permissions):
 * either every table is written or none is.
 */
export async function persistInvestigation(
  context: WorkspaceContext,
  result: InvestigationResult,
  events: InvestigationEvent[],
): Promise<void> {
  const payload = buildPersistencePayload(context.workspaceId, result, events);
  const { error } = await context.client.rpc("persist_investigation", { payload });
  if (error) {
    console.error(`[signaldesk] workspace save failed (${error.code ?? "unknown"}): ${error.message.slice(0, 200)}`);
    throw new Error("The investigation could not be saved to the workspace.");
  }
}
