import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { workOrderActionSchema } from "@/lib/validators/issues";

export async function PATCH(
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
  const parsed = workOrderActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: wo } = await supabase
    .from("work_orders")
    .select("*")
    .eq("id", id)
    .eq("campus_id", ctx.campus.id)
    .maybeSingle();

  if (!wo) {
    return NextResponse.json({ error: "Work order not found" }, { status: 404 });
  }

  if (wo.technician_id !== ctx.user.id && ctx.role !== "ADMINISTRATOR") {
    return NextResponse.json(
      { error: "Forbidden: you cannot modify an unassigned work order." },
      { status: 403 }
    );
  }

  const now = new Date().toISOString();
  const action = parsed.data.action;

  if (action === "ACCEPT") {
    if (wo.status !== "PENDING_ACCEPTANCE") {
      return NextResponse.json({ error: "Work order is not pending acceptance." }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("work_orders")
      .update({
        status: "ACCEPTED",
        accepted_at: now,
        repair_notes: parsed.data.repairNotes ?? wo.repair_notes,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ workOrder: data });
  }

  if (action === "DECLINE") {
    if (wo.status !== "PENDING_ACCEPTANCE") {
      return NextResponse.json({ error: "Work order is not pending acceptance." }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("work_orders")
      .update({
        status: "DECLINED",
        repair_notes: parsed.data.repairNotes ?? "Declined by technician",
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await supabase.rpc("transition_issue_status", {
      p_issue_id: wo.issue_id,
      p_new_status: "UNDER_REVIEW",
      p_reason: parsed.data.repairNotes ?? "Work order declined by technician; requires reassignment.",
    });
    return NextResponse.json({ workOrder: data });
  }

  if (action === "START") {
    if (!["PENDING_ACCEPTANCE", "ACCEPTED"].includes(wo.status)) {
      return NextResponse.json({ error: "Cannot start repair from current work order state." }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("work_orders")
      .update({
        status: "IN_PROGRESS",
        accepted_at: wo.accepted_at ?? now,
        started_at: now,
        repair_notes: parsed.data.repairNotes ?? wo.repair_notes,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await supabase.rpc("transition_issue_status", {
      p_issue_id: wo.issue_id,
      p_new_status: "IN_PROGRESS",
      p_reason: parsed.data.repairNotes ?? "Technician started active repair.",
    });
    return NextResponse.json({ workOrder: data });
  }

  // COMPLETE
  if (!["ACCEPTED", "IN_PROGRESS"].includes(wo.status)) {
    return NextResponse.json(
      { error: "Work order must be accepted or in progress before completion." },
      { status: 400 }
    );
  }
  const notes = parsed.data.repairNotes?.trim();
  if (!notes || notes.length < 5) {
    return NextResponse.json(
      { error: "Provide concise repair completion notes (at least 5 characters)." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("work_orders")
    .update({
      status: "COMPLETED",
      completed_at: now,
      repair_notes: notes,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Ensure issue moves through IN_PROGRESS if technician completed directly from ACCEPTED
  const { data: issueRow } = await supabase
    .from("issues")
    .select("status")
    .eq("id", wo.issue_id)
    .single();

  if (issueRow?.status === "ASSIGNED") {
    await supabase.rpc("transition_issue_status", {
      p_issue_id: wo.issue_id,
      p_new_status: "IN_PROGRESS",
      p_reason: "Technician began repair.",
    });
  }

  await supabase.rpc("transition_issue_status", {
    p_issue_id: wo.issue_id,
    p_new_status: "RESOLVED_AWAITING_VERIFICATION",
    p_reason: notes,
  });

  return NextResponse.json({ workOrder: data });
}
