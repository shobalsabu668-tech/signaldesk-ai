import { getWorkspaceContext } from "@/lib/db/supabase";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getWorkspaceContext();
  if (!context.ok) return Response.json({ error: context.error.message }, { status: context.error.code === "unauthenticated" ? 401 : 503 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Incident not found." }, { status: 404 });
  const { data: incident, error: incidentError } = await context.client.from("incidents").select("id,title,description,affected_service,environment,status,severity,source_mode,created_at,updated_at").eq("id", id).eq("workspace_id", context.workspaceId).maybeSingle();
  if (incidentError || !incident) return Response.json({ error: "Incident not found." }, { status: 404 });
  const [{ data: report }, { data: plan }] = await Promise.all([
    context.client.from("investigation_reports").select("report,markdown,created_at").eq("incident_id", id).eq("workspace_id", context.workspaceId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    context.client.from("remediation_plans").select("status,approved_at,review_note").eq("incident_id", id).eq("workspace_id", context.workspaceId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  return Response.json({
    incident: {
      id: incident.id,
      title: incident.title,
      description: incident.description,
      service: incident.affected_service,
      environment: incident.environment,
      status: incident.status,
      mode: incident.source_mode === "demo" ? "demo" : "real",
      createdAt: incident.created_at,
      updatedAt: incident.updated_at,
      result: report?.report ?? null,
      reportMarkdown: report?.markdown ?? null,
      planStatus: plan?.status ?? "proposed",
      planApprovedAt: plan?.approved_at ?? null,
      planReviewNote: plan?.review_note ?? null,
    },
  });
}
