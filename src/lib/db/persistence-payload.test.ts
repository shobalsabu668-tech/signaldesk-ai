import { describe, expect, it } from "vitest";
import { runInvestigation, SAMPLE_INCIDENTS, SAMPLE_RUNBOOKS, type InvestigationEvent } from "@/lib/signaldesk";
import { buildPersistencePayload, toTimestamptz } from "./persistence-payload";

describe("timestamp normalization", () => {
  it.each([
    ["2026-11-21T10:14:02Z", "2026-11-21T10:14:02.000Z"],
    ["2026-11-21T10:14:02.123+05:30", "2026-11-21T04:44:02.123Z"],
    ["2026-11-21 10:14:02Z", "2026-11-21T10:14:02.000Z"],
    ["2026-11-21", "2026-11-21T00:00:00.000Z"],
  ])("keeps a full date %s", (input, expected) => {
    expect(toTimestamptz(input)).toBe(expected);
  });

  it.each([["12:03:44"], ["10:14:02.5"], ["around 3pm"], ["yesterday"], [""], [undefined], ["2026-13-45T99:99:99Z"]])(
    "drops %s instead of failing the save",
    (input) => {
      expect(toTimestamptz(input)).toBeNull();
    },
  );
});

describe("persistence payload", () => {
  it("maps a finished investigation to the transactional save document", async () => {
    const sample = SAMPLE_INCIDENTS[0]!;
    const events: InvestigationEvent[] = [];
    const result = await runInvestigation({
      title: sample.title,
      description: sample.description,
      service: sample.service,
      occurredAt: "around 10am",
      logs: `${sample.logs}\n10:15:00 ERROR checkout-api time-only stamp`,
      mode: "demo",
      runbooks: SAMPLE_RUNBOOKS.slice(0, 2),
    }, { onEvent: (event) => { events.push(event); } });

    const payload = buildPersistencePayload("11111111-1111-4111-8111-111111111111", result, events, { NODE_ENV: "test" });

    expect(payload.workspace_id).toBe("11111111-1111-4111-8111-111111111111");
    expect(payload.incident.id).toBe(result.incidentId);
    expect(payload.incident.incident_at).toBeNull();
    expect(payload.incident.source_mode).toBe("demo");
    expect(payload.agent_runs).toHaveLength(result.agentRuns.length);
    expect(payload.agent_runs.every((run) => run.output && Object.keys(run.output).length > 0)).toBe(true);
    expect(payload.agent_runs.map((run) => run.agent_role)).toContain("diagnosis");

    const timeOnly = payload.evidence_items.find((item) => item.excerpt.includes("time-only stamp"));
    expect(timeOnly?.occurred_at).toBeNull();
    expect(timeOnly?.metadata.rawTimestamp).toBe("10:15:00");
    expect(payload.incident_logs.every((row) => row.occurred_at === null || !Number.isNaN(Date.parse(row.occurred_at)))).toBe(true);
    expect(payload.evidence_items.find((item) => item.evidence_id === "META-001")?.kind).toBe("incident_metadata");

    expect(payload.remediation_steps[0]).toMatchObject({ step_number: 1, risk_level: "low" });
    expect(["critical", "high", "medium", "low"]).toContain(payload.remediation_steps[0]?.priority);
    expect(payload.report.markdown).toContain(sample.title);
    expect(payload.audit_details).toMatchObject({ mode: "demo", eventCount: events.length });
  });
});
