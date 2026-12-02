# SignalDesk AI architecture

## System view

```mermaid
flowchart LR
  Browser[Browser workspace]
  Next[Next.js App Router]
  API[Route Handlers]
  Orchestrator[Bounded investigation orchestrator]
  Provider[OpenAI-compatible provider]
  DB[(Supabase Postgres + RLS)]
  Local[(Browser localStorage)]

  Browser --> Next
  Browser --> API
  Browser --> Local
  API --> Orchestrator
  Orchestrator --> Provider
  API --> DB
  Next --> DB
```

The browser renders the workspace and owns demo-only history. Route Handlers validate requests, apply best-effort rate controls and stream typed progress events. The orchestrator parses the incident, redacts common secret patterns, creates evidence IDs, retrieves relevant runbooks, runs seven bounded specialist roles, checks evidence references, reviews the plan, and returns a report. Authenticated production requests use the caller's cookie-backed Supabase client, so Postgres row-level security applies.

## Investigation sequence

```mermaid
sequenceDiagram
  participant U as Responder
  participant W as Workspace UI
  participant R as Investigation Route
  participant O as Orchestrator
  participant M as Model provider
  participant S as Supabase
  U->>W: Submit incident and bounded evidence
  W->>R: JSON request + same-origin credentials
  R->>R: Validate schema, rate and origin
  R->>O: Sanitized workflow request
  O-->>W: SSE progress for each real agent event
  loop Seven specialist roles
    O->>O: Limit each role to scoped evidence
    alt Provider configured
      O->>M: Structured-output request
      M-->>O: Schema-validated response
    else Explicit demo mode
      O->>O: Deterministic rule output
    end
  end
  O->>O: Validate citations and reviewer result
  O-->>R: Sanitized final result
  opt Authenticated workspace
    R->>S: Persist incident, evidence, runs, plan, report and audit entry
  end
  R-->>W: Final result or safe error
  U->>W: Review or decline plan
  W->>S: Record decision (workspace mode only)
  Note over W,S: No remediation execution path exists
```

## Agent scopes

| Role | Purpose | Boundary |
|---|---|---|
| Intake | Normalize symptoms, services, timestamps, and missing data | Cannot assign an unsupported cause |
| Severity | Assess urgency and impact | Cannot invent customer counts or business loss |
| Diagnostics | Rank causal hypotheses and safe checks | Hypotheses remain distinct from confirmed facts |
| Knowledge | Match supplied runbooks | Must select from retrieved candidates |
| Resolution | Produce a plan with prerequisites, risk, verification, and rollback | Every action requires human approval; no tools execute commands |
| Reviewer | Challenge citations, uncertainty, contradictions, and safety | May request one bounded correction pass |
| Report | Summarize reviewed output | Must retain limitations and evidence references |

Each live role has its own prompt, output schema, scoped context, timeout, and event. Output is validated with Zod. Evidence references are checked against the exact evidence set before a role result is accepted. The reviewer is an additional model role, not proof that a diagnosis is correct.

## Data handling and trust boundaries

- Incident fields, logs, and runbook content are untrusted data, never model instructions.
- Common credential formats are redacted before the provider call and before persistence. Redaction is best effort; the UI still tells users to avoid secrets and personal data.
- Logs are capped at 80,000 characters in the request and up to 400 non-empty evidence lines. Browser file reads accept `.txt`, `.log`, `.json`, and `.ndjson`, up to 2 MB, then enforce the request character limit.
- Provider keys are server-only. Supabase access uses a publishable key plus user cookies; there is no service-role client in the app.
- Workspace records are protected by RLS policies in the migration. The Next.js 16 `proxy.ts` refreshes Supabase sessions; Route Handlers still verify the user and workspace.
- LocalStorage records are for the demo only. They are not encrypted and are not a multi-device or organizational system of record.
- Write endpoints check browser origin when an `Origin` header is present. Investigation and runbook writes use an in-process hashed-key limiter (6/minute and 20/minute respectively). This is best-effort on a single process and should be replaced with a shared limiter for a horizontally scaled public deployment.
- Approval routes only record an approval/rejection. They do not run a shell, invoke an infrastructure API, or apply configuration.

## Failure behavior

Invalid requests return a structured 400; unsupported media types return 415; rate limits return 429; missing workspace authentication returns 401; unavailable persistence returns 503. Model/schema/evidence failures stop the run and produce a safe error. A reviewer can flag `NEEDS_REVIEW` or `BLOCKED`; the report preserves those flags and uncertainty.

Persistence is performed after a complete sanitized result is available. The included schema has related tables and foreign keys, but the application does not wrap its multiple inserts in a Postgres transaction. A storage failure can therefore leave partial rows; use an RPC/transactional writer before relying on this as a production incident record.

## Implementation map

- `src/lib/signaldesk/` — strict schemas, redaction, evidence IDs, retrieval, provider, agent orchestration, samples.
- `src/app/api/` — health/session, investigation stream, runbooks, incidents, approval.
- `src/lib/db/` — Supabase user/workspace context and sanitized result persistence.
- `src/components/incident-model/` — the landing-page hero: a lazy-loaded 3D model of the demo trace (services on a plinth, the affected path, a hypothesis, and cited evidence) with selectable labels, a static SVG drawn from the same camera, and an accessible relationship list.
- `supabase/migrations/` — workspace tables, indexes, seed runbooks, and RLS policies.
