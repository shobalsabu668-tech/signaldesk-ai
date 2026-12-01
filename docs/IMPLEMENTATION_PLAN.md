# SignalDesk AI implementation plan

## Scope

Build the incident investigation path first, then add the surfaces that make it reviewable and useful. The workspace started empty; the source brief is the SignalDesk AI master prompt attached by the user. Three attached copies of the cinematic website prompt were deduplicated into one visual requirement.

## Vertical slices

1. **Foundation and command center** — Next.js App Router, strict TypeScript, restrained design tokens, responsive shell, useful empty state, honest demo entry points.
2. **Evidence-backed investigation** — validated incident intake, file parsing, secret redaction, evidence IDs, seven role-scoped agents, runbook retrieval, reviewer, live status stream, report, and demo-mode persistence in the browser.
3. **Workspace actions** — incident history/search/filter, runbook upload/search, human approval record for remediation plans, Markdown exports.
4. **Production adapters** — OpenAI-compatible provider, Supabase Auth/Postgres with workspace RLS, rate-limit adapter, health check, SQL migration and deployment guide.
5. **Review and submission** — automated checks, browser walkthrough at mobile/tablet/desktop, security review, architecture/HLD, demo script and Devpost draft.

## Architecture decisions

- Next.js 16 App Router serves server-rendered pages and Route Handlers; browser-only controls and WebGL remain in small Client Components.
- React Three Fiber v9 + Three.js render a lazy-loaded service/evidence topology. A semantic list is the accessible fallback and reduced-motion path.
- Zod contracts validate requests and every model response. Each agent has a separate prompt, input scope, output schema and completion event.
- The retrieval agent is deterministic hybrid keyword ranking over actual runbook text; it returns exact source excerpts.
- Without Supabase or model credentials, the application runs in a clearly marked local demo mode. It stores created investigations in the browser and labels rules-based results as demo analysis.
- Production persistence/authentication use Supabase Auth and Postgres with workspace membership enforced by RLS. No service-role key is exposed to the browser.
- Remediation remains a human-reviewed plan. No agent executes commands or production changes.

## Highest risks

- An open-ended investigation can exceed serverless request limits; use a bounded workflow, per-agent timeouts, and a streaming status response.
- Model output may contain unsupported claims; validate citation IDs against source evidence and let the independent reviewer block unsafe or uncited conclusions.
- Demo mode is not a public multi-tenant database. Public demo deployments need managed AI credentials and Supabase workspace isolation.
- WebGL can fail or cost too much on mobile; lazy-load it and preserve a static topology fallback.
