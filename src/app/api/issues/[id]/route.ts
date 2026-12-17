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

  // Privacy check for restricted hostel issues
  if (issue.is_privacy_restricted && !isOwner && !isAdmin && !isAssignedTech) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Generate signed URLs only for authorized viewers (owner, assigned tech, admin)
  const canViewPrivateFiles = isOwner || isAdmin || isAssignedTech;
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

  const signedEvidence = canViewPrivateFiles
    ? await Promise.all(
        (evidence ?? []).map(async (ev) => {
          const { data: signed } = await supabase.storage
            .from("repair-evidence")
            .createSignedUrl(ev.storage_path, 1800);
          return { ...ev, signedUrl: signed?.signedUrl ?? null };
        })
      )
    : [];

  return NextResponse.json({
    issue,
    workOrders: workOrders ?? [],
    history: history ?? [],
    comments: comments ?? [],
    attachments: signedAttachments,
    evidence: signedEvidence,
    hasConfirmed: Boolean(userConfirm),
    permissions: {
      isOwner,
      isAdmin,
      isAssignedTech,
      canViewPrivateFiles,
    },
  });
}
