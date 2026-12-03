import { describe, expect, it } from "vitest";
import { historySeverity, mergeIncidentHistory, type WorkspaceIncidentRow } from "./incident-history";
import type { IncidentRecord } from "./models";

const local = (id: string, createdAt: string, extra: Partial<IncidentRecord> = {}): IncidentRecord => ({
  id, title: `local ${id}`, description: "d", environment: "production", createdAt, updatedAt: createdAt, status: "complete", mode: "demo", ...extra,
});
const remote = (id: string, createdAt: string, severity: string | null = "SEV-2"): WorkspaceIncidentRow => ({
  id, title: `remote ${id}`, description: "d", service: "api", environment: "production", status: "needs_human_review", mode: "real", createdAt, updatedAt: createdAt, severity,
});

describe("incident history merge", () => {
  it("shows workspace-only rows, keeps browser copies, and sorts newest first", () => {
    const merged = mergeIncidentHistory(
      [local("a", "2026-12-01T10:00:00Z"), local("shared", "2026-12-02T10:00:00Z")],
      [remote("shared", "2026-12-02T10:00:00Z"), remote("b", "2026-12-03T10:00:00Z")],
    );
    expect(merged.map((item) => [item.id, item.source])).toEqual([["b", "workspace"], ["shared", "both"], ["a", "browser"]]);
    expect(merged.find((item) => item.id === "shared")?.title).toBe("local shared");
    expect(merged.find((item) => item.id === "b")).toMatchObject({ title: "remote b", mode: "real", severity: "SEV-2" });
  });

  it("works with no workspace rows", () => {
    expect(mergeIncidentHistory([local("a", "2026-12-01T10:00:00Z")], []).map((item) => item.source)).toEqual(["browser"]);
  });

  it("reads severity from a full result first, then from the workspace row", () => {
    expect(historySeverity(local("a", "x", { severity: "SEV-3" }))).toBe("SEV-3");
    expect(historySeverity(local("a", "x", { status: "running" }))).toBe("Running");
    expect(historySeverity(local("a", "x", { status: "failed" }))).toBe("Failed");
  });
});
