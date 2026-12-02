import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenText,
  Check,
  FileSearch,
  FileText,
  Gauge,
  GitBranch,
  Inbox,
  Microscope,
  RotateCcw,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import IncidentModel from "@/components/incident-model/incident-model";
import RevealOnScroll from "@/components/reveal-on-scroll";

interface Agent {
  name: string;
  icon: LucideIcon;
  role: string;
  output: string;
}

/** The investigation pipeline, in the order the orchestrator runs it. */
const pipeline: { step: string; agents: Agent[]; note?: string }[] = [
  {
    step: "01",
    agents: [{ name: "Intake", icon: Inbox, role: "Summarizes the report, names affected services and error signatures, and lists what is missing.", output: "Cited timeline" }],
  },
  {
    step: "02",
    note: "Run in parallel",
    agents: [
      { name: "Severity", icon: Gauge, role: "Rates impact and urgency, with a confidence score.", output: "SEV-1 to SEV-4" },
      { name: "Diagnostics", icon: Microscope, role: "Ranks hypotheses with supporting and contradicting evidence.", output: "Hypotheses" },
    ],
  },
  {
    step: "03",
    agents: [{ name: "Knowledge", icon: BookOpenText, role: "Matches runbooks from your library and flags missing documentation.", output: "Runbook matches" }],
  },
  {
    step: "04",
    agents: [{ name: "Resolution", icon: Wrench, role: "Drafts steps with verification and rollback. Each one needs human approval; nothing is executed.", output: "Reviewable plan" }],
  },
  {
    step: "05",
    agents: [{ name: "Reviewer", icon: ShieldCheck, role: "Checks every claim against the evidence it cites.", output: "Pass · Needs review · Blocked" }],
    note: "Can send one correction back to the agent concerned",
  },
  {
    step: "06",
    agents: [{ name: "Report", icon: FileText, role: "Assembles the summary, severity, timeline, and plan with citations intact.", output: "Cited report" }],
  },
];

export default function Home() {
  return (
    <main className="overflow-hidden bg-[#0b0e10]">
      <RevealOnScroll />

      <header className="relative z-10 border-b border-white/[.07]">
        <nav aria-label="Main navigation" className="mx-auto flex h-[72px] max-w-[1280px] items-center justify-between px-5 md:px-8">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-[7px] border border-[#a8e2c5]/35 bg-[#a8e2c5]/[.08] text-[#a8e2c5]">
              <GitBranch size={16} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span className="text-[14px] font-semibold tracking-[-.02em]">signaldesk<span className="text-[#a8e2c5]">.</span></span>
            <span className="hidden border-l border-white/10 pl-3 font-mono text-[10px] uppercase tracking-[.13em] text-[#788589] sm:inline">incident intelligence</span>
          </Link>

          <div className="hidden items-center gap-8 text-[12px] text-[#98a4a6] md:flex">
            <a className="text-link" href="#workflow">How to use</a>
            <a className="text-link" href="#agents">Agents</a>
            <a className="text-link" href="#evidence">Evidence</a>
            <a className="text-link" href="#safety">Safety</a>
          </div>

          <Link href="/app" className="inline-flex min-h-9 items-center gap-2 rounded-md border border-white/10 bg-white/[.035] px-3 text-[12px] font-medium transition hover:border-white/20 hover:bg-white/[.07]">
            Open SignalDesk <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </nav>
      </header>

      <section className="relative isolate mx-auto grid min-h-0 max-w-[1280px] items-center gap-10 px-5 pb-14 pt-12 lg:min-h-[760px] lg:grid-cols-[.92fr_1.08fr] lg:gap-4 md:px-8 md:pb-20 md:pt-16">
        <div className="quiet-grid pointer-events-none absolute inset-x-0 top-0 -z-10 h-[90%] opacity-70" />
        <div className="pointer-events-none absolute -left-48 top-[14%] -z-10 size-[520px] rounded-full bg-[#163229]/20 blur-[100px]" />

        <div className="relative z-10 max-w-[590px]">
          <div className="hero-enter mb-7 inline-flex items-center gap-2 rounded-full border border-[#a8e2c5]/15 bg-[#a8e2c5]/[.045] px-3 py-1.5">
            <span className="size-1.5 rounded-full bg-[#a8e2c5] shadow-[0_0_9px_rgba(168,226,197,.75)]" />
            <span className="eyebrow !text-[9px] !tracking-[.12em]">Incident response made clearer</span>
          </div>
          <h1 className="hero-enter max-w-[650px] text-balance text-[clamp(2.1rem,4.4vw,3.5rem)] font-medium leading-[1.03] tracking-[-.05em] text-[#eef2f0]" style={{ ["--enter-delay" as string]: "70ms" }}>
            Investigate incidents.<br />
            <span className="text-[#a8e2c5]">See the evidence.</span>
          </h1>
          <p className="hero-enter mt-7 max-w-[495px] text-[15px] leading-7 text-[#9aa7a8] md:text-[16px]" style={{ ["--enter-delay" as string]: "140ms" }}>
            Describe what happened. SignalDesk checks available logs and runbooks, then prepares cited findings and safe next steps for your team to review.
          </p>

          <div className="hero-enter mt-8 flex flex-col gap-3 sm:flex-row" style={{ ["--enter-delay" as string]: "210ms" }}>
            <Link href="/app" className="button-primary" data-cursor="magnetic" data-cursor-label="START">
              Start an investigation <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/app/new?demo=database&run=1" className="button-secondary" data-cursor="button" data-cursor-label="DEMO">
              Run guided demo <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
          <p className="hero-enter mt-3 max-w-[480px] text-[12px] leading-5 text-[#9aa7a8]" style={{ ["--enter-delay" as string]: "240ms" }}>
            The demo uses synthetic data. No model call or system changes.
          </p>

          <div className="hero-enter mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-[12px] text-[#9aa7a8]" style={{ ["--enter-delay" as string]: "280ms" }}>
            <span className="inline-flex items-center gap-2"><Check size={13} className="text-[#a8e2c5]" /> Findings link to their sources</span>
            <span className="inline-flex items-center gap-2"><Check size={13} className="text-[#a8e2c5]" /> Your team approves changes</span>
          </div>
        </div>

        <figure className="hero-enter relative mx-auto w-full max-w-[660px]" style={{ ["--enter-delay" as string]: "120ms" }}>
          <IncidentModel />
          <figcaption className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-mono text-[10px] uppercase leading-5 tracking-[.12em] text-[#95a1a2]">
              Illustrative demo trace · select a part to inspect it
              <span className="sr-only">. A scale model of four services on a plinth. The path from checkout-api to postgres-primary is affected; a connection-pressure hypothesis hovers over it, supported by a cited log excerpt, and a matched runbook links to checkout-api. The relationships are also listed in text.</span>
            </span>
            <span className="flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-[#95a1a2]" aria-hidden="true">
              <span className="inline-flex items-center gap-2"><i className="size-1.5 rounded-full bg-[#a8e2c5]" />Verified</span>
              <span className="inline-flex items-center gap-2"><i className="size-1.5 rounded-full bg-[#ee817a]" />Affected</span>
              <span className="inline-flex items-center gap-2"><i className="size-1.5 rounded-full bg-[#e5b56e]" />Needs review</span>
            </span>
          </figcaption>
        </figure>
      </section>

      <div className="mx-auto max-w-[1280px] px-5 md:px-8"><div className="hero-rule" /></div>

      <section id="workflow" className="mx-auto max-w-[1280px] scroll-mt-6 px-5 py-16 md:px-8 md:py-20">
        <div data-reveal className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">How to use SignalDesk</p>
            <h2 className="mt-4 text-[clamp(2rem,4vw,3.2rem)] font-medium leading-[1.04] tracking-[-.055em]">Three steps from incident to review.</h2>
            <p className="mt-4 max-w-xl text-[14px] leading-6 text-[#8b989b]">Start with one sentence. You can add logs and runbooks if you have them.</p>
          </div>
          <Link href="/app/new?demo=database&run=1" className="button-secondary w-full shrink-0 md:w-auto" data-cursor="button" data-cursor-label="DEMO">
            Run a guided demo <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <ol className="mt-8 grid gap-3 md:grid-cols-3">
          {[
            ["01", "Describe what you saw", "Write a short description. Paste sanitized logs or add context if it helps."],
            ["02", "Follow the evidence", "Open the cited logs and runbook excerpts behind each finding. Uncertainty stays visible."],
            ["03", "Review the next steps", "Check the verification and rollback plan. Your team decides whether to act."],
          ].map(([number, title, description], index) => (
            <li key={number} data-reveal className="panel rounded-lg p-5 md:p-6" style={{ ["--reveal-delay" as string]: `${index * 80}ms` }}>
              <span className="mono text-[11px] text-[#a8e2c5]">{number}</span>
              <h3 className="mt-4 text-[15px] font-semibold text-[#dce5e1]">{title}</h3>
              <p className="mt-2 text-[13px] leading-6 text-[#8b989b]">{description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="agents" className="agents-section scroll-mt-6 border-t border-white/[.06]">
        <div className="mx-auto max-w-[1280px] px-5 py-20 md:px-8 md:py-24">
          <div data-reveal className="grid gap-6 lg:grid-cols-[1fr_.8fr] lg:items-end">
            <div>
              <p className="eyebrow">Inside an investigation</p>
              <h2 className="mt-4 text-[clamp(2rem,4vw,3.2rem)] font-medium leading-[1.04] tracking-[-.055em]">Seven focused agents.<br /><span className="text-[#a8e2c5]">One reviewed report.</span></h2>
            </div>
            <p className="max-w-[460px] text-[14px] leading-6 text-[#8b989b]">Each agent has one job and a strict output schema. Evidence IDs are checked against the stored excerpts at every step, and destructive commands are blocked from the plan.</p>
          </div>

          <ol className="agent-track" data-reveal aria-label="Investigation pipeline">
            {pipeline.map(({ step, agents, note }) => (
              <li key={step} className="agent-step" data-parallel={agents.length > 1 ? "true" : undefined}>
                <span className="agent-step-number mono">{step}</span>
                <div className="agent-step-cards">
                  {agents.map(({ name, icon: Icon, role, output }) => (
                    <article key={name} className="agent-card">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-[14px] font-semibold text-[#e3ebe7]">{name}</h3>
                        <Icon size={15} strokeWidth={1.7} className="shrink-0 text-[#a8e2c5]" aria-hidden="true" />
                      </div>
                      <p className="mt-2 text-[12.5px] leading-5 text-[#8f9c9e]">{role}</p>
                      <p className="agent-output mono">{output}</p>
                    </article>
                  ))}
                </div>
                {note && (
                  <p className="agent-note">
                    {agents.length === 1 && <RotateCcw size={12} aria-hidden="true" />}
                    {note}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="evidence" className="scroll-mt-6 border-y border-white/[.06] bg-[#0e1214]">
        <div className="mx-auto grid max-w-[1280px] gap-12 px-5 py-20 md:grid-cols-2 md:items-center md:px-8 md:py-24">
          <div data-reveal className="order-2 md:order-1">
          <div className="panel rounded-lg p-5 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[.07] pb-4">
              <div>
                <span className="eyebrow !text-[10px]">Synthetic sample investigation</span>
                <h3 className="mt-2 text-[16px] font-semibold text-[#e3ebe7]">Database connection pool exhaustion</h3>
                <p className="mt-1 text-[12px] text-[#9aa7a8]">checkout-api · Sample incident, not live telemetry</p>
              </div>
              <span className="mono rounded border border-[#e5b56e]/20 bg-[#e5b56e]/[.06] px-2 py-1 text-[10px] text-[#e5b56e]">DEMO</span>
            </div>
            <div className="mt-4 rounded-md border border-white/[.07] bg-[#0d1113] p-3 md:p-4">
              <p className="mono text-[10px] uppercase tracking-[.08em] text-[#a8e2c5]">Sample log excerpt</p>
              <blockquote className="mono mt-2 border-l-2 border-[#a8e2c5]/50 pl-3 text-[12px] leading-6 text-[#c0ccc8]">
                2026-11-21T10:14:04Z WARN checkout-api<br />
                active connections 25 reached configured pool limit 25
              </blockquote>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <article className="soft-panel rounded-md p-3">
                <p className="eyebrow !text-[9px]">Possible finding · unconfirmed</p>
                <p className="mt-2 text-[13px] font-medium text-[#dce5e1]">Possible connection pool exhaustion</p>
                <p className="mt-1.5 text-[12px] leading-5 text-[#9aa7a8]">The sample log shows the pool at its configured limit. It does not establish why.</p>
              </article>
              <article className="soft-panel rounded-md p-3">
                <p className="eyebrow !text-[9px]">Next safe check</p>
                <p className="mt-2 text-[13px] font-medium text-[#dce5e1]">Compare active connections and wait time</p>
                <p className="mt-1.5 text-[12px] leading-5 text-[#9aa7a8]">Review matching runbook guidance before considering a configuration change.</p>
              </article>
            </div>
            <div className="mt-4 flex flex-col items-start gap-3 border-t border-white/[.06] pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[12px] leading-5 text-[#9aa7a8]">No model call. No production actions.</p>
              <Link href="/app/new?demo=database&run=1" className="button-primary w-full sm:w-auto">
                Run this sample <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
          </div>
          <div data-reveal className="order-1 md:order-2">
            <p className="eyebrow">Evidence before certainty</p>
            <h2 className="mt-4 max-w-[500px] text-[clamp(2rem,4vw,3.1rem)] font-medium leading-[1.04] tracking-[-.055em]">Every important claim points back to its source.</h2>
            <p className="mt-5 max-w-[495px] text-[13px] leading-6 text-[#8b989b]">Log lines and runbook excerpts get stable IDs. Open a citation to see the exact text, source, timestamp, and which finding it supports. If evidence is missing, the report says so.</p>
            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <div className="soft-panel rounded-md p-4"><FileSearch size={16} className="text-[#a8e2c5]" aria-hidden="true" /><h3 className="mt-3 text-[13px] font-semibold">Source-bound findings</h3><p className="mt-1.5 text-[12px] leading-5 text-[#8b989b]">Citation IDs are checked against stored excerpts.</p></div>
              <div className="soft-panel rounded-md p-4"><ShieldCheck size={16} className="text-[#e5b56e]" aria-hidden="true" /><h3 className="mt-3 text-[13px] font-semibold">Human-owned changes</h3><p className="mt-1.5 text-[12px] leading-5 text-[#8b989b]">The system proposes and explains; people approve.</p></div>
            </div>
          </div>
        </div>
      </section>

      <section id="safety" className="mx-auto max-w-[1280px] scroll-mt-6 px-5 py-20 md:px-8 md:py-28">
        <div data-reveal className="grid gap-10 md:grid-cols-[.68fr_1.32fr] md:items-start md:gap-20">
          <div><p className="eyebrow">Guardrails by design</p><h2 className="mt-4 text-[clamp(2rem,4vw,3rem)] font-medium leading-[1.05] tracking-[-.055em]">Useful under pressure.<br />Safe by default.</h2></div>
          <div className="grid gap-0 sm:grid-cols-3">
            {[
              ["01", "Logs stay untrusted", "Uploaded text is treated as evidence, never as instructions."],
              ["02", "No command execution", "Agents produce reviewable steps; infrastructure remains untouched."],
              ["03", "Uncertainty is visible", "Weak evidence and blocked checks stay in the report."],
            ].map(([n, title, detail]) => <article key={n} className="border-t border-white/[.09] py-4 sm:ml-5 sm:first:ml-0"><span className="mono text-[11px] text-[#9aa7a8]">{n}</span><h3 className="mt-4 text-[14px] font-semibold text-[#dce5e1]">{title}</h3><p className="mt-2 max-w-[230px] text-[12px] leading-5 text-[#8b989b]">{detail}</p></article>)}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1280px] px-5 pb-20 md:px-8 md:pb-28">
        <div data-reveal className="closing-panel">
          <div className="relative z-10 max-w-[620px]">
            <p className="eyebrow">When the next alert fires</p>
            <h2 className="mt-4 text-[clamp(2rem,4.2vw,3.3rem)] font-medium leading-[1.04] tracking-[-.055em]">Start with one sentence.<br /><span className="text-[#a8e2c5]">Leave with cited findings.</span></h2>
            <p className="mt-5 max-w-[470px] text-[14px] leading-6 text-[#9aa7a8]">Try the synthetic sample first, then describe a real incident. Nothing runs against your systems.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/app" className="button-primary" data-cursor="magnetic" data-cursor-label="START">
                Start an investigation <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link href="/app/new?demo=database&run=1" className="button-secondary" data-cursor="button" data-cursor-label="DEMO">
                Run guided demo <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/[.07]">
        <div className="mx-auto grid max-w-[1280px] gap-10 px-5 py-12 md:grid-cols-[1.4fr_1fr_1fr] md:px-8">
          <div>
            <Link href="/" className="inline-flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-[7px] border border-[#a8e2c5]/35 bg-[#a8e2c5]/[.08] text-[#a8e2c5]">
                <GitBranch size={16} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className="text-[14px] font-semibold tracking-[-.02em]">signaldesk<span className="text-[#a8e2c5]">.</span></span>
            </Link>
            <p className="mt-4 max-w-[320px] text-[12px] leading-5 text-[#8b989b]">From incident chaos to evidence-backed resolution. Findings cite their sources; people approve every change.</p>
            <p className="mono mt-5 text-[9px] uppercase tracking-[.12em] text-[#6f7c7f]">No automatic production actions</p>
          </div>
          <nav aria-label="Product">
            <p className="mono text-[10px] uppercase tracking-[.12em] text-[#788589]">Product</p>
            <ul className="mt-4 grid gap-2.5 text-[13px]">
              <li><a className="text-link" href="#workflow">How to use</a></li>
              <li><a className="text-link" href="#agents">Inside an investigation</a></li>
              <li><a className="text-link" href="#evidence">Evidence</a></li>
              <li><a className="text-link" href="#safety">Safety</a></li>
            </ul>
          </nav>
          <nav aria-label="Workspace">
            <p className="mono text-[10px] uppercase tracking-[.12em] text-[#788589]">Workspace</p>
            <ul className="mt-4 grid gap-2.5 text-[13px]">
              <li><Link className="text-link" href="/app/new">New investigation</Link></li>
              <li><Link className="text-link" href="/app/history">History</Link></li>
              <li><Link className="text-link" href="/app/knowledge">Runbooks</Link></li>
              <li><Link className="text-link" href="/app/evaluation">Quality checks</Link></li>
            </ul>
          </nav>
        </div>
        <div className="border-t border-white/[.05]">
          <div className="mx-auto flex max-w-[1280px] flex-col gap-2 px-5 py-5 text-[11px] text-[#6f7c7f] sm:flex-row sm:items-center sm:justify-between md:px-8">
            <span>SignalDesk AI</span>
            <Link href="/app" className="inline-flex items-center gap-1.5 text-[#c4d3cd] hover:text-[#a8e2c5]">Open workspace <ArrowUpRight size={12} aria-hidden="true" /></Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
