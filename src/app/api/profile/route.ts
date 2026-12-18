import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import {
  institutionalUpdateSchema,
  preferencesUpdateSchema,
  profileUpdateSchema,
} from "@/lib/validators/profile";

export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({
    profile: ctx.profile,
    role: ctx.role,
    campus: ctx.campus,
    preferences: ctx.preferences,
    avatarUrl: ctx.avatarUrl,
  });
}

export async function PATCH(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  if (body.kind === "preferences") {
    const parsed = preferencesUpdateSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("user_preferences")
      .upsert(
        {
          user_id: ctx.user.id,
          ...parsed.data,
        },
        { onConflict: "user_id" }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ preferences: data });
  }

  if (body.kind === "institutional") {
    const parsed = institutionalUpdateSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { data: updated, error } = await supabase
      .from("campus_memberships")
      .update({
        campus_identifier: parsed.data.campusIdentifier || null,
        campus_department: parsed.data.campusDepartment || null,
        campus_academic_year: parsed.data.campusAcademicYear || null,
      })
      .eq("campus_id", ctx.campus.id)
      .eq("user_id", ctx.user.id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ membership: updated });
  }

  const parsed = profileUpdateSchema.safeParse(body.data ?? body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  // Only allow user-editable profile attributes; role/institution/campus remain protected.
  const { data: updated, error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      academic_department: parsed.data.academicDepartment || null,
      academic_year: parsed.data.academicYear || null,
      contact_number: parsed.data.contactNumber || null,
      enrollment_or_employee_id: parsed.data.enrollmentOrEmployeeId || null,
    })
    .eq("id", ctx.user.id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ profile: updated });
}
