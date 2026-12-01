"use client";

import Link from "next/link";
import { ExternalLink, KeyRound, LogOut, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { Metric, Notice, PageHeading, Panel } from "@/components/workspace-ui";
import { clearDemoData, readCollection } from "@/lib/demo-store";
import type { IncidentRecord } from "@/lib/models";

type Health = { mode: string; capabilities: { persistentWorkspace: boolean; liveModel: boolean; modelConfigurationValid?: boolean; deterministicDemo: boolean; authentication: boolean } };
type Session = { authenticated: boolean; persistenceConfigured: boolean; liveModelConfigured: boolean; providerStatus?: string; workspaceName?: string; email?: string; error?: string };

function configuredBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? createBrowserClient(url, key) : null;
}

export default function SettingsPage() {
  const [health, setHealth] = useState<Health | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [localCount, setLocalCount] = useState(0);
  const [message, setMessage] = useState("");
  const refresh = useCallback(async () => {
    try {
      const [healthResponse, sessionResponse] = await Promise.all([fetch("/api/health", { cache: "no-store" }), fetch("/api/session", { cache: "no-store" })]);
      setHealth(await healthResponse.json()); setSession(await sessionResponse.json());
      setLocalCount(readCollection<IncidentRecord>("incidents").length);
    } catch { setMessage("Settings could not be refreshed."); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 0); return () => window.clearTimeout(timer); }, [refresh]);

  const signOut = async () => {
    const client = configuredBrowserClient();
    if (!client) return;
    const { error } = await client.auth.signOut();
    setMessage(error ? error.message : "Signed out of the workspace.");
    await refresh();
  };

  const clearLocal = () => {
    if (!window.confirm("Clear saved investigations and custom runbooks from this browser? This cannot be undone.")) return;
    clearDemoData(); setMessage("Local browser data cleared."); void refresh();
  };

  return <>
    <PageHeading eyebrow="Workspace / Configuration" title="Settings" description="Check which services are configured and whether this browser is signed into a persistent workspace." />
    {message && <div className="mb-4"><Notice>{message}</Notice></div>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Execution mode" value={health?.capabilities.liveModel ? "AI" : session?.providerStatus === "invalid" ? "Setup error" : "Demo"} note={health?.capabilities.liveModel ? "Provider key is configured" : session?.providerStatus === "invalid" ? "AI settings are incomplete or invalid" : "Deterministic rules; no model API call"} /><Metric label="Persistence" value={health?.capabilities.persistentWorkspace ? "Supabase" : "Browser"} note={session?.authenticated ? session.workspaceName ?? "Signed-in workspace" : "No authenticated workspace"} /><Metric label="Local records" value={localCount} note="Stored by this browser" /><Metric label="Sign-in" value={session?.authenticated ? "Connected" : health?.capabilities.authentication ? "Required" : "Not configured"} note={session?.email ?? "No user identity is shown"} /></div>
    <div className="mt-5 grid gap-4 xl:grid-cols-2">
      <Panel className="p-4 md:p-5"><p className="eyebrow !text-[8px]">Connection status</p><h3 className="mt-2 text-[12px] font-semibold">Application capabilities</h3><dl className="mt-4 divide-y divide-white/[.06]">{[["AI provider", health?.capabilities.liveModel ? "Configured" : session?.providerStatus === "invalid" ? "Settings need correction" : "Not configured; demo rules available"], ["Supabase", health?.capabilities.persistentWorkspace ? "Configured" : "Not configured"], ["Authentication", health?.capabilities.authentication ? "Configured" : "Not configured"], ["Demo engine", "Available"], ["Workspace", session?.workspaceName ?? "Not signed in"]].map(([name, value]) => <div key={name} className="flex flex-wrap justify-between gap-2 py-2.5"><dt className="text-[9px] text-[#889598]">{name}</dt><dd className="text-right text-[9px] text-[#c0cbc7]">{value}</dd></div>)}</dl>{session?.error && <div className="mt-3"><Notice tone="error">{session.error}</Notice></div>}{health?.capabilities.persistentWorkspace ? session?.authenticated ? <button onClick={() => void signOut()} className="button-secondary mt-4 !min-h-9 !text-[10px]"><LogOut size={13} /> Sign out</button> : <Link href="/auth/sign-in" className="button-primary mt-4 !min-h-9 !text-[10px]"><KeyRound size={13} /> Sign in to workspace</Link> : <p className="mt-4 text-[9px] leading-4 text-[#768487]">Configure Supabase URL and publishable key in the deployment environment to enable workspace accounts.</p>}</Panel>
      <Panel className="p-4 md:p-5"><p className="eyebrow !text-[8px]">Browser demo data</p><h3 className="mt-2 text-[12px] font-semibold">Clear local records</h3><p className="mt-2 text-[10px] leading-5 text-[#839093]">This clears locally stored investigation results and custom runbooks. It does not delete records saved to Supabase.</p><button onClick={clearLocal} className="button-secondary mt-4 !min-h-9 border-[#ee817a]/25 !text-[10px] text-[#e6a09b] hover:border-[#ee817a]/45"><Trash2 size={12} /> Clear browser data</button><button onClick={() => void refresh()} className="button-secondary ml-2 mt-4 !min-h-9 !text-[10px]"><RefreshCw size={12} /> Refresh status</button></Panel>
    </div>
    <Panel className="mt-5 p-4 md:p-5"><p className="eyebrow !text-[8px]">Environment setup</p><h3 className="mt-2 text-[12px] font-semibold">Secrets stay on the server</h3><p className="mt-2 max-w-3xl text-[10px] leading-5 text-[#839093]">AI credentials are read only by the server. Add <code className="mono text-[#c3d0cb]">AI_API_KEY</code>, <code className="mono text-[#c3d0cb]">AI_MODEL</code>, and optional <code className="mono text-[#c3d0cb]">AI_BASE_URL</code> in your deployment environment. Configure Supabase with the URL and publishable key, then apply the included migration and set the auth callback URL.</p><div className="mt-3 flex flex-wrap gap-3 text-[9px]"><Link href="/" className="inline-flex items-center gap-1 text-[#a8e2c5]">Product overview <ExternalLink size={10} /></Link><Link href="/auth/sign-in" className="inline-flex items-center gap-1 text-[#a8e2c5]">Workspace sign-in <ExternalLink size={10} /></Link></div></Panel>
  </>;
}
