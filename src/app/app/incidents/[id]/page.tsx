"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check, Download, FileText, ShieldAlert, ShieldCheck } from "lucide-react";
import { Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ModeTag, Notice, PageHeading, Panel } from "@/components/workspace-ui";
import type { IncidentRecord } from "@/lib/models";
import { readCollection, upsertCollectionItem } from "@/lib/demo-store";
import { reportMarkdown } from "@/lib/report-format";
import { collectEvidenceReferences } from "@/lib/signaldesk/evidence";
import type { InvestigationResult } from "@/lib/signaldesk";

type DetailRecord = IncidentRecord & { reportMarkdown?: string; planStatus?: string; planReviewNote?: string };

const agentLabel: Record<string, string> = {
  intake: "Intake",
  severity: "Severity",
  diagnostics: "Diagnostics",
  knowledge: "Runbook retrieval",
  resolution: "Resolution plan",
  reviewer: "Independent reviewer",
  report: "Report",
};

function Label({ children }: { children: ReactNode }) {
  return <p className="eyebrow !text-[11px]">{children}</p>;
}

function EvidenceChip({ id, tone = "support" }: { id: string; tone?: "support" | "contradict" | "flag" }) {
  const color = tone === "contradict"
    ? "border-[#ee817a]/30 text-[#f0b0ab] hover:bg-[#ee817a]/10"
    : tone === "flag"
      ? "border-[#e5b56e]/35 text-[#e9c48c] hover:bg-[#e5b56e]/10"
      : "border-[#a8e2c5]/25 text-[#b6e4cc] hover:bg-[#a8e2c5]/10";
  return <a href={`#evidence-${id}`} className={`mono inline-flex min-h-7 items-center rounded border px-2 text-[11px] transition-colors ${color}`}>{id}</a>;
}

function RefRow({ label, ids, tone }: { label: string; ids: readonly string[]; tone?: "support" | "contradict" | "flag" }) {
  if (ids.length === 0) return null;
  return <div className="mt-3">
    <p className="text-[12px] text-[#98a5a7]">{label}</p>
    <div className="mt-1.5 flex flex-wrap gap-1.5">{ids.map((id) => <EvidenceChip key={id} id={id} tone={tone} />)}</div>
  </div>;
}

function BulletList({ items, tone = "neutral", empty = "None recorded." }: { items: readonly string[]; tone?: "neutral" | "warning"; empty?: string }) {
  if (items.length === 0) return <p className="mt-1.5 text-[13px] text-[#7f8c8f]">{empty}</p>;
  return <ul className={`mt-1.5 list-disc space-y-1.5 pl-5 text-[13px] leading-6 ${tone === "warning" ? "text-[#e2c08d]" : "text-[#aab6b5]"}`}>
    {items.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
  </ul>;
}

function ReviewPanel({ result }: { result: InvestigationResult }) {
  const review = result.review;
  const passed = review.status === "PASS";
  const corrected = result.agentRuns.find((run) => run.attempt > 1 && run.agentId !== "reviewer");
  const groups: Array<[string, string[], "neutral" | "warning"]> = [
    ["Safety concerns", review.safetyConcerns, "warning"],
    ["Unsupported claims", review.unsupportedClaims, "warning"],
    ["Contradictions", review.contradictions, "warning"],
    ["Required corrections", review.requiredCorrections, "warning"],
    ["Approved findings", review.approvedFindings, "neutral"],
  ];
  return <Panel className="p-5 md:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <Label>Independent review</Label>
        <h3 className="mt-2 text-[18px] font-semibold text-[#e7eeeb]">{passed ? "Passed review" : review.status === "BLOCKED" ? "Blocked by the reviewer" : "Needs human review"}</h3>
      </div>
      <span className={`mono rounded border px-2.5 py-1 text-[12px] ${passed ? "border-[#a8e2c5]/25 text-[#b6e4cc]" : "border-[#e5b56e]/30 text-[#e2c08d]"}`}>{review.status}</span>
    </div>
    <p className="mt-3 text-[14px] leading-6 text-[#b3bfbd]">{review.confidenceAssessment}</p>
    {corrected && <div className="mt-4 rounded-md border border-[#e5b56e]/20 bg-[#e5b56e]/[.05] p-3 text-[13px] leading-6 text-[#dcc193]">
      <strong className="font-semibold">Correction trail:</strong> the first review asked for a correction, so the {agentLabel[corrected.agentId]?.toLowerCase() ?? corrected.agentId} agent ran again (attempt {corrected.attempt}) and a second review checked the result.
    </div>}
    <div className="mt-4 grid gap-x-6 gap-y-4 md:grid-cols-2">
      {groups.filter(([, items]) => items.length > 0).map(([heading, items, tone]) => <div key={heading}>
        <h4 className="text-[13px] font-medium text-[#cdd7d3]">{heading}</h4>
        <BulletList items={items} tone={tone} />
      </div>)}
    </div>
    <RefRow label="Evidence the reviewer checked" ids={review.evidenceRefs} />
  </Panel>;
}

function HypothesesPanel({ result }: { result: InvestigationResult }) {
  return <Panel className="p-5 md:p-6">
    <Label>Diagnostic hypotheses</Label>
    <p className="mt-2 text-[13px] text-[#98a5a7]">Ranked explanations. None is a confirmed cause unless the evidence proves it.</p>
    <div className="mt-4 space-y-5">
      {result.diagnostics.hypotheses.map((hypothesis, index) => <article key={`${hypothesis.title}-${index}`} className="border-t border-white/[.07] pt-4 first:border-0 first:pt-0">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="text-[15px] font-medium text-[#e2eae7]">{index + 1}. {hypothesis.title}</h3>
          <span className="mono shrink-0 rounded border border-[#e5b56e]/25 px-2 py-0.5 text-[12px] text-[#e2c08d]">{Math.round(hypothesis.confidence * 100)}% · hypothesis</span>
        </div>
        <p className="mt-2 text-[14px] leading-6 text-[#aab6b5]">{hypothesis.explanation}</p>
        <RefRow label="Supporting evidence" ids={hypothesis.supportingEvidenceRefs} />
        <RefRow label="Contradicting evidence" ids={hypothesis.contradictingEvidenceRefs} tone="contradict" />
        {hypothesis.supportingEvidenceRefs.length === 0 && <p className="mt-3 text-[13px] text-[#e2c08d]">No log line supports this hypothesis yet.</p>}
        {hypothesis.additionalChecks.length > 0 && <div className="mt-3"><p className="text-[12px] text-[#98a5a7]">Checks to run next</p><BulletList items={hypothesis.additionalChecks} /></div>}
      </article>)}
    </div>
    {result.diagnostics.uncertainty.length > 0 && <div className="mt-5 border-t border-white/[.07] pt-4"><p className="text-[12px] text-[#98a5a7]">Uncertainty</p><BulletList items={result.diagnostics.uncertainty} /></div>}
  </Panel>;
}

function TimelinePanel({ result }: { result: InvestigationResult }) {
  const timeline = result.report.timeline.length ? result.report.timeline : result.intake.timeline;
  return <Panel className="p-5 md:p-6">
    <Label>Timeline</Label>
    {timeline.length === 0 ? <p className="mt-3 text-[13px] text-[#7f8c8f]">No timestamped observations were found in the submitted evidence.</p> : <ol className="mt-4 space-y-3 border-l border-white/[.1] pl-4">
      {timeline.map((entry, index) => <li key={`${entry.timestamp ?? "none"}-${index}`} className="relative">
        <span className="absolute -left-[21px] top-2 size-2 rounded-full bg-[#a8e2c5]/70" aria-hidden="true" />
        <p className="mono text-[12px] text-[#98a5a7]">{entry.timestamp ?? "Time not supplied"}</p>
        <p className="mt-0.5 break-words text-[13px] leading-6 text-[#c2ccc9]">{entry.observation}</p>
        {entry.evidenceRefs.length > 0 && <div className="mt-1 flex flex-wrap gap-1.5">{entry.evidenceRefs.map((id) => <EvidenceChip key={id} id={id} />)}</div>}
      </li>)}
    </ol>}
  </Panel>;
}

function PlanPanel({ result }: { result: InvestigationResult }) {
  return <Panel className="p-5 md:p-6">
    <Label>Proposed plan</Label>
    <p className="mt-2 text-[13px] text-[#98a5a7]">{result.resolution.executionNotice}</p>
    {result.resolution.actions.length === 0 && <p className="mt-4 text-[13px] text-[#7f8c8f]">No action was proposed.</p>}
    <div className="mt-4 space-y-5">
      {result.resolution.actions.map((action, index) => <article key={`${action.title}-${index}`} className="border-t border-white/[.07] pt-4 first:border-0 first:pt-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-medium text-[#e2eae7]">{action.title}</h3>
          <span className="mono rounded border border-white/[.12] px-2 py-0.5 text-[12px] uppercase text-[#c7d1cd]">{action.priority} · {action.risk} risk</span>
        </div>
        <p className="mt-2 text-[14px] leading-6 text-[#aab6b5]">{action.explanation}</p>
        {action.prerequisites.length > 0 && <div className="mt-3"><p className="text-[12px] text-[#98a5a7]">Before you start</p><BulletList items={action.prerequisites} /></div>}
        <p className="mt-3 text-[12px] text-[#98a5a7]">Procedure</p>
        <ol className="mt-1.5 list-decimal space-y-1.5 pl-5 text-[13px] leading-6 text-[#aab6b5]">{action.procedure.map((step) => <li key={step}>{step}</li>)}</ol>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-md bg-white/[.03] p-3"><p className="text-[12px] font-medium text-[#cdd7d3]">How to verify</p><BulletList items={action.verification} /></div>
          <div className="rounded-md bg-white/[.03] p-3"><p className="text-[12px] font-medium text-[#cdd7d3]">How to roll back</p><BulletList items={action.rollback} /></div>
        </div>
        <RefRow label="Based on" ids={action.evidenceRefs} />
      </article>)}
    </div>
  </Panel>;
}

function EvidencePanel({ result }: { result: InvestigationResult }) {
  const flags = useMemo(() => new Map((result.guardrails?.instructionLikeEvidence ?? []).map((flag) => [flag.evidenceId, flag.signals])), [result]);
  const cited = useMemo(() => new Set(collectEvidenceReferences({
    intake: result.intake,
    severity: result.severity,
    diagnostics: result.diagnostics,
    knowledge: result.knowledge,
    resolution: result.resolution,
    review: result.review,
    report: result.report,
    guardrails: result.guardrails,
  })), [result]);
  const [showAll, setShowAll] = useState(false);
  const citedItems = result.evidence.filter((item) => cited.has(item.id));
  const visible = showAll || citedItems.length === 0 ? result.evidence : citedItems;

  return <Panel className="p-5 md:p-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <Label>Source evidence</Label>
        <p className="mt-2 text-[13px] text-[#98a5a7]">{citedItems.length} of {result.evidence.length} items are cited. Every citation was checked against this list.</p>
      </div>
      {citedItems.length > 0 && citedItems.length < result.evidence.length && <button type="button" onClick={() => setShowAll((value) => !value)} className="button-secondary !min-h-9 !px-3 !text-[13px]" aria-pressed={showAll}>
        {showAll ? "Show cited only" : `Show all ${result.evidence.length}`}
      </button>}
    </div>
    <div className="mt-4 space-y-2">
      {visible.map((item) => {
        const signals = flags.get(item.id);
        return <article id={`evidence-${item.id}`} key={item.id} className={`scroll-mt-24 rounded-md border bg-[#0d1113] p-3.5 transition-colors target:border-[#a8e2c5]/60 target:bg-[#a8e2c5]/[.06] ${signals ? "border-[#e5b56e]/35" : "border-white/[.08]"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mono rounded border border-[#a8e2c5]/25 px-2 py-0.5 text-[12px] text-[#b6e4cc]">{item.id}</span>
              <span className="text-[13px] text-[#c2ccc9]">{item.sourceLabel}</span>
              {!cited.has(item.id) && <span className="text-[12px] text-[#7f8c8f]">not cited</span>}
            </div>
            <span className="mono text-[12px] text-[#8a9799]">{item.timestamp ?? item.sourceType}{item.lineNumber ? ` · line ${item.lineNumber}` : ""}</span>
          </div>
          {signals && <p className="mt-2 flex items-start gap-1.5 text-[12px] leading-5 text-[#e2c08d]"><ShieldAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />Instruction-like text ({signals.join("; ")}). Treated as data and not followed.</p>}
          <pre className="mono mt-2 overflow-x-auto whitespace-pre-wrap break-words text-[12px] leading-5 text-[#b0bdbb]">{item.excerpt}</pre>
        </article>;
      })}
    </div>
  </Panel>;
}

function ReportDetails({ result }: { result: InvestigationResult }) {
  const report = result.report;
  const sections: Array<[string, string[]]> = [
    ["Affected services", report.affectedServices],
    ["Verification checklist", report.verificationChecklist],
    ["Rollback plan", report.rollbackPlan],
    ["Lessons learned", report.lessonsLearned],
    ["Preventive recommendations", report.preventiveRecommendations],
    ["Limitations", report.limitations],
  ];
  return <Panel className="p-5 md:p-6">
    <Label>Investigation report</Label>
    <h3 className="mt-2 text-[16px] font-semibold text-[#e2eae7]">Impact, checks, and follow-up</h3>
    <div className="mt-4 grid gap-x-6 gap-y-5 md:grid-cols-2">
      {sections.map(([heading, items]) => <div key={heading}><h4 className="text-[13px] font-medium text-[#cdd7d3]">{heading}</h4><BulletList items={items} /></div>)}
    </div>
  </Panel>;
}

function AgentRunsPanel({ result }: { result: InvestigationResult }) {
  return <Panel className="p-5 md:p-6">
    <Label>Agent runs</Label>
    <p className="mt-2 text-[13px] text-[#98a5a7]">In the order they finished. A second attempt means the reviewer asked for a correction.</p>
    <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {result.agentRuns.map((run) => <li key={run.runId} className="rounded-md border border-white/[.08] bg-[#0c1012] p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-[#d3dcd8]">{agentLabel[run.agentId] ?? run.agentId}</span>
          <span className={`text-[12px] ${run.status === "completed" ? "text-[#b6e4cc]" : "text-[#f0b0ab]"}`}>{run.status}</span>
        </div>
        <p className="mono mt-1.5 text-[12px] text-[#8a9799]">attempt {run.attempt} · {run.durationMs} ms · {run.mode === "demo" ? "demo rules" : "model"}</p>
        {(run.outputRepairs || run.usage?.totalTokens) ? <p className="mono mt-1 text-[12px] text-[#8a9799]">{run.outputRepairs ? `${run.outputRepairs} output repair · ` : ""}{run.usage?.totalTokens ? `${run.usage.totalTokens} tokens` : ""}</p> : null}
      </li>)}
    </ol>
    <p className="mt-4 flex items-center gap-1.5 text-[12px] text-[#8a9799]"><FileText size={14} aria-hidden="true" />Secrets redacted from the input: {result.redactionsApplied}</p>
  </Panel>;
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
  const flags = result?.guardrails?.instructionLikeEvidence ?? [];
  const approved = record?.planStatus === "approved" || Boolean(record?.planApprovedAt);
  return <>
    <Link href="/app/history" className="mb-5 inline-flex min-h-10 items-center gap-1.5 rounded px-1 text-[13px] text-[#a5b0b2] hover:text-[#edf2f1]"><ArrowLeft size={15} aria-hidden="true" /> Incident history</Link>
    {loading ? <Notice>Loading investigation record…</Notice> : error ? <Notice tone="error">{error} <Link href="/auth/sign-in" className="ml-1 underline">Sign in if this is a workspace record.</Link></Notice> : record ? <>
      <PageHeading eyebrow={`Incident / ${record.id.slice(0, 12)}`} title={record.title} description={`${record.service || "Service not supplied"} · ${record.environment} · Updated ${new Date(record.updatedAt).toLocaleString()}`} action={<div className="flex flex-wrap items-center gap-2"><ModeTag mode={record.mode} /><button onClick={download} disabled={!result} className="button-secondary !min-h-10 !px-3 !text-[13px]"><Download size={15} aria-hidden="true" /> Export report</button></div>} />
      {!result ? <Notice tone={record.status === "failed" ? "error" : "warning"}>{record.failureMessage ?? (record.status === "running" ? "Investigation is still running." : "This record has no report to display.")}</Notice> : <div className="space-y-5">
        {record.mode === "demo" && <Notice tone="warning">DETERMINISTIC DEMO OUTPUT. These findings come from simple rules, not an AI model. Do not use synthetic output to change a live system.</Notice>}
        {record.persistenceWarning && <Notice tone="warning">{record.persistenceWarning}</Notice>}
        {flags.length > 0 && <Notice tone="warning"><span className="flex items-start gap-2"><ShieldAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" /><span>Instruction-like text was found in {flags.map((flag) => flag.evidenceId).join(", ")}. SignalDesk treated it as data and did not follow it, so this incident stays with a human reviewer. <span className="ml-1 inline-flex flex-wrap gap-1.5 align-middle">{flags.map((flag) => <EvidenceChip key={flag.evidenceId} id={flag.evidenceId} tone="flag" />)}</span></span></span></Notice>}

        <div className="grid gap-3 sm:grid-cols-3">
          <Panel className="p-4"><Label>Severity</Label><p className="mono mt-2 text-[24px] text-[#e9eeeb]">{result.severity.severity}</p><p className="mt-1 text-[13px] text-[#98a5a7]">Confidence {Math.round(result.severity.confidence * 100)}%</p></Panel>
          <Panel className="p-4"><Label>Reviewer</Label><p className="mono mt-2 text-[24px] text-[#e9eeeb]">{result.review.status.replaceAll("_", " ")}</p><p className="mt-1 text-[13px] text-[#98a5a7]">{result.correctionAttempts} correction round{result.correctionAttempts === 1 ? "" : "s"}</p></Panel>
          <Panel className="p-4"><Label>Outcome</Label><p className="mt-2 text-[18px] font-medium text-[#e9eeeb]">{result.status === "complete" ? "Ready for your decision" : "Needs human review"}</p><p className="mt-1 text-[13px] text-[#98a5a7]">{result.evidence.length} evidence items checked</p></Panel>
        </div>

        <Panel className="p-5 md:p-6"><Label>Executive summary</Label><p className="mt-3 text-[15px] leading-7 text-[#d0dad6]">{result.report.executiveSummary}</p><p className="mt-4 border-t border-white/[.07] pt-3 text-[13px] leading-6 text-[#a3afae]">{result.report.severityAssessment}</p></Panel>
        <ReviewPanel result={result} />
        <div className="grid gap-5 lg:grid-cols-2"><HypothesesPanel result={result} /><TimelinePanel result={result} /></div>
        <PlanPanel result={result} />
        <Panel className="p-5 md:p-6"><div className="flex items-start gap-3"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#e5b56e]" aria-hidden="true" /><div><h3 className="text-[15px] font-semibold text-[#dce5e1]">Human decision required</h3><p className="mt-1 text-[13px] leading-6 text-[#a3afae]">Approval records your review of this plan. It does not execute commands, call infrastructure APIs, or certify that the proposed steps are safe for your live system.</p></div></div><div className="mt-4 flex flex-wrap gap-2"><button disabled={approved} onClick={() => void recordDecision("approve")} className="button-primary !min-h-10 !text-[13px] disabled:cursor-not-allowed disabled:opacity-50"><Check size={15} aria-hidden="true" /> {approved ? "Approval recorded" : "Record approval"}</button><button disabled={record.planStatus === "approved" || record.planStatus === "rejected"} onClick={() => void recordDecision("reject")} className="button-secondary !min-h-10 !text-[13px] disabled:cursor-not-allowed disabled:opacity-50">{record.planStatus === "rejected" ? "Plan declined" : "Decline plan"}</button><span aria-live="polite" className="self-center text-[13px] text-[#a3afae]">{decision || (record.planStatus === "rejected" ? "Plan declined. No remediation was executed." : "")}</span></div></Panel>
        <EvidencePanel result={result} />
        <ReportDetails result={result} />
        <AgentRunsPanel result={result} />
      </div>}
    </> : null}
  </>;
}

export default function IncidentDetailPage() {
  return <Suspense fallback={<Notice>Loading incident record…</Notice>}>
    <IncidentDetailContent />
  </Suspense>;
}
