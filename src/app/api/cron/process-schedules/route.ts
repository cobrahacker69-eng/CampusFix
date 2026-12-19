import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSessionContext } from "@/lib/auth/session";
import { verifyCronSecret } from "@/lib/security/cron-auth";

async function runScheduler(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader =
    request.headers.get("authorization") ?? request.headers.get("x-cron-secret");
  const isCronAuthorized = verifyCronSecret(authHeader, cronSecret);

  let targetCampusId: string | null = null;

  if (!isCronAuthorized) {
    // Allow authenticated campus administrators as a manual fallback, never unauthenticated callers
    const ctx = await getSessionContext();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (ctx.role !== "ADMINISTRATOR") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    targetCampusId = ctx.campus.id;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return NextResponse.json({ error: "Supabase service credentials not configured" }, { status: 503 });
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const nowIso = new Date().toISOString();
  const todayIst = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  // 1. Process due preventive maintenance schedules idempotently
  let pmQuery = admin
    .from("preventive_schedules")
    .select("*")
    .eq("is_active", true)
    .lte("next_due_date", todayIst);
  if (targetCampusId) pmQuery = pmQuery.eq("campus_id", targetCampusId);
  const { data: duePm } = await pmQuery;

  let preventiveTriggered = 0;
  for (const s of duePm ?? []) {
    if (s.last_triggered_for_due_date && s.last_triggered_for_due_date >= s.next_due_date) {
      continue;
    }
    const { data: claimed } = await admin
      .from("preventive_schedules")
      .update({ last_triggered_for_due_date: s.next_due_date })
      .eq("id", s.id)
      .or(`last_triggered_for_due_date.is.null,last_triggered_for_due_date.lt.${s.next_due_date}`)
      .select("id")
      .maybeSingle();
    if (!claimed) continue;

    let recipientId = s.assigned_technician_id as string | null;
    if (!recipientId) {
      const { data: firstAdmin } = await admin
        .from("campus_memberships")
        .select("user_id, profiles:user_id!inner(id)")
        .eq("campus_id", s.campus_id)
        .eq("role", "ADMINISTRATOR")
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();
      recipientId = firstAdmin?.user_id ?? null;
    }

    if (recipientId) {
      await admin.from("notifications").insert({
        campus_id: s.campus_id,
        user_id: recipientId,
        type: "PREVENTIVE_DUE",
        title: `Preventive inspection due: ${s.title}`,
        body: `Scheduled due date ${s.next_due_date} reached for "${s.title}".`,
        link_url: "/intelligence",
      });
    }
    preventiveTriggered += 1;
  }

  // 2. Publish due SCHEDULED announcements & archive expired PUBLISHED ones idempotently
  let annDueQuery = admin
    .from("announcements")
    .select("*")
    .eq("status", "SCHEDULED")
    .lte("scheduled_for", nowIso);
  if (targetCampusId) annDueQuery = annDueQuery.eq("campus_id", targetCampusId);

  let annExpQuery = admin
    .from("announcements")
    .update({ status: "ARCHIVED", is_published: false })
    .eq("status", "PUBLISHED")
    .lte("expires_at", nowIso);
  if (targetCampusId) annExpQuery = annExpQuery.eq("campus_id", targetCampusId);

  const [{ data: dueAnns }, { data: expiredAnns }] = await Promise.all([
    annDueQuery,
    annExpQuery.select("id"),
  ]);

  let announcementsPublished = 0;
  for (const a of dueAnns ?? []) {
    const { data: pub } = await admin
      .from("announcements")
      .update({ status: "PUBLISHED", is_published: true, published_at: nowIso })
      .eq("id", a.id)
      .eq("status", "SCHEDULED")
      .select("*")
      .maybeSingle();
    if (!pub) continue;

    announcementsPublished += 1;
    const { data: claimedNotif } = await admin
      .from("announcements")
      .update({ notifications_dispatched_at: nowIso })
      .eq("id", pub.id)
      .is("notifications_dispatched_at", null)
      .select("id")
      .maybeSingle();
    if (!claimedNotif) continue;

    let memQ = admin
      .from("campus_memberships")
      .select("user_id, profiles:user_id!inner(id)")
      .eq("campus_id", pub.campus_id)
      .eq("is_active", true);
    if (Array.isArray(pub.target_roles) && pub.target_roles.length > 0) {
      memQ = memQ.in("role", pub.target_roles);
    }
    if (Array.isArray(pub.target_department_ids) && pub.target_department_ids.length > 0) {
      memQ = memQ.in("department_id", pub.target_department_ids);
    }
    const { data: members } = await memQ;
    if (members && members.length > 0) {
      await admin.from("notifications").insert(
        members.map((m) => ({
          campus_id: pub.campus_id,
          user_id: m.user_id,
          type: "ANNOUNCEMENT",
          title: `Campus Notice (Prototype): ${pub.title}`,
          body: String(pub.body ?? "").slice(0, 160),
          link_url: "/dashboard",
        }))
      );
    }
  }

  return NextResponse.json({
    ok: true,
    mode: isCronAuthorized ? "cron_secret" : "admin_session",
    checkedDateIst: todayIst,
    preventiveTriggered,
    announcementsPublished,
    announcementsArchived: expiredAnns?.length ?? 0,
  });
}

export async function GET(request: Request) {
  return runScheduler(request);
}

export async function POST(request: Request) {
  return runScheduler(request);
}
