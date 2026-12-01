"use client";

import Link from "next/link";
import { ArrowRight, FileSearch, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ModeTag, PageHeading, Panel } from "@/components/workspace-ui";
import { readCollection, STORE_UPDATED_EVENT } from "@/lib/demo-store";
import type { IncidentRecord } from "@/lib/models";

export default function IncidentHistoryPage() {
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [query, setQuery] = useState("");
  const refresh = useCallback(() => {
    try { setIncidents(readCollection<IncidentRecord>("incidents").sort((a, b) => b.createdAt.localeCompare(a.createdAt))); }
    catch { setIncidents([]); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(refresh, 0); window.addEventListener(STORE_UPDATED_EVENT, refresh); window.addEventListener("storage", refresh); return () => { window.clearTimeout(timer); window.removeEventListener(STORE_UPDATED_EVENT, refresh); window.removeEventListener("storage", refresh); }; }, [refresh]);
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return term ? incidents.filter((item) => [item.title, item.description, item.service, item.environment].join(" ").toLocaleLowerCase().includes(term)) : incidents;
  }, [incidents, query]);
  return <>
    <PageHeading eyebrow="Operations / Record" title="Incident history" description="Investigation results saved in this browser. If workspace storage is configured, signed-in results are also available in Supabase." />
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.07] p-4"><p className="eyebrow !text-[8px]">{incidents.length} {incidents.length === 1 ? "record" : "records"}</p><label className="flex h-8 items-center gap-2 rounded border border-white/[.08] bg-[#0c1012] px-2.5"><Search size={12} className="text-[#687679]" /><span className="sr-only">Search incidents</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search saved incidents" className="w-48 bg-transparent text-[10px] text-[#dce5e1] outline-none placeholder:text-[#566366]" /></label></div>
      {filtered.length ? <ul className="divide-y divide-white/[.055]">{filtered.map((item) => <li key={item.id}><Link href={`/app/incidents/${encodeURIComponent(item.id)}`} className="flex flex-wrap items-center gap-3 p-4 transition hover:bg-white/[.025] md:px-5"><span className="flex size-8 items-center justify-center rounded border border-white/[.08] text-[#9eaeaa]"><FileSearch size={14} /></span><span className="min-w-0 flex-1"><span className="block truncate text-[11px] font-medium text-[#dce5e1]">{item.title}</span><span className="mt-1 block text-[9px] text-[#778588]">{item.service || "Service not supplied"} · {item.environment} · {new Date(item.createdAt).toLocaleString()}</span></span><span className="text-[9px] text-[#8c999b]">{item.result?.severity.severity ?? (item.status === "running" ? "Running" : item.status === "failed" ? "Failed" : "Review")}</span><ModeTag mode={item.mode} /><ArrowRight size={13} className="text-[#6d7b7e]" /></Link></li>)}</ul> : <div className="px-5 py-14 text-center"><p className="text-[12px] text-[#cbd5d1]">{incidents.length ? "No matching investigations" : "No saved investigations yet"}</p><Link href="/app/new" className="button-secondary mt-4 !min-h-9 !text-[10px]">Start an investigation</Link></div>}
    </Panel>
    <p className="mt-3 text-[9px] leading-4 text-[#657376]">Local demo records can be cleared in Settings. Browser storage is not an organizational record system; configure Supabase for workspace-scoped persistence.</p>
  </>;
}
