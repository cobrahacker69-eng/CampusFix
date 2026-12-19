import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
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

  const notifyAdmins = async (title: string, bodyText: string) => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) return;
    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: admins } = await admin
      .from("campus_memberships")
      .select("user_id")
      .eq("campus_id", ctx.campus.id)
      .eq("role", "ADMINISTRATOR")
      .eq("is_active", true);
    const recipients = (admins ?? []).filter((a) => a.user_id !== ctx.user.id);
    if (recipients.length > 0) {
      await admin.from("notifications").insert(
        recipients.map((a) => ({
          campus_id: ctx.campus.id,
          user_id: a.user_id,
          type: "WORK_ORDER_PROGRESS",
          title,
          body: bodyText,
          link_url: `/issues/${wo.issue_id}`,
          related_issue_id: wo.issue_id,
        }))
      );
    }
  };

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
    await notifyAdmins(
      "Work order accepted",
      `${ctx.profile.full_name} accepted assigned maintenance work.`
    );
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
    await notifyAdmins(
      "Repair started",
      `${ctx.profile.full_name} started active repair work.`
    );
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

  // Ensure issue moves through IN_PROGRESS if technician completed directly from ACCEPTED or REOPENED
  const { data: issueRow } = await supabase
    .from("issues")
    .select("status")
    .eq("id", wo.issue_id)
    .single();

  if (issueRow?.status === "ASSIGNED" || issueRow?.status === "REOPENED") {
    const { error: inProgErr } = await supabase.rpc("transition_issue_status", {
      p_issue_id: wo.issue_id,
      p_new_status: "IN_PROGRESS",
      p_reason:
        issueRow.status === "REOPENED"
          ? "Technician resumed repair after verification feedback."
          : "Technician began repair.",
    });
    if (inProgErr) {
      return NextResponse.json({ error: inProgErr.message }, { status: 400 });
    }
  }

  const { error: resolveErr } = await supabase.rpc("transition_issue_status", {
    p_issue_id: wo.issue_id,
    p_new_status: "RESOLVED_AWAITING_VERIFICATION",
    p_reason: notes,
  });
  if (resolveErr) {
    return NextResponse.json({ error: resolveErr.message }, { status: 400 });
  }

  return NextResponse.json({ workOrder: data });
}
