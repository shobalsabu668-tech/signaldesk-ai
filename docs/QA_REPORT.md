# QA report

Date: 2026-12-02 (Asia/Kolkata)

## Automated checks

| Check | Result |
| --- | --- |
| `npm.cmd run lint` | Passed |
| `npm.cmd run typecheck` | Passed |
| `npm.cmd test` | Passed, 12 tests |
| `npm.cmd run build` | Passed |

The first production build found that the incident detail route called `useParams()` outside a Suspense boundary. The route now wraps its parameter-dependent client content in Suspense; the final production build generated all 18 pages successfully.

## Browser checks

- Ran Lighthouse against the production build on the overview and command center, in desktop and mobile modes. All four runs scored 100 for accessibility, best practices, SEO, and agentic browsing. The overview reported 50 passed audits; the command center reported 48.
- Exercised the synthetic database investigation through streaming completion, cited report, review, and history detail. The report showed seven role runs, eight evidence items, validated log/runbook citations, and a reviewer result. It clearly identified itself as deterministic demo output.
- Recorded a local approval and verified the UI says that no remediation was executed. Demo data and the approval remain in this browser's local storage.
- Checked knowledge-base search and confirmed sample runbooks are labeled as reviewed samples.
- In the production build, direct navigation to the saved incident detail rendered the report. `/api/health`, `/api/session`, `/api/runbooks`, `/api/incidents`, `/robots.txt`, and `/llms.txt` all returned HTTP 200.
- Checked responsive widths. At the requested 768-pixel width the document had no horizontal overflow. Chromium reported an effective 399-pixel content width after a 375-pixel emulation request; its document width matched, so no horizontal overflow was present in that run.
- The production incident detail smoke test had no browser console errors or warnings. Loading the topology on the overview emits a non-blocking Three.js `Clock` deprecation warning from React Three Fiber.

## Adaptive cursor checks

- Verified desktop mouse behavior on the landing page: the `OPEN` label stays above the launch CTA, the target magnet offset stays within the configured 3.5-pixel limit, and only one global cursor overlay is mounted.
- Completed the database demo investigation from its sample form while the cursor component was active; it navigated to the generated incident report. The cursor remains native over text inputs and after Tab navigation.
- Verified touch emulation does not activate the custom cursor. Chromium reported an effective viewport width of 399 pixels after a 375-pixel request; the document width matched, so no horizontal overflow was present.
- Simulated `prefers-reduced-motion: reduce` and a missing WebGL 2 context on fresh pages. Both cases left the system cursor active and did not initialize the cursor canvas.
- Checked route changes and the investigation form with no duplicate overlays. The `/app` cursor checks reported no console messages; the cursor added no errors on the overview.
- Implementation notes and target markup are in [CURSOR_ENGINE.md](CURSOR_ENGINE.md).

## Performance and visual review

A desktop navigation trace of the local overview, with CPU and network throttling disabled, measured lab LCP at 402 ms and CLS at 0.00. This trace did not record a user interaction, so it does not report INP. There is no CrUX field data for the local page.

The overview was visually inspected. There is no supplied screenshot baseline, so screenshot-diff comparison was inconclusive.

## Limits

No AI provider or Supabase credentials were available. Real model calls, authentication, remote persistence, and the Supabase migration were not exercised; the verified application path used deterministic demo mode and local browser storage. The migration is included at `supabase/migrations/20261202000000_signaldesk_initial_schema.sql` but has not been applied to a project.

## Frontend simplification

- The workspace now opens on one question and a single prompt composer. Sample data and recent investigations stay close to that primary action; metric cards and the agent trace were removed from the start screen.
- Optional intake details are collapsed by default. The start screen passes the description into the form and suggests a title. Navigation and form text are larger and use simpler labels.
- Verified empty, loading, error, and success states in isolated browser contexts; checked mobile and desktop layouts and keyboard focus. No horizontal overflow appeared at 375px.
- Captured rendered evidence and the review record in [ui-evidence](ui-evidence/FRONTEND_EVIDENCE.json). The design contract is [FRONTEND_SIMPLIFICATION.md](FRONTEND_SIMPLIFICATION.md).

## Follow-up validation — 2026-12-02

- Moved the landing-page topology caption below its circular clipping frame so the full label remains readable at narrow widths.
- Re-ran lint, typecheck, all 12 tests, and the production build after that change; all passed. The build generated all 18 routes.
- `npm.cmd audit --omit=dev` reported no known production dependency vulnerabilities.
- The Three.js `Clock` deprecation remains inside React Three Fiber 9.8.2. That is the latest stable version in the registry; the available v10 release is alpha, so no unstable renderer upgrade or local dependency patch was applied. See the [upstream issue](https://github.com/pmndrs/react-three-fiber/issues/3741).
- A fresh browser capture was unavailable in this session because the connected browser tool denied opening a local page. Existing screenshots predate the caption adjustment.
- Live AI, Supabase, and deployment checks remain blocked: no provider or Supabase credentials, local `.env.local`, linked Vercel project, or deployment CLI is configured in this workspace.

## Regression backtest — 2026-12-02

| Check | Result |
| --- | --- |
| Vitest regression suite | Passed, 34 tests across 5 files |
| Lint and typecheck | Passed |
| Production build | Passed; all 18 pages generated |
| Production dependency audit | Passed; 0 known vulnerabilities across 50 production dependencies |

The scenario matrix ran all three synthetic incidents through the orchestrator and checked seven completed roles, demo labeling, evidence-reference integrity, and mandatory human approval. Additional mocked-provider cases covered HTTP 429, timeout, malformed envelope/JSON/schema output, agent failure, one bounded reviewer correction, blocked review, and destructive-command rejection.

The local HTTP smoke pass returned 200 for the landing page, all workspace pages, health, session, runbook, and incident endpoints. The investigation stream returned 200 with seven completed agent events, four evidence items, and no actions missing the human-approval flag. Negative API cases returned 415 for non-JSON content, 403 for a foreign origin, and 400 for malformed JSON and invalid schema. The investigation limiter returned 429 on the seventh request in its test window.

These results use deterministic demo mode and mocked model responses. They do not verify a live AI provider, Supabase authentication/RLS/persistence, deployment, browser-rendered interactions, or screen-reader behavior. No Playwright or browser executable is installed, and the connected browser tool denied page creation under the current approval policy.
