import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const allocationSchema = z.object({
  id: z.string().uuid().optional(),
  locationId: z.string().uuid(),
  departmentId: z.string().uuid().nullable().optional(),
  academicTerm: z.string().trim().min(3).max(80),
  sectionLabel: z.string().trim().min(1).max(80),
  startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  timeSlot: z.string().trim().max(80).nullable().optional(),
  sourceUrl: z.string().url().nullable().optional(),
  notes: z.string().trim().max(400).nullable().optional(),
  isActive: z.boolean().optional(),
});

function datesOverlap(
  aStart?: string | null,
  aEnd?: string | null,
  bStart?: string | null,
  bEnd?: string | null
): boolean {
  if (!aStart || !aEnd || !bStart || !bEnd) return true;
  return aStart <= bEnd && bStart <= aEnd;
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
  const parsed = allocationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (d.startsOn && d.endsOn && d.startsOn > d.endsOn) {
    return NextResponse.json({ error: "Start date cannot be after end date." }, { status: 400 });
  }

  // Verify location belongs to active campus
  const { data: loc } = await supabase
    .from("locations")
    .select("id")
    .eq("id", d.locationId)
    .eq("campus_id", ctx.campus.id)
    .maybeSingle();
  if (!loc) return NextResponse.json({ error: "Location not found in active campus." }, { status: 404 });

  // Conflict detection on active allocations in same room + academic term
  if (d.isActive !== false) {
    const { data: existing } = await supabase
      .from("room_allocations")
      .select("id, section_label, starts_on, ends_on, time_slot, is_active")
      .eq("campus_id", ctx.campus.id)
      .eq("location_id", d.locationId)
      .eq("academic_term", d.academicTerm)
      .eq("is_active", true);

    for (const row of existing ?? []) {
      if (d.id && row.id === d.id) continue;
      const sameSlot =
        !d.timeSlot ||
        !row.time_slot ||
        d.timeSlot.trim().toLowerCase() === row.time_slot.trim().toLowerCase();
      if (sameSlot && datesOverlap(d.startsOn, d.endsOn, row.starts_on, row.ends_on)) {
        return NextResponse.json(
          {
            error: `Schedule conflict with existing allocation "${row.section_label}" (${row.time_slot ?? "All slots"}).`,
          },
          { status: 409 }
        );
      }
    }
  }

  if (d.id) {
    const { data: updated, error } = await supabase
      .from("room_allocations")
      .update({
        location_id: d.locationId,
        department_id: d.departmentId ?? null,
        academic_term: d.academicTerm,
        section_label: d.sectionLabel,
        starts_on: d.startsOn ?? null,
        ends_on: d.endsOn ?? null,
        time_slot: d.timeSlot ?? null,
        source_url: d.sourceUrl ?? null,
        notes: d.notes ?? null,
        is_active: d.isActive ?? true,
      })
      .eq("id", d.id)
      .eq("campus_id", ctx.campus.id)
      .select("*, locations(room_code, name), departments(code, name)")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ allocation: updated });
  }

  const { data: created, error } = await supabase
    .from("room_allocations")
    .insert({
      campus_id: ctx.campus.id,
      location_id: d.locationId,
      department_id: d.departmentId ?? null,
      academic_term: d.academicTerm,
      section_label: d.sectionLabel,
      starts_on: d.startsOn ?? null,
      ends_on: d.endsOn ?? null,
      time_slot: d.timeSlot ?? null,
      source_url: d.sourceUrl ?? null,
      notes: d.notes ?? null,
      is_active: d.isActive ?? true,
    })
    .select("*, locations(room_code, name), departments(code, name)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ allocation: created }, { status: 201 });
}
