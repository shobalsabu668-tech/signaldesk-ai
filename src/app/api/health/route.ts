import { providerReadiness } from "@/lib/signaldesk/provider";

export async function GET() {
  const databaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  );
  const providerStatus = providerReadiness();
  const aiConfigured = providerStatus === "configured";

  return Response.json({
    status: "ok",
    mode: databaseConfigured ? "production" : "demo",
    capabilities: {
      persistentWorkspace: databaseConfigured,
      liveModel: aiConfigured,
      modelConfigurationValid: providerStatus !== "invalid",
      deterministicDemo: true,
      authentication: databaseConfigured,
    },
    checkedAt: new Date().toISOString(),
  });
}
