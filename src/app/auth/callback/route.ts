import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sanitizeNextPath } from "@/lib/security/sanitize";
import { ensurePendingAccessRequestFromMetadata } from "@/lib/auth/access-request-server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = sanitizeNextPath(searchParams.get("next"), "/dashboard");

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent("Missing authentication code.")}`);
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent("Supabase is not configured.")}`);
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error.message)}`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.user_metadata?.pending_access_request) {
    const ensured = await ensurePendingAccessRequestFromMetadata(user);
    if (ensured?.status === "PENDING" && (next === "/dashboard" || next === "/auth/pending-approval")) {
      return NextResponse.redirect(`${origin}/auth/pending-approval`);
    }
  }

  return NextResponse.redirect(`${origin}${next}`);
}
