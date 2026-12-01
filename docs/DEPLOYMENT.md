# Deployment and service setup

## Local run

```powershell
Copy-Item .env.example .env.local
npm.cmd ci
npm.cmd run dev
```

The app starts in deterministic demo mode until a valid server provider configuration is supplied. The provider adapter expects `AI_PROVIDER=openai-compatible`, `AI_API_KEY`, `AI_MODEL`, and an HTTPS `AI_BASE_URL` (HTTP is allowed for localhost). It uses structured JSON output and a bounded timeout. Configure all model keys as server environment variables.

## Supabase workspace setup

1. Create a Supabase project and enable Email OTP in Authentication.
2. Apply `supabase/migrations/20261202000000_signaldesk_initial_schema.sql` using the Supabase SQL editor or Supabase CLI.
3. Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or a legacy anon key) in the app environment.
4. Set `NEXT_PUBLIC_APP_URL` to the public HTTPS origin and add `<origin>/auth/callback` to Supabase Auth's allowed redirect URLs.
5. Sign in using `/auth/sign-in`. A signup trigger creates a workspace and seeds the reviewed sample runbooks. All workspace queries use the authenticated user client and the RLS policies in the migration.

The migration was authored but not applied from this workspace because no Supabase project credentials are available. Review the SQL and test it on a disposable project before storing real incident data.

## Deploy to a Next.js host

1. Connect the repository to a host that supports the Next.js App Router, Route Handlers, streaming responses, and `proxy.ts` (Next.js 16).
2. Set the environment values above in the host's secret manager. Do not expose `AI_API_KEY` as a browser variable or add a service-role key.
3. Set the host's public origin in `NEXT_PUBLIC_APP_URL` and Supabase's Auth redirect allowlist.
4. Run `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test`, and `npm.cmd run build` before promotion.
5. Verify `/api/health`, sign-in and callback, workspace isolation with two test users, investigation streaming, and approval recording without execution.

## Operational limits

- The limiter is in-process and resets on restart; use shared infrastructure before scaling.
- Result persistence uses multiple inserts and is not transactional; a partial write can occur if a later insert fails.
- Model and Supabase integration require external credentials and were not verified here.
- No production integrations with monitoring or infrastructure are present.
- Log files are processed in memory; they are not uploaded to object storage.
