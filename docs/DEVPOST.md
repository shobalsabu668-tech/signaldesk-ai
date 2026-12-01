# Devpost submission draft

## Project name

SignalDesk AI

## Elevator pitch

SignalDesk AI turns incident symptoms into a reviewable investigation: seven bounded specialist roles connect findings to source evidence, challenge uncertainty, and prepare a human-owned response plan.

## Inspiration

During an incident, teams must connect logs, service relationships, and runbooks while distinguishing a verified fact from a plausible explanation. SignalDesk makes those links visible and keeps people responsible for changes.

## What it does

Responders can submit an incident and bounded log evidence, choose relevant runbooks, and follow a streaming investigation. Intake, severity, diagnostics, retrieval, resolution, review, and reporting each have separate schemas and instructions. Citation IDs are validated against supplied evidence. The final workspace shows the sanitized excerpts, uncertainty, reviewer status, and a remediation plan with verification and rollback steps.

The prototype includes deterministic, synthetic scenarios for database pool exhaustion, API timeouts, and memory pressure. Demo results are labeled and do not call a model. An OpenAI-compatible provider and Supabase workspace persistence are available after server-side configuration.

## How we built it

Next.js 16 App Router, React, TypeScript, Tailwind CSS, Zod, React Three Fiber, Three.js, Supabase Auth/Postgres, and a server-side structured-output provider adapter. The 3D service/evidence view is a lazy enhancement; a static SVG and accessible relationship list remain available without WebGL.

## Responsible AI and safety

Incident text and runbooks are treated as untrusted data. Common secret formats are redacted before model use; output schemas and citations are checked; an independent reviewer can request a bounded correction. Agents have no tools to run commands. Human approval records a decision only and never executes a plan. Demo outputs are deterministic and labeled as such.

## Challenges we ran into

The design challenge was to make agent work inspectable without implying that more agents guarantee correctness. We used role-specific scopes and schemas, event-based progress, evidence IDs, and visible uncertainty. We also built an accessible static alternative to the topology canvas.

## What we learned

An incident assistant needs a strong data boundary and an honest failure path as much as it needs a model call. Evidence traceability, reviewer disagreement, redaction limits, and the difference between a proposed plan and an executed change should be visible in the product.

## What is next

Apply the Supabase migration to a configured project, exercise the authenticated persistence path, add transactional writes, connect a real observability source, and evaluate model outputs against a reviewed incident dataset before making reliability claims.

## Demo and deployment notes

The repository contains a three-minute demo script and local setup instructions. No public deployment, provider credentials, or Supabase project are included in this submission.
