import type { InvestigationEvent, InvestigationResult } from "@/lib/signaldesk";
import { reportMarkdown } from "@/lib/report-format";

const roleName = {
  intake: "intake",
  severity: "severity",
  diagnostics: "diagnosis",
  knowledge: "retrieval",
  resolution: "resolution",
  reviewer: "reviewer",
  report: "report",
} as const;

/**
 * Converts free text to a value a Postgres `timestamptz` column accepts, or
 * null. Only full dates count: a time-only log stamp like `12:03:44`, or text
 * such as "around 3pm", would make the whole save fail.
 */
export function toTimestamptz(value: string | undefined | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}(?:$|[T ]\d{2}:\d{2})/.test(trimmed)) return null;
  const parsed = Date.parse(trimmed.replace(" ", "T"));
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

/**
 * The single JSON document `public.persist_investigation` writes in one
 * transaction. Workspace and author come from the authenticated session on
 * the database side; the payload's workspace ID is checked there too.
 */
export function buildPersistencePayload(
  workspaceId: string,
  result: InvestigationResult,
  events: readonly InvestigationEvent[],
  env: NodeJS.ProcessEnv = process.env,
) {
  const incident = result.sanitizedIncident;
  const eventOutputs = new Map<string, unknown>();
  for (const event of events) {
    if (event.type === "agent.completed") eventOutputs.set(`${event.agentId}:${event.attempt}`, event.output);
  }

  return {
    workspace_id: workspaceId,
    incident: {
      id: result.incidentId,
      title: incident.title,
      description: incident.description,
      affected_service: incident.service ?? "",
      environment: incident.environment,
      incident_at: toTimestamptz(incident.occurredAt),
      business_impact: incident.businessImpact ?? null,
      additional_context: incident.context ?? null,
      status: result.status === "needs_human_review" || result.review.status !== "PASS" ? "needs_review" : "investigating",
      severity: result.severity.severity,
      source_mode: result.mode === "demo" ? "demo" : "ai",
      summary: result.report.executiveSummary,
    },
    agent_runs: result.agentRuns.map((run) => ({
      agent_role: roleName[run.agentId],
      status: run.status === "completed" ? "succeeded" : "failed",
      attempt: run.attempt,
      provider: run.mode === "demo" ? "deterministic_demo" : env.AI_PROVIDER || "openai-compatible",
      model: run.mode === "demo" ? "rules-v1" : env.AI_MODEL || null,
      started_at: toTimestamptz(run.startedAt),
      completed_at: toTimestamptz(run.completedAt),
      duration_ms: run.durationMs,
      input_tokens: run.usage?.inputTokens ?? null,
      output_tokens: run.usage?.outputTokens ?? null,
      output: eventOutputs.get(`${run.agentId}:${run.attempt}`) ?? {},
      error_code: run.errorCode ?? null,
    })),
    evidence_items: result.evidence.map((item) => ({
      evidence_id: item.id,
      kind: item.sourceType === "metadata" ? "incident_metadata" : item.sourceType,
      source_title: item.sourceLabel,
      excerpt: item.excerpt,
      occurred_at: toTimestamptz(item.timestamp),
      metadata: { sourceId: item.sourceId, lineNumber: item.lineNumber ?? null, rawTimestamp: item.timestamp ?? null },
    })),
    incident_logs: result.evidence
      .filter((item) => item.sourceType === "log" && item.lineNumber)
      .map((item) => ({
        evidence_id: item.id,
        line_number: item.lineNumber,
        occurred_at: toTimestamptz(item.timestamp),
        content: item.excerpt,
      })),
    diagnostic_hypotheses: result.diagnostics.hypotheses.map((item, index) => ({
      rank: index + 1,
      title: item.title,
      explanation: item.explanation,
      confidence: item.confidence,
      supporting_evidence_ids: item.supportingEvidenceRefs,
      contradicting_evidence_ids: item.contradictingEvidenceRefs,
      diagnostic_checks: item.additionalChecks,
    })),
    remediation_steps: result.resolution.actions.map((item, index) => ({
      step_number: index + 1,
      title: item.title,
      explanation: item.explanation,
      priority: item.priority === "immediate" ? "critical" : item.priority === "normal" ? "medium" : item.priority,
      risk_level: item.risk,
      prerequisites: item.prerequisites,
      procedure: item.procedure.join("\n"),
      verification_steps: item.verification,
      rollback_procedure: item.rollback.join("\n"),
      required_permissions: item.requiredPermissions,
    })),
    report: {
      // The complete, already-sanitized result lets the detail view rebuild
      // the agent trace without storing raw request input.
      report: result,
      markdown: reportMarkdown(result),
      mode: result.mode === "demo" ? "demo" : "ai",
    },
    audit_details: {
      mode: result.mode,
      status: result.status,
      reviewerStatus: result.review.status,
      eventCount: events.length,
      instructionFlags: result.guardrails?.instructionLikeEvidence.length ?? 0,
    },
  };
}

export type PersistencePayload = ReturnType<typeof buildPersistencePayload>;
