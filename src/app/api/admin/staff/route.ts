import { NextResponse } from "next/server";
import { z } from "zod";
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
