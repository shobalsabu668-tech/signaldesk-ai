"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, CircleAlert, FileUp, LoaderCircle, Play, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PageHeading, Notice, Panel } from "@/components/workspace-ui";
import { readCollection, upsertCollectionItem, writeCollection } from "@/lib/demo-store";
import { updateIncidentProgress, createIncidentRecord, type IncidentRecord } from "@/lib/models";
import { streamInvestigation } from "@/lib/investigation-client";
import { SAMPLE_INCIDENTS, SAMPLE_RUNBOOKS, type InvestigationEvent, type InvestigationInput, type RunbookInput } from "@/lib/signaldesk";

const inputClass = "mt-1.5 w-full rounded-md border border-white/[.12] bg-[#0d1113] px-3 py-2.5 text-[14px] leading-6 text-[#e3ebe7] placeholder:text-[#879496] focus:border-[#a8e2c5]/50 focus:outline-none";
const labelClass = "text-[13px] font-medium text-[#c4d0cc]";
const draftDescriptionKey = "signaldesk-draft-description";
const accessCodeKey = "signaldesk-ai-access-code";

function suggestedTitle(description: string) {
  return description.trim().split(/[\n.!?]/, 1)[0].trim().slice(0, 120) || "New incident investigation";
}

export default function NewInvestigationPage() {
  const router = useRouter();
  const abortRef = useRef<AbortController | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const autoRunStartedRef = useRef(false);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [autoRunRequested, setAutoRunRequested] = useState(false);
  const [sampleId, setSampleId] = useState("");
  const [mode, setMode] = useState<InvestigationInput["mode"]>("auto");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [service, setService] = useState("");
  const [environment, setEnvironment] = useState<InvestigationInput["environment"]>("production");
  const [businessImpact, setBusinessImpact] = useState("");
  const [occurredAt, setOccurredAt] = useState("");
  const [logs, setLogs] = useState("");
  const [context, setContext] = useState("");
  const [runbookIds, setRunbookIds] = useState<string[]>([]);
  const [runbooks, setRunbooks] = useState<RunbookInput[]>(SAMPLE_RUNBOOKS);
  const [fileName, setFileName] = useState("");
  const [running, setRunning] = useState(false);
  const [events, setEvents] = useState<InvestigationEvent[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [accessRequired, setAccessRequired] = useState(false);
  const [accessCode, setAccessCode] = useState("");

  const chosenSample = useMemo(() => SAMPLE_INCIDENTS.find((item) => item.incidentId === sampleId), [sampleId]);
  const selectedRunbooks = useMemo(() => runbooks.filter((book) => runbookIds.includes(book.id)), [runbooks, runbookIds]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const local = (() => { try { return readCollection<RunbookInput & { source?: string }>("runbooks"); } catch { return []; } })();
      const known = new Map([...SAMPLE_RUNBOOKS, ...local].map((book) => [book.id, { id: book.id, title: book.title, content: book.content, tags: book.tags }]));
      setRunbooks([...known.values()]);
      try { setAccessCode(window.sessionStorage.getItem(accessCodeKey) ?? ""); } catch { /* Session storage may be disabled. */ }
    }, 0);
    fetch("/api/session", { cache: "no-store" }).then((response) => response.ok ? response.json() : null).then((body) => {
      if (body?.aiAccessCodeRequired === true) setAccessRequired(true);
    }).catch(() => undefined);
    fetch("/api/runbooks", { cache: "no-store" }).then((response) => response.ok ? response.json() : null).then((body) => {
      if (Array.isArray(body?.runbooks)) {
        const remote = body.runbooks.map((book: RunbookInput) => ({ id: book.id, title: book.title, content: book.content, tags: book.tags }));
        if (body.mode === "demo") {
          const local = (() => { try { return readCollection<RunbookInput>("runbooks"); } catch { return []; } })();
          const combined = new Map([...remote, ...local].map((book) => [book.id, { id: book.id, title: book.title, content: book.content, tags: book.tags }]));
          setRunbooks([...combined.values()]);
        } else setRunbooks(remote);
      }
    }).catch(() => undefined);
    return () => window.clearTimeout(timer);
  }, []);

  const applySample = useCallback((id: string) => {
    const sample = SAMPLE_INCIDENTS.find((item) => item.incidentId === id);
    setSampleId(sample?.incidentId ?? "");
    if (!sample) {
      setMode("auto"); setTitle(""); setDescription(""); setService(""); setEnvironment("production");
      setBusinessImpact(""); setOccurredAt(""); setLogs(""); setContext(""); setRunbookIds([]); setFileName(""); setNotice(""); setError("");
      return;
    }
    if (detailsRef.current) detailsRef.current.open = true;
    setMode("demo");
    setTitle(sample.title);
    setDescription(sample.description);
    setService(sample.service ?? "");
    setEnvironment(sample.environment);
    setBusinessImpact(sample.businessImpact ?? "");
    setOccurredAt(sample.occurredAt ?? "");
    setLogs(sample.logs);
    setContext(sample.context ?? "");
    setRunbookIds(sample.runbookIds);
    setNotice("");
    setError("");
  }, []);

  const addLogFile = async (file?: File) => {
    if (!file) return;
    const allowed = /\.(?:txt|log|json|ndjson)$/i.test(file.name);
    if (!allowed) { setError("Choose a .txt, .log, .json, or .ndjson file."); return; }
    if (file.size > 2 * 1024 * 1024) { setError("Log files must be 2 MB or smaller."); return; }
    try {
      const text = await file.text();
      if (!text.trim()) { setError("That file is empty."); return; }
      if (text.length > 80_000) { setError("The selected text is larger than the 80,000 character request limit."); return; }
      setLogs((current) => current.trim() ? `${current.replace(/\s+$/, "")}\n${text}` : text);
      setFileName(file.name);
      setSampleId(""); setError("");
      setNotice("File content was added as untrusted log evidence. Review and remove sensitive information before submitting.");
    } catch {
      setError("The selected file could not be read as text.");
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const savedDraft = window.sessionStorage.getItem(draftDescriptionKey)?.trim();
        if (savedDraft) {
          setDescription(savedDraft);
          setTitle(suggestedTitle(savedDraft));
          window.sessionStorage.removeItem(draftDescriptionKey);
        }
      } catch {
        // Direct form entry remains available if session storage is disabled.
      }
      const query = new URLSearchParams(window.location.search);
      const id = query.get("demo");
      const aliases: Record<string, string> = { database: "sample-db-pool-exhaustion", review: "sample-checkout-thin-evidence" };
      const sample = SAMPLE_INCIDENTS.find((item) => item.incidentId === id || (id !== null && aliases[id] === item.incidentId));
      if (sample?.incidentId) {
        applySample(sample.incidentId);
        setAutoRunRequested(query.get("run") === "1");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [applySample]);

  useEffect(() => {
    if (!autoRunRequested || !chosenSample || running || autoRunStartedRef.current) return;
    autoRunStartedRef.current = true;
    formRef.current?.requestSubmit();
  }, [autoRunRequested, chosenSample, running]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setEvents([]);
    setRunning(true);
    const clientDraftId = `draft-${crypto.randomUUID()}`;
    const input: InvestigationInput = {
      title: title.trim() || suggestedTitle(description),
      description: description.trim(),
      service: service.trim() || undefined,
      environment,
      occurredAt: occurredAt.trim() || undefined,
      businessImpact: businessImpact.trim() || undefined,
      logs,
      context: context.trim() || undefined,
      runbooks: selectedRunbooks,
      mode,
    };
    const controller = new AbortController();
    abortRef.current = controller;
    const progress: InvestigationEvent[] = [];
    let activeIncidentId = clientDraftId;
    let persistenceWarning: string | undefined;
    try {
      if (accessCode.trim()) {
        try { window.sessionStorage.setItem(accessCodeKey, accessCode.trim()); } catch { /* Keep the code for this request only. */ }
      }
      const result = await streamInvestigation(input, {
        signal: controller.signal,
        accessCode: mode === "demo" ? undefined : accessCode,
        onPersistence: (status) => { if (!status.saved) persistenceWarning = status.message; },
        onEvent: (nextEvent) => {
          progress.push(nextEvent);
          setEvents([...progress]);
          if (nextEvent.type === "investigation.started") activeIncidentId = nextEvent.incidentId;
          if (typeof window !== "undefined") {
            try {
              const eventIncidentId = activeIncidentId;
              const existing = readCollection<IncidentRecord>("incidents").find((item) => item.id === eventIncidentId);
              const updated = updateIncidentProgress(existing, input, nextEvent, eventIncidentId);
              upsertCollectionItem("incidents", updated);
            } catch {
              // A storage restriction should not interrupt a running investigation.
            }
          }
        },
      });
      const record = { ...createIncidentRecord(input, result, progress), ...(persistenceWarning ? { persistenceWarning } : {}) };
      try {
        const current = readCollection<IncidentRecord>("incidents").filter((item) => item.id !== clientDraftId && item.id !== result.incidentId);
        writeCollection("incidents", [record, ...current]);
      } catch {
        setNotice("The report is ready, but this browser could not save a local copy. Workspace persistence may still have saved it.");
      }
      router.push(`/app/incidents/${encodeURIComponent(result.incidentId)}`);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "The investigation could not be completed.";
      setError(message);
      if (!controller.signal.aborted && progress.length > 0) {
        const failureId = [...progress].reverse().find((item) => item.type === "investigation.started")?.incidentId ?? clientDraftId;
        const failureEvent: InvestigationEvent = { type: "investigation.error", incidentId: failureId, code: "INVESTIGATION_FAILED", message, at: new Date().toISOString() };
        try { upsertCollectionItem("incidents", updateIncidentProgress(undefined, input, failureEvent, failureId)); } catch { /* Report the original investigation error. */ }
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  };

  return (
    <>
      <Link href="/app" className="mb-4 inline-flex min-h-10 items-center gap-2 rounded px-1 text-[13px] text-[#a5b0b2] hover:text-[#edf2f1]"><ArrowLeft size={15} aria-hidden="true" />Back to your workspace</Link>
      <PageHeading eyebrow="Incident details" title="Start an investigation" description="Describe what you noticed. Add logs or other details only if you have them." />
      {chosenSample && <div className="mx-auto mb-4 max-w-3xl"><Notice tone="warning"><strong>Guided sample:</strong> this is synthetic data. The report uses deterministic demo output, makes no model call, and does not change your systems.</Notice></div>}
      {notice && <div className="mb-4"><Notice tone="warning">{notice}</Notice></div>}
      {error && <div className="mb-4"><Notice tone="error"><span className="inline-flex items-start gap-2"><CircleAlert size={16} className="mt-0.5 shrink-0" />{error}</span></Notice></div>}

      <div className="mx-auto max-w-3xl">
        <Panel className="p-4 md:p-6">
          <form ref={formRef} onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="text-[14px] font-medium text-[#dce5e1]" htmlFor="description">What happened?</label>
              <p className="mt-1 text-[13px] leading-5 text-[#98a5a7]">Start with what you saw. You do not need to know the cause.</p>
              <textarea id="description" required maxLength={8000} rows={6} value={description}
                onChange={(event) => {
                  const nextDescription = event.target.value;
                  setDescription(nextDescription);
                  setSampleId("");
                  setTitle((current) => !current || current === suggestedTitle(description) ? suggestedTitle(nextDescription) : current);
                }}
                placeholder="For example: Checkout requests began timing out after a deployment."
                className={inputClass + " !mt-3 min-h-40 resize-y !text-[15px] !leading-6"} />
            </div>

            <details ref={detailsRef} className="group rounded-lg border border-white/[.09] bg-white/[.018]">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 text-[14px] font-medium text-[#dce5e1] marker:hidden hover:bg-white/[.025] [&::-webkit-details-marker]:hidden">
                <span>Add logs and other details <span className="font-normal text-[#98a5a7]">(optional)</span></span>
                <span className="text-[12px] font-normal text-[#a8e2c5] group-open:hidden">Show</span>
                <span className="hidden text-[12px] font-normal text-[#a8e2c5] group-open:inline">Hide</span>
              </summary>
              <div className="space-y-5 border-t border-white/[.08] p-4 md:p-5">
                <p className="text-[13px] leading-5 text-[#98a5a7]">A short description is enough. These details can help narrow down the cause.</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className={labelClass} htmlFor="title">Incident title <span className="font-normal text-[#879496]">(optional)</span></label>
                    <input id="title" maxLength={180} value={title} onChange={(event) => { setTitle(event.target.value); setSampleId(""); }} placeholder="Suggested from your description" className={inputClass} />
                  </div>
                  <div><label className={labelClass} htmlFor="service">Affected service <span className="font-normal text-[#879496]">(optional)</span></label><input id="service" maxLength={160} value={service} onChange={(event) => { setService(event.target.value); setSampleId(""); }} placeholder="For example, checkout-api" className={inputClass} /></div>
                  <div><label className={labelClass} htmlFor="environment">Environment</label><select id="environment" value={environment} onChange={(event) => setEnvironment(event.target.value as InvestigationInput["environment"])} className={inputClass}><option value="production">Production</option><option value="staging">Staging</option><option value="development">Development</option></select></div>
                  <div><label className={labelClass} htmlFor="occurredAt">When did it happen? <span className="font-normal text-[#879496]">(optional)</span></label><input id="occurredAt" maxLength={80} value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} placeholder="Date and time, if known" className={inputClass} /></div>
                  <div><label className={labelClass} htmlFor="businessImpact">Known impact <span className="font-normal text-[#879496]">(optional)</span></label><input id="businessImpact" maxLength={3000} value={businessImpact} onChange={(event) => setBusinessImpact(event.target.value)} placeholder="It is okay if this is unknown" className={inputClass} /></div>

                  <div className="sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className={labelClass} htmlFor="logs">Logs <span className="font-normal text-[#879496]">(optional)</span></label>
                      <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-white/[.12] bg-white/[.025] px-3 text-[13px] text-[#c4d0cc] hover:bg-white/[.06]">
                        <FileUp size={15} aria-hidden="true" />Choose a text file
                        <input type="file" accept=".txt,.log,.json,.ndjson,text/plain,application/json,application/x-ndjson" className="sr-only" onChange={(event) => { void addLogFile(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
                      </label>
                    </div>
                    <div onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void addLogFile(event.dataTransfer.files[0]); }}>
                      <textarea id="logs" maxLength={80000} rows={7} value={logs} onChange={(event) => { setLogs(event.target.value); setSampleId(""); }} placeholder={"Paste a short log excerpt here.\nRemove passwords, tokens, and personal information first."} className={inputClass + " mono resize-y !text-[13px]"} />
                    </div>
                    <p className="mt-2 text-[12px] leading-5 text-[#879496]">
                      {fileName ? "Added " + fileName + ". " : "You can paste logs or choose a .txt, .log, or .json file. "}
                      Maximum 80,000 characters; files up to 2 MB.
                    </p>
                    <p className="mt-1 text-[12px] leading-5 text-[#879496]">Sensitive text may be missed. Review it before you continue.</p>
                  </div>

                  <div className="sm:col-span-2"><label className={labelClass} htmlFor="context">Other useful details <span className="font-normal text-[#879496]">(optional)</span></label><textarea id="context" maxLength={5000} rows={3} value={context} onChange={(event) => setContext(event.target.value)} placeholder="Recent deployments or checks already completed" className={inputClass + " resize-y"} /></div>
                </div>

                <fieldset>
                  <legend className={labelClass}>Runbooks to check</legend>
                  <p className="mt-1 text-[12px] text-[#879496]">Choose any that may help.</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {runbooks.map((book) => (
                      <label key={book.id} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-md border border-white/[.08] bg-white/[.015] p-3 text-[13px] leading-5 text-[#aab6b5]">
                        <input type="checkbox" checked={runbookIds.includes(book.id)} onChange={(event) => setRunbookIds((ids) => event.target.checked ? [...new Set([...ids, book.id])] : ids.filter((id) => id !== book.id))} className="mt-1 size-4 accent-[#a8e2c5]" />
                        <span><strong className="font-medium text-[#dce5e1]">{book.title}</strong><span className="mt-1 block text-[12px] text-[#879496]">{book.tags.slice(0, 3).join(" - ")}</span></span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="grid gap-4 border-t border-white/[.08] pt-4 sm:grid-cols-2">
                  <div><label className={labelClass} htmlFor="sample">Try a sample incident</label><select id="sample" value={sampleId} onChange={(event) => applySample(event.target.value)} className={inputClass}><option value="">Use my own incident</option>{SAMPLE_INCIDENTS.map((item) => <option key={item.incidentId} value={item.incidentId}>{item.title} - sample data</option>)}</select></div>
                  <div><label className={labelClass} htmlFor="mode">How should SignalDesk investigate?</label><select id="mode" value={mode} onChange={(event) => setMode(event.target.value as InvestigationInput["mode"])} className={inputClass}><option value="auto">Use available AI or demo</option><option value="demo">Demo only</option><option value="real">AI only</option></select></div>
                  {accessRequired && mode !== "demo" && <div className="sm:col-span-2"><label className={labelClass} htmlFor="accessCode">Live AI access code</label><p className="mt-1 text-[12px] text-[#879496]">This deployment limits live model runs. Ask the owner for the code, or choose Demo only.</p><input id="accessCode" type="password" autoComplete="off" maxLength={200} value={accessCode} onChange={(event) => setAccessCode(event.target.value)} className={inputClass} /></div>}
                </div>
              </div>
            </details>

            <div className="flex flex-wrap items-center gap-3 border-t border-white/[.08] pt-5">
              <button type="submit" disabled={running} className="button-primary !min-h-11 !px-4 !text-[14px] disabled:cursor-not-allowed disabled:opacity-55">
                {running ? <><LoaderCircle size={16} className="animate-spin" /> Investigating...</> : <><Play size={15} aria-hidden="true" /> Start investigation <ArrowRight size={15} aria-hidden="true" /></>}
              </button>
              {running && <button type="button" onClick={() => abortRef.current?.abort()} className="button-secondary !min-h-11 !text-[14px]">Cancel</button>}
              <span className="inline-flex items-center gap-2 text-[13px] text-[#9ba7a8]"><ShieldAlert size={15} className="text-[#e5b56e]" aria-hidden="true" />No changes are made to your systems</span>
            </div>
            <p aria-live="polite" className="min-h-5 text-[13px] text-[#9ba7a8]">{running ? events.length ? "Checking sources and preparing your report..." : "Starting your investigation..." : ""}</p>
          </form>
        </Panel>
      </div>
    </>
  );
}
