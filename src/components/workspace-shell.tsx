"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowUpRight,
  BookOpenText,
  Command,
  FileClock,
  GitBranch,
  LayoutDashboard,
  Plus,
  Settings2,
  ShieldCheck,
} from "lucide-react";

const navigation = [
  { href: "/app", label: "Home", icon: LayoutDashboard, exact: true },
  { href: "/app/history", label: "History", icon: FileClock },
  { href: "/app/knowledge", label: "Runbooks", icon: BookOpenText },
  { href: "/app/evaluation", label: "Quality checks", icon: Activity },
];

function isActive(pathname: string | undefined, href: string, exact?: boolean) {
  return pathname ? (exact ? pathname === href : pathname.startsWith(href)) : false;
}

function DesktopNavigation({ pathname }: { pathname?: string }) {
  return (
    <nav aria-label="Workspace navigation" className="mt-6 px-4">
      <p className="eyebrow workspace-subtle px-2 pb-2 !text-[10px] !tracking-[.08em]">Your workspace</p>
      <ul className="space-y-1">
        {navigation.map(({ href, label, icon: Icon, exact }) => {
          const active = isActive(pathname, href, exact);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-[14px] transition-colors ${active ? "bg-white/[.075] text-[#f0f4f2]" : "text-[#a5b0b2] hover:bg-white/[.045] hover:text-[#edf2f1]"}`}
              >
                <Icon size={17} strokeWidth={1.7} className={active ? "text-[#a8e2c5]" : "text-[#859294]"} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function PathAwareDesktopNavigation() {
  return <DesktopNavigation pathname={usePathname()} />;
}

function MobileNavigation({ pathname }: { pathname?: string }) {
  return (
    <nav aria-label="Mobile workspace navigation" className="flex flex-wrap gap-1 border-t border-white/[.07] px-3 py-2 lg:hidden">
      {navigation.map(({ href, label, icon: Icon, exact }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(pathname, href, exact) ? "page" : undefined}
          className={`flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-[12px] ${isActive(pathname, href, exact) ? "bg-white/[.075] text-[#f0f4f2]" : "text-[#a5b0b2]"}`}
        >
          <Icon size={15} aria-hidden="true" />{label}
        </Link>
      ))}
      <Link href="/app/settings" className="flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-[12px] text-[#a5b0b2]">
        <Settings2 size={15} aria-hidden="true" />Settings
      </Link>
    </nav>
  );
}

function PathAwareMobileNavigation() {
  return <MobileNavigation pathname={usePathname()} />;
}

function WorkspacePageTitle({ pathname }: { pathname?: string }) {
  if (pathname === "/app") return "Your workspace";
  if (pathname === "/app/new") return "New investigation";
  if (pathname?.startsWith("/app/history")) return "History";
  if (pathname?.startsWith("/app/knowledge")) return "Runbooks";
  if (pathname?.startsWith("/app/evaluation")) return "Quality checks";
  if (pathname?.startsWith("/app/settings")) return "Settings";
  if (pathname?.startsWith("/app/incidents/")) return "Investigation report";
  return "SignalDesk";
}

function PathAwareTitle() {
  return <WorkspacePageTitle pathname={usePathname()} />;
}

export default function WorkspaceShell({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<"demo" | "ai" | "invalid" | "loading">("loading");

  useEffect(() => {
    fetch("/api/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((session) => setMode(session.providerStatus === "invalid" ? "invalid" : session.liveModelConfigured ? "ai" : "demo"))
      .catch(() => setMode("demo"));
  }, []);

  return (
    <div className="workspace-app min-h-screen bg-[#0b0e10] text-[#edf2f1]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-white/[.07] bg-[#0e1214] lg:flex">
        <Link href="/app" className="flex h-[68px] items-center gap-3 border-b border-white/[.06] px-5">
          <span className="flex size-9 items-center justify-center rounded-[9px] border border-[#a8e2c5]/30 bg-[#a8e2c5]/[.07] text-[#a8e2c5]"><GitBranch size={17} aria-hidden="true" /></span>
          <span className="text-[15px] font-semibold tracking-[-.02em]">SignalDesk<span className="text-[#a8e2c5]">.</span></span>
        </Link>

        <div className="px-4 pt-5">
          <Link href="/app/new" className="flex min-h-11 w-full items-center gap-2.5 rounded-lg border border-[#a8e2c5]/25 bg-[#a8e2c5]/[.07] px-3 text-[14px] font-medium text-[#daf3e5] transition-colors hover:border-[#a8e2c5]/40 hover:bg-[#a8e2c5]/[.11]">
            <Plus size={16} className="text-[#a8e2c5]" aria-hidden="true" />New investigation
          </Link>
        </div>

        <Suspense fallback={<DesktopNavigation />}><PathAwareDesktopNavigation /></Suspense>

        <div className="mt-auto border-t border-white/[.06] p-4">
          <Link href="/app/settings" className="flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-[#a5b0b2] transition-colors hover:bg-white/[.035] hover:text-[#edf2f1]">
            <Settings2 size={16} className="text-[#859294]" aria-hidden="true" />Settings
          </Link>
          <div className="mt-3 border-t border-white/[.07] px-2 pt-4">
            <div className="flex items-center gap-2 text-[13px] text-[#d5dedb]"><ShieldCheck size={15} className="text-[#a8e2c5]" aria-hidden="true" />People approve changes</div>
            <p className="workspace-subtle mt-1.5 pl-6 text-[12px] leading-5">SignalDesk never changes your systems.</p>
          </div>
        </div>
      </aside>

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 border-b border-white/[.07] bg-[#0b0e10]/90 backdrop-blur-xl">
          <div className="mx-auto flex h-[60px] max-w-[1600px] items-center justify-between gap-4 px-4 md:px-7">
            <div className="flex min-w-0 items-center gap-3">
              <Link href="/app" className="flex shrink-0 items-center gap-2.5 lg:hidden">
                <span className="flex size-7 items-center justify-center rounded-md border border-[#a8e2c5]/30 bg-[#a8e2c5]/[.07] text-[#a8e2c5]"><GitBranch size={14} aria-hidden="true" /></span>
                <span className="text-[12px] font-semibold">SignalDesk<span className="text-[#a8e2c5]">.</span></span>
              </Link>
              <h1 className="truncate text-[14px] font-medium text-[#d9e1de]"><Suspense fallback="Your workspace"><PathAwareTitle /></Suspense></h1>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="hidden items-center gap-2 rounded-full border border-[#e5b56e]/15 bg-[#e5b56e]/[.045] px-3 py-1.5 sm:flex">
                <span className={`size-1.5 rounded-full ${mode === "ai" ? "bg-[#a8e2c5]" : "bg-[#e5b56e]"}`} />
                <span className={`text-[12px] font-medium ${mode === "ai" ? "text-[#a8e2c5]" : "text-[#d8bc8e]"}`}>
                  {mode === "loading" ? "Checking setup" : mode === "ai" ? "AI connected" : mode === "invalid" ? "AI setup needed" : "Demo mode"}
                </span>
              </div>
              <Link href="/app/settings" className="hidden size-10 items-center justify-center rounded-lg text-[#a5b0b2] transition-colors hover:bg-white/[.05] hover:text-[#edf2f1] sm:flex" aria-label="Workspace settings">
                <Settings2 size={17} aria-hidden="true" />
              </Link>
              <Link href="/app/new" className="button-primary !min-h-10 !px-3 !text-[13px]">
                <Plus size={15} aria-hidden="true" /><span className="hidden sm:inline">New investigation</span><span className="sm:hidden">New</span>
              </Link>
            </div>
          </div>
          <Suspense fallback={<MobileNavigation />}><PathAwareMobileNavigation /></Suspense>
        </header>

        <main className="mx-auto min-h-[calc(100vh-60px)] max-w-[1600px] px-4 py-6 md:px-8 md:py-8">{children}</main>

        <footer className="border-t border-white/[.055] px-4 py-2 md:px-8">
          <div className="workspace-subtle mx-auto flex min-h-10 max-w-[1600px] items-center justify-between gap-3 text-[12px]">
            <span className="inline-flex items-center gap-2"><Command size={14} aria-hidden="true" />SignalDesk workspace</span>
            <Link href="/" className="inline-flex min-h-10 items-center gap-1.5 rounded px-2 text-[#a5b0b2] hover:text-[#e2ebe7]">About SignalDesk <ArrowUpRight size={13} aria-hidden="true" /></Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
