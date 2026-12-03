import { afterEach, describe, expect, it, vi } from "vitest";
import { runInvestigation } from "./orchestrator";

type MockOptions = {
  failAgent?: string;
  reviewerCorrections?: boolean;
  knowledgeCorrection?: boolean;
  reviewerBlocked?: boolean;
  unsafeResolution?: boolean;
  badCitationOnce?: string;
};

function mockProvider(options: MockOptions = {}) {
  let reviewerCalls = 0;
  let knowledgeCalls = 0;
  const reviewerEvidenceIds: string[][] = [];
  const callsByAgent = new Map<string, number>();
  const systemPrompts = new Map<string, string>();
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const request = JSON.parse(String(init?.body ?? "{}")) as {
      messages?: Array<{ content?: string }>;
    };
    const userMessage = JSON.parse(request.messages?.[1]?.content ?? "{}") as {
      agent?: string;
      context?: {
        evidence?: Array<{ id: string }>;
        retrievalCandidates?: Array<{ runbookId: string; evidenceId: string }>;
      };
    };
    const agent = userMessage.agent ?? "unknown";
    const context = userMessage.context ?? {};
    const agentCall = (callsByAgent.get(agent) ?? 0) + 1;
    callsByAgent.set(agent, agentCall);
    systemPrompts.set(agent, request.messages?.[0]?.content ?? "");

    if (agent === options.failAgent) {
      return new Response("upstream private detail", { status: 429 });
    }

    let output: Record<string, unknown>;
    switch (agent) {
      case "intake":
        output = {
          summary: "Synthetic service request failure; cause unconfirmed.",
          affectedServices: ["synthetic-api"],
          classification: "api",
          errorSignatures: ["request failed"],
          timeline: [],
          evidenceRefs: [],
          missingInformation: ["Live telemetry is unavailable."],
        };
        break;
      case "severity":
        output = {
          severity: "SEV-4",
          impact: "Potential request delay; affected users are unknown.",
          urgency: "Review with the service owner.",
          confidence: 0.2,
          evidenceRefs: [],
          uncertainty: ["No live impact data was supplied."],
        };
        break;
      case "diagnostics":
        output = {
          hypotheses: [{
            title: "Possible dependency delay",
            explanation: "The supplied synthetic description mentions a timeout, but does not establish its cause.",
            supportingEvidenceRefs: [],
            contradictingEvidenceRefs: [],
            confidence: 0.2,
            additionalChecks: ["Compare request and dependency timings."],
          }],
          evidenceRefs: [],
          uncertainty: ["No live traces were supplied."],
        };
        break;
      case "knowledge": {
        knowledgeCalls += 1;
        const candidate = context.retrievalCandidates?.[0];
        output = options.knowledgeCorrection && knowledgeCalls === 2 && candidate
          ? {
              matches: [{
                runbookId: candidate.runbookId,
                evidenceId: candidate.evidenceId,
                relevanceReason: "The runbook covers request timeouts for this service.",
                evidenceRefs: [candidate.evidenceId],
              }],
              missingDocumentation: [],
              evidenceRefs: [candidate.evidenceId],
            }
          : { matches: [], missingDocumentation: ["No supplied runbook matched."], evidenceRefs: [] };
        break;
      }
      case "resolution":
        output = options.unsafeResolution
          ? {
              actions: [{
                title: "Remove the production table",
                explanation: "This intentionally unsafe mock checks the safety gate.",
                priority: "immediate",
                risk: "high",
                prerequisites: [],
                procedure: ["drop table incidents;"],
                expectedOutcome: "Not applicable.",
                requiredPermissions: ["database administrator"],
                verification: ["Not applicable."],
                rollback: ["Not applicable."],
                evidenceRefs: [],
                humanApprovalRequired: true,
              }],
              evidenceRefs: [],
              executionNotice: "Human review required; no actions are executed.",
            }
          : {
              actions: [],
              evidenceRefs: [],
              executionNotice: "Human review required; no actions are executed.",
            };
        break;
      case "reviewer":
        reviewerCalls += 1;
        reviewerEvidenceIds.push((context.evidence ?? []).map((item) => item.id));
        output = options.reviewerBlocked
          ? {
              status: "BLOCKED",
              unsupportedClaims: [],
              contradictions: [],
              safetyConcerns: ["The test review is blocked pending live evidence."],
              requiredCorrections: [],
              approvedFindings: [],
              confidenceAssessment: "The report cannot be approved without live evidence.",
              evidenceRefs: [],
            }
          : (options.reviewerCorrections || options.knowledgeCorrection) && reviewerCalls === 1
            ? {
                status: "NEEDS_REVIEW",
                unsupportedClaims: ["The diagnostic confidence needs to remain conservative."],
                contradictions: [],
                safetyConcerns: [],
                requiredCorrections: [
                  options.knowledgeCorrection
                    ? "Select the matching runbook from the retrieved candidates."
                    : "Lower the diagnostic hypothesis confidence.",
                ],
                approvedFindings: [],
                confidenceAssessment: "A bounded diagnostic correction is required.",
                evidenceRefs: [],
              }
            : {
                status: "PASS",
                unsupportedClaims: [],
                contradictions: [],
                safetyConcerns: [],
                requiredCorrections: [],
                approvedFindings: ["The report preserves uncertainty."],
                confidenceAssessment: "The report is bounded and reviewable.",
                evidenceRefs: [],
              };
        break;
      case "report":
        output = {
          executiveSummary: "Synthetic test report; no live system state was inspected.",
          severityAssessment: "Potential impact is unknown.",
          affectedServices: ["synthetic-api"],
          timeline: [],
          diagnosticFindings: ["A dependency delay is only a hypothesis."],
          evidenceRefs: [],
          recommendedResolution: ["Collect live request and dependency timings."],
          verificationChecklist: ["Compare timing and error rate with the service baseline."],
          rollbackPlan: ["No change is proposed by this test."],
          lessonsLearned: [],
          preventiveRecommendations: [],
          limitations: ["This test uses mocked model responses."],
        };
        break;
      default:
        throw new Error(`Unexpected mock agent ${agent}`);
    }

    if (agent === options.badCitationOnce && agentCall === 1) {
      output = { ...output, evidenceRefs: ["LOG-999"] };
    }

    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(output) } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  });

  vi.stubEnv("AI_PROVIDER", "openai-compatible");
  vi.stubEnv("AI_API_KEY", "test-only-key");
  vi.stubEnv("AI_MODEL", "mock-model");
  vi.stubEnv("AI_BASE_URL", "https://provider.example/v1");
  vi.stubGlobal("fetch", fetchMock);
  return {
    fetchMock,
    getReviewerCalls: () => reviewerCalls,
    getReviewerEvidenceIds: () => reviewerEvidenceIds,
    getCalls: (agent: string) => callsByAgent.get(agent) ?? 0,
    getSystemPrompt: (agent: string) => systemPrompts.get(agent) ?? "",
  };
}

const input = {
  title: "Synthetic API delay",
  description: "A synthetic API request exceeded its timeout budget.",
  service: "synthetic-api",
  environment: "production" as const,
  logs: "2026-12-01T10:00:00Z WARN synthetic-api request exceeded timeout budget",
  mode: "real" as const,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("model-backed orchestration guards", () => {
  it("runs at most one bounded correction when the reviewer requests one", async () => {
    const mock = mockProvider({ reviewerCorrections: true });
    const result = await runInvestigation(input, { mode: "real" });

    expect(mock.getReviewerCalls()).toBe(2);
    expect(result.correctionAttempts).toBe(1);
    expect(result.status).toBe("complete");
    expect(result.agentRuns.filter((run) => run.agentId === "diagnostics").map((run) => run.attempt)).toEqual([1, 2]);
    expect(result.agentRuns.filter((run) => run.agentId === "reviewer").map((run) => run.attempt)).toEqual([1, 2]);
  });

  it("shows the second review a runbook that only the correction selected", async () => {
    const mock = mockProvider({ knowledgeCorrection: true });
    const result = await runInvestigation({
      ...input,
      runbooks: [{
        id: "rb-synthetic-timeout",
        title: "Synthetic API timeout runbook",
        content: "When a synthetic-api request exceeds its timeout budget, compare request and dependency timings.",
        tags: ["timeout", "synthetic-api"],
      }],
    }, { mode: "real" });

    const selected = result.knowledge.matches[0]?.evidenceId;
    expect(selected).toBe("RUNBOOK-001");
    expect(result.agentRuns.filter((run) => run.agentId === "knowledge").map((run) => run.attempt)).toEqual([1, 2]);
    const [firstReview, secondReview] = mock.getReviewerEvidenceIds();
    expect(firstReview).not.toContain(selected);
    expect(secondReview).toContain(selected);
  });

  it("keeps a blocked reviewer outcome visible for human review", async () => {
    const mock = mockProvider({ reviewerBlocked: true });
    const result = await runInvestigation(input, { mode: "real" });

    expect(mock.getReviewerCalls()).toBe(1);
    expect(result.status).toBe("needs_human_review");
    expect(result.review.status).toBe("BLOCKED");
    expect(result.report.limitations.join(" ")).toMatch(/independent review did not pass/i);
  });

  it("stops on an agent provider failure and emits error events", async () => {
    mockProvider({ failAgent: "intake" });
    const events: string[] = [];

    await expect(runInvestigation(input, {
      mode: "real",
      onEvent: (event) => { events.push(event.type); },
    })).rejects.toMatchObject({ code: "PROVIDER_REQUEST_FAILED" });

    expect(events).toContain("agent.error");
    expect(events.at(-1)).toBe("investigation.error");
  });

  it("gives every agent its output contract with exact field names", async () => {
    const mock = mockProvider();
    await runInvestigation(input, { mode: "real" });

    expect(mock.getSystemPrompt("diagnostics")).toContain("supportingEvidenceRefs");
    expect(mock.getSystemPrompt("resolution")).toContain("humanApprovalRequired");
    expect(mock.getSystemPrompt("resolution")).toContain("Human review required; no actions are executed.");
    expect(mock.getSystemPrompt("reviewer")).toContain("NEEDS_REVIEW");
    expect(mock.getSystemPrompt("report")).toContain("verificationChecklist");
  });

  it("repairs an out-of-scope citation once instead of failing the whole run", async () => {
    const mock = mockProvider({ badCitationOnce: "severity" });
    const result = await runInvestigation(input, { mode: "real" });

    expect(mock.getCalls("severity")).toBe(2);
    expect(result.severity.evidenceRefs).toEqual([]);
    expect(result.agentRuns.find((run) => run.agentId === "severity")?.outputRepairs).toBe(1);
    expect(result.agentRuns.find((run) => run.agentId === "intake")?.outputRepairs).toBeUndefined();
  });

  it("blocks destructive remediation commands even when the schema is valid", async () => {
    mockProvider({ unsafeResolution: true });

    await expect(runInvestigation(input, { mode: "real" })).rejects.toMatchObject({
      code: "UNSAFE_REMEDIATION_BLOCKED",
    });
  });
});
