import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { transitionIssueSchema } from "@/lib/validators/issues";
import { canRolePerformTransition } from "@/lib/issues/state-machine";
import type { IssueStatus } from "@/types/domain";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = transitionIssueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const [{ data: issue }, { data: activeWorkOrder }] = await Promise.all([
    supabase
      .from("issues")
      .select("id, campus_id, reporter_id, status")
      .eq("id", id)
      .eq("campus_id", ctx.campus.id)
      .maybeSingle(),
    supabase
      .from("work_orders")
      .select("id, technician_id, status")
      .eq("issue_id", id)
      .eq("technician_id", ctx.user.id)
      .in("status", ["PENDING_ACCEPTANCE", "ACCEPTED", "IN_PROGRESS", "COMPLETED"])
      .maybeSingle(),
  ]);

  if (!issue) {
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }

  const check = canRolePerformTransition({
    from: issue.status as IssueStatus,
    to: parsed.data.newStatus as IssueStatus,
    role: ctx.role,
    isReporter: issue.reporter_id === ctx.user.id,
    isAssignedTech: Boolean(activeWorkOrder),
  });

  if (!check.allowed) {
    return NextResponse.json({ error: check.reason }, { status: 403 });
  }

  const { data, error } = await supabase.rpc("transition_issue_status", {
    p_issue_id: id,
    p_new_status: parsed.data.newStatus,
    p_reason: parsed.data.reason ?? null,
    p_closure_type: parsed.data.closureType ?? null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // Record reporter verification or reopen feedback
  if (
    issue.reporter_id === ctx.user.id &&
    (parsed.data.newStatus === "CLOSED" || parsed.data.newStatus === "REOPENED")
  ) {
    await supabase.from("resolution_feedback").insert({
      campus_id: ctx.campus.id,
      issue_id: id,
      reporter_id: ctx.user.id,
      outcome: parsed.data.newStatus === "CLOSED" ? "VERIFIED" : "REOPENED",
      rating: parsed.data.rating ?? null,
      comment: parsed.data.reason ?? null,
    });
  }

  return NextResponse.json(data);
}
