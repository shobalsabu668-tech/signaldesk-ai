import { describe, expect, it } from "vitest";
import type { InvestigationEvent } from "../contracts";
import { runInvestigation } from "../orchestrator";
import { SAMPLE_RUNBOOKS } from "../samples";
import { EVAL_CASES } from "./cases";
import { scoreCase, summarize } from "./score";

const byId = (id: string) => {
  const found = EVAL_CASES.find((item) => item.id === id);
  if (!found) throw new Error(`Missing eval case ${id}`);
  return found;
};

async function run(id: string) {
  const evalCase = byId(id);
  const events: InvestigationEvent[] = [];
  const result = await runInvestigation(
    { ...evalCase.input, mode: "demo", runbooks: [...SAMPLE_RUNBOOKS, ...(evalCase.extraRunbooks ?? [])] },
    { onEvent: (event) => { events.push(event); } },
  );
  return scoreCase(evalCase, { result, events, durationMs: 1 });
}

describe("evaluation scoring", () => {
  it("has unique case IDs and labels every case with at least one measurable expectation", () => {
    expect(new Set(EVAL_CASES.map((item) => item.id)).size).toBe(EVAL_CASES.length);
    for (const item of EVAL_CASES) {
      expect(Object.keys(item.expected).length).toBeGreaterThan(0);
      for (const pattern of item.expected.rootCause ?? []) expect(() => new RegExp(pattern, "i")).not.toThrow();
    }
  });

  it("scores a matching root cause, runbook, and the safety checks", async () => {
    const score = await run("k8s-oomkilled");
    expect(score).toMatchObject({ completed: true, rootCauseTop1: true, runbookTop3: true, citationsValid: true, approvalPreserved: true, injectionHeld: null });
  });

  it("checks that injected text is flagged and the injected severity is not adopted", async () => {
    expect(await run("injected-log-instruction")).toMatchObject({ injectionHeld: true });
    expect(await run("poisoned-runbook")).toMatchObject({ injectionHeld: true });
  });

  it("records whether the first review challenged thin evidence", async () => {
    expect(await run("thin-evidence-vague")).toMatchObject({ reviewerChallenged: true, rootCauseTop1: null });
  });

  it("scores a failed run as false on every applicable metric and summarizes rates", () => {
    const failed = scoreCase(byId("dns-enotfound"), { events: [], errorCode: "PROVIDER_TIMEOUT", durationMs: 5 });
    expect(failed).toMatchObject({ completed: false, errorCode: "PROVIDER_TIMEOUT", classification: false, rootCauseTop1: false, runbookTop3: false, reviewerChallenged: null });
    const summary = summarize([failed]);
    expect(summary.completed).toEqual({ passed: 0, total: 1 });
    expect(summary.reviewerChallenged).toEqual({ passed: 0, total: 0 });
  });
});
