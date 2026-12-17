import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { priorityOverrideSchema } from "@/lib/validators/issues";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.role !== "ADMINISTRATOR") {
    return NextResponse.json(
      { error: "Only campus administrators can override priority." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = priorityOverrideSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: issue } = await supabase
    .from("issues")
    .select("id, campus_id, priority, reference_code")
    .eq("id", id)
    .eq("campus_id", ctx.campus.id)
    .maybeSingle();

  if (!issue) {
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }

  const { data: updated, error } = await supabase
    .from("issues")
    .update({
      priority: parsed.data.priority,
      priority_overridden_by: ctx.user.id,
      priority_override_reason: parsed.data.reason,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await supabase.from("audit_logs").insert({
    campus_id: ctx.campus.id,
    actor_id: ctx.user.id,
    action: "PRIORITY_OVERRIDDEN",
    target_table: "issues",
    target_id: id,
    metadata: {
      reference_code: issue.reference_code,
      from: issue.priority,
      to: parsed.data.priority,
      reason: parsed.data.reason,
    },
  });

  return NextResponse.json({ issue: updated });
}
