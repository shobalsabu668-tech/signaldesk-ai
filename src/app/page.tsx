import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleDot,
  FileSearch,
  GitBranch,
  ShieldCheck,
} from "lucide-react";
import TopologyScene from "@/components/topology-scene";

const nodes = [
  { id: "edge", label: "edge-gateway", kind: "service" as const, status: "healthy" as const, position: [-1.15, 0.42, -0.3] as [number, number, number] },
  { id: "identity", label: "identity-api", kind: "service" as const, status: "healthy" as const, position: [-0.62, -0.24, 0.45] as [number, number, number] },
  { id: "checkout", label: "checkout-api", kind: "service" as const, status: "affected" as const, position: [0.02, 0.32, 0.25] as [number, number, number] },
  { id: "incident", label: "connection pressure", kind: "incident" as const, status: "review" as const, position: [0.58, -0.12, -0.15] as [number, number, number] },
  { id: "postgres", label: "postgres-primary", kind: "service" as const, status: "affected" as const, position: [0.38, -0.78, 0.38] as [number, number, number] },
  { id: "log", label: "LOG-004", kind: "evidence" as const, status: "verified" as const, position: [1.05, 0.65, 0.32] as [number, number, number] },
  { id: "runbook", label: "RUNBOOK-02", kind: "evidence" as const, status: "verified" as const, position: [-0.62, 0.84, -0.2] as [number, number, number] },
];

const edges = [
  { source: "edge", target: "identity" },
  { source: "edge", target: "checkout" },
  { source: "identity", target: "checkout" },
  { source: "checkout", target: "incident", active: true },
  { source: "incident", target: "postgres", active: true },
  { source: "incident", target: "log", active: true },
  { source: "runbook", target: "checkout" },
];

const roles = [
  ["01", "Intake", "Normalize signals"],
  ["02", "Impact", "Scope the blast radius"],
  ["03", "Diagnosis", "Rank likely causes"],
  ["04", "Knowledge", "Find relevant runbooks"],
  ["05", "Resolution", "Plan safe next steps"],
  ["06", "Review", "Challenge unsupported claims"],
  ["07", "Report", "Make the record usable"],
];

export default function Home() {
  return (
    <main className="overflow-hidden bg-[#0b0e10]">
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
            <a className="text-link" href="#workflow">How it works</a>
            <a className="text-link" href="#evidence">Evidence</a>
            <a className="text-link" href="#safety">Safety</a>
          </div>

          <Link href="/app" className="inline-flex min-h-9 items-center gap-2 rounded-md border border-white/10 bg-white/[.035] px-3 text-[12px] font-medium transition hover:border-white/20 hover:bg-white/[.07]">
            Open SignalDesk <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </nav>
      </header>

      <section className="relative isolate mx-auto grid min-h-0 max-w-[1280px] items-center gap-8 px-5 pb-14 pt-14 lg:min-h-[750px] lg:grid-cols-[1.05fr_.95fr] lg:gap-6 md:px-8 md:pb-20 md:pt-20">
        <div className="quiet-grid pointer-events-none absolute inset-x-0 top-0 -z-10 h-[90%] opacity-70" />
        <div className="pointer-events-none absolute -left-48 top-[14%] -z-10 size-[520px] rounded-full bg-[#163229]/20 blur-[100px]" />

        <div className="relative z-10 max-w-[590px]">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#a8e2c5]/15 bg-[#a8e2c5]/[.045] px-3 py-1.5">
            <span className="size-1.5 rounded-full bg-[#a8e2c5] shadow-[0_0_9px_rgba(168,226,197,.75)]" />
            <span className="eyebrow !text-[9px] !tracking-[.12em]">Incident response made clearer</span>
          </div>
          <h1 className="max-w-[650px] text-balance text-[clamp(2rem,4vw,3.2rem)] font-medium leading-[1.05] tracking-[-.05em] text-[#eef2f0]">
            Investigate incidents.<br />
            <span className="text-[#a8e2c5]">See the evidence.</span>
          </h1>
          <p className="mt-7 max-w-[495px] text-[15px] leading-7 text-[#9aa7a8] md:text-[16px]">
            Describe the issue and share logs. SignalDesk checks runbooks and shows the sources behind its report. Your team decides what to do next.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/app" className="button-primary" data-cursor="magnetic" data-cursor-label="OPEN">
              Start an investigation <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/app/new?demo=database&run=1" className="button-secondary" data-cursor="button" data-cursor-label="DEMO">
              Run guided sample <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
          <p className="mt-3 max-w-[480px] text-[12px] leading-5 text-[#9aa7a8]">
            The sample uses synthetic data in deterministic demo mode. No model call or system changes.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-[12px] text-[#9aa7a8]">
            <span className="inline-flex items-center gap-2"><Check size={13} className="text-[#a8e2c5]" /> Findings link to their sources</span>
            <span className="inline-flex items-center gap-2"><Check size={13} className="text-[#a8e2c5]" /> Your team approves changes</span>
          </div>
        </div>

        <figure className="relative mx-auto w-full max-w-[630px]">
          <div data-cursor="view" data-cursor-label="INSPECT" className="topology-frame relative aspect-square min-h-0 w-full overflow-hidden rounded-full border border-white/[.055] bg-[radial-gradient(circle_at_50%_48%,rgba(31,54,48,.27),rgba(14,19,20,.08)_47%,transparent_72%)] lg:min-h-[540px]">
            <span className="topology-orbit inset-[12%_9%]" />
            <span className="topology-orbit inset-[22%_16%] rotate-[32deg] opacity-60" />
            <div className="absolute inset-0 opacity-[.11]" aria-hidden="true" style={{ backgroundImage: "radial-gradient(rgba(202,220,215,.8) .7px, transparent .7px)", backgroundSize: "22px 22px", maskImage: "radial-gradient(circle, black, transparent 73%)" }} />
            <TopologyScene nodes={nodes} edges={edges} label="Illustrative demo trace: a service map of affected systems connected to incident evidence and a runbook" />

            <div className="topology-label absolute left-[3%] top-[28%] hidden rounded-md px-3 py-2 shadow-[0_16px_50px_rgba(0,0,0,.32)] sm:block">
              <div className="mono text-[9px] text-[#778589]">SERVICE / AFFECTED</div>
              <div className="mt-1 text-[11px] text-[#d9e4df]">checkout-api</div>
            </div>
            <div className="topology-label absolute right-[2%] top-[37%] hidden rounded-md px-3 py-2 shadow-[0_16px_50px_rgba(0,0,0,.32)] sm:block">
              <div className="mono text-[9px] text-[#778589]">LOG-004 / VERIFIED</div>
              <div className="mt-1 text-[11px] text-[#d9e4df]">pool wait exceeded 30s</div>
            </div>
            <div className="topology-label absolute bottom-[17%] left-[20%] hidden rounded-md px-3 py-2 shadow-[0_16px_50px_rgba(0,0,0,.32)] sm:block">
              <div className="mono text-[9px] text-[#778589]">RUNBOOK-02</div>
              <div className="mt-1 text-[11px] text-[#d9e4df]">pool saturation checks</div>
            </div>

            <div className="absolute left-1/2 top-1/2 flex size-[62px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#e5b56e]/35 bg-[#211d16]/90 shadow-[0_0_40px_rgba(229,181,110,.12)]">
              <CircleDot size={22} strokeWidth={1.35} className="text-[#e5b56e]" aria-hidden="true" />
            </div>
          </div>
          <figcaption className="mt-4 text-balance text-center font-mono text-[10px] uppercase leading-5 tracking-[.12em] text-[#95a1a2]">
            Illustrative demo trace · service path · source evidence
            <span className="sr-only">. A service topology highlights the path from checkout API through database pressure to cited log and runbook evidence. The relationships are also listed in text.</span>
          </figcaption>
          <div className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[11px] text-[#95a1a2]" aria-hidden="true">
            <span className="inline-flex items-center gap-2"><i className="size-1.5 rounded-full bg-[#a8e2c5]" />Verified evidence</span>
            <span className="inline-flex items-center gap-2"><i className="size-1.5 rounded-full bg-[#ee817a]" />Affected service</span>
            <span className="inline-flex items-center gap-2"><i className="size-1.5 rounded-full bg-[#e5b56e]" />Needs review</span>
          </div>
        </figure>
      </section>

      <div className="mx-auto max-w-[1280px] px-5 md:px-8"><div className="hero-rule" /></div>

      <section id="workflow" className="mx-auto max-w-[1280px] px-5 py-20 md:px-8 md:py-28">
        <div className="grid gap-8 md:grid-cols-[.72fr_1.28fr] md:gap-20">
          <div>
            <p className="eyebrow">How it works</p>
            <h2 className="mt-4 max-w-[400px] text-[clamp(2rem,4vw,3.2rem)] font-medium leading-[1.04] tracking-[-.055em]">A clear report, built step by step.</h2>
            <p className="mt-5 max-w-[390px] text-[13px] leading-6 text-[#8b989b]">SignalDesk collects details, checks possible causes against available guidance, and reviews the draft before it reaches your team.</p>
            <a href="#evidence" className="mt-6 inline-flex items-center gap-2 text-[12px] font-medium text-[#c0d0ca] transition hover:text-[#a8e2c5]">See how findings are checked <ArrowDown size={14} aria-hidden="true" /></a>
          </div>
          <ol className="grid overflow-hidden rounded-lg border border-white/[.07] bg-white/[.018] sm:grid-cols-2 lg:grid-cols-4">
            {roles.map(([number, title, description], index) => (
              <li key={number} className={`min-h-[118px] border-white/[.07] p-4 ${index > 0 ? "border-t sm:border-t-0" : ""} ${index % 2 === 1 ? "sm:border-l" : ""} ${index >= 2 ? "lg:border-t" : ""} ${index % 4 !== 0 ? "lg:border-l" : ""}`}>
                <span className="mono text-[10px] text-[#899597]">{number} / 07</span>
                <h3 className="mt-4 text-[13px] font-semibold text-[#dce5e1]">{title}</h3>
                <p className="mt-1.5 text-[12px] leading-5 text-[#8b989b]">{description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="evidence" className="border-y border-white/[.06] bg-[#0e1214]">
        <div className="mx-auto grid max-w-[1280px] gap-12 px-5 py-20 md:grid-cols-2 md:items-center md:px-8 md:py-24">
          <div className="order-2 md:order-1">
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
          <div className="order-1 md:order-2">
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

      <section id="safety" className="mx-auto max-w-[1280px] px-5 py-20 md:px-8 md:py-28">
        <div className="grid gap-10 md:grid-cols-[.68fr_1.32fr] md:items-start md:gap-20">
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

      <footer className="border-t border-white/[.07]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-5 px-5 py-8 text-[11px] text-[#738083] sm:flex-row sm:items-center sm:justify-between md:px-8">
          <div className="flex items-center gap-2 text-[#aab5b4]"><GitBranch size={13} aria-hidden="true" /> SignalDesk AI <span className="text-[#899597]">· From incident chaos to evidence-backed resolution.</span></div>
          <div className="flex items-center gap-5"><span className="mono text-[9px] uppercase tracking-[.1em]">No automatic production actions</span><Link href="/app" className="inline-flex items-center gap-1.5 text-[#c4d3cd] hover:text-[#a8e2c5]">Open workspace <ArrowUpRight size={12} aria-hidden="true" /></Link></div>
        </div>
      </footer>
    </main>
  );
}
