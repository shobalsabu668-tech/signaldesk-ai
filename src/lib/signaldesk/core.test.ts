import { describe, expect, it } from "vitest";
import {
  assertValidEvidenceReferences,
  createEvidenceSet,
  EvidenceReferenceError,
  InvestigationInputSchema,
  redactSecrets,
  retrieveRunbooks,
  runInvestigation,
  SAMPLE_RUNBOOKS,
} from "@/lib/signaldesk";

describe("secret redaction", () => {
  it("masks authorization values, credentials, and cloud keys", () => {
    const result = redactSecrets("Authorization: Bearer top.secret.token\napi_key=sk-live-abcdefghijk123456\nAWS_ACCESS_KEY_ID=AKIA1234567890ABCDEF password=hunter2");
    expect(result.count).toBeGreaterThanOrEqual(3);
    expect(result.text).not.toContain("top.secret.token");
    expect(result.text).not.toContain("sk-live-abcdefghijk123456");
    expect(result.text).not.toContain("AKIA1234567890ABCDEF");
    expect(result.text).not.toContain("hunter2");
  });
});

describe("evidence contracts", () => {
  it("builds stable metadata, log, and runbook evidence IDs", () => {
    const evidence = createEvidenceSet({
      title: "Pool issue",
      description: "A timeout occurred",
      environment: "production",
      logs: "2026-01-01T00:00:00Z ERROR pool wait timed out\n",
      runbooks: [{ id: "pool-guide", title: "Pool guide", content: "Check active connections.", tags: ["database"] }],
      mode: "demo",
    });
    expect(evidence.map((item) => item.id)).toEqual(["META-001", "LOG-001", "RUNBOOK-001"]);
    expect(evidence[1]?.timestamp).toBe("2026-01-01T00:00:00Z");
  });

  it("rejects citations that are not in the supplied evidence", () => {
    expect(() => assertValidEvidenceReferences({ evidenceRefs: ["LOG-999"] }, [])).toThrow(EvidenceReferenceError);
    expect(() => assertValidEvidenceReferences({ evidenceRefs: ["LOG-001"] }, [{ id: "LOG-001", sourceType: "log", sourceId: "test", sourceLabel: "Logs", excerpt: "An error occurred" }])).not.toThrow();
  });
});

describe("runbook retrieval", () => {
  it("ranks only supplied documents and favors relevant titles and tags", () => {
    const matches = retrieveRunbooks("database connection pool timeout", SAMPLE_RUNBOOKS);
    expect(matches[0]?.runbookId).toBe("rb-db-connection-pool");
    expect(matches.every((item) => SAMPLE_RUNBOOKS.some((book) => book.id === item.runbookId))).toBe(true);
  });

  it("returns no matches for an empty or unrelated corpus", () => {
    expect(retrieveRunbooks("database timeout", [])).toEqual([]);
    expect(retrieveRunbooks("solar eclipse", SAMPLE_RUNBOOKS)).toEqual([]);
  });
});

describe("input schemas and demo orchestrator", () => {
  it("rejects unknown keys and overlong log input", () => {
    expect(InvestigationInputSchema.safeParse({ title: "x", description: "y", unexpected: true }).success).toBe(false);
    expect(InvestigationInputSchema.safeParse({ title: "x", description: "y", logs: "x".repeat(80_001) }).success).toBe(false);
  });

  it("runs all seven roles, validates citations, and labels deterministic output", async () => {
    const events: string[] = [];
    const result = await runInvestigation({
      title: "Database pool acquisition timeout",
      description: "The checkout service reports a database connection pool timeout.",
      service: "checkout-api",
      environment: "production",
      logs: "2026-11-21T10:14:02Z ERROR database connection pool exhausted after timeout",
      runbooks: SAMPLE_RUNBOOKS.filter((book) => book.id === "rb-db-connection-pool"),
      mode: "demo",
    }, { onEvent: (event) => { events.push(event.type); } });

    expect(result.mode).toBe("demo");
    expect(result.agentRuns).toHaveLength(7);
    expect(events).toContain("investigation.started");
    expect(events).toContain("investigation.completed");
    expect(result.report.limitations.join(" ")).toMatch(/deterministic demo/i);
    const evidenceIds = new Set(result.evidence.map((item) => item.id));
    expect(result.report.evidenceRefs.every((id) => evidenceIds.has(id))).toBe(true);
    expect(result.resolution.actions.every((action) => action.humanApprovalRequired)).toBe(true);
  });
});
