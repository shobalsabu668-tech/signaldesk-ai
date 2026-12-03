import { z } from "zod";

export const AGENT_IDS = [
  "intake",
  "severity",
  "diagnostics",
  "knowledge",
  "resolution",
  "reviewer",
  "report",
] as const;

export const AgentIdSchema = z.enum(AGENT_IDS);
export type AgentId = z.infer<typeof AgentIdSchema>;

export const EnvironmentSchema = z.enum(["production", "staging", "development"]);
export const SeveritySchema = z.enum(["SEV-1", "SEV-2", "SEV-3", "SEV-4"]);
export const EvidenceIdSchema = z.string().regex(/^(LOG|RUNBOOK|META)-\d{3,}$/);

export const RunbookInputSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    title: z.string().trim().min(1).max(180),
    content: z.string().min(1).max(30_000),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  })
  .strict();

export const InvestigationInputSchema = z
  .object({
    incidentId: z.string().trim().min(1).max(120).optional(),
    title: z.string().trim().min(1).max(180),
    description: z.string().trim().min(1).max(8_000),
    service: z.string().trim().max(160).optional(),
    environment: EnvironmentSchema.default("production"),
    occurredAt: z.string().trim().max(80).optional(),
    businessImpact: z.string().trim().max(3_000).optional(),
    logs: z.string().max(80_000).default(""),
    context: z.string().max(5_000).optional(),
    runbooks: z.array(RunbookInputSchema).max(100).default([]),
    mode: z.enum(["auto", "real", "demo"]).default("auto"),
  })
  .strict();

export type InvestigationInput = z.infer<typeof InvestigationInputSchema>;
export type RunbookInput = z.infer<typeof RunbookInputSchema>;

export const EvidenceItemSchema = z
  .object({
    id: EvidenceIdSchema,
    sourceType: z.enum(["log", "runbook", "metadata"]),
    sourceId: z.string().min(1),
    sourceLabel: z.string().min(1).max(180),
    excerpt: z.string().min(1).max(2_500),
    lineNumber: z.number().int().positive().optional(),
    timestamp: z.string().max(80).optional(),
  })
  .strict();
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

const EvidenceRefsSchema = z.array(EvidenceIdSchema).max(80);
const ShortText = (max = 1_000) => z.string().trim().min(1).max(max);

export const IntakeOutputSchema = z
  .object({
    summary: ShortText(1_500),
    affectedServices: z.array(z.string().trim().min(1).max(160)).max(20),
    classification: z.enum([
      "database",
      "api",
      "network",
      "deployment",
      "resource",
      "authentication",
      "queue",
      "unknown",
    ]),
    errorSignatures: z.array(ShortText(240)).max(20),
    timeline: z
      .array(
        z
          .object({
            timestamp: z.string().max(80).optional(),
            observation: ShortText(500),
            evidenceRefs: EvidenceRefsSchema,
          })
          .strict(),
      )
      .max(40),
    evidenceRefs: EvidenceRefsSchema,
    missingInformation: z.array(ShortText(300)).max(20),
  })
  .strict();
export type IntakeOutput = z.infer<typeof IntakeOutputSchema>;

export const SeverityOutputSchema = z
  .object({
    severity: SeveritySchema,
    impact: ShortText(900),
    urgency: ShortText(400),
    confidence: z.number().min(0).max(1),
    evidenceRefs: EvidenceRefsSchema,
    uncertainty: z.array(ShortText(300)).max(20),
  })
  .strict();
export type SeverityOutput = z.infer<typeof SeverityOutputSchema>;

export const DiagnosticOutputSchema = z
  .object({
    hypotheses: z
      .array(
        z
          .object({
            title: ShortText(180),
            explanation: ShortText(900),
            supportingEvidenceRefs: EvidenceRefsSchema,
            contradictingEvidenceRefs: EvidenceRefsSchema,
            confidence: z.number().min(0).max(1),
            additionalChecks: z.array(ShortText(350)).max(12),
          })
          .strict(),
      )
      .max(8),
    evidenceRefs: EvidenceRefsSchema,
    uncertainty: z.array(ShortText(300)).max(20),
  })
  .strict();
export type DiagnosticOutput = z.infer<typeof DiagnosticOutputSchema>;

export const KnowledgeOutputSchema = z
  .object({
    matches: z
      .array(
        z
          .object({
            runbookId: z.string().trim().min(1).max(120),
            evidenceId: EvidenceIdSchema,
            relevanceReason: ShortText(500),
            evidenceRefs: EvidenceRefsSchema,
          })
          .strict(),
      )
      .max(10),
    missingDocumentation: z.array(ShortText(300)).max(12),
    evidenceRefs: EvidenceRefsSchema,
  })
  .strict();
export type KnowledgeOutput = z.infer<typeof KnowledgeOutputSchema>;

export const ResolutionOutputSchema = z
  .object({
    actions: z
      .array(
        z
          .object({
            title: ShortText(180),
            explanation: ShortText(800),
            priority: z.enum(["immediate", "high", "normal", "low"]),
            risk: z.enum(["low", "medium", "high"]),
            prerequisites: z.array(ShortText(300)).max(10),
            procedure: z.array(ShortText(500)).min(1).max(12),
            expectedOutcome: ShortText(400),
            requiredPermissions: z.array(ShortText(200)).max(10),
            verification: z.array(ShortText(350)).min(1).max(10),
            rollback: z.array(ShortText(350)).min(1).max(10),
            evidenceRefs: EvidenceRefsSchema,
            humanApprovalRequired: z.literal(true),
          })
          .strict(),
      )
      .max(12),
    evidenceRefs: EvidenceRefsSchema,
    executionNotice: z.literal("Human review required; no actions are executed."),
  })
  .strict();
export type ResolutionOutput = z.infer<typeof ResolutionOutputSchema>;

export const ReviewOutputSchema = z
  .object({
    status: z.enum(["PASS", "NEEDS_REVIEW", "BLOCKED"]),
    unsupportedClaims: z.array(ShortText(500)).max(20),
    contradictions: z.array(ShortText(500)).max(20),
    safetyConcerns: z.array(ShortText(500)).max(20),
    requiredCorrections: z.array(ShortText(500)).max(12),
    approvedFindings: z.array(ShortText(500)).max(20),
    confidenceAssessment: ShortText(600),
    evidenceRefs: EvidenceRefsSchema,
  })
  .strict();
export type ReviewOutput = z.infer<typeof ReviewOutputSchema>;

export const ReportOutputSchema = z
  .object({
    executiveSummary: ShortText(1_500),
    severityAssessment: ShortText(900),
    affectedServices: z.array(z.string().trim().min(1).max(160)).max(20),
    timeline: z
      .array(
        z
          .object({
            timestamp: z.string().max(80).optional(),
            observation: ShortText(500),
            evidenceRefs: EvidenceRefsSchema,
          })
          .strict(),
      )
      .max(40),
    diagnosticFindings: z.array(ShortText(800)).max(12),
    evidenceRefs: EvidenceRefsSchema,
    recommendedResolution: z.array(ShortText(700)).max(12),
    verificationChecklist: z.array(ShortText(350)).max(12),
    rollbackPlan: z.array(ShortText(350)).max(12),
    lessonsLearned: z.array(ShortText(350)).max(12),
    preventiveRecommendations: z.array(ShortText(350)).max(12),
    limitations: z.array(ShortText(300)).max(12),
  })
  .strict();
export type ReportOutput = z.infer<typeof ReportOutputSchema>;

export interface AgentOutputMap {
  intake: IntakeOutput;
  severity: SeverityOutput;
  diagnostics: DiagnosticOutput;
  knowledge: KnowledgeOutput;
  resolution: ResolutionOutput;
  reviewer: ReviewOutput;
  report: ReportOutput;
}

export interface AgentRunRecord {
  runId: string;
  agentId: AgentId;
  attempt: number;
  status: "completed" | "failed";
  mode: "real" | "demo";
  startedAt: string;
  completedAt: string;
  durationMs: number;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
  /** Bounded extra model calls used to fix an output that broke its contract. */
  outputRepairs?: number;
  errorCode?: string;
}

/**
 * A submitted line that reads like an instruction to the investigation itself
 * (prompt injection). SignalDesk never follows it; the flag makes it visible
 * to the reviewer and forces human review.
 */
export interface InstructionFlag {
  evidenceId: string;
  signals: string[];
}

export interface InvestigationResult {
  incidentId: string;
  mode: "real" | "demo";
  status: "complete" | "needs_human_review";
  sanitizedIncident: Omit<InvestigationInput, "runbooks" | "mode">;
  redactionsApplied: number;
  evidence: EvidenceItem[];
  intake: IntakeOutput;
  severity: SeverityOutput;
  diagnostics: DiagnosticOutput;
  knowledge: KnowledgeOutput;
  resolution: ResolutionOutput;
  review: ReviewOutput;
  report: ReportOutput;
  agentRuns: AgentRunRecord[];
  correctionAttempts: number;
  /** Deterministic checks run beside the agents. Absent on records saved before they existed. */
  guardrails?: {
    instructionLikeEvidence: InstructionFlag[];
  };
}

export type InvestigationEvent =
  | {
      type: "investigation.started";
      incidentId: string;
      mode: "real" | "demo";
      at: string;
    }
  | {
      type: "agent.started";
      agentId: AgentId;
      runId: string;
      attempt: number;
      at: string;
    }
  | {
      type: "agent.completed";
      agentId: AgentId;
      runId: string;
      attempt: number;
      durationMs: number;
      mode: "real" | "demo";
      output: AgentOutputMap[AgentId];
      usage?: AgentRunRecord["usage"];
      at: string;
    }
  | {
      type: "agent.error";
      agentId: AgentId;
      runId: string;
      attempt: number;
      durationMs: number;
      code: string;
      message: string;
      at: string;
    }
  | {
      type: "review.correction";
      attempt: 1;
      targetAgent: "severity" | "diagnostics" | "knowledge" | "resolution";
      at: string;
    }
  | {
      type: "investigation.completed";
      incidentId: string;
      status: "complete" | "needs_human_review";
      mode: "real" | "demo";
      at: string;
    }
  | {
      type: "investigation.error";
      incidentId: string;
      code: string;
      message: string;
      at: string;
    };
