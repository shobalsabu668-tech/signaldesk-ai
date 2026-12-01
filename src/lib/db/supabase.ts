import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export type WorkspaceContextErrorCode =
  | "supabase_not_configured"
  | "unauthenticated"
  | "workspace_unavailable"
  | "auth_unavailable"
  | "database_unavailable";

export type WorkspaceContextError = {
  code: WorkspaceContextErrorCode;
  message: string;
};

export type WorkspaceContext = {
  client: SupabaseClient;
  user: User;
  workspaceId: string;
  workspaceName: string;
};

export type WorkspaceContextResult =
  | ({ ok: true } & WorkspaceContext)
  | { ok: false; error: WorkspaceContextError };

type SupabaseEnvironment = {
  url: string;
  publishableKey: string;
};

function readSupabaseEnvironment(): SupabaseEnvironment | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !publishableKey) return null;

  return { url, publishableKey };
}

export function isSupabaseConfigured(): boolean {
  return readSupabaseEnvironment() !== null;
}

/**
 * Creates a user-scoped Supabase client backed by the request's auth cookies.
 * It intentionally does not use a service-role key, so database RLS applies.
 *
 * In Server Components, Next.js may reject cookie writes. A Next.js Proxy should
 * refresh Supabase sessions for navigation requests; route handlers can write
 * the refreshed cookies directly before constructing their response.
 */
export async function createRequestSupabaseClient(): Promise<SupabaseClient> {
  const environment = readSupabaseEnvironment();
  if (!environment) {
    throw new Error("Supabase is not configured for this deployment.");
  }

  const cookieStore = await cookies();

  return createServerClient(
    environment.url,
    environment.publishableKey,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Cookie writes are unavailable while rendering Server Components.
            // A Proxy refreshes sessions before protected requests are rendered.
          }
        },
      },
    },
  );
}

function failure(
  code: WorkspaceContextErrorCode,
  message: string,
): WorkspaceContextResult {
  return { ok: false, error: { code, message } };
}

/**
 * Verifies the request's user with Supabase Auth and resolves their first
 * workspace. Every database read remains scoped to the authenticated client;
 * RLS policies make the workspace membership check authoritative.
 */
export async function getWorkspaceContext(): Promise<WorkspaceContextResult> {
  if (!isSupabaseConfigured()) {
    return failure(
      "supabase_not_configured",
      "Production workspace storage is not configured. Use local demo mode or configure Supabase.",
    );
  }

  let client: SupabaseClient;
  try {
    client = await createRequestSupabaseClient();
  } catch {
    return failure(
      "auth_unavailable",
      "The workspace session could not be initialized. Please sign in again.",
    );
  }

  let user: User | null = null;
  try {
    const { data, error } = await client.auth.getUser();
    if (error) {
      return failure(
        "unauthenticated",
        "Sign in to access an investigation workspace.",
      );
    }
    user = data.user;
  } catch {
    return failure(
      "auth_unavailable",
      "The workspace session could not be verified. Please try again.",
    );
  }

  if (!user) {
    return failure(
      "unauthenticated",
      "Sign in to access an investigation workspace.",
    );
  }

  try {
    const { data: membership, error: membershipError } = await client
      .from("workspace_members")
      .select("workspace_id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (membershipError) {
      return failure(
        "database_unavailable",
        "Workspace membership could not be loaded. Please try again later.",
      );
    }

    const workspaceId = membership?.workspace_id;
    if (typeof workspaceId !== "string" || workspaceId.length === 0) {
      return failure(
        "workspace_unavailable",
        "No SignalDesk workspace is linked to this account.",
      );
    }

    const { data: workspace, error: workspaceError } = await client
      .from("workspaces")
      .select("id, name")
      .eq("id", workspaceId)
      .maybeSingle();

    if (workspaceError) {
      return failure(
        "database_unavailable",
        "Workspace details could not be loaded. Please try again later.",
      );
    }

    if (!workspace || typeof workspace.name !== "string") {
      return failure(
        "workspace_unavailable",
        "No SignalDesk workspace is linked to this account.",
      );
    }

    return {
      ok: true,
      client,
      user,
      workspaceId,
      workspaceName: workspace.name,
    };
  } catch {
    return failure(
      "database_unavailable",
      "Workspace data could not be loaded. Please try again later.",
    );
  }
}
