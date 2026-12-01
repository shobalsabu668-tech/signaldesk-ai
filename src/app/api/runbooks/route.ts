import { RunbookInputSchema, SAMPLE_RUNBOOKS } from "@/lib/signaldesk";
import { getWorkspaceContext } from "@/lib/db/supabase";
import { checkRateLimit } from "@/lib/rate-limit";
import { hasValidWriteOrigin } from "@/lib/security/origin";

export async function GET() {
  const context = await getWorkspaceContext();
  if (!context.ok) {
    if (context.error.code === "supabase_not_configured") return Response.json({ mode: "demo", runbooks: SAMPLE_RUNBOOKS });
    return Response.json({ error: context.error.message, code: context.error.code }, { status: context.error.code === "unauthenticated" ? 401 : 503 });
  }
  const { data, error } = await context.client.from("runbooks").select("slug,title,content,tags,is_builtin,created_at,updated_at").eq("workspace_id", context.workspaceId).order("title");
  if (error) return Response.json({ error: "The workspace knowledge base could not be loaded." }, { status: 503 });
  return Response.json({ mode: "workspace", runbooks: data.map((item) => ({ id: item.slug, title: item.title, content: item.content, tags: item.tags, source: item.is_builtin ? "builtin" : "uploaded", createdAt: item.created_at, updatedAt: item.updated_at })) });
}

export async function POST(request: Request) {
  if (!hasValidWriteOrigin(request)) return Response.json({ error: "This request origin is not allowed." }, { status: 403 });
  const limit = checkRateLimit(request, "runbooks", 20);
  if (!limit.allowed) return Response.json({ error: "Too many changes. Please wait and try again." }, { status: 429 });
  const context = await getWorkspaceContext();
  if (!context.ok) return Response.json({ error: context.error.message, code: context.error.code }, { status: context.error.code === "unauthenticated" ? 401 : 503 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Send a valid JSON runbook." }, { status: 400 }); }
  const parsed = RunbookInputSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Runbooks need a title and content under 30,000 characters." }, { status: 400 });
  const slug = parsed.data.id.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "").slice(0, 150);
  const { data, error } = await context.client.from("runbooks").insert({ workspace_id: context.workspaceId, slug, title: parsed.data.title, content: parsed.data.content, tags: parsed.data.tags, is_builtin: false, uploaded_by: context.user.id }).select("slug,title,content,tags,is_builtin,created_at,updated_at").single();
  if (error || !data) return Response.json({ error: "The runbook could not be saved. Check that its title is unique." }, { status: 409 });
  return Response.json({ runbook: { id: data.slug, title: data.title, content: data.content, tags: data.tags, source: "uploaded", createdAt: data.created_at, updatedAt: data.updated_at } }, { status: 201 });
}

export async function DELETE(request: Request) {
  if (!hasValidWriteOrigin(request)) return Response.json({ error: "This request origin is not allowed." }, { status: 403 });
  const context = await getWorkspaceContext();
  if (!context.ok) return Response.json({ error: context.error.message }, { status: context.error.code === "unauthenticated" ? 401 : 503 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Send a runbook ID." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("id" in body) || typeof body.id !== "string" || !/^[a-z0-9-]{1,160}$/.test(body.id)) return Response.json({ error: "The runbook ID is invalid." }, { status: 400 });
  const { error } = await context.client.from("runbooks").delete().eq("workspace_id", context.workspaceId).eq("slug", body.id).eq("is_builtin", false);
  if (error) return Response.json({ error: "The runbook could not be removed." }, { status: 503 });
  return Response.json({ deleted: true });
}
