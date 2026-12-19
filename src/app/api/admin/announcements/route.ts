import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";

const CATEGORIES = [
  "SCHEDULED_MAINTENANCE",
  "SERVICE_INTERRUPTION",
  "FACILITY_UPDATE",
  "GENERAL_NOTICE",
  "SAFETY_ADVISORY",
] as const;

const STATUSES = ["DRAFT", "SCHEDULED", "PUBLISHED", "ARCHIVED"] as const;
const ROLES = ["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"] as const;

const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().min(10).max(2000),
  severity: z.enum(["INFO", "ADVISORY", "URGENT"]),
  category: z.enum(CATEGORIES).default("GENERAL_NOTICE"),
  status: z.enum(STATUSES).default("PUBLISHED"),
  scheduledFor: z.string().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  targetRoles: z.array(z.enum(ROLES)).min(1).default(["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"]),
  targetDepartmentIds: z.array(z.string().uuid()).default([]),
});

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("run_scheduled") }),
  z.object({
    action: z.literal("set_status"),
    id: z.string().uuid(),
    status: z.enum(STATUSES),
  }),
]);

async function dispatchAnnouncementNotifications(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  campusId: string,
  ann: {
    id: string;
    title: string;
    body: string;
    target_roles: string[];
    target_department_ids: string[];
  }
) {
  // Atomic duplicate-execution guard: claim notifications_dispatched_at once
  const { data: claimed } = await supabase
    .from("announcements")
    .update({ notifications_dispatched_at: new Date().toISOString() })
    .eq("id", ann.id)
    .eq("campus_id", campusId)
    .is("notifications_dispatched_at", null)
    .select("id")
    .maybeSingle();

  if (!claimed) return 0;

  let q = supabase
    .from("campus_memberships")
    .select("user_id, profiles:user_id!inner(id)")
    .eq("campus_id", campusId)
    .eq("is_active", true)
    .in("role", ann.target_roles.length > 0 ? ann.target_roles : [...ROLES]);

  if (ann.target_department_ids && ann.target_department_ids.length > 0) {
    q = q.in("department_id", ann.target_department_ids);
  }

  const { data: members } = await q;
  if (!members || members.length === 0) return 0;

  await supabase.from("notifications").insert(
    members.map((m) => ({
      campus_id: campusId,
      user_id: m.user_id,
      type: "ANNOUNCEMENT",
      title: `Campus Notice (Prototype): ${ann.title}`,
      body: ann.body.slice(0, 160),
      link_url: "/dashboard",
    }))
  );
  return members.length;
}

export async function POST(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (ctx.role !== "ADMINISTRATOR") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = upsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (d.status === "SCHEDULED" && !d.scheduledFor) {
    return NextResponse.json(
      { error: "Scheduled publication requires a scheduled date/time." },
      { status: 400 }
    );
  }

  const isPublished = d.status === "PUBLISHED";
  const payload = {
    campus_id: ctx.campus.id,
    author_id: ctx.user.id,
    title: d.title,
    body: d.body,
    severity: d.severity,
    category: d.category,
    status: d.status,
    is_published: isPublished,
    published_at: isPublished ? new Date().toISOString() : null,
    scheduled_for: d.scheduledFor || null,
    expires_at: d.expiresAt || null,
    target_roles: d.targetRoles,
    target_department_ids: d.targetDepartmentIds,
  };

  const { data: announcement, error } = d.id
    ? await supabase
        .from("announcements")
        .update(payload)
        .eq("id", d.id)
        .eq("campus_id", ctx.campus.id)
        .select("*")
        .single()
    : await supabase.from("announcements").insert(payload).select("*").single();

  if (error || !announcement) {
    return NextResponse.json({ error: error?.message ?? "Save failed" }, { status: 400 });
  }

  let notifiedCount = 0;
  if (isPublished) {
    notifiedCount = await dispatchAnnouncementNotifications(supabase, ctx.campus.id, announcement);
  }

  return NextResponse.json({ announcement, notifiedCount }, { status: d.id ? 200 : 201 });
}

export async function PATCH(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (ctx.role !== "ADMINISTRATOR") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  if (parsed.data.action === "run_scheduled") {
    const nowIso = new Date().toISOString();

    const [{ data: dueRows }, { data: expiredRows }] = await Promise.all([
      supabase
        .from("announcements")
        .select("*")
        .eq("campus_id", ctx.campus.id)
        .eq("status", "SCHEDULED")
        .lte("scheduled_for", nowIso),
      supabase
        .from("announcements")
        .update({ status: "ARCHIVED", is_published: false })
        .eq("campus_id", ctx.campus.id)
        .eq("status", "PUBLISHED")
        .lte("expires_at", nowIso)
        .select("id"),
    ]);

    let publishedCount = 0;
    let notifiedCount = 0;
    for (const row of dueRows ?? []) {
      const { data: pub } = await supabase
        .from("announcements")
        .update({ status: "PUBLISHED", is_published: true, published_at: nowIso })
        .eq("id", row.id)
        .eq("campus_id", ctx.campus.id)
        .eq("status", "SCHEDULED")
        .select("*")
        .maybeSingle();
      if (pub) {
        publishedCount += 1;
        notifiedCount += await dispatchAnnouncementNotifications(supabase, ctx.campus.id, pub);
      }
    }

    return NextResponse.json({
      ok: true,
      publishedCount,
      archivedCount: expiredRows?.length ?? 0,
      notifiedCount,
    });
  }

  const { id, status } = parsed.data;
  const isPublished = status === "PUBLISHED";
  const { data: updated, error } = await supabase
    .from("announcements")
    .update({
      status,
      is_published: isPublished,
      published_at: isPublished ? new Date().toISOString() : null,
    })
    .eq("id", id)
    .eq("campus_id", ctx.campus.id)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? "Update failed" }, { status: 400 });
  }

  let notifiedCount = 0;
  if (isPublished) {
    notifiedCount = await dispatchAnnouncementNotifications(supabase, ctx.campus.id, updated);
  }

  return NextResponse.json({ announcement: updated, notifiedCount });
}
