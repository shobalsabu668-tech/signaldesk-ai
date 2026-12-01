# GAN Build Spec — SignalDesk AI first vertical slice

## Product brief

Build a serious, evidence-first incident investigation platform. The first slice must let a user submit an incident (or choose a labelled sample), run the bounded investigation workflow, see live agent activity, inspect exact evidence sources, and review a safe remediation plan plus final report.

## Must have

- Next.js App Router, strict TypeScript, responsive dark operations UI.
- Seven distinct agent roles: intake, severity, diagnosis, runbook retrieval, resolution planning, independent review, report.
- Zod request/result validation; bounded timeouts/retries; evidence IDs must resolve to submitted logs or retrieved runbook excerpts.
- Live progress reflects actual work events. Never show a role complete before it completes.
- Missing provider credentials selects an explicit deterministic demo mode; never label those results as real AI.
- Logs are untrusted data; redact common credentials before model calls; never run agent-proposed commands.
- Human approval records acceptance of a remediation plan only.
- Include a meaningful service/evidence topology with reduced-motion and no-WebGL fallback.
- Provide an honest command center, sample database/API/memory scenarios, runbook search/upload, incident history, and Markdown report export.
- Supabase schema/auth/RLS and deployment docs for production; demo data may stay local to the browser.
- Tests for secret redaction, evidence references, retrieval, schemas, orchestration errors, and bounded correction.

## Product-specific direction

Use the “Evidence Constellation” concept. A compact service graph represents affected services and evidence links. Keep the graph supplemental to readable findings, avoid fabricated metrics, and preserve traceability from every major conclusion to an exact source excerpt.

## Explicit limitations

- No deployment, credentials, real customer data, or production integrations are available in this workspace. Do not claim public deployment or real AI mode without them.
- Authentication/persistent multi-tenant storage only activate after Supabase is configured; local demo mode persists only in the user's browser.
- No remediation command is ever executed.
