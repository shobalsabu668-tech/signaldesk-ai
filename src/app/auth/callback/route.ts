import { NextResponse } from "next/server";
import { createRequestSupabaseClient } from "@/lib/db/supabase";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (code) {
    try {
      const supabase = await createRequestSupabaseClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL("/app", url.origin));
    } catch {
      // Redirect with a generic error so auth or provider details stay private.
    }
  }
  return NextResponse.redirect(new URL("/auth/sign-in?error=link", url.origin));
}
