# Three-minute demo script

## 0:00–0:25 — Set the context

Open the landing page and say: “SignalDesk coordinates specialist roles to investigate an incident, but every important claim needs an evidence source. The demo mode is clearly labeled because it uses deterministic rules, not a model.” Point out the service/evidence topology and its text alternative.

## 0:25–0:45 — Start a synthetic incident

Open **Launch command center**. Pick **Database connection pool exhaustion** from Synthetic scenario. Confirm the page labels it as synthetic and sets **Deterministic demo** mode. Mention that the synthetic impact and metrics are not live telemetry.

## 0:45–1:30 — Run the workflow

Start the investigation. Show role progress as it arrives from the server. Explain that intake, severity, diagnostics, knowledge, resolution, reviewer, and report receive bounded roles and validated output schemas. Point to a progress event rather than claiming a visual timer represents work.

## 1:30–2:20 — Inspect evidence and uncertainty

Open the result. Show the reviewer outcome and a diagnostic hypothesis. Click a `LOG-*` evidence reference and show the exact sanitized source excerpt. Read the demo label and limitations, and distinguish a hypothesis from a confirmed cause.

## 2:20–2:45 — Review the plan

Show prerequisites, risk, procedure, verification, rollback, and evidence references. Explain that **Record approval** only records a human decision; no command or infrastructure API is available to the app.

## 2:45–3:00 — Close on setup and limits

Show the Markdown export and settings. Say that live AI and workspace persistence require server-side provider/Supabase configuration. The submitted version includes the migration and tests, but no external credentials or deployment are bundled.

## Optional custom-input branch

Use a small sanitized `.log` or `.json` excerpt and keep deterministic mode selected. Avoid credentials, customer data, or live production commands during the demo.
