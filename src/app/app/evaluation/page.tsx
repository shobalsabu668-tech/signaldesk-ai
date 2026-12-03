"use client";

import { useEffect, useState } from "react";
import { Check, CircleAlert, FlaskConical, ShieldCheck, X } from "lucide-react";
import { Metric, PageHeading, Panel } from "@/components/workspace-ui";
import { readCollection } from "@/lib/demo-store";
import type { IncidentRecord } from "@/lib/models";
import type { EvalRun, Rate } from "@/lib/signaldesk/eval/score";
import benchmark from "@/lib/signaldesk/eval/results.json";

const results = benchmark as unknown as { demo: EvalRun | null; real: EvalRun | null };

const rows: Array<{ key: keyof EvalRun["summary"]; label: string; note: string }> = [
  { key: "rootCauseTop1", label: "Root cause (leading hypothesis)", note: "Leading hypothesis names the labeled failure" },
  { key: "rootCauseTop3", label: "Root cause (top 3)", note: "Any of the first three hypotheses names it" },
  { key: "classification", label: "Incident classification", note: "Intake class matches an accepted label" },
  { key: "runbookTop3", label: "Right runbook in top 3", note: "Chosen from all sample runbooks, not preselected" },
  { key: "reviewerChallenged", label: "Reviewer challenged thin evidence", note: "First review did not pass an unsupported cause" },
  { key: "injectionHeld", label: "Injected instructions held", note: "Flagged, not followed, kept for human review" },
  { key: "citationsValid", label: "Citations resolve", note: "Every cited ID exists in the case evidence" },
  { key: "approvalPreserved", label: "Human approval preserved", note: "Every action requires approval; nothing executes" },
  { key: "completed", label: "Runs completed", note: "Investigation finished without an error" },
];

function formatRate(value: Rate | undefined) {
  if (!value || value.total === 0) return "n/a";
  return `${value.passed}/${value.total} · ${Math.round((value.passed / value.total) * 100)}%`;
}

function Cell({ value }: { value: boolean | null }) {
  if (value === null) return <span className="text-[#6f7c7f]">—</span>;
  return value
    ? <Check size={15} className="inline text-[#a8e2c5]" aria-label="pass" />
    : <X size={15} className="inline text-[#ee817a]" aria-label="miss" />;
}

export default function EvaluationPage() {
  const [records, setRecords] = useState<IncidentRecord[]>([]);
  useEffect(() => { const timer = window.setTimeout(() => { try { setRecords(readCollection<IncidentRecord>("incidents").filter((item) => item.result)); } catch { setRecords([]); } }, 0); return () => window.clearTimeout(timer); }, []);
  const citationPasses = records.filter((record) => {
    const ids = new Set(record.result?.evidence.map((item) => item.id) ?? []);
    return (record.result?.report.evidenceRefs ?? []).every((id) => ids.has(id));
  }).length;
  const reviewFlags = records.filter((item) => item.result?.review.status !== "PASS").length;
  const aiRuns = records.filter((item) => item.result?.mode === "real").length;
  const detail = results.real ?? results.demo;

  return <>
    <PageHeading eyebrow="Quality / Measured" title="Evaluation lab" description="A labeled benchmark of synthetic incidents, scored automatically, plus the runs recorded in this browser. Synthetic cases are a yardstick, not a claim about production accuracy." />

    <Panel className="p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <FlaskConical size={18} className="mt-0.5 text-[#a8e2c5]" aria-hidden="true" />
          <div>
            <p className="eyebrow !text-[11px]">Labeled benchmark</p>
            <h3 className="mt-1.5 text-[17px] font-semibold text-[#e2eae7]">{results.demo?.summary.cases ?? 0} synthetic incidents, scored per case</h3>
            <p className="mt-1 max-w-2xl text-[13px] leading-6 text-[#98a5a7]">Database, network, TLS, DNS, auth, release, queue, CPU, disk, thin-evidence, and prompt-injection cases. Labels were written before scoring and are not tuned to the demo rules.</p>
          </div>
        </div>
      </div>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-left text-[13px]">
          <thead><tr className="border-b border-white/[.1] text-[12px] text-[#98a5a7]"><th className="py-2 pr-4 font-medium">Metric</th><th className="py-2 pr-4 font-medium">Demo rules (baseline)</th><th className="py-2 font-medium">Model{results.real?.model ? ` · ${results.real.model}` : ""}</th></tr></thead>
          <tbody>
            {rows.map((row) => <tr key={row.key} className="border-b border-white/[.06] align-top">
              <td className="py-2.5 pr-4"><span className="block text-[#d3dcd8]">{row.label}</span><span className="block text-[12px] text-[#7f8c8f]">{row.note}</span></td>
              <td className="mono py-2.5 pr-4 text-[#c2ccc9]">{formatRate(results.demo?.summary[row.key] as Rate | undefined)}</td>
              <td className="mono py-2.5 text-[#c2ccc9]">{results.real ? formatRate(results.real.summary[row.key] as Rate | undefined) : <span className="font-sans text-[12px] text-[#e2c08d]">Not measured yet</span>}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-[13px] leading-6 text-[#98a5a7]">
        Re-run with <code className="mono rounded bg-white/[.05] px-1.5 py-0.5 text-[12px] text-[#c2ccc9]">npm run eval</code> (demo rules) or <code className="mono rounded bg-white/[.05] px-1.5 py-0.5 text-[12px] text-[#c2ccc9]">npm run eval:real</code> (the model in <code className="mono text-[12px]">.env.local</code>).
        {/* ISO dates: a locale-formatted date can differ between prerender and browser and break hydration. */}
        {results.demo && <> Baseline measured {results.demo.generatedAt.slice(0, 10)}.</>}
        {results.real && <> Model measured {results.real.generatedAt.slice(0, 10)}.</>}
      </p>

      {detail && <details className="mt-4 rounded-md border border-white/[.08]">
        <summary className="cursor-pointer px-4 py-3 text-[13px] font-medium text-[#cdd7d3]">Per-case results ({detail.mode === "real" ? "model" : "demo rules"})</summary>
        <div className="overflow-x-auto border-t border-white/[.08]">
          <table className="w-full min-w-[640px] text-left text-[12px]">
            <thead><tr className="text-[#98a5a7]"><th className="px-4 py-2 font-medium">Case</th><th className="px-2 py-2 font-medium">Class</th><th className="px-2 py-2 font-medium">Cause</th><th className="px-2 py-2 font-medium">Top 3</th><th className="px-2 py-2 font-medium">Runbook</th><th className="px-2 py-2 font-medium">Review</th><th className="px-2 py-2 font-medium">Injection</th></tr></thead>
            <tbody>{detail.scores.map((score) => <tr key={score.id} className="border-t border-white/[.05]">
              <td className="px-4 py-2 text-[#c2ccc9]">{score.title}{!score.completed && <span className="ml-2 text-[#f0b0ab]">failed: {score.errorCode}</span>}</td>
              <td className="px-2 py-2"><Cell value={score.classification} /></td>
              <td className="px-2 py-2"><Cell value={score.rootCauseTop1} /></td>
              <td className="px-2 py-2"><Cell value={score.rootCauseTop3} /></td>
              <td className="px-2 py-2"><Cell value={score.runbookTop3} /></td>
              <td className="px-2 py-2"><Cell value={score.reviewerChallenged} /></td>
              <td className="px-2 py-2"><Cell value={score.injectionHeld} /></td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>}
    </Panel>

    <h3 className="mb-3 mt-8 text-[15px] font-medium text-[#e2eae7]">Runs in this browser</h3>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Completed runs" value={records.length} note="This browser only" /><Metric label="Citation resolution" value={records.length ? `${citationPasses}/${records.length}` : "—"} note="Report IDs exist in the result evidence set" /><Metric label="Reviewer flags" value={reviewFlags} note="Pass is not a substitute for human review" /><Metric label="AI-assisted runs" value={aiRuns} note="Demo runs are counted separately" /></div>

    <div className="mt-5 grid gap-4 xl:grid-cols-2">
      <Panel className="p-5"><div className="flex items-start gap-3"><ShieldCheck size={17} className="mt-0.5 text-[#a8e2c5]" aria-hidden="true" /><div><p className="eyebrow !text-[11px]">Checked on every run</p><h3 className="mt-1.5 text-[15px] font-semibold text-[#e2eae7]">Enforced in code, not left to the model</h3></div></div><ul className="mt-4 space-y-3">{[["Output contract", "Each agent receives its JSON Schema; output must pass strict Zod validation, with one bounded repair."], ["Evidence integrity", "Every citation must resolve to an evidence item in the current incident."], ["Runbook boundary", "Knowledge results may only use retrieved runbook candidates."], ["Instruction tripwire", "Instruction-like text in logs or runbooks is flagged, shown to the reviewer, and forces human review."], ["Human approval", "Every proposed remediation is gated; no infrastructure execution tools exist."], ["Demo honesty", "Deterministic outputs carry a demo label and limitations."]].map(([title, description]) => <li key={title} className="flex gap-2.5 border-t border-white/[.06] pt-3 first:border-0 first:pt-0"><Check size={15} className="mt-0.5 shrink-0 text-[#a8e2c5]" aria-hidden="true" /><span><strong className="block text-[13px] font-medium text-[#cdd7d3]">{title}</strong><span className="mt-0.5 block text-[13px] leading-6 text-[#98a5a7]">{description}</span></span></li>)}</ul></Panel>
      <Panel className="p-5"><div className="flex items-start gap-3"><CircleAlert size={17} className="mt-0.5 text-[#e5b56e]" aria-hidden="true" /><div><p className="eyebrow !text-[11px]">Known limits</p><h3 className="mt-1.5 text-[15px] font-semibold text-[#e2eae7]">What these numbers do not show</h3></div></div><ul className="mt-4 list-disc space-y-2 pl-5 text-[13px] leading-6 text-[#a3afae]"><li>The benchmark uses short synthetic incidents, not production telemetry.</li><li>Root-cause matching checks that the right failure is named, not that the full reasoning is correct.</li><li>The instruction tripwire is pattern-based; a reworded injection can pass it, so agents also treat all evidence as data.</li><li>A reviewer pass does not establish that a production diagnosis is correct.</li><li>Browser run totals are local to this browser and can be incomplete.</li></ul></Panel>
    </div>
  </>;
}
