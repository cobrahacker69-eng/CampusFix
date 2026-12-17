import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";

export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  const [{ data: myIssues }, { data: myConfirmations }] = await Promise.all([
    supabase
      .from("issues")
      .select("reference_code, title, description, status, priority, created_at, resolved_at, closed_at")
      .eq("reporter_id", ctx.user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("issue_confirmations")
      .select("issue_id, created_at")
      .eq("user_id", ctx.user.id),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    account: {
      email: ctx.user.email,
      emailConfirmedAt: ctx.user.emailConfirmedAt,
      role: ctx.role,
      campus: ctx.campus.name,
    },
    profile: {
      full_name: ctx.profile.full_name,
      institution: ctx.profile.institution,
      enrollment_or_employee_id: ctx.profile.enrollment_or_employee_id,
      academic_department: ctx.profile.academic_department,
      academic_year: ctx.profile.academic_year,
      contact_number: ctx.profile.contact_number,
    },
    preferences: ctx.preferences,
    submittedIssues: myIssues ?? [],
    confirmations: myConfirmations ?? [],
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="campusfix-personal-data.json"`,
    },
  });
}
