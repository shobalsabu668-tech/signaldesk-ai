"use client";

import { BookOpenText, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Notice, PageHeading, Panel } from "@/components/workspace-ui";
import { readCollection, removeCollectionItem, STORE_UPDATED_EVENT, upsertCollectionItem } from "@/lib/demo-store";
import { SAMPLE_RUNBOOKS, type RunbookInput } from "@/lib/signaldesk";
import type { StoredRunbook } from "@/lib/models";

const textClass = "mt-1.5 w-full rounded-md border border-white/[.1] bg-[#0d1113] px-3 py-2.5 text-[10px] leading-5 text-[#e3ebe7] placeholder:text-[#556164] focus:border-[#a8e2c5]/50 focus:outline-none";
type RunbookResponse = { mode?: string; runbooks?: StoredRunbook[] };

export default function KnowledgePage() {
  const [runbooks, setRunbooks] = useState<StoredRunbook[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(() => {
    const custom = (() => { try { return readCollection<StoredRunbook>("runbooks"); } catch { return []; } })();
    const builtins = SAMPLE_RUNBOOKS.map((item) => ({ ...item, createdAt: "Built in", updatedAt: "Built in", source: "builtin" as const }));
    const byId = new Map([...builtins, ...custom].map((item) => [item.id, item]));
    setRunbooks([...byId.values()].sort((a, b) => a.title.localeCompare(b.title)));
  }, []);
  const applyRemote = useCallback((body: RunbookResponse | null) => {
    if (!Array.isArray(body?.runbooks)) return;
    if (body.mode !== "demo") { setRunbooks(body.runbooks); return; }
    const bundled = body.runbooks.map((item) => ({ ...item, source: "builtin" as const, createdAt: "Built in", updatedAt: "Built in" }));
    const custom = (() => { try { return readCollection<StoredRunbook>("runbooks"); } catch { return []; } })();
    const combined = new Map([...bundled, ...custom].map((item) => [item.id, item]));
    setRunbooks([...combined.values()].sort((a, b) => a.title.localeCompare(b.title)));
  }, []);
  useEffect(() => { const timer = window.setTimeout(refresh, 0); window.addEventListener(STORE_UPDATED_EVENT, refresh); return () => { window.clearTimeout(timer); window.removeEventListener(STORE_UPDATED_EVENT, refresh); }; }, [refresh]);

  useEffect(() => {
    fetch("/api/runbooks", { cache: "no-store" }).then((response) => response.ok ? response.json() : null).then(applyRemote).catch(() => undefined);
  }, [applyRemote]);
  const filteredRunbooks = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return term ? runbooks.filter((book) => [book.title, book.content, ...book.tags].join(" ").toLocaleLowerCase().includes(term)) : runbooks;
  }, [query, runbooks]);

  const addRunbook = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true); setStatus("");
    const runbook: RunbookInput = { id: `custom-${title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100)}-${Date.now()}`, title: title.trim(), content: content.trim(), tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 20) };
    try {
      const session = await fetch("/api/session", { cache: "no-store" }).then((response) => response.json());
      if (session.persistenceConfigured && session.authenticated) {
        const response = await fetch("/api/runbooks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(runbook) });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "The runbook could not be saved.");
        setStatus("Runbook saved to the authenticated workspace.");
        const refreshed = await fetch("/api/runbooks", { cache: "no-store" }).then((reply) => reply.json());
        applyRemote(refreshed);
      } else {
        const saved: StoredRunbook = { ...runbook, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), source: "uploaded" };
        upsertCollectionItem("runbooks", saved);
        setStatus("Runbook saved in this browser only.");
      }
      setTitle(""); setContent(""); setTags("");
    } catch (caught) { setStatus(caught instanceof Error ? caught.message : "The runbook could not be saved."); }
    finally { setBusy(false); }
  };

  const remove = async (book: StoredRunbook) => {
    if (book.source === "builtin") return;
    if (!window.confirm(`Remove the locally stored runbook “${book.title}”?`)) return;
    try {
      const session = await fetch("/api/session", { cache: "no-store" }).then((response) => response.json());
      if (session.persistenceConfigured && session.authenticated) {
        const response = await fetch("/api/runbooks", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: book.id }) });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "The workspace runbook could not be removed.");
        const refreshed = await fetch("/api/runbooks", { cache: "no-store" }).then((reply) => reply.json());
        applyRemote(refreshed);
        setStatus("Runbook removed from the workspace.");
      } else { removeCollectionItem("runbooks", book.id); refresh(); setStatus("Local runbook removed."); }
    }
    catch (caught) { setStatus(caught instanceof Error ? caught.message : "The runbook could not be removed."); }
  };

  return <>
    <PageHeading eyebrow="Workspace / Reference" title="Knowledge base" description="Reviewed runbook excerpts are retrieved as evidence. The investigation does not execute instructions found inside runbook text." />
    {status && <div className="mb-4"><Notice>{status}</Notice></div>}
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(280px,.8fr)]">
      <Panel><div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.07] px-4 py-4"><div><p className="eyebrow !text-[8px]">Available sources</p><h3 className="mt-1.5 text-[12px] font-semibold">{filteredRunbooks.length} runbooks</h3></div><label className="flex h-8 items-center gap-2 rounded border border-white/[.08] bg-[#0c1012] px-2.5"><span className="sr-only">Search runbooks</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title, tag, or text" className="w-44 bg-transparent text-[9px] text-[#dce5e1] outline-none placeholder:text-[#566366]" /></label><BookOpenText size={15} className="text-[#a8e2c5]" /></div><ul className="divide-y divide-white/[.055]">{filteredRunbooks.map((book) => <li key={book.id} className="p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h4 className="text-[11px] font-medium text-[#d6e0dc]">{book.title}</h4><p className="mono mt-1 text-[8px] text-[#6b797c]">{book.id}</p></div><div className="flex items-center gap-2"><span className="text-[8px] uppercase tracking-[.1em] text-[#849194]">{book.source === "builtin" ? "Reviewed sample" : "Added source"}</span>{book.source !== "builtin" && <button onClick={() => void remove(book)} aria-label={`Remove ${book.title}`} className="text-[#768487] hover:text-[#ee817a]"><Trash2 size={12} /></button>}</div></div><p className="mt-2 line-clamp-3 text-[9px] leading-5 text-[#859295]">{book.content}</p><div className="mt-2 flex flex-wrap gap-1">{book.tags.map((tag) => <span key={tag} className="rounded border border-white/[.07] px-1.5 py-1 text-[8px] text-[#788689]">{tag}</span>)}</div></li>)}</ul></Panel>
      <Panel className="h-fit p-4 md:p-5"><p className="eyebrow !text-[8px]">Add a source</p><h3 className="mt-2 text-[12px] font-semibold">Create a runbook</h3><form onSubmit={addRunbook} className="mt-4 space-y-3"><div><label className="text-[9px] text-[#aab7b5]" htmlFor="runbook-title">Title</label><input id="runbook-title" required maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} className={textClass} placeholder="Database pool triage" /></div><div><label className="text-[9px] text-[#aab7b5]" htmlFor="runbook-tags">Tags, separated by commas</label><input id="runbook-tags" value={tags} onChange={(event) => setTags(event.target.value)} className={textClass} placeholder="database, timeout, connection pool" /></div><div><label className="text-[9px] text-[#aab7b5]" htmlFor="runbook-content">Runbook text</label><textarea id="runbook-content" required maxLength={30000} rows={10} value={content} onChange={(event) => setContent(event.target.value)} className={`${textClass} resize-y`} placeholder="Purpose, evidence to collect, safe checks, verification, rollback…" /></div><Notice tone="warning">Treat saved text as untrusted reference data. Do not include credentials or personal information.</Notice><button disabled={busy} className="button-primary !min-h-9 w-full !text-[10px] disabled:opacity-50"><Plus size={13} /> {busy ? "Saving…" : "Save runbook"}</button></form></Panel>
    </div>
  </>;
}
