import type {
  InvestigationEvent,
  InvestigationInput,
  InvestigationResult,
  RunbookInput,
} from "@/lib/signaldesk/contracts";

export type IncidentStatus = InvestigationResult["status"] | "running" | "failed";

export interface IncidentRecord {
  id: string;
  title: string;
  description: string;
  service?: string;
  environment: InvestigationInput["environment"];
  occurredAt?: string;
  createdAt: string;
  updatedAt: string;
  status: IncidentStatus;
  mode?: InvestigationResult["mode"];
  result?: InvestigationResult;
  progressEvents?: InvestigationEvent[];
  failureMessage?: string;
  planApprovedAt?: string;
  /** Set when the report finished but the workspace (Supabase) copy could not be saved. */
  persistenceWarning?: string;
  /** Severity from a workspace list row, which carries no full result. */
  severity?: string;
}

export interface StoredRunbook extends RunbookInput {
  createdAt: string;
  updatedAt: string;
  source: "builtin" | "uploaded";
}

export function createIncidentRecord(
  input: InvestigationInput,
  result: InvestigationResult,
  previousEvents: InvestigationEvent[] = [],
): IncidentRecord {
  const now = new Date().toISOString();
  return {
    id: result.incidentId,
    title: result.sanitizedIncident.title,
    description: result.sanitizedIncident.description,
    service: result.sanitizedIncident.service,
    environment: result.sanitizedIncident.environment,
    occurredAt: result.sanitizedIncident.occurredAt,
    createdAt: now,
    updatedAt: now,
    status: result.status,
    mode: result.mode,
    result,
    progressEvents: previousEvents,
  };
}

export function updateIncidentProgress(
  current: IncidentRecord | undefined,
  input: InvestigationInput,
  event: InvestigationEvent,
  incidentId: string,
): IncidentRecord {
  const now = new Date().toISOString();
  const next: IncidentRecord = current ?? {
    id: incidentId,
    title: input.title,
    description: input.description,
    service: input.service,
    environment: input.environment,
    occurredAt: input.occurredAt,
    createdAt: now,
    updatedAt: now,
    status: "running",
    progressEvents: [],
  };
  return {
    ...next,
    updatedAt: now,
    progressEvents: [...(next.progressEvents ?? []), event],
    status: event.type === "investigation.completed"
      ? event.status
      : event.type === "investigation.error"
        ? "failed"
        : next.status,
    mode: "mode" in event ? event.mode : next.mode,
    failureMessage: event.type === "investigation.error" ? event.message : next.failureMessage,
  };
}
