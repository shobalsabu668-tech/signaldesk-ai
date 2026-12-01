# SignalDesk AI

SignalDesk AI is an evidence-first incident investigation workspace for the Zyrelyx Global AI Hackathon. It coordinates seven bounded agent roles, links findings to source excerpts, asks an independent reviewer to challenge the result, and prepares a remediation plan that always stays under human control.

## Run locally

Requirements: Node.js 20+ and npm.

```powershell
Copy-Item .env.example .env.local
npm.cmd ci
npm.cmd run dev
```

Open <http://localhost:3000>. With no provider or Supabase credentials configured, sample incidents run in deterministic demo mode. Demo reports are labeled; they do not call an AI model or represent live telemetry.

## Environment variables

See [.env.example](.env.example). `AI_API_KEY`, `AI_MODEL`, and optionally `AI_BASE_URL` configure a server-side OpenAI-compatible endpoint. The browser never receives the provider key. Supabase uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; the older `NEXT_PUBLIC_SUPABASE_ANON_KEY` is also accepted for compatibility. Never put a service-role key in a `NEXT_PUBLIC_` variable.

For persistent workspace data, apply [the Supabase migration](supabase/migrations/20261202000000_signaldesk_initial_schema.sql), enable email OTP in Supabase Auth, and allow `/auth/callback` as a redirect URL. See [deployment and setup](docs/DEPLOYMENT.md).

## Product surfaces

- `/` — product overview and accessible service/evidence topology.
- `/app` — command center, honest empty state, current mode, and recent local records.
- `/app/new` — structured incident intake, bounded `.txt`/`.log`/`.json`/`.ndjson` input, runbook selection, three synthetic scenarios, and mode selection.
- `/app/incidents/[id]` — agent trace, reviewer, evidence excerpts, remediation plan, and Markdown export.
- `/app/history` — searchable incident history in this browser.
- `/app/knowledge` — runbook search, creation, and deletion.
- `/app/evaluation` — quality rubric and observed local checks (not an accuracy benchmark).
- `/app/settings` — connection status, workspace sign-in, and local data controls.

## Quality checks

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Tests cover input schemas, secret redaction, evidence references, runbook retrieval, and a deterministic seven-role investigation. Real-provider, real-Supabase, and external deployment checks require credentials and are not simulated by the test suite.

## Design and technical notes

- [Architecture](docs/ARCHITECTURE.md)
- [High-level design](docs/HIGH_LEVEL_DESIGN.md)
- [Deployment setup](docs/DEPLOYMENT.md)
- [Three-minute demo](docs/DEMO_SCRIPT.md)
- [Devpost draft](docs/DEVPOST.md)
- [Design direction](docs/design-research.md)
- [GAN evaluation rubric](gan-harness/eval-rubric.md)

## Important limits

This prototype does not execute infrastructure commands. Human approval only records a review decision. Demo output uses deterministic rules, not an AI model. Local browser records are not encrypted or shared between devices. The Supabase migration and authenticated provider paths are included but require project credentials and have not been applied or exercised against a live service.
