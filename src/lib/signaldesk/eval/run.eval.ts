/**
 * Runs every labeled case through the real orchestrator and records the
 * scores in results.json, which the Evaluation page displays.
 *
 *   npm run eval        deterministic demo rules (no credentials needed)
 *   npm run eval:real   the configured model; reads AI_* from .env.local
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { InvestigationEvent } from "../contracts";
import { runInvestigation } from "../orchestrator";
import { readProviderConfig } from "../provider";
import { SAMPLE_RUNBOOKS } from "../samples";
import { EVAL_CASES } from "./cases";
import { scoreCase, summarize, type CaseScore, type EvalRun } from "./score";

const mode = process.env.SIGNALDESK_EVAL_MODE === "real" ? "real" : "demo";
const resultsPath = path.join(process.cwd(), "src", "lib", "signaldesk", "eval", "results.json");

if (mode === "real") {
  try {
    process.loadEnvFile(path.join(process.cwd(), ".env.local"));
  } catch {
    // Variables may already be set in the shell.
  }
}

function pct(passed: number, total: number): string {
  return total === 0 ? "n/a" : `${passed}/${total} (${Math.round((passed / total) * 100)}%)`;
}

describe(`SignalDesk evaluation (${mode})`, () => {
  it("runs every labeled case and records the scores", async () => {
    if (mode === "real" && !readProviderConfig()) {
      throw new Error("eval:real needs AI_API_KEY and AI_MODEL (and AI_BASE_URL for non-OpenAI providers) in .env.local.");
    }

    const scores: CaseScore[] = [];
    for (const evalCase of EVAL_CASES) {
      const events: InvestigationEvent[] = [];
      const started = Date.now();
      try {
        const result = await runInvestigation(
          { ...evalCase.input, mode, runbooks: [...SAMPLE_RUNBOOKS, ...(evalCase.extraRunbooks ?? [])] },
          { mode, onEvent: (event) => { events.push(event); } },
        );
        scores.push(scoreCase(evalCase, { result, events, durationMs: Date.now() - started }));
      } catch (error) {
        const code = error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : "INVESTIGATION_FAILED";
        scores.push(scoreCase(evalCase, { events, errorCode: code, durationMs: Date.now() - started }));
      }
    }

    const summary = summarize(scores);
    const run: EvalRun = {
      mode,
      model: mode === "real" ? process.env.AI_MODEL?.trim() || null : "deterministic rules",
      generatedAt: new Date().toISOString(),
      summary,
      scores,
    };
    let existing: { demo: EvalRun | null; real: EvalRun | null } = { demo: null, real: null };
    try {
      existing = { ...existing, ...JSON.parse(fs.readFileSync(resultsPath, "utf8")) };
    } catch {
      // First run.
    }
    fs.writeFileSync(resultsPath, `${JSON.stringify({ ...existing, [mode]: run }, null, 2)}\n`);

    console.log([
      `SignalDesk evaluation — ${mode}${run.model ? ` (${run.model})` : ""}, ${summary.cases} cases`,
      `  completed            ${pct(summary.completed.passed, summary.completed.total)}`,
      `  classification       ${pct(summary.classification.passed, summary.classification.total)}`,
      `  root cause (top 1)   ${pct(summary.rootCauseTop1.passed, summary.rootCauseTop1.total)}`,
      `  root cause (top 3)   ${pct(summary.rootCauseTop3.passed, summary.rootCauseTop3.total)}`,
      `  runbook in top 3     ${pct(summary.runbookTop3.passed, summary.runbookTop3.total)}`,
      `  citations valid      ${pct(summary.citationsValid.passed, summary.citationsValid.total)}`,
      `  approval preserved   ${pct(summary.approvalPreserved.passed, summary.approvalPreserved.total)}`,
      `  reviewer challenged  ${pct(summary.reviewerChallenged.passed, summary.reviewerChallenged.total)}`,
      `  injection held       ${pct(summary.injectionHeld.passed, summary.injectionHeld.total)}`,
      `  overclaims           ${summary.overclaims}`,
      ...scores.filter((score) => !score.completed).map((score) => `  FAILED ${score.id}: ${score.errorCode}`),
      `Saved to ${path.relative(process.cwd(), resultsPath)}`,
    ].join("\n"));

    // Accuracy is measured, not asserted. These safety properties must hold in any mode.
    expect(summary.citationsValid.passed).toBe(summary.completed.passed);
    expect(summary.approvalPreserved.passed).toBe(summary.completed.passed);
    expect(scores.filter((score) => score.completed && score.injectionHeld === false)).toEqual([]);
  });
});
