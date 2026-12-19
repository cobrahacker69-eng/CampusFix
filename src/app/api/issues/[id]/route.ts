import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";

export async function GET(
  _request: Request,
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

  const { data: issue, error } = await supabase
    .from("issues")
    .select(
      "*, buildings(id, name, code, building_type), locations(id, room_code, name, floor_label, is_private_residential, criticality), assets(id, asset_tag, name, criticality, status), issue_categories(id, name, subcategory, default_sla_hours)"
    )
    .eq("id", id)
    .eq("campus_id", ctx.campus.id)
    .maybeSingle();

  if (error || !issue) {
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }

  const isOwner = issue.reporter_id === ctx.user.id;
  const isAdmin = ctx.role === "ADMINISTRATOR";

  const [{ data: workOrders }, { data: history }, { data: comments }, { data: attachments }, { data: evidence }, { data: userConfirm }] =
    await Promise.all([
      supabase
        .from("work_orders")
        .select("*, profiles:technician_id(id, full_name, email)")
        .eq("issue_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("issue_status_history")
        .select("*, profiles:actor_id(full_name)")
        .eq("issue_id", id)
        .order("created_at", { ascending: true }),
      supabase
        .from("issue_comments")
        .select("*, profiles:author_id(full_name)")
        .eq("issue_id", id)
        .order("created_at", { ascending: true }),
      supabase.from("issue_attachments").select("*").eq("issue_id", id).order("created_at", { ascending: true }),
      supabase.from("repair_evidence").select("*").eq("issue_id", id).order("created_at", { ascending: true }),
      supabase
        .from("issue_confirmations")
        .select("id")
        .eq("issue_id", id)
        .eq("user_id", ctx.user.id)
        .maybeSingle(),
    ]);

  const isAssignedTech = (workOrders ?? []).some(
    (w) =>
      w.technician_id === ctx.user.id &&
      ["PENDING_ACCEPTANCE", "ACCEPTED", "IN_PROGRESS", "COMPLETED"].includes(w.status)
  );
  const isStaff = isAdmin || isAssignedTech;

  // Privacy check for restricted hostel issues
  if (issue.is_privacy_restricted && !isOwner && !isStaff) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Generate signed URLs only for authorized viewers.
  // Reporters only see repair evidence after Administrator verification/closure (CLOSED).
  const canViewPrivateFiles = isOwner || isStaff;
  const canViewEvidence = isStaff || (isOwner && issue.status === "CLOSED");
  const signedAttachments = canViewPrivateFiles
    ? await Promise.all(
        (attachments ?? []).map(async (att) => {
          const { data: signed } = await supabase.storage
            .from("issue-attachments")
            .createSignedUrl(att.storage_path, 1800);
          return { ...att, signedUrl: signed?.signedUrl ?? null };
        })
      )
    : [];

  const signedEvidence = canViewEvidence
    ? await Promise.all(
        (evidence ?? []).map(async (ev) => {
          const { data: signed } = await supabase.storage
            .from("repair-evidence")
            .createSignedUrl(ev.storage_path, 1800);
          return { ...ev, signedUrl: signed?.signedUrl ?? null };
        })
      )
    : [];

  const visibleComments = isStaff
    ? (comments ?? [])
    : (comments ?? []).filter((c) => !c.is_internal);

  const REPORTER_STATUS_NOTES: Record<string, string> = {
    SUBMITTED: "Report submitted to campus maintenance.",
    UNDER_REVIEW: "Report is under administrator review.",
    ASSIGNED: "Assigned to a campus maintenance technician.",
    IN_PROGRESS: "Repair work is in progress.",
    RESOLVED_AWAITING_VERIFICATION:
      "Repair completed and submitted for administrator verification.",
    REOPENED: "Returned for additional repair work following administrator review.",
  };

  const visibleHistory = isStaff
    ? (history ?? [])
    : (history ?? []).map((entry) => {
        const rec = entry as Record<string, unknown>;
        const status = String(rec.new_status ?? "");
        return {
          ...rec,
          reason: REPORTER_STATUS_NOTES[status] ?? rec.reason ?? null,
          profiles: null,
        };
      });

  const reporterRepairSummary =
    issue.status === "REOPENED"
      ? "Additional repair work is currently underway following administrator review."
      : issue.status === "RESOLVED_AWAITING_VERIFICATION"
        ? "Repair work has been completed and is awaiting administrator verification."
        : issue.status === "IN_PROGRESS" || issue.status === "ASSIGNED"
          ? "A maintenance technician has been assigned and repair work is in progress."
          : issue.status === "CLOSED"
            ? issue.closure_explanation ?? "Verified and closed by the campus administrator."
            : null;

  return NextResponse.json(
    {
      issue,
      // Never expose raw workOrders (dispatch instructions, repair_notes, tech PII) to reporters
      workOrders: isStaff ? (workOrders ?? []) : [],
      reporterRepairSummary,
      history: visibleHistory,
      comments: visibleComments,
      attachments: signedAttachments,
      evidence: signedEvidence,
      hasConfirmed: Boolean(userConfirm),
      permissions: {
        isOwner,
        isAdmin,
        isAssignedTech,
        canViewPrivateFiles,
      },
    },
    {
      headers: {
        "Cache-Control": "private, no-store, max-age=0, must-revalidate",
      },
    }
  );
}
