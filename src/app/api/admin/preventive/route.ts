import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const createScheduleSchema = z.object({
  action: z.literal("create"),
  title: z.string().trim().min(3).max(160),
  assetId: z.string().uuid().nullable().optional(),
  locationId: z.string().uuid().nullable().optional(),
  frequencyDays: z.number().int().min(1).max(730),
  nextDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  assignedTechnicianId: z.string().uuid().nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});

const completeScheduleSchema = z.object({
  action: z.literal("complete"),
  scheduleId: z.string().uuid(),
  summary: z.string().trim().min(3).max(500),
});

const runDueSchema = z.object({
  action: z.literal("run_due"),
});

const archiveSchema = z.object({
  action: z.literal("archive"),
  scheduleId: z.string().uuid(),
});

const requestSchema = z.discriminatedUnion("action", [
  createScheduleSchema,
  completeScheduleSchema,
  runDueSchema,
  archiveSchema,
]);

function addDaysIso(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  const [{ data: schedules }, { data: logs }] = await Promise.all([
    supabase
      .from("preventive_schedules")
      .select(
        "*, assets(id, asset_tag, name), locations(id, room_code, name), profiles:assigned_technician_id(id, full_name)"
      )
      .eq("campus_id", ctx.campus.id)
      .order("next_due_date", { ascending: true }),
    supabase
      .from("preventive_service_logs")
      .select("*, assets(asset_tag, name), profiles:performed_by(full_name)")
      .eq("campus_id", ctx.campus.id)
      .order("performed_at", { ascending: false })
      .limit(30),
  ]);

  return NextResponse.json({ schedules: schedules ?? [], logs: logs ?? [] });
}

export async function POST(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["ADMINISTRATOR", "TECHNICIAN"].includes(ctx.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;

  if (data.action === "create") {
    if (ctx.role !== "ADMINISTRATOR") {
      return NextResponse.json({ error: "Only administrators can create schedules." }, { status: 403 });
    }
    const { data: created, error } = await supabase
      .from("preventive_schedules")
      .insert({
        campus_id: ctx.campus.id,
        title: data.title,
        asset_id: data.assetId ?? null,
        location_id: data.locationId ?? null,
        frequency_days: data.frequencyDays,
        next_due_date: data.nextDueDate,
        assigned_technician_id: data.assignedTechnicianId ?? null,
        notes: data.notes ?? null,
        created_by: ctx.user.id,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ schedule: created }, { status: 201 });
  }

  if (data.action === "archive") {
    if (ctx.role !== "ADMINISTRATOR") {
      return NextResponse.json({ error: "Only administrators can archive schedules." }, { status: 403 });
    }
    const { error } = await supabase
      .from("preventive_schedules")
      .update({ is_active: false })
      .eq("id", data.scheduleId)
      .eq("campus_id", ctx.campus.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  if (data.action === "complete") {
    const { data: sched } = await supabase
      .from("preventive_schedules")
      .select("*")
      .eq("id", data.scheduleId)
      .eq("campus_id", ctx.campus.id)
      .maybeSingle();

    if (!sched) return NextResponse.json({ error: "Schedule not found" }, { status: 404 });

    const todayIst = new Intl.DateTimeFormat("en-CA", {
      timeZone: ctx.campus.timezone || "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    const nextDue = addDaysIso(todayIst, sched.frequency_days);

    const { error: logErr } = await supabase.from("preventive_service_logs").insert({
      campus_id: ctx.campus.id,
      schedule_id: sched.id,
      asset_id: sched.asset_id,
      performed_by: ctx.user.id,
      summary: data.summary,
    });
    if (logErr) return NextResponse.json({ error: logErr.message }, { status: 400 });

    const { data: updated, error: upErr } = await supabase
      .from("preventive_schedules")
      .update({
        last_completed_at: new Date().toISOString(),
        next_due_date: nextDue,
        last_triggered_for_due_date: null,
      })
      .eq("id", sched.id)
      .eq("campus_id", ctx.campus.id)
      .select("*")
      .single();

    if (upErr) return NextResponse.json({ error: upErr.message }, { status: 400 });
    return NextResponse.json({ schedule: updated });
  }

  // action === "run_due": idempotent due-schedule reminder & notification processor
  if (ctx.role !== "ADMINISTRATOR") {
    return NextResponse.json({ error: "Only administrators can trigger due reminders." }, { status: 403 });
  }

  const todayIst = new Intl.DateTimeFormat("en-CA", {
    timeZone: ctx.campus.timezone || "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const { data: dueList } = await supabase
    .from("preventive_schedules")
    .select("*")
    .eq("campus_id", ctx.campus.id)
    .eq("is_active", true)
    .lte("next_due_date", todayIst);

  let triggeredCount = 0;
  for (const s of dueList ?? []) {
    // Duplicate-execution protection: skip if already triggered for this due date
    if (s.last_triggered_for_due_date && s.last_triggered_for_due_date >= s.next_due_date) {
      continue;
    }

    const { data: claimed } = await supabase
      .from("preventive_schedules")
      .update({ last_triggered_for_due_date: s.next_due_date })
      .eq("id", s.id)
      .eq("campus_id", ctx.campus.id)
      .or(`last_triggered_for_due_date.is.null,last_triggered_for_due_date.lt.${s.next_due_date}`)
      .select("id")
      .maybeSingle();

    if (!claimed) continue;

    const recipientId = s.assigned_technician_id ?? ctx.user.id;
    await supabase.from("notifications").insert({
      campus_id: ctx.campus.id,
      user_id: recipientId,
      type: "PREVENTIVE_DUE",
      title: `Preventive inspection due: ${s.title}`,
      body: `Scheduled due date ${s.next_due_date} reached for "${s.title}".`,
      link_url: "/intelligence",
    });

    await supabase.from("audit_logs").insert({
      campus_id: ctx.campus.id,
      actor_id: ctx.user.id,
      action: "PREVENTIVE_REMINDER_TRIGGERED",
      target_table: "preventive_schedules",
      target_id: s.id,
      metadata: { due_date: s.next_due_date, recipient_id: recipientId },
    });

    triggeredCount += 1;
  }

  return NextResponse.json({ ok: true, triggeredCount, checkedDate: todayIst });
}
