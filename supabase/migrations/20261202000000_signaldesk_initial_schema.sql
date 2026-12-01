-- SignalDesk AI initial schema.
-- Run with the Supabase CLI or paste into the SQL editor of a new project.
-- All application data is workspace-scoped and protected by RLS.

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspaces_id_created_by_unique unique (id, created_by)
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'responder'
    check (role in ('owner', 'admin', 'responder', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 240),
  description text not null default '',
  affected_service text not null default '',
  environment text not null default 'production'
    check (environment in ('production', 'staging', 'development')),
  incident_at timestamptz,
  business_impact text,
  additional_context text,
  status text not null default 'open'
    check (status in ('open', 'investigating', 'needs_review', 'resolved', 'failed')),
  severity text
    check (severity is null or severity in ('SEV-1', 'SEV-2', 'SEV-3', 'SEV-4')),
  source_mode text not null default 'ai'
    check (source_mode in ('ai', 'demo')),
  summary text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint incidents_id_workspace_unique unique (id, workspace_id)
);

create table if not exists public.incident_logs (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null,
  workspace_id uuid not null,
  evidence_id text not null,
  line_number integer not null check (line_number > 0),
  occurred_at timestamptz,
  severity text,
  content text not null,
  created_at timestamptz not null default now(),
  constraint incident_logs_incident_workspace_fk
    foreign key (incident_id, workspace_id)
    references public.incidents(id, workspace_id) on delete cascade,
  constraint incident_logs_evidence_unique unique (incident_id, evidence_id)
);

create table if not exists public.evidence_items (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null,
  workspace_id uuid not null,
  evidence_id text not null,
  kind text not null check (kind in ('log', 'runbook', 'incident_metadata', 'diagnostic')),
  source_title text not null,
  excerpt text not null,
  occurred_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint evidence_items_incident_workspace_fk
    foreign key (incident_id, workspace_id)
    references public.incidents(id, workspace_id) on delete cascade,
  constraint evidence_items_evidence_unique unique (incident_id, evidence_id)
);

create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null,
  workspace_id uuid not null,
  agent_role text not null check (agent_role in (
    'intake', 'severity', 'diagnosis', 'retrieval', 'resolution', 'reviewer', 'report'
  )),
  status text not null default 'pending'
    check (status in ('pending', 'running', 'succeeded', 'failed', 'skipped')),
  attempt integer not null default 1 check (attempt > 0),
  provider text,
  model text,
  started_at timestamptz,
  completed_at timestamptz,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  output jsonb not null default '{}'::jsonb,
  error_code text,
  created_at timestamptz not null default now(),
  constraint agent_runs_incident_workspace_fk
    foreign key (incident_id, workspace_id)
    references public.incidents(id, workspace_id) on delete cascade,
  constraint agent_runs_role_attempt_unique unique (incident_id, agent_role, attempt),
  constraint agent_runs_id_workspace_unique unique (id, workspace_id)
);

create table if not exists public.agent_findings (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null,
  workspace_id uuid not null,
  agent_run_id uuid not null,
  finding_type text not null,
  title text not null,
  detail text not null,
  confidence numeric(4, 3) check (confidence is null or confidence between 0 and 1),
  evidence_ids text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint agent_findings_incident_workspace_fk
    foreign key (incident_id, workspace_id)
    references public.incidents(id, workspace_id) on delete cascade,
  constraint agent_findings_run_workspace_fk
    foreign key (agent_run_id, workspace_id)
    references public.agent_runs(id, workspace_id) on delete cascade
);

create table if not exists public.diagnostic_hypotheses (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null,
  workspace_id uuid not null,
  rank integer not null check (rank > 0),
  title text not null,
  explanation text not null,
  confidence numeric(4, 3) not null check (confidence between 0 and 1),
  supporting_evidence_ids text[] not null default '{}',
  contradicting_evidence_ids text[] not null default '{}',
  diagnostic_checks text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint diagnostic_hypotheses_incident_workspace_fk
    foreign key (incident_id, workspace_id)
    references public.incidents(id, workspace_id) on delete cascade,
  constraint diagnostic_hypotheses_rank_unique unique (incident_id, rank)
);

create table if not exists public.runbooks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  slug text not null check (char_length(trim(slug)) between 1 and 160),
  title text not null check (char_length(trim(title)) between 1 and 240),
  category text not null default 'general',
  content text not null check (char_length(content) between 1 and 200000),
  tags text[] not null default '{}',
  is_builtin boolean not null default false,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_document tsvector generated always as (
    to_tsvector('english'::regconfig, coalesce(title, '') || ' ' || coalesce(category, '') || ' ' || coalesce(content, ''))
  ) stored,
  constraint runbooks_workspace_slug_unique unique (workspace_id, slug),
  constraint runbooks_id_workspace_unique unique (id, workspace_id)
);

create table if not exists public.runbook_chunks (
  id uuid primary key default gen_random_uuid(),
  runbook_id uuid not null,
  workspace_id uuid not null,
  chunk_index integer not null check (chunk_index >= 0),
  body text not null,
  created_at timestamptz not null default now(),
  constraint runbook_chunks_runbook_workspace_fk
    foreign key (runbook_id, workspace_id)
    references public.runbooks(id, workspace_id) on delete cascade,
  constraint runbook_chunks_index_unique unique (runbook_id, chunk_index)
);

create table if not exists public.remediation_plans (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null,
  workspace_id uuid not null,
  status text not null default 'proposed'
    check (status in ('proposed', 'approved', 'rejected', 'needs_review')),
  review_note text,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint remediation_plans_incident_workspace_fk
    foreign key (incident_id, workspace_id)
    references public.incidents(id, workspace_id) on delete cascade,
  constraint remediation_plans_id_workspace_unique unique (id, workspace_id)
);

create table if not exists public.remediation_steps (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  workspace_id uuid not null,
  step_number integer not null check (step_number > 0),
  title text not null,
  explanation text not null,
  priority text not null check (priority in ('critical', 'high', 'medium', 'low')),
  risk_level text not null check (risk_level in ('low', 'medium', 'high', 'critical')),
  prerequisites text[] not null default '{}',
  procedure text not null,
  verification_steps text[] not null default '{}',
  rollback_procedure text not null,
  required_permissions text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint remediation_steps_plan_workspace_fk
    foreign key (plan_id, workspace_id)
    references public.remediation_plans(id, workspace_id) on delete cascade,
  constraint remediation_steps_number_unique unique (plan_id, step_number)
);

create table if not exists public.investigation_reports (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null,
  workspace_id uuid not null,
  report jsonb not null default '{}'::jsonb,
  markdown text not null default '',
  mode text not null default 'demo' check (mode in ('ai', 'demo')),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  constraint investigation_reports_incident_workspace_fk
    foreign key (incident_id, workspace_id)
    references public.incidents(id, workspace_id) on delete cascade
);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  target_type text,
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists workspace_members_user_idx
  on public.workspace_members (user_id, created_at);
create index if not exists incidents_workspace_created_idx
  on public.incidents (workspace_id, created_at desc);
create index if not exists incidents_workspace_status_idx
  on public.incidents (workspace_id, status, created_at desc);
create index if not exists incidents_workspace_severity_idx
  on public.incidents (workspace_id, severity, created_at desc);
create index if not exists incident_logs_incident_line_idx
  on public.incident_logs (incident_id, line_number);
create index if not exists evidence_items_incident_kind_idx
  on public.evidence_items (incident_id, kind, created_at);
create index if not exists agent_runs_incident_order_idx
  on public.agent_runs (incident_id, created_at);
create index if not exists agent_findings_incident_created_idx
  on public.agent_findings (incident_id, created_at);
create index if not exists diagnostic_hypotheses_incident_rank_idx
  on public.diagnostic_hypotheses (incident_id, rank);
create index if not exists runbooks_search_document_idx
  on public.runbooks using gin (search_document);
create index if not exists runbooks_workspace_tags_idx
  on public.runbooks using gin (tags);
create index if not exists runbook_chunks_runbook_idx
  on public.runbook_chunks (workspace_id, runbook_id, chunk_index);
create index if not exists remediation_plans_incident_idx
  on public.remediation_plans (incident_id, created_at desc);
create index if not exists remediation_steps_plan_idx
  on public.remediation_steps (plan_id, step_number);
create index if not exists reports_incident_created_idx
  on public.investigation_reports (incident_id, created_at desc);
create index if not exists audit_events_workspace_created_idx
  on public.audit_events (workspace_id, created_at desc);

create or replace function public.is_workspace_member(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = target_workspace_id
      and wm.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_workspace_owner(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = target_workspace_id
      and wm.user_id = (select auth.uid())
      and wm.role = 'owner'
  );
$$;

create or replace function public.can_write_workspace(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = target_workspace_id
      and wm.user_id = (select auth.uid())
      and wm.role in ('owner', 'admin', 'responder')
  );
$$;

create or replace function public.is_editable_runbook(target_runbook_id uuid, target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.runbooks r
    where r.id = target_runbook_id
      and r.workspace_id = target_workspace_id
      and not r.is_builtin
  );
$$;

create or replace function public.sync_runbook_chunks()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.runbook_chunks
  where runbook_id = new.id and workspace_id = new.workspace_id;

  insert into public.runbook_chunks (runbook_id, workspace_id, chunk_index, body)
  values (new.id, new.workspace_id, 0, new.content);

  return new;
end;
$$;

drop trigger if exists runbooks_sync_chunks on public.runbooks;
create trigger runbooks_sync_chunks
  after insert or update of content on public.runbooks
  for each row execute function public.sync_runbook_chunks();

create or replace function public.seed_workspace_runbooks(target_workspace_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.runbooks (workspace_id, slug, title, category, content, tags, is_builtin)
  values
    (target_workspace_id, 'database-connection-pool', 'Database connection pool exhaustion', 'database',
     'Check connection pool active, idle, and maximum counts alongside acquisition wait time. Compare the incident window with recent deploys and database connection limits. Verify whether connections are returned after requests complete. Prefer read-only inspection and a small, reversible configuration change only after an owner reviews it. Confirm recovery with pool wait time and database health; record a rollback value before changing configuration.',
     array['database', 'postgres', 'pool', 'connections', 'timeout'], true),
    (target_workspace_id, 'http-500-errors', 'HTTP 500 error investigation', 'application',
     'Group 500 responses by route, service, release, and timestamp. Match server-side stack traces to request IDs and check whether failures began after a deployment or dependency change. Avoid treating a single 500 as proof of a database failure. Verify recovery with the same route and a representative request; rollback only with the responsible service owner.',
     array['http', '500', 'server', 'application', 'errors'], true),
    (target_workspace_id, 'api-timeouts', 'API latency and timeout spike', 'network',
     'Compare request duration, upstream duration, timeout threshold, and affected routes. Check DNS, connection establishment, retries, and downstream latency separately. Confirm whether the timeout is client-side, gateway-side, or in the service. Use a small sample window and avoid raising timeout limits without checking queueing and resource pressure. Verify with latency percentiles and error counts.',
     array['api', 'latency', 'timeout', 'gateway', 'network'], true),
    (target_workspace_id, 'memory-exhaustion', 'Memory exhaustion after deployment', 'capacity',
     'Compare memory use, restart events, allocation or garbage-collection signals, and release identifiers before and after the change. Check container limits and workload changes. A memory increase alone does not confirm a leak. Preserve a time series, then have the service owner review rollback or capacity changes. Verify with memory trend and restart count.',
     array['memory', 'oom', 'deployment', 'capacity', 'container'], true),
    (target_workspace_id, 'cpu-saturation', 'CPU saturation', 'capacity',
     'Correlate CPU utilization with request volume, worker counts, latency, and recent code or configuration changes. Check whether saturation is isolated to one instance or shared by the service. Distinguish high demand from a runaway loop using existing profiling and traces. Do not terminate workloads automatically. Verify recovery with CPU trend and user-facing latency.',
     array['cpu', 'saturation', 'performance', 'capacity'], true),
    (target_workspace_id, 'authentication-errors', 'Authentication and authorization failures', 'security',
     'Group failures by endpoint, identity provider, error code, and token issuance time. Check key or certificate rotation, clock skew, redirect configuration, and recent policy changes. Never paste live tokens into tickets or AI prompts. Do not disable authentication as a workaround. Verify with a test account and confirm access boundaries remain enforced.',
     array['authentication', 'authorization', 'jwt', 'identity', 'security'], true),
    (target_workspace_id, 'deployment-failures', 'Deployment and release failures', 'deployment',
     'Compare the failing release with the last known good revision, deployment events, health checks, schema changes, and configuration differences. Check whether all instances received the same artifact. Confirm migration compatibility before rollback. Ask the release owner to approve any production rollback and verify readiness and error rates after the change.',
     array['deployment', 'release', 'rollback', 'health-check'], true),
    (target_workspace_id, 'network-connectivity', 'Network connectivity issues', 'network',
     'Trace the path from the caller to the destination using available DNS, connection, TLS, and routing telemetry. Compare affected zones, hosts, and timestamps. Check recent firewall, certificate, or network policy changes. Do not broaden access rules without an owner. Verify using the same path and confirm normal traffic remains restricted.',
     array['network', 'dns', 'tls', 'connectivity', 'firewall'], true),
    (target_workspace_id, 'redis-connection-errors', 'Redis connection failures', 'cache',
     'Check Redis endpoint availability, connection counts, rejected connections, TLS/auth errors, and client pool behavior. Compare with recent secret rotation or service changes. A cache outage may expose database pressure; inspect downstream capacity before retrying aggressively. Verify cache access and downstream latency before closing the incident.',
     array['redis', 'cache', 'connections', 'auth', 'timeout'], true),
    (target_workspace_id, 'queue-backlog', 'Queue backlog and delayed jobs', 'messaging',
     'Compare enqueue and completion rates, oldest-message age, consumer health, retry volume, and dead-letter counts. Check whether a downstream dependency is slowing consumers. Avoid increasing concurrency until downstream capacity and idempotency are understood. Verify oldest-message age and completion rate are improving without increasing error volume.',
     array['queue', 'backlog', 'worker', 'jobs', 'messaging'], true)
  on conflict (workspace_id, slug) do nothing;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  new_workspace_id uuid;
  requested_name text;
begin
  requested_name := left(
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'workspace_name'), ''), 'My SignalDesk workspace'),
    120
  );

  insert into public.workspaces (name, created_by)
  values (requested_name, new.id)
  returning id into new_workspace_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (new_workspace_id, new.id, 'owner');

  perform public.seed_workspace_runbooks(new_workspace_id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_signaldesk on auth.users;
create trigger on_auth_user_created_signaldesk
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

revoke all on function public.seed_workspace_runbooks(uuid) from public, anon, authenticated;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.sync_runbook_chunks() from public, anon, authenticated;
revoke all on function public.is_workspace_member(uuid) from public, anon;
revoke all on function public.is_workspace_owner(uuid) from public, anon;
revoke all on function public.can_write_workspace(uuid) from public, anon;
revoke all on function public.is_editable_runbook(uuid, uuid) from public, anon;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.is_workspace_owner(uuid) to authenticated;
grant execute on function public.can_write_workspace(uuid) to authenticated;
grant execute on function public.is_editable_runbook(uuid, uuid) to authenticated;

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.runbooks enable row level security;
alter table public.runbook_chunks enable row level security;

drop policy if exists workspaces_member_read on public.workspaces;
create policy workspaces_member_read
  on public.workspaces for select to authenticated
  using (public.is_workspace_member(id));

drop policy if exists workspaces_owner_update on public.workspaces;
create policy workspaces_owner_update
  on public.workspaces for update to authenticated
  using (public.is_workspace_owner(id))
  with check (
    public.is_workspace_owner(id)
    and created_by = (select auth.uid())
  );

drop policy if exists workspace_members_member_read on public.workspace_members;
create policy workspace_members_member_read
  on public.workspace_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_workspace_member(workspace_id));

drop policy if exists workspace_members_owner_insert on public.workspace_members;
create policy workspace_members_owner_insert
  on public.workspace_members for insert to authenticated
  with check (public.is_workspace_owner(workspace_id));

drop policy if exists workspace_members_owner_update on public.workspace_members;
create policy workspace_members_owner_update
  on public.workspace_members for update to authenticated
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));

drop policy if exists workspace_members_owner_delete on public.workspace_members;
create policy workspace_members_owner_delete
  on public.workspace_members for delete to authenticated
  using (public.is_workspace_owner(workspace_id));

drop policy if exists runbooks_member_read on public.runbooks;
create policy runbooks_member_read
  on public.runbooks for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists runbooks_member_insert on public.runbooks;
create policy runbooks_member_insert
  on public.runbooks for insert to authenticated
  with check (
    public.can_write_workspace(workspace_id)
    and not is_builtin
    and uploaded_by = (select auth.uid())
  );

drop policy if exists runbooks_member_update on public.runbooks;
create policy runbooks_member_update
  on public.runbooks for update to authenticated
  using (public.can_write_workspace(workspace_id) and not is_builtin)
  with check (public.can_write_workspace(workspace_id) and not is_builtin);

drop policy if exists runbooks_member_delete on public.runbooks;
create policy runbooks_member_delete
  on public.runbooks for delete to authenticated
  using (public.can_write_workspace(workspace_id) and not is_builtin);

drop policy if exists runbook_chunks_member_read on public.runbook_chunks;
create policy runbook_chunks_member_read
  on public.runbook_chunks for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists runbook_chunks_member_insert on public.runbook_chunks;
create policy runbook_chunks_member_insert
  on public.runbook_chunks for insert to authenticated
  with check (
    public.can_write_workspace(workspace_id)
    and public.is_editable_runbook(runbook_id, workspace_id)
  );

drop policy if exists runbook_chunks_member_update on public.runbook_chunks;
create policy runbook_chunks_member_update
  on public.runbook_chunks for update to authenticated
  using (
    public.can_write_workspace(workspace_id)
    and public.is_editable_runbook(runbook_id, workspace_id)
  )
  with check (
    public.can_write_workspace(workspace_id)
    and public.is_editable_runbook(runbook_id, workspace_id)
  );

drop policy if exists runbook_chunks_member_delete on public.runbook_chunks;
create policy runbook_chunks_member_delete
  on public.runbook_chunks for delete to authenticated
  using (
    public.can_write_workspace(workspace_id)
    and public.is_editable_runbook(runbook_id, workspace_id)
  );

do $$
declare
  table_name text;
  workspace_tables text[] := array[
    'incidents',
    'incident_logs',
    'evidence_items',
    'agent_runs',
    'agent_findings',
    'diagnostic_hypotheses',
    'remediation_plans',
    'remediation_steps',
    'investigation_reports'
  ];
begin
  foreach table_name in array workspace_tables loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_member_read', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_member_insert', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_member_update', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_member_delete', table_name);

    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_workspace_member(workspace_id))',
      table_name || '_member_read', table_name
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.can_write_workspace(workspace_id))',
      table_name || '_member_insert', table_name
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.can_write_workspace(workspace_id)) with check (public.can_write_workspace(workspace_id))',
      table_name || '_member_update', table_name
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.can_write_workspace(workspace_id))',
      table_name || '_member_delete', table_name
    );
  end loop;
end;
$$;

alter table public.audit_events enable row level security;
drop policy if exists audit_events_member_read on public.audit_events;
create policy audit_events_member_read
  on public.audit_events for select to authenticated
  using (public.is_workspace_member(workspace_id));
drop policy if exists audit_events_member_insert on public.audit_events;
create policy audit_events_member_insert
  on public.audit_events for insert to authenticated
  with check (
    public.can_write_workspace(workspace_id)
    and (actor_id is null or actor_id = (select auth.uid()))
  );
-- Audit events are append-only: there are deliberately no update/delete policies.

revoke all on
  public.workspaces,
  public.workspace_members,
  public.incidents,
  public.incident_logs,
  public.evidence_items,
  public.agent_runs,
  public.agent_findings,
  public.diagnostic_hypotheses,
  public.runbooks,
  public.runbook_chunks,
  public.remediation_plans,
  public.remediation_steps,
  public.investigation_reports,
  public.audit_events
from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.workspaces,
  public.workspace_members,
  public.incidents,
  public.incident_logs,
  public.evidence_items,
  public.agent_runs,
  public.agent_findings,
  public.diagnostic_hypotheses,
  public.runbooks,
  public.runbook_chunks,
  public.remediation_plans,
  public.remediation_steps,
  public.investigation_reports,
  public.audit_events
to authenticated;

-- User deletion cascades through their owned workspace and therefore all
-- workspace records. Incident deletion cascades through evidence, agent runs,
-- findings, plans, and reports; audit events remain until their workspace is
-- removed so that the user-visible history can explain the deletion.
