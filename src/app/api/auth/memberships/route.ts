import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [{ data: memberships }, { data: prefs }] = await Promise.all([
    supabase
      .from("campus_memberships")
      .select("id, campus_id, role, is_active, campuses(id, slug, name)")
      .eq("user_id", user.id)
      .eq("is_active", true),
    supabase.from("user_preferences").select("active_campus_id").eq("user_id", user.id).maybeSingle(),
  ]);

  const list = (memberships ?? []).map((m) => {
    const c = m.campuses as unknown as { id: string; slug: string; name: string } | null;
    return {
      id: m.id as string,
      campusId: m.campus_id as string,
      campusSlug: c?.slug ?? "",
      campusName: c?.name ?? "Campus",
      role: m.role as string,
    };
  });

  return NextResponse.json({
    activeCampusId: prefs?.active_campus_id ?? null,
    memberships: list,
  });
}
