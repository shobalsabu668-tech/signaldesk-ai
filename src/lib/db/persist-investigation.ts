import "server-only";
import type { WorkspaceContext } from "./supabase";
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

/** Saves only the orchestrator's sanitized result through the authenticated RLS client. */
export async function persistInvestigation(
  context: WorkspaceContext,
  result: InvestigationResult,
  events: InvestigationEvent[],
): Promise<void> {
  const { client, user, workspaceId } = context;
  const incident = result.sanitizedIncident;
  const reportText = reportMarkdown(result);
  const { error: incidentError } = await client.from("incidents").insert({
    id: result.incidentId,
    workspace_id: workspaceId,
    title: incident.title,
    description: incident.description,
    affected_service: incident.service ?? "",
    environment: incident.environment,
    incident_at: incident.occurredAt || null,
    business_impact: incident.businessImpact ?? null,
    additional_context: incident.context ?? null,
    status: result.status === "needs_human_review" || result.review.status !== "PASS" ? "needs_review" : "investigating",
    severity: result.severity.severity,
    source_mode: result.mode === "demo" ? "demo" : "ai",
    summary: result.report.executiveSummary,
    created_by: user.id,
  });
  if (incidentError) throw new Error("The investigation could not be saved to the workspace.");

  const eventOutputs = new Map<string, unknown>();
  for (const event of events) {
    if (event.type === "agent.completed") eventOutputs.set(`${event.agentId}:${event.attempt}`, event.output);
  }

  const runRows = result.agentRuns.map((run) => ({
    incident_id: result.incidentId,
    workspace_id: workspaceId,
    agent_role: roleName[run.agentId],
    status: run.status === "completed" ? "succeeded" : "failed",
    attempt: run.attempt,
    provider: run.mode === "demo" ? "deterministic_demo" : process.env.AI_PROVIDER || "openai-compatible",
    model: run.mode === "demo" ? "rules-v1" : process.env.AI_MODEL || null,
    started_at: run.startedAt,
    completed_at: run.completedAt,
    duration_ms: run.durationMs,
    input_tokens: run.usage?.inputTokens ?? null,
    output_tokens: run.usage?.outputTokens ?? null,
    output: eventOutputs.get(`${run.agentId}:${run.attempt}`) ?? {},
    error_code: run.errorCode ?? null,
  }));
  const { data: savedRuns, error: runsError } = await client
    .from("agent_runs")
    .insert(runRows)
    .select("id, agent_role, attempt");
  if (runsError || !savedRuns) throw new Error("Agent run details could not be saved.");

  const evidenceRows = result.evidence.map((item) => ({
    incident_id: result.incidentId,
    workspace_id: workspaceId,
    evidence_id: item.id,
    kind: item.sourceType === "metadata" ? "incident_metadata" : item.sourceType,
    source_title: item.sourceLabel,
    excerpt: item.excerpt,
    occurred_at: item.timestamp || null,
    metadata: { sourceId: item.sourceId, lineNumber: item.lineNumber ?? null },
  }));
  if (evidenceRows.length) {
    const { error } = await client.from("evidence_items").insert(evidenceRows);
    if (error) throw new Error("Evidence could not be saved.");
  }

  const logEvidence = result.evidence.filter((item) => item.sourceType === "log" && item.lineNumber);
  if (logEvidence.length) {
    const { error } = await client.from("incident_logs").insert(logEvidence.map((item) => ({
      incident_id: result.incidentId,
      workspace_id: workspaceId,
      evidence_id: item.id,
      line_number: item.lineNumber,
      occurred_at: item.timestamp || null,
      content: item.excerpt,
    })));
    if (error) throw new Error("Sanitized incident logs could not be saved.");
  }

  const hypotheses = result.diagnostics.hypotheses;
  if (hypotheses.length) {
    const { error } = await client.from("diagnostic_hypotheses").insert(hypotheses.map((item, index) => ({
      incident_id: result.incidentId,
      workspace_id: workspaceId,
      rank: index + 1,
      title: item.title,
      explanation: item.explanation,
      confidence: item.confidence,
      supporting_evidence_ids: item.supportingEvidenceRefs,
      contradicting_evidence_ids: item.contradictingEvidenceRefs,
      diagnostic_checks: item.additionalChecks,
    })));
    if (error) throw new Error("Diagnostic hypotheses could not be saved.");
  }

  const plan = result.resolution.actions;
  if (plan.length) {
    const { data: savedPlan, error: planError } = await client
      .from("remediation_plans")
      .insert({ incident_id: result.incidentId, workspace_id: workspaceId, status: "proposed" })
      .select("id")
      .single();
    if (planError || !savedPlan) throw new Error("The reviewable remediation plan could not be saved.");
    const { error } = await client.from("remediation_steps").insert(plan.map((item, index) => ({
      plan_id: savedPlan.id,
      workspace_id: workspaceId,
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
    })));
    if (error) throw new Error("Remediation steps could not be saved.");
  }

  const { error: reportError } = await client.from("investigation_reports").insert({
    incident_id: result.incidentId,
    workspace_id: workspaceId,
    // Keep the complete, already-sanitized result so a detail view can rebuild
    // the agent trace without exposing raw request input.
    report: result,
    markdown: reportText,
    mode: result.mode === "demo" ? "demo" : "ai",
    created_by: user.id,
  });
  if (reportError) throw new Error("The investigation report could not be saved.");

  const { error: auditError } = await client.from("audit_events").insert({
    workspace_id: workspaceId,
    actor_id: user.id,
    event_type: "investigation.completed",
    target_type: "incident",
    target_id: result.incidentId,
    details: { mode: result.mode, status: result.status, reviewerStatus: result.review.status, eventCount: events.length },
  });
  if (auditError) throw new Error("The workspace audit entry could not be saved.");
}
