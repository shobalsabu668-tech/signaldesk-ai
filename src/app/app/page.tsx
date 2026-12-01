"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock3, FileClock, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ModeTag } from "@/components/workspace-ui";
import { readCollection, STORE_UPDATED_EVENT } from "@/lib/demo-store";
import type { IncidentRecord } from "@/lib/models";

const draftDescriptionKey = "signaldesk-draft-description";

export default function CommandCenterPage() {
  const router = useRouter();
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [description, setDescription] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(() => {
    try {
      setIncidents(
        readCollection<IncidentRecord>("incidents").sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt),
        ),
      );
    } catch {
      setIncidents([]);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(refresh, 0);
    window.addEventListener(STORE_UPDATED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(STORE_UPDATED_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [refresh]);

  const startInvestigation = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = description.trim();
    if (!cleaned) {
      setError("Add a short description so the investigation has a place to start.");
      return;
    }
    try {
      window.sessionStorage.setItem(draftDescriptionKey, cleaned);
      router.push("/app/new");
    } catch {
      setError("This browser could not save your draft. Open a new investigation and paste your description there.");
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <section className="mx-auto max-w-2xl pt-8 md:pt-16">
        <div className="mb-7 text-center">
          <p className="eyebrow">Incident response</p>
          <h2 className="mt-3 text-balance text-[clamp(2rem,4vw,2.75rem)] font-medium tracking-[-.045em] text-[#edf2f1]">
            What happened?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-[15px] leading-6 text-[#a5b0b2]">
            Describe the issue in your own words. You can add logs and other details next.
          </p>
        </div>

        <form onSubmit={startInvestigation}>
          <label htmlFor="incident-prompt" className="sr-only">Describe the incident</label>
          <div className="rounded-xl border border-white/[.12] bg-[#111619] p-3 shadow-[0_12px_40px_rgba(0,0,0,.16)] transition focus-within:border-[#a8e2c5]/45">
            <textarea
              id="incident-prompt"
              required
              maxLength={8000}
              rows={4}
              value={description}
              onChange={(event) => { setDescription(event.target.value); setError(""); }}
              placeholder="For example: Checkout requests began timing out after a deployment."
              aria-describedby="incident-prompt-help"
              className="min-h-32 w-full resize-y bg-transparent px-2 py-2 text-[15px] leading-6 text-[#edf2f1] outline-none placeholder:text-[#7d898c]"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[.08] pt-3">
              <p id="incident-prompt-help" className="max-w-md text-[12px] leading-5 text-[#929fa1]">
                Don&apos;t include passwords, access tokens, or personal information.
              </p>
              <button type="submit" className="button-primary min-h-11 !px-4">
                Continue <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
          {error && <p role="alert" className="mt-3 text-[13px] text-[#efaaa5]">{error}</p>}
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-[13px] text-[#929fa1]">
          <span>Want to see an example?</span>
          <Link href="/app/new?demo=database" className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2 font-medium text-[#bcebd1] transition-colors hover:bg-white/[.045] hover:text-white">
            Try a sample incident <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>

        <p className="mt-8 flex items-center justify-center gap-2 text-center text-[12px] leading-5 text-[#899698]">
          <ShieldCheck size={15} className="shrink-0 text-[#a8e2c5]" aria-hidden="true" />
          You review every recommendation. SignalDesk never changes your systems.
        </p>
      </section>

      <section className="mt-14 border-t border-white/[.08] pt-6 md:mt-16" aria-labelledby="recent-heading">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 id="recent-heading" className="text-[16px] font-medium text-[#e5ece9]">Recent investigations</h3>
          <Link href="/app/history" className="inline-flex min-h-10 items-center gap-1.5 rounded px-2 text-[13px] text-[#a8e2c5] transition-colors hover:bg-white/[.045]">
            View all <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>

        {incidents.length ? (
          <ul className="divide-y divide-white/[.08]">
            {incidents.slice(0, 4).map((item) => (
              <li key={item.id}>
                <Link href={`/app/incidents/${encodeURIComponent(item.id)}`} className="flex min-h-16 items-center gap-3 rounded-md px-2 py-3 transition-colors hover:bg-white/[.035] focus-visible:bg-white/[.035]">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/[.09] bg-white/[.025] text-[#a8e2c5]">
                    <Clock3 size={16} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-[#e5ece9]">{item.title}</span>
                    <span className="mt-1 block truncate text-[12px] text-[#929fa1]">
                      {item.service || item.environment} · {new Date(item.updatedAt).toLocaleDateString()}
                    </span>
                  </span>
                  <ModeTag mode={item.mode} />
                </Link>
              </li>
            ))}
          </ul>
        ) : loaded ? (
          <div className="rounded-lg border border-dashed border-white/[.12] px-5 py-6 text-center">
            <FileClock size={20} className="mx-auto text-[#869496]" aria-hidden="true" />
            <p className="mt-3 text-[14px] font-medium text-[#dce5e1]">No investigations yet</p>
            <p className="mt-1 text-[13px] text-[#929fa1]">Start with the box above or try the sample incident.</p>
          </div>
        ) : (
          <div aria-label="Loading recent investigations" className="h-20 animate-pulse rounded-lg bg-white/[.025]" />
        )}
      </section>
    </div>
  );
}
