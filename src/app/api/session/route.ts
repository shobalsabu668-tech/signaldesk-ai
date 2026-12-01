import { isSupabaseConfigured, getWorkspaceContext } from "@/lib/db/supabase";
import { providerReadiness } from "@/lib/signaldesk/provider";

export async function GET() {
  const persistenceConfigured = isSupabaseConfigured();
  const providerStatus = providerReadiness();
  const liveModelConfigured = providerStatus === "configured";
  if (!persistenceConfigured) {
    return Response.json({ authenticated: false, persistenceConfigured, liveModelConfigured, providerStatus, mode: liveModelConfigured ? "ai-local" : providerStatus === "invalid" ? "setup-required" : "demo" });
  }
  const context = await getWorkspaceContext();
  if (!context.ok) {
    return Response.json({
      authenticated: false,
      persistenceConfigured,
      liveModelConfigured,
      providerStatus,
      mode: liveModelConfigured ? "ai" : providerStatus === "invalid" ? "setup-required" : "demo",
      error: context.error.code === "unauthenticated" ? undefined : context.error.message,
    });
  }
  return Response.json({
    authenticated: true,
    persistenceConfigured,
    liveModelConfigured,
    providerStatus,
    mode: liveModelConfigured ? "ai" : providerStatus === "invalid" ? "setup-required" : "demo",
    workspaceName: context.workspaceName,
    email: context.user.email,
  });
}
