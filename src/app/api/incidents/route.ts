import { connection } from "next/server";
import { getWorkspaceContext } from "@/lib/db/supabase";

export async function GET() {
  // The list is per user; without Supabase at build time it would otherwise be prerendered.
  await connection();
  const context = await getWorkspaceContext();
  if (!context.ok && context.error.code === "supabase_not_configured") return Response.json({ mode: "demo", incidents: [] });
  if (!context.ok) return Response.json({ error: context.error.message, code: context.error.code }, { status: context.error.code === "unauthenticated" ? 401 : 503 });
  const { data, error } = await context.client.from("incidents").select("id,title,description,affected_service,environment,status,severity,source_mode,created_at,updated_at").eq("workspace_id", context.workspaceId).order("created_at", { ascending: false }).limit(100);
  if (error) return Response.json({ error: "Incident history could not be loaded." }, { status: 503 });
  return Response.json({ incidents: data.map((item) => ({ id: item.id, title: item.title, description: item.description, service: item.affected_service, environment: item.environment, status: item.status === "needs_review" ? "needs_human_review" : item.status === "failed" ? "failed" : "complete", mode: item.source_mode === "demo" ? "demo" : "real", createdAt: item.created_at, updatedAt: item.updated_at, severity: item.severity })) });
}
