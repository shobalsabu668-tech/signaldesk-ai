"use client";

import Link from "next/link";
import { ArrowRight, FileSearch, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { ModeTag, Notice, PageHeading, Panel } from "@/components/workspace-ui";
import { historySeverity, type HistorySource } from "@/lib/incident-history";
import { useIncidentHistory } from "@/lib/use-incident-history";

const sourceLabel: Record<HistorySource, string> = {
  browser: "This browser",
  workspace: "Workspace",
  both: "Workspace · this browser",
};

export default function IncidentHistoryPage() {
  const { items: incidents, loaded, workspace } = useIncidentHistory();
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return term ? incidents.filter((item) => [item.title, item.description, item.service, item.environment].join(" ").toLocaleLowerCase().includes(term)) : incidents;
  }, [incidents, query]);

  return <>
    <PageHeading eyebrow="Operations / Record" title="Incident history" description={workspace === "signed-in" ? "Your workspace's saved investigations, plus any kept only in this browser." : "Investigations saved in this browser."} />
    {workspace === "signed-out" && <div className="mb-4"><Notice>Workspace storage is set up. <Link href="/auth/sign-in" className="underline">Sign in</Link> to see investigations saved by your workspace on other devices.</Notice></div>}
    {workspace === "unavailable" && <div className="mb-4"><Notice tone="warning">The workspace history could not be loaded. Showing this browser&apos;s records only.</Notice></div>}
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.07] p-4">
        <p className="eyebrow !text-[11px]">{incidents.length} {incidents.length === 1 ? "record" : "records"}</p>
        <label className="flex h-10 items-center gap-2 rounded-md border border-white/[.1] bg-[#0c1012] px-3">
          <Search size={15} className="text-[#7f8c8f]" aria-hidden="true" />
          <span className="sr-only">Search incidents</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search saved incidents" className="w-56 bg-transparent text-[14px] text-[#dce5e1] outline-none placeholder:text-[#6f7c7f]" />
        </label>
      </div>
      {!loaded ? <div aria-label="Loading incidents" className="m-4 h-20 animate-pulse rounded-lg bg-white/[.025]" /> : filtered.length ? <ul className="divide-y divide-white/[.06]">
        {filtered.map((item) => <li key={item.id}>
          <Link href={`/app/incidents/${encodeURIComponent(item.id)}`} className="flex flex-wrap items-center gap-3 p-4 transition hover:bg-white/[.025] md:px-5">
            <span className="flex size-9 items-center justify-center rounded-md border border-white/[.09] text-[#a8b6b3]"><FileSearch size={16} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium text-[#e2eae7]">{item.title}</span>
              <span className="mt-1 block text-[13px] text-[#8d9a9c]">{item.service || "Service not supplied"} · {item.environment} · {new Date(item.createdAt).toLocaleString()} · {sourceLabel[item.source]}</span>
            </span>
            <span className="mono text-[13px] text-[#c2ccc9]">{historySeverity(item)}</span>
            <ModeTag mode={item.mode} />
            <ArrowRight size={15} className="text-[#7f8c8f]" aria-hidden="true" />
          </Link>
        </li>)}
      </ul> : <div className="px-5 py-14 text-center">
        <p className="text-[15px] text-[#cbd5d1]">{incidents.length ? "No matching investigations" : "No saved investigations yet"}</p>
        <Link href="/app/new" className="button-secondary mt-4 !min-h-10 !text-[13px]">Start an investigation</Link>
      </div>}
    </Panel>
    <p className="mt-3 text-[13px] leading-6 text-[#7f8c8f]">Browser records can be cleared in Settings. Browser storage is not an organizational record system; configure Supabase for workspace-scoped persistence.</p>
  </>;
}
