import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { assignWorkOrderSchema } from "@/lib/validators/issues";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.role !== "ADMINISTRATOR") {
    return NextResponse.json(
      { error: "Only campus administrators can assign work orders." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = assignWorkOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  // Enforce active-campus ownership and strict TECHNICIAN role eligibility
  const [{ data: issueRow }, { data: techMembership }] = await Promise.all([
    supabase
      .from("issues")
      .select("id, campus_id")
      .eq("id", id)
      .eq("campus_id", ctx.campus.id)
      .maybeSingle(),
    supabase
      .from("campus_memberships")
      .select("id, role, is_active, profiles:user_id!inner(id)")
      .eq("campus_id", ctx.campus.id)
      .eq("user_id", parsed.data.technicianId)
      .eq("role", "TECHNICIAN")
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  if (!issueRow) {
    return NextResponse.json({ error: "Issue not found in active campus." }, { status: 404 });
  }
  if (!techMembership) {
    return NextResponse.json(
      { error: "Selected assignee must be an active technician in this campus." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase.rpc("assign_work_order", {
    p_issue_id: id,
    p_technician_id: parsed.data.technicianId,
    p_department_id: parsed.data.departmentId ?? null,
    p_note: parsed.data.note ?? null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json(data, { status: 201 });
}
