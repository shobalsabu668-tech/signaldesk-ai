# High-level design

## Product goal

Help an incident responder move from raw symptoms to a reviewable investigation without hiding evidence gaps or giving an agent authority to change production.

## User journey

1. Open the command center and check whether the current mode is AI-assisted or deterministic demo.
2. Submit incident details, a bounded text log file or pasted excerpt, and optional reviewed runbooks.
3. Watch progress as the seven roles start and finish.
4. Inspect severity, ranked hypotheses, evidence citations, the reviewer result, and remediation steps.
5. Export the report or record a human decision. No approval triggers execution.

## Component view

| Layer | Responsibility | Main files |
|---|---|---|
| Landing and workspace UI | Marketing overview, responsive command center, incident intake, history, knowledge, evaluation, settings | `src/app/page.tsx`, `src/app/app/**`, `src/components/workspace-shell.tsx` |
| Visualization | 3D model of the demo trace with selectable labels, WebGL enhancement, and a static SVG plus text fallback | `src/components/incident-model/incident-model.tsx`, `src/components/incident-model/incident-model-canvas.tsx`, `src/components/incident-model/model-data.ts` |
| Request boundary | Input parsing, same-origin check, rate limit, SSE progress, auth and HTTP errors | `src/app/api/**` |
| Investigation core | Seven role workflow, retrieval, evidence validation, reviewer/correction, demo mode | `src/lib/signaldesk/**` |
| External adapters | OpenAI-compatible provider, Supabase Auth and Postgres | `src/lib/signaldesk/provider.ts`, `src/lib/db/**` |
| Persistence | Workspace, incident, logs/evidence, runbooks, agent results, plan, report, audit | `supabase/migrations/**` |

## Core data objects

- `InvestigationInput`: bounded title, description, service, environment, impact, logs, context, runbooks, and execution mode.
- `EvidenceItem`: stable evidence ID, source kind and label, exact excerpt, optional line and timestamp.
- `InvestigationEvent`: typed progress event for an investigation or one role attempt.
- `InvestigationResult`: sanitized incident, evidence, all role outputs, reviewer status, final report, agent run metadata, redaction count, and execution mode.
- `WorkspaceContext`: verified Supabase user, RLS-scoped client, and workspace ID/name.

## State and storage

Local demo results and custom runbooks are stored in versioned browser LocalStorage collections. Authenticated requests use Supabase and workspace RLS. The UI also retains a browser copy after a successful server save for immediate history display. Clearing browser data does not delete Supabase data.

## Non-goals in this prototype

- Applying remediations or running shell commands.
- Connecting to customer observability, alerting, cloud, or ticketing systems.
- Claiming that a reviewer pass or a severity label is correct.
- Treating browser storage or the in-process rate limiter as production-grade shared infrastructure.
- Publishing a live deployment without project credentials and user authorization.
