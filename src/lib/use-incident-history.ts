"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readCollection, STORE_UPDATED_EVENT } from "@/lib/demo-store";
import {
  mergeIncidentHistory,
  type HistoryItem,
  type WorkspaceHistoryState,
  type WorkspaceIncidentRow,
} from "@/lib/incident-history";
import type { IncidentRecord } from "@/lib/models";

/** Browser records plus, when signed in, the workspace's saved incidents. */
export function useIncidentHistory(): {
  items: HistoryItem[];
  loaded: boolean;
  workspace: WorkspaceHistoryState;
} {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspaceHistoryState>("not-configured");
  const remoteRef = useRef<WorkspaceIncidentRow[]>([]);

  const rebuild = useCallback(() => {
    let local: IncidentRecord[] = [];
    try {
      local = readCollection<IncidentRecord>("incidents");
    } catch {
      local = [];
    }
    setItems(mergeIncidentHistory(local, remoteRef.current));
    setLoaded(true);
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(rebuild, 0);
    fetch("/api/incidents", { cache: "no-store" })
      .then(async (response) => {
        const body: unknown = await response.json().catch(() => null);
        if (!active) return;
        if (response.status === 401) { setWorkspace("signed-out"); return; }
        if (!response.ok || !body || typeof body !== "object") { setWorkspace("unavailable"); return; }
        if ("mode" in body && body.mode === "demo") { setWorkspace("not-configured"); return; }
        if ("incidents" in body && Array.isArray(body.incidents)) {
          remoteRef.current = body.incidents as WorkspaceIncidentRow[];
          setWorkspace("signed-in");
          rebuild();
        }
      })
      .catch(() => { if (active) setWorkspace("unavailable"); });
    window.addEventListener(STORE_UPDATED_EVENT, rebuild);
    window.addEventListener("storage", rebuild);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener(STORE_UPDATED_EVENT, rebuild);
      window.removeEventListener("storage", rebuild);
    };
  }, [rebuild]);

  return { items, loaded, workspace };
}
