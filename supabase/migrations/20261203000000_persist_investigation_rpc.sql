-- Saves a finished investigation in one transaction.
--
-- Before this, the app wrote eight tables with separate requests, so a failure
-- part-way (for example an unparseable timestamp) left a partial incident.
-- A function body runs atomically: any error rolls back every insert.
--
-- SECURITY INVOKER keeps the caller's own RLS policies in force; the author is
-- always auth.uid(), never a value from the payload.

create or replace function public.persist_investigation(payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  actor uuid := (select auth.uid());
  target_workspace uuid := (payload ->> 'workspace_id')::uuid;
  target_incident uuid := (payload -> 'incident' ->> 'id')::uuid;
  new_plan_id uuid;
begin
  if actor is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if target_workspace is null or target_incident is null then
    raise exception 'workspace_id and incident.id are required' using errcode = '22023';
  end if;
  if not public.can_write_workspace(target_workspace) then
    raise exception 'workspace write access required' using errcode = '42501';
  end if;

  insert into public.incidents (
    id, workspace_id, title, description, affected_service, environment, incident_at,
    business_impact, additional_context, status, severity, source_mode, summary, created_by
  )
  select
    target_incident, target_workspace, i.title, coalesce(i.description, ''), coalesce(i.affected_service, ''),
    i.environment, i.incident_at, i.business_impact, i.additional_context, i.status, i.severity,
    i.source_mode, i.summary, actor
  from jsonb_to_record(payload -> 'incident') as i(
    title text, description text, affected_service text, environment text, incident_at timestamptz,
    business_impact text, additional_context text, status text, severity text, source_mode text, summary text
  );

  insert into public.agent_runs (
    incident_id, workspace_id, agent_role, status, attempt, provider, model, started_at,
    completed_at, duration_ms, input_tokens, output_tokens, output, error_code
  )
  select
    target_incident, target_workspace, r.agent_role, r.status, r.attempt, r.provider, r.model, r.started_at,
    r.completed_at, r.duration_ms, r.input_tokens, r.output_tokens, coalesce(r.output, '{}'::jsonb), r.error_code
  from jsonb_to_recordset(coalesce(payload -> 'agent_runs', '[]'::jsonb)) as r(
    agent_role text, status text, attempt integer, provider text, model text, started_at timestamptz,
    completed_at timestamptz, duration_ms integer, input_tokens integer, output_tokens integer, output jsonb, error_code text
  );

  insert into public.evidence_items (
    incident_id, workspace_id, evidence_id, kind, source_title, excerpt, occurred_at, metadata
  )
  select
    target_incident, target_workspace, e.evidence_id, e.kind, e.source_title, e.excerpt, e.occurred_at,
    coalesce(e.metadata, '{}'::jsonb)
  from jsonb_to_recordset(coalesce(payload -> 'evidence_items', '[]'::jsonb)) as e(
    evidence_id text, kind text, source_title text, excerpt text, occurred_at timestamptz, metadata jsonb
  );

  insert into public.incident_logs (incident_id, workspace_id, evidence_id, line_number, occurred_at, content)
  select target_incident, target_workspace, l.evidence_id, l.line_number, l.occurred_at, l.content
  from jsonb_to_recordset(coalesce(payload -> 'incident_logs', '[]'::jsonb)) as l(
    evidence_id text, line_number integer, occurred_at timestamptz, content text
  );

  insert into public.diagnostic_hypotheses (
    incident_id, workspace_id, rank, title, explanation, confidence,
    supporting_evidence_ids, contradicting_evidence_ids, diagnostic_checks
  )
  select
    target_incident, target_workspace, h.rank, h.title, h.explanation, h.confidence,
    coalesce(h.supporting_evidence_ids, '{}'), coalesce(h.contradicting_evidence_ids, '{}'), coalesce(h.diagnostic_checks, '{}')
  from jsonb_to_recordset(coalesce(payload -> 'diagnostic_hypotheses', '[]'::jsonb)) as h(
    rank integer, title text, explanation text, confidence numeric,
    supporting_evidence_ids text[], contradicting_evidence_ids text[], diagnostic_checks text[]
  );

  if jsonb_array_length(coalesce(payload -> 'remediation_steps', '[]'::jsonb)) > 0 then
    insert into public.remediation_plans (incident_id, workspace_id, status)
    values (target_incident, target_workspace, 'proposed')
    returning id into new_plan_id;

    insert into public.remediation_steps (
      plan_id, workspace_id, step_number, title, explanation, priority, risk_level, prerequisites,
      procedure, verification_steps, rollback_procedure, required_permissions
    )
    select
      new_plan_id, target_workspace, s.step_number, s.title, s.explanation, s.priority, s.risk_level,
      coalesce(s.prerequisites, '{}'), s.procedure, coalesce(s.verification_steps, '{}'), s.rollback_procedure,
      coalesce(s.required_permissions, '{}')
    from jsonb_to_recordset(payload -> 'remediation_steps') as s(
      step_number integer, title text, explanation text, priority text, risk_level text, prerequisites text[],
      procedure text, verification_steps text[], rollback_procedure text, required_permissions text[]
    );
  end if;

  insert into public.investigation_reports (incident_id, workspace_id, report, markdown, mode, created_by)
  values (
    target_incident,
    target_workspace,
    coalesce(payload -> 'report' -> 'report', '{}'::jsonb),
    coalesce(payload -> 'report' ->> 'markdown', ''),
    coalesce(payload -> 'report' ->> 'mode', 'demo'),
    actor
  );

  insert into public.audit_events (workspace_id, actor_id, event_type, target_type, target_id, details)
  values (
    target_workspace, actor, 'investigation.completed', 'incident', target_incident,
    coalesce(payload -> 'audit_details', '{}'::jsonb)
  );

  return target_incident;
end;
$$;

revoke all on function public.persist_investigation(jsonb) from public, anon;
grant execute on function public.persist_investigation(jsonb) to authenticated;
