# Deployment and service setup

## Local run

```powershell
Copy-Item .env.example .env.local
npm.cmd ci
npm.cmd run dev
```

The app starts in deterministic demo mode until a valid server provider configuration is supplied. The provider adapter expects `AI_PROVIDER=openai-compatible`, `AI_API_KEY`, `AI_MODEL`, and an HTTPS `AI_BASE_URL` (HTTP is allowed for localhost). Configure all model keys as server environment variables.

Each agent's system prompt carries its JSON Schema, and the request asks for JSON with `response_format`. If a provider rejects that field, set `AI_RESPONSE_FORMAT=none`; if it supports schema-guided output, `json_schema` also sends the schema there. An output that fails its contract gets one repair request, so an agent makes at most two calls. Before a demo, run `npm run eval:real` once: it exercises every agent against 14 labeled cases and records the scores on the Evaluation page.

## Supabase workspace setup

1. Create a Supabase project and enable Email OTP in Authentication.
2. Apply both files in `supabase/migrations/`, in name order, using the Supabase SQL editor or Supabase CLI. The second adds `public.persist_investigation`, which saves a finished investigation in one transaction.
3. Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or a legacy anon key) in the app environment.
4. Set `NEXT_PUBLIC_APP_URL` to the public HTTPS origin and add `<origin>/auth/callback` to Supabase Auth's allowed redirect URLs.
5. Sign in using `/auth/sign-in`. A signup trigger creates a workspace and seeds the reviewed sample runbooks. All workspace queries use the authenticated user client and the RLS policies in the migration.

Both migrations were applied to a local Postgres (PGlite) with Supabase's `auth` schema stubbed. On that database the save function wrote every table as the signed-in user, rolled every table back when a late insert failed, refused another user's workspace and anonymous callers, and RLS kept one workspace's incidents hidden from another. It has not been applied to a hosted Supabase project; test it on a disposable project before storing real incident data.

## Deploy to a Next.js host

1. Connect the repository to a host that supports the Next.js App Router, Route Handlers, streaming responses, and `proxy.ts` (Next.js 16).
2. Set the environment values above in the host's secret manager. Do not expose `AI_API_KEY` as a browser variable or add a service-role key.
3. Before sharing a public URL that has a live key, set `AI_ACCESS_CODE` (live-model runs then need that code; the samples stay open in demo mode), keep or lower `AI_DAILY_RUN_LIMIT`, and set a monthly spending limit in the AI provider's dashboard. The provider limit is the only cap that holds across every server instance.
4. Set the host's public origin in `NEXT_PUBLIC_APP_URL` and Supabase's Auth redirect allowlist.
5. Run `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test`, and `npm.cmd run build` before promotion.
6. The investigation route sets `maxDuration = 300` seconds because a model run makes 7–9 sequential calls; confirm the host plan allows it.
7. Verify `/api/health`, sign-in and callback, workspace isolation with two test users, investigation streaming, and approval recording without execution.

## Operational limits

- The request limiter and the daily model-run counter are in-process and reset on restart; they do not add up across serverless instances. Use the provider's spending limit as the hard cap.
- Result persistence is one transactional database call. If it fails, the user still gets the report (kept in their browser) with a warning that it was not saved to the workspace.
- The instruction-like-text check is pattern-based. A reworded injection can pass it, so agents also treat every log, field, and runbook as untrusted data.
- Model and Supabase integration require external credentials and were not verified here.
- No production integrations with monitoring or infrastructure are present.
- Log files are processed in memory; they are not uploaded to object storage.
