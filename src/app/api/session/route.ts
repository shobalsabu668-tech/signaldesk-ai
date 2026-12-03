import { connection } from "next/server";
import { isSupabaseConfigured, getWorkspaceContext } from "@/lib/db/supabase";
import { providerReadiness } from "@/lib/signaldesk/provider";
import { aiAccessCodeRequired } from "@/lib/security/ai-access";

export async function GET() {
  // Session state and provider settings are read per request, never frozen at build time.
  await connection();
  const persistenceConfigured = isSupabaseConfigured();
  const providerStatus = providerReadiness();
  const liveModelConfigured = providerStatus === "configured";
  const aiAccessCode = liveModelConfigured && aiAccessCodeRequired();
  if (!persistenceConfigured) {
    return Response.json({ authenticated: false, persistenceConfigured, liveModelConfigured, aiAccessCodeRequired: aiAccessCode, providerStatus, mode: liveModelConfigured ? "ai-local" : providerStatus === "invalid" ? "setup-required" : "demo" });
  }
  const context = await getWorkspaceContext();
  if (!context.ok) {
    return Response.json({
      authenticated: false,
      persistenceConfigured,
      liveModelConfigured,
      aiAccessCodeRequired: aiAccessCode,
      providerStatus,
      mode: liveModelConfigured ? "ai" : providerStatus === "invalid" ? "setup-required" : "demo",
      error: context.error.code === "unauthenticated" ? undefined : context.error.message,
    });
  }
  return Response.json({
    authenticated: true,
    persistenceConfigured,
    liveModelConfigured,
    aiAccessCodeRequired: aiAccessCode,
    providerStatus,
    mode: liveModelConfigured ? "ai" : providerStatus === "invalid" ? "setup-required" : "demo",
    workspaceName: context.workspaceName,
    email: context.user.email,
  });
}
