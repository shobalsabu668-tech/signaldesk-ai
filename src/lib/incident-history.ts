import type { IncidentRecord, IncidentStatus } from "@/lib/models";

export type HistorySource = "browser" | "workspace" | "both";
export type HistoryItem = IncidentRecord & { source: HistorySource };

/** A row from GET /api/incidents (summary only; the full result loads on the detail page). */
export interface WorkspaceIncidentRow {
  id: string;
  title: string;
  description: string;
  service?: string;
  environment: IncidentRecord["environment"];
  status: IncidentStatus;
  mode: "real" | "demo";
  createdAt: string;
  updatedAt: string;
  severity?: string | null;
}

export type WorkspaceHistoryState = "not-configured" | "signed-out" | "signed-in" | "unavailable";

/**
 * Combines this browser's records with the signed-in workspace's. A record in
 * both keeps the browser copy's full result and is marked "both"; workspace-only
 * rows appear so a user on a new device still sees their team's incidents.
 */
export function mergeIncidentHistory(
  local: readonly IncidentRecord[],
  remote: readonly WorkspaceIncidentRow[],
): HistoryItem[] {
  const merged = new Map<string, HistoryItem>();
  for (const record of local) merged.set(record.id, { ...record, source: "browser" });
  for (const row of remote) {
    const existing = merged.get(row.id);
    if (existing) {
      merged.set(row.id, { ...existing, severity: existing.severity ?? row.severity ?? undefined, source: "both" });
    } else {
      merged.set(row.id, {
        id: row.id,
        title: row.title,
        description: row.description,
        service: row.service,
        environment: row.environment,
        status: row.status,
        mode: row.mode,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        severity: row.severity ?? undefined,
        source: "workspace",
      });
    }
  }
  return [...merged.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function historySeverity(item: IncidentRecord): string {
  return item.result?.severity.severity
    ?? item.severity
    ?? (item.status === "running" ? "Running" : item.status === "failed" ? "Failed" : "Review");
}
