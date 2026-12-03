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

See [.env.example](.env.example). `AI_API_KEY`, `AI_MODEL`, and optionally `AI_BASE_URL` configure a server-side OpenAI-compatible endpoint. The browser never receives the provider key. Each agent call includes that agent's JSON Schema; an output that breaks its contract (wrong field, out-of-scope citation, cut-off JSON) gets one bounded repair request. `AI_RESPONSE_FORMAT` and `AI_MAX_OUTPUT_TOKENS` adjust the request for providers with different JSON support. On a public deployment, `AI_ACCESS_CODE` gates live-model runs and `AI_DAILY_RUN_LIMIT` caps them per server process. Supabase uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; the older `NEXT_PUBLIC_SUPABASE_ANON_KEY` is also accepted for compatibility. Never put a service-role key in a `NEXT_PUBLIC_` variable.

For persistent workspace data, apply both [Supabase migrations](supabase/migrations/) in order, enable email OTP in Supabase Auth, and allow `/auth/callback` as a redirect URL. See [deployment and setup](docs/DEPLOYMENT.md).

## Product surfaces

- `/` — product overview and accessible service/evidence topology.
- `/app` — command center, honest empty state, current mode, and recent local records.
- `/app/new` — structured incident intake, bounded `.txt`/`.log`/`.json`/`.ndjson` input, runbook selection, four synthetic scenarios (one built to show a reviewer correction and an ignored prompt injection), and mode selection.
- `/app/incidents/[id]` — reviewer outcome and correction trail, hypotheses with supporting and contradicting evidence, timeline, cited evidence (with instruction-like text flagged), remediation plan, agent runs, and Markdown export.
- `/app/history` — searchable incident history from this browser and, when signed in, the workspace.
- `/app/knowledge` — runbook search, creation, and deletion.
- `/app/evaluation` — a labeled benchmark of 14 synthetic incidents (demo baseline beside the model's score) and observed local checks.
- `/app/settings` — connection status, workspace sign-in, and local data controls.

## Quality checks

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run eval        # labeled benchmark with the deterministic demo rules
npm.cmd run eval:real   # the same benchmark against the model in .env.local
```

Tests cover input schemas, secret redaction, evidence references, runbook retrieval, the seven-role investigation and reviewer correction loop, the instruction-like-text guardrail, the provider's schema contract and repair request (with mocked responses), the cost guards, the persistence payload, and history merging. `npm run eval` scores every labeled case and writes [results.json](src/lib/signaldesk/eval/results.json), which the Evaluation page shows. A live model, a hosted Supabase project, and a deployment need credentials and are not exercised by the test suite.

## Design and technical notes

- [Architecture](docs/ARCHITECTURE.md)
- [High-level design](docs/HIGH_LEVEL_DESIGN.md)
- [Deployment setup](docs/DEPLOYMENT.md)
- [Three-minute demo](docs/DEMO_SCRIPT.md)
- [Devpost draft](docs/DEVPOST.md)
- [Design direction](docs/design-research.md)
- [GAN evaluation rubric](gan-harness/eval-rubric.md)

## Important limits

This prototype does not execute infrastructure commands. Human approval only records a review decision. Demo output uses deterministic rules, not an AI model. Local browser records are not encrypted or shared between devices. The migrations and the transactional save function were run against a local Postgres (PGlite) with Supabase's `auth` schema stubbed, not against a hosted Supabase project. The model path is tested with mocked provider responses; no live model run has been recorded yet (`npm run eval:real` produces one).
