import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sanitizeNextPath } from "@/lib/security/sanitize";
import { ensurePendingAccessRequestFromMetadata } from "@/lib/auth/access-request-server";
import { getTrustedServerOrigin } from "@/lib/auth/origin";

const VALID_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "recovery",
  "magiclink",
  "email",
  "invite",
  "email_change",
]);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = getTrustedServerOrigin(request);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const otpType = searchParams.get("type");
  const errorDesc = searchParams.get("error_description") || searchParams.get("error");
  const next = sanitizeNextPath(searchParams.get("next"), "/dashboard");

  if (errorDesc) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(
        "Your verification or recovery link is invalid or expired. Please request a new link below."
      )}`
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent("Supabase is not configured.")}`
    );
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(
        `${origin}/login?error=${encodeURIComponent(
          "This verification or recovery link has expired or was already used. Sign in or request a new link."
        )}`
      );
    }
  } else if (tokenHash && otpType && VALID_OTP_TYPES.has(otpType as EmailOtpType)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: otpType as EmailOtpType,
    });
    if (error) {
      return NextResponse.redirect(
        `${origin}/login?error=${encodeURIComponent(
          "This verification or recovery link has expired or was already used. Sign in or request a new link."
        )}`
      );
    }
  } else {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent("Missing or invalid authentication link parameters.")}`
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && next !== "/auth/reset-password") {
    const ensured = await ensurePendingAccessRequestFromMetadata(user);
    if (ensured?.status === "PENDING") {
      return NextResponse.redirect(`${origin}/auth/pending-approval`);
    }
    const { data: pendingReq } = await supabase
      .from("role_access_requests")
      .select("id")
      .eq("user_id", user.id)
      .eq("status", "PENDING")
      .in("requested_role", ["TECHNICIAN", "FACULTY"])
      .limit(1)
      .maybeSingle();
    if (pendingReq) {
      return NextResponse.redirect(`${origin}/auth/pending-approval`);
    }
  }

  return NextResponse.redirect(`${origin}${next}`);
}
