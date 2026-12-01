"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { ArrowLeft, KeyRound, Mail } from "lucide-react";
import { Notice, Panel } from "@/components/workspace-ui";

function getClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? createBrowserClient(url, key) : null;
}

export default function SignInPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const client = getClient();
    if (!client) { setError("Supabase is not configured for this deployment yet."); setBusy(false); return; }
    const { error: authError } = await client.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
    if (authError) setError("A sign-in link could not be sent. Check the address and Supabase email settings.");
    else setMessage("If the address is allowed, a sign-in link has been sent. Open it in this browser to continue.");
    setBusy(false);
  };

  return <main className="mx-auto flex min-h-screen max-w-[520px] flex-col justify-center px-5 py-12"><Link href="/app" className="mb-5 inline-flex items-center gap-1.5 text-[10px] text-[#859294] hover:text-[#d0dad6]"><ArrowLeft size={12} /> Back to command center</Link><Panel className="p-5 md:p-7"><span className="flex size-9 items-center justify-center rounded border border-[#a8e2c5]/25 bg-[#a8e2c5]/[.05] text-[#a8e2c5]"><KeyRound size={16} /></span><p className="eyebrow mt-5">SignalDesk / Workspace</p><h1 className="mt-2 text-[23px] font-medium tracking-[-.04em]">Sign in with a secure link</h1><p className="mt-2 text-[10px] leading-5 text-[#849194]">Your incident records are scoped to your authenticated workspace. This prototype sends a one-time link through your configured Supabase project.</p>{configured === false && <div className="mt-4"><Notice tone="warning">Supabase is not configured yet. You can still explore deterministic demo mode in the browser.</Notice></div>}{error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}{message && <div className="mt-4"><Notice tone="success">{message}</Notice></div>}<form onSubmit={submit} className="mt-5"><label htmlFor="email" className="text-[9px] font-medium text-[#aab7b5]">Email address</label><div className="mt-1.5 flex h-10 items-center gap-2 rounded-md border border-white/[.1] bg-[#0d1113] px-3"><Mail size={13} className="text-[#687679]" /><input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="min-w-0 flex-1 bg-transparent text-[10px] text-[#e3ebe7] outline-none placeholder:text-[#556164]" placeholder="you@example.com" /></div><button disabled={busy} className="button-primary mt-4 !min-h-10 w-full !text-[10px] disabled:opacity-50">{busy ? "Sending…" : "Email me a sign-in link"}</button></form></Panel><p className="mt-4 text-center text-[9px] text-[#627073]">Demo investigations can be explored without signing in when workspace persistence is not configured.</p></main>;
}
