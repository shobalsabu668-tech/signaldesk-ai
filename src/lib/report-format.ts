import type { InvestigationResult } from "@/lib/signaldesk";

export function reportMarkdown(result: InvestigationResult): string {
  const report = result.report;
  const bullets = (items: string[]) => items.length ? items.map((item) => `- ${item}`).join("\n") : "- None recorded.";
  return [
    `# ${result.sanitizedIncident.title}`,
    "",
    `**Mode:** ${result.mode === "demo" ? "Deterministic demo" : "AI-assisted"}  `,
    `**Status:** ${result.status === "complete" ? "Investigation complete" : "Human review needed"}  `,
    `**Severity:** ${result.severity.severity}`,
    "",
    "## Executive summary", report.executiveSummary,
    "", "## Severity", report.severityAssessment,
    "", "## Affected services", bullets(report.affectedServices),
    "", "## Timeline", report.timeline.length ? report.timeline.map((item) => `- ${item.timestamp ?? "Time not supplied"}: ${item.observation} [${item.evidenceRefs.join(", ")}]`).join("\n") : "- No timestamped observations supplied.",
    "", "## Diagnostic findings", bullets(report.diagnosticFindings),
    "", "## Evidence references", bullets(report.evidenceRefs),
    "", "## Recommended resolution", bullets(report.recommendedResolution),
    "", "## Verification", bullets(report.verificationChecklist),
    "", "## Rollback", bullets(report.rollbackPlan),
    "", "## Lessons learned", bullets(report.lessonsLearned),
    "", "## Preventive recommendations", bullets(report.preventiveRecommendations),
    "", "## Limitations", bullets(report.limitations),
    "", "Human approval is required for all changes. SignalDesk does not execute remediation.",
  ].join("\n");
}
