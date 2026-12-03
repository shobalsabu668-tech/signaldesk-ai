import type { ReactNode } from "react";

export function PageHeading({ eyebrow, title, description, action }: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
    <div><p className="eyebrow">{eyebrow}</p><h2 className="mt-2 text-[clamp(1.65rem,3vw,2.25rem)] font-medium tracking-[-.045em]">{title}</h2><p className="mt-2 max-w-2xl text-[14px] leading-6 text-[#98a5a7]">{description}</p></div>
    {action}
  </div>;
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`panel rounded-lg ${className}`}>{children}</section>;
}

export function Metric({ label, value, note }: { label: string; value: string | number; note: string }) {
  return <div className="soft-panel rounded-md p-4"><p className="eyebrow !text-[11px] !text-[#8d9a9c]">{label}</p><p className="mono mt-3 text-[25px] tracking-[-.04em] text-[#e8efec]">{value}</p><p className="mt-1 text-[12px] leading-5 text-[#8d9a9c]">{note}</p></div>;
}

export function ModeTag({ mode }: { mode?: "real" | "demo" }) {
  const isDemo = mode !== "real";
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] uppercase tracking-[.08em] ${isDemo ? "border-[#e5b56e]/20 bg-[#e5b56e]/[.05] text-[#d1ad77]" : "border-[#a8e2c5]/20 bg-[#a8e2c5]/[.05] text-[#a8e2c5]"}`}><span className={`size-1.5 rounded-full ${isDemo ? "bg-[#e5b56e]" : "bg-[#a8e2c5]"}`} />{isDemo ? "Demo output" : "AI-assisted"}</span>;
}

export function Notice({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "warning" | "error" | "success" }) {
  const color = tone === "error" ? "border-[#ee817a]/25 bg-[#ee817a]/[.05] text-[#efaaa5]" : tone === "warning" ? "border-[#e5b56e]/25 bg-[#e5b56e]/[.05] text-[#dbb77f]" : tone === "success" ? "border-[#a8e2c5]/25 bg-[#a8e2c5]/[.05] text-[#b6e4cc]" : "border-white/[.08] bg-white/[.025] text-[#96a3a5]";
  return <div className={`rounded-md border px-4 py-3 text-[13px] leading-6 ${color}`}>{children}</div>;
}
