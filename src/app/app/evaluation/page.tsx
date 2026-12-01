"use client";

import { useEffect, useState } from "react";
import { Check, CircleAlert, ShieldCheck } from "lucide-react";
import { Metric, PageHeading, Panel } from "@/components/workspace-ui";
import { readCollection } from "@/lib/demo-store";
import type { IncidentRecord } from "@/lib/models";

export default function EvaluationPage() {
  const [records, setRecords] = useState<IncidentRecord[]>([]);
  useEffect(() => { const timer = window.setTimeout(() => { try { setRecords(readCollection<IncidentRecord>("incidents").filter((item) => item.result)); } catch { setRecords([]); } }, 0); return () => window.clearTimeout(timer); }, []);
  const citationPasses = records.filter((record) => {
    const ids = new Set(record.result?.evidence.map((item) => item.id) ?? []);
    return (record.result?.report.evidenceRefs ?? []).every((id) => ids.has(id));
  }).length;
  const reviewFlags = records.filter((item) => item.result?.review.status !== "PASS").length;
  const outputModes = records.reduce((count, item) => ({ ...count, [item.result?.mode ?? "demo"]: (count[item.result?.mode ?? "demo"] ?? 0) + 1 }), {} as Record<string, number>);
  return <>
    <PageHeading eyebrow="Quality / Observed runs" title="Evaluation lab" description="Review the safety checks and observed local results. These counts describe runs in this browser; they are not a representative benchmark or accuracy claim." />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Observed completed runs" value={records.length} note="This browser only" /><Metric label="Citation resolution" value={records.length ? `${citationPasses}/${records.length}` : "—"} note="Report IDs exist in the result evidence set" /><Metric label="Reviewer flags" value={reviewFlags} note="Pass is not a substitute for human review" /><Metric label="AI-assisted runs" value={outputModes.real ?? 0} note="Synthetic demo runs are counted separately" /></div>
    <div className="mt-5 grid gap-4 xl:grid-cols-2">
      <Panel className="p-4 md:p-5"><div className="flex items-start gap-3"><ShieldCheck size={15} className="mt-0.5 text-[#a8e2c5]" /><div><p className="eyebrow !text-[8px]">Evaluation rubric</p><h3 className="mt-1.5 text-[12px] font-semibold">What each run checks</h3></div></div><ul className="mt-4 space-y-3">{[["Schema validity", "Agent output must match strict Zod schemas."], ["Evidence integrity", "Every citation must resolve to an evidence item in the current incident."], ["Runbook boundary", "Knowledge results may only use retrieved runbook candidates."], ["Human approval", "Every proposed remediation is gated; no infrastructure execution tools exist."], ["Reviewer check", "The final review reports unsupported claims, contradictions, and safety concerns."], ["Demo honesty", "Deterministic outputs carry a demo label and limitations." ]].map(([title, description]) => <li key={title} className="flex gap-2 border-t border-white/[.06] pt-3 first:border-0 first:pt-0"><Check size={12} className="mt-0.5 shrink-0 text-[#a8e2c5]" /><span><strong className="block text-[10px] font-medium text-[#bcc8c4]">{title}</strong><span className="mt-1 block text-[9px] leading-4 text-[#788689]">{description}</span></span></li>)}</ul></Panel>
      <Panel className="p-4 md:p-5"><div className="flex items-start gap-3"><CircleAlert size={15} className="mt-0.5 text-[#e5b56e]" /><div><p className="eyebrow !text-[8px]">Known limits</p><h3 className="mt-1.5 text-[12px] font-semibold">No unsupported quality claims</h3></div></div><ul className="mt-4 list-disc space-y-2 pl-4 text-[9px] leading-5 text-[#899699]"><li>Observed run totals are browser-local and can be incomplete.</li><li>Demo mode uses hand-written deterministic patterns; its results are not model evaluations.</li><li>No real incident dataset, calibrated severity benchmark, or comparative model score is bundled.</li><li>A reviewer status does not establish that a production diagnosis is correct.</li><li>Use the test command and the documented synthetic cases before a hackathon demo or code change.</li></ul></Panel>
    </div>
    <Panel className="mt-5 p-4"><p className="eyebrow !text-[8px]">Mode split</p><div className="mt-3 flex flex-wrap gap-3 text-[10px] text-[#879496]"><span>AI-assisted: <strong className="text-[#c8d3cf]">{outputModes.real ?? 0}</strong></span><span>Deterministic demo: <strong className="text-[#c8d3cf]">{outputModes.demo ?? 0}</strong></span><span>Reviewer needs review: <strong className="text-[#d1ad77]">{reviewFlags}</strong></span></div></Panel>
  </>;
}
