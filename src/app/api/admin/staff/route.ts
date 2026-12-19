import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";

const updateMemberSchema = z.object({
  membershipId: z.string().uuid(),
  role: z.enum(["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"]),
  isActive: z.boolean(),
  specialization: z.string().max(120).nullable().optional(),
  availabilityStatus: z.enum(["UNSPECIFIED", "AVAILABLE", "BUSY", "ON_LEAVE", "OFF_DUTY"]).optional(),
  departmentId: z.string().uuid().nullable().optional(),
});

export async function PATCH(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (ctx.role !== "ADMINISTRATOR") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = updateMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { data: target } = await supabase
    .from("campus_memberships")
    .select("*")
    .eq("id", parsed.data.membershipId)
    .eq("campus_id", ctx.campus.id)
    .maybeSingle();

  if (!target) {
    return NextResponse.json({ error: "Membership not found" }, { status: 404 });
  }

  if (parsed.data.role === "ADMINISTRATOR" && target.role !== "ADMINISTRATOR") {
    return NextResponse.json(
      { error: "Administrator privileges are restricted to the authorized platform owner." },
      { status: 403 }
    );
  }

  if (target.user_id === ctx.user.id && !parsed.data.isActive) {
    return NextResponse.json(
      { error: "You cannot deactivate your own administrator account." },
      { status: 400 }
    );
  }

  // Prevent accidentally removing or demoting the last active campus administrator
  const wasActiveAdmin = target.role === "ADMINISTRATOR" && target.is_active;
  const remainsActiveAdmin = parsed.data.role === "ADMINISTRATOR" && parsed.data.isActive;
  if (wasActiveAdmin && !remainsActiveAdmin) {
    const { count: adminCount } = await supabase
      .from("campus_memberships")
      .select("id", { count: "exact", head: true })
      .eq("campus_id", ctx.campus.id)
      .eq("role", "ADMINISTRATOR")
      .eq("is_active", true);

    if ((adminCount ?? 0) <= 1) {
      return NextResponse.json(
        { error: "Cannot demote or deactivate the last active campus administrator." },
        { status: 400 }
      );
    }
  }

  const updatePayload: Record<string, unknown> = {
    role: parsed.data.role,
    is_active: parsed.data.isActive,
    provisioned_by: ctx.user.id,
  };
  if (parsed.data.specialization !== undefined) {
    updatePayload.specialization = parsed.data.specialization?.trim() || null;
  }
  if (parsed.data.availabilityStatus !== undefined) {
    updatePayload.availability_status = parsed.data.availabilityStatus;
  }
  if (parsed.data.departmentId !== undefined) {
    updatePayload.department_id = parsed.data.departmentId;
  }

  const { data: updated, error } = await supabase
    .from("campus_memberships")
    .update(updatePayload)
    .eq("id", parsed.data.membershipId)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await supabase.from("audit_logs").insert({
    campus_id: ctx.campus.id,
    actor_id: ctx.user.id,
    action: "ROLE_MEMBERSHIP_UPDATED",
    target_table: "campus_memberships",
    target_id: target.id,
    metadata: {
      user_id: target.user_id,
      from_role: target.role,
      to_role: parsed.data.role,
      is_active: parsed.data.isActive,
    },
  });

  return NextResponse.json({ membership: updated });
}

const assignMemberSchema = z.object({
  email: z.string().trim().email("Enter a valid registered user email."),
  role: z.enum(["STUDENT", "FACULTY", "TECHNICIAN"]),
  departmentId: z.string().uuid().nullable().optional(),
  setAsActiveCampus: z.boolean().optional().default(true),
});

export async function POST(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (ctx.role !== "ADMINISTRATOR") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = assignMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide a valid registered email and role." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return NextResponse.json({ error: "Server admin credentials not configured" }, { status: 503 });
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: profile, error: profErr } = await admin
    .from("profiles")
    .select("id, full_name, email, enrollment_or_employee_id, academic_department, academic_year")
    .ilike("email", parsed.data.email)
    .maybeSingle();

  if (profErr || !profile) {
    return NextResponse.json(
      { error: "No registered account found with that email address." },
      { status: 404 }
    );
  }

  const { data: upserted, error: upErr } = await admin
    .from("campus_memberships")
    .upsert(
      {
        campus_id: ctx.campus.id,
        user_id: profile.id,
        role: parsed.data.role,
        department_id: parsed.data.departmentId ?? null,
        is_active: true,
        provisioned_by: ctx.user.id,
        campus_identifier: profile.enrollment_or_employee_id,
        campus_department: profile.academic_department,
        campus_academic_year: profile.academic_year,
      },
      { onConflict: "campus_id,user_id" }
    )
    .select(
      "id, user_id, role, is_active, department_id, specialization, availability_status"
    )
    .single();

  if (upErr || !upserted) {
    return NextResponse.json(
      { error: upErr?.message ?? "Could not assign campus membership." },
      { status: 400 }
    );
  }

  if (parsed.data.setAsActiveCampus) {
    await admin
      .from("user_preferences")
      .upsert({ user_id: profile.id, active_campus_id: ctx.campus.id }, { onConflict: "user_id" });
  }

  await admin.from("audit_logs").insert({
    campus_id: ctx.campus.id,
    actor_id: ctx.user.id,
    action: "CAMPUS_MEMBERSHIP_PROVISIONED",
    target_table: "campus_memberships",
    target_id: upserted.id,
    metadata: {
      user_id: profile.id,
      email: profile.email,
      assigned_role: parsed.data.role,
      set_active_campus: parsed.data.setAsActiveCampus,
    },
  });

  return NextResponse.json(
    {
      membership: {
        ...upserted,
        profiles: {
          full_name: profile.full_name,
          email: profile.email,
          enrollment_or_employee_id: profile.enrollment_or_employee_id,
          academic_department: profile.academic_department,
        },
      },
    },
    { status: 201 }
  );
}
