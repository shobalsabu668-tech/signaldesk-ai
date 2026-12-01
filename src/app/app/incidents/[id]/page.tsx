"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check, Download, FileText, ShieldCheck } from "lucide-react";
import { Suspense, useCallback, useEffect, useState } from "react";
import { ModeTag, Notice, PageHeading, Panel } from "@/components/workspace-ui";
import type { IncidentRecord } from "@/lib/models";
import { readCollection, upsertCollectionItem } from "@/lib/demo-store";
import { reportMarkdown } from "@/lib/report-format";
import type { InvestigationResult } from "@/lib/signaldesk";

type DetailRecord = IncidentRecord & { reportMarkdown?: string; planStatus?: string; planReviewNote?: string };

function ResultSections({ result }: { result: InvestigationResult }) {
  const report = result.report;
  return <div className="space-y-5">
    <Panel className="p-4 md:p-5"><p className="eyebrow !text-[8px]">Executive summary</p><p className="mt-3 text-[12px] leading-6 text-[#c2ceca]">{report.executiveSummary}</p><p className="mt-4 border-t border-white/[.06] pt-3 text-[10px] leading-5 text-[#879496]">{report.severityAssessment}</p></Panel>
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel className="p-4"><p className="eyebrow !text-[8px]">Diagnostic hypotheses</p><div className="mt-3 space-y-3">{result.diagnostics.hypotheses.map((hypothesis, index) => <article key={`${hypothesis.title}-${index}`} className="border-t border-white/[.06] pt-3 first:border-0 first:pt-0"><div className="flex items-start justify-between gap-3"><h3 className="text-[11px] font-medium text-[#d7e0dc]">{hypothesis.title}</h3><span className="mono shrink-0 text-[8px] text-[#d1ad77]">{Math.round(hypothesis.confidence * 100)}% · hypothesis</span></div><p className="mt-1.5 text-[10px] leading-5 text-[#869396]">{hypothesis.explanation}</p><div className="mt-2 flex flex-wrap gap-1.5">{hypothesis.supportingEvidenceRefs.map((id) => <a key={id} href={`#evidence-${id}`} className="mono rounded border border-[#a8e2c5]/15 px-1.5 py-1 text-[8px] text-[#a8e2c5]">{id}</a>)}</div><ul className="mt-2 list-disc space-y-1 pl-4 text-[9px] leading-4 text-[#738184]">{hypothesis.additionalChecks.map((check) => <li key={check}>{check}</li>)}</ul></article>)}</div></Panel>
      <Panel className="p-4"><p className="eyebrow !text-[8px]">Proposed plan</p><p className="mt-1.5 text-[9px] text-[#798689]">{result.resolution.executionNotice}</p><div className="mt-3 space-y-3">{result.resolution.actions.map((action, index) => <article key={`${action.title}-${index}`} className="border-t border-white/[.06] pt-3 first:border-0 first:pt-0"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-[11px] font-medium text-[#d7e0dc]">{action.title}</h3><span className="mono text-[8px] uppercase text-[#d1ad77]">{action.priority} · {action.risk} risk</span></div><p className="mt-1.5 text-[10px] leading-5 text-[#869396]">{action.explanation}</p><p className="mt-2 text-[9px] text-[#91a09f]">Procedure</p><ol className="mt-1 list-decimal space-y-1 pl-4 text-[9px] leading-4 text-[#758386]">{action.procedure.map((step) => <li key={step}>{step}</li>)}</ol><div className="mt-2 grid gap-2 sm:grid-cols-2"><p className="rounded bg-white/[.025] p-2 text-[9px] leading-4 text-[#8d9a9b]"><strong className="font-medium text-[#b9c5c1]">Verify:</strong> {action.verification.join(" ")}</p><p className="rounded bg-white/[.025] p-2 text-[9px] leading-4 text-[#8d9a9b]"><strong className="font-medium text-[#b9c5c1]">Rollback:</strong> {action.rollback.join(" ")}</p></div><div className="mt-2 flex flex-wrap gap-1">{action.evidenceRefs.map((id) => <a key={id} href={`#evidence-${id}`} className="mono rounded border border-[#a8e2c5]/15 px-1.5 py-1 text-[8px] text-[#a8e2c5]">{id}</a>)}</div></article>)}</div></Panel>
    </div>
    <Panel className="p-4 md:p-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="eyebrow !text-[8px]">Independent review</p><h3 className="mt-1.5 text-[12px] font-semibold">{result.review.status.replaceAll("_", " ")}</h3></div><span className={`mono rounded border px-2 py-1 text-[8px] ${result.review.status === "PASS" ? "border-[#a8e2c5]/20 text-[#a8e2c5]" : "border-[#e5b56e]/20 text-[#d1ad77]"}`}>{result.review.status}</span></div><p className="mt-2 text-[10px] leading-5 text-[#899699]">{result.review.confidenceAssessment}</p>{[...result.review.safetyConcerns, ...result.review.unsupportedClaims, ...result.review.contradictions, ...result.review.requiredCorrections].length > 0 && <ul className="mt-3 list-disc space-y-1 pl-4 text-[9px] leading-4 text-[#d3b17f]">{[...result.review.safetyConcerns, ...result.review.unsupportedClaims, ...result.review.contradictions, ...result.review.requiredCorrections].map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul>}</Panel>
    <Panel className="p-4 md:p-5"><p className="eyebrow !text-[8px]">Source evidence</p><div className="mt-3 space-y-2">{result.evidence.map((item) => <article id={`evidence-${item.id}`} key={item.id} className="scroll-mt-24 rounded border border-white/[.07] bg-[#0d1113] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><span className="mono rounded border border-[#a8e2c5]/15 px-1.5 py-1 text-[8px] text-[#a8e2c5]">{item.id}</span><span className="text-[9px] text-[#b0bcba]">{item.sourceLabel}</span></div><span className="mono text-[8px] text-[#677578]">{item.timestamp ?? item.sourceType}{item.lineNumber ? ` · line ${item.lineNumber}` : ""}</span></div><pre className="mono mt-2 overflow-x-auto whitespace-pre-wrap break-words text-[9px] leading-5 text-[#9eadaa]">{item.excerpt}</pre></article>)}</div></Panel>
    <Panel className="p-4 md:p-5"><p className="eyebrow !text-[8px]">Investigation report</p><h3 className="mt-2 text-[12px] font-semibold">Impact, checks, and follow-up</h3><div className="mt-4 grid gap-4 md:grid-cols-2">{[["Affected services", report.affectedServices], ["Verification checklist", report.verificationChecklist], ["Lessons learned", report.lessonsLearned], ["Preventive recommendations", report.preventiveRecommendations], ["Limitations", report.limitations]].map(([heading, items]) => <div key={String(heading)}><h4 className="text-[9px] font-medium text-[#b7c3bf]">{heading}</h4><ul className="mt-1.5 list-disc space-y-1 pl-4 text-[9px] leading-4 text-[#818f92]">{(items as string[]).length ? (items as string[]).map((item) => <li key={item}>{item}</li>) : <li>None recorded.</li>}</ul></div>)}</div></Panel>
  </div>;
}

function IncidentDetailContent() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [record, setRecord] = useState<DetailRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [decision, setDecision] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const local = readCollection<IncidentRecord>("incidents").find((item) => item.id === id);
      if (local) { setRecord(local); setLoading(false); return; }
      const response = await fetch(`/api/incidents/${encodeURIComponent(id)}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok || !body.incident) throw new Error(body.error ?? "The investigation could not be loaded.");
      setRecord(body.incident as DetailRecord);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The investigation could not be loaded.");
    } finally { setLoading(false); }
  }, [id]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  const download = () => {
    if (!record?.result) return;
    const text = record.reportMarkdown ?? reportMarkdown(record.result);
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${record.result.sanitizedIncident.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "signaldesk-report"}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const recordDecision = async (next: "approve" | "reject") => {
    if (!record) return;
    setDecision("Saving review decision…");
    try {
      const sessionResponse = await fetch("/api/session", { cache: "no-store" });
      const session = await sessionResponse.json();
      if (session.persistenceConfigured && session.authenticated) {
        const response = await fetch(`/api/incidents/${encodeURIComponent(record.id)}/approval`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision: next }) });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "The review decision could not be recorded.");
      }
      const updated = { ...record, planStatus: next === "approve" ? "approved" : "rejected", planApprovedAt: next === "approve" ? new Date().toISOString() : undefined };
      upsertCollectionItem("incidents", updated);
      setRecord(updated);
      setDecision(next === "approve" ? "Approval recorded. No remediation was executed." : "Plan declined. No remediation was executed.");
    } catch (caught) { setDecision(caught instanceof Error ? caught.message : "Could not record the decision."); }
  };

  const result = record?.result;
  return <>
    <Link href="/app/history" className="mb-5 inline-flex items-center gap-1.5 text-[10px] text-[#859294] hover:text-[#d0dad6]"><ArrowLeft size={12} /> Incident history</Link>
    {loading ? <Notice>Loading investigation record…</Notice> : error ? <Notice tone="error">{error} <Link href="/auth/sign-in" className="ml-1 underline">Sign in if this is a workspace record.</Link></Notice> : record ? <>
      <PageHeading eyebrow={`Incident / ${record.id.slice(0, 12)}`} title={record.title} description={`${record.service || "Service not supplied"} · ${record.environment} · Updated ${new Date(record.updatedAt).toLocaleString()}`} action={<div className="flex gap-2"><ModeTag mode={record.mode} /><button onClick={download} disabled={!result} className="button-secondary !min-h-9 !px-3 !text-[10px]"><Download size={13} /> Export report</button></div>} />
      {!result ? <Notice tone={record.status === "failed" ? "error" : "warning"}>{record.failureMessage ?? (record.status === "running" ? "Investigation is still running." : "This record has no report to display.")}</Notice> : <>
        {record.mode === "demo" && <div className="mb-4"><Notice tone="warning">DETERMINISTIC DEMO OUTPUT. These findings are generated by simple rules, not an AI model. Do not use synthetic output to change a live system.</Notice></div>}
        <div className="mb-4 grid gap-3 sm:grid-cols-3"><Panel className="p-3"><p className="eyebrow !text-[8px]">Severity</p><p className="mono mt-2 text-[17px] text-[#e9eeeb]">{result.severity.severity}</p><p className="mt-1 text-[9px] text-[#7c898c]">Confidence {Math.round(result.severity.confidence * 100)}%</p></Panel><Panel className="p-3"><p className="eyebrow !text-[8px]">Evidence items</p><p className="mono mt-2 text-[17px] text-[#e9eeeb]">{result.evidence.length}</p><p className="mt-1 text-[9px] text-[#7c898c]">Citations validated against source text</p></Panel><Panel className="p-3"><p className="eyebrow !text-[8px]">Reviewer</p><p className="mono mt-2 text-[17px] text-[#e9eeeb]">{result.review.status}</p><p className="mt-1 text-[9px] text-[#7c898c]">{result.correctionAttempts} bounded correction attempt(s)</p></Panel></div>
        <ResultSections result={result} />
        <Panel className="mt-5 p-4 md:p-5"><div className="flex items-start gap-3"><ShieldCheck size={15} className="mt-0.5 text-[#e5b56e]" /><div><h3 className="text-[11px] font-semibold text-[#dce5e1]">Human decision required</h3><p className="mt-1 text-[9px] leading-4 text-[#849194]">Approval records your review of this plan. It does not execute commands, call infrastructure APIs, or certify that the proposed steps are safe for your live system.</p></div></div><div className="mt-3 flex flex-wrap gap-2"><button disabled={record.planStatus === "approved" || Boolean(record.planApprovedAt)} onClick={() => void recordDecision("approve")} className="button-primary !min-h-9 !text-[10px] disabled:cursor-not-allowed disabled:opacity-50"><Check size={13} /> {record.planStatus === "approved" || record.planApprovedAt ? "Approval recorded" : "Record approval"}</button><button disabled={record.planStatus === "approved" || record.planStatus === "rejected"} onClick={() => void recordDecision("reject")} className="button-secondary !min-h-9 !text-[10px] disabled:cursor-not-allowed disabled:opacity-50">{record.planStatus === "rejected" ? "Plan declined" : "Decline plan"}</button><span aria-live="polite" className="self-center text-[9px] text-[#90a09d]">{decision || (record.planStatus === "rejected" ? "Plan declined. No remediation was executed." : "")}</span></div></Panel>
        <Panel className="mt-5 p-4"><p className="eyebrow !text-[8px]">Agent runs</p><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{result.agentRuns.map((run) => <div key={run.runId} className="rounded border border-white/[.07] bg-[#0c1012] p-2.5"><div className="flex items-center justify-between gap-2"><span className="text-[9px] font-medium capitalize text-[#bdc9c5]">{run.agentId}</span><span className={`size-1.5 rounded-full ${run.status === "completed" ? "bg-[#a8e2c5]" : "bg-[#ee817a]"}`} /></div><p className="mono mt-1 text-[8px] text-[#6d7b7d]">attempt {run.attempt} · {run.durationMs}ms · {run.mode}</p></div>)}</div><p className="mt-3 text-[8px] text-[#667477]"><FileText className="mr-1 inline" size={10} />Input redactions applied: {result.redactionsApplied}</p></Panel>
      </>}
    </> : null}
  </>;
}

export default function IncidentDetailPage() {
  return <Suspense fallback={<Notice>Loading incident record…</Notice>}>
    <IncidentDetailContent />
  </Suspense>;
}
