import { getWorkspaceContext } from "@/lib/db/supabase";
import { hasValidWriteOrigin } from "@/lib/security/origin";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!hasValidWriteOrigin(request)) return Response.json({ error: "This request origin is not allowed." }, { status: 403 });
  const context = await getWorkspaceContext();
  if (!context.ok) return Response.json({ error: context.error.message }, { status: context.error.code === "unauthenticated" ? 401 : 503 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Send a valid approval decision." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("decision" in body) || !["approve", "reject"].includes(String(body.decision))) {
    return Response.json({ error: "Choose approve or reject." }, { status: 400 });
  }
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Incident not found." }, { status: 404 });
  const decision = body.decision === "approve" ? "approved" : "rejected";
  const note = "note" in body && typeof body.note === "string" ? body.note.trim().slice(0, 1000) : null;
  const { data: plan, error } = await context.client.from("remediation_plans").update({ status: decision, review_note: note, approved_by: decision === "approved" ? context.user.id : null, approved_at: decision === "approved" ? new Date().toISOString() : null }).eq("incident_id", id).eq("workspace_id", context.workspaceId).eq("status", "proposed").select("id").maybeSingle();
  if (error || !plan) return Response.json({ error: "No proposed plan was found for this incident." }, { status: 404 });
  await context.client.from("audit_events").insert({ workspace_id: context.workspaceId, actor_id: context.user.id, event_type: `remediation.${decision}`, target_type: "incident", target_id: id, details: { planId: plan.id, note, executionPerformed: false } });
  return Response.json({ status: decision, executed: false });
}
