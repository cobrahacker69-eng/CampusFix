import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
};

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase not configured" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const [{ data: memberships, error: memErr }, { data: prefs }] = await Promise.all([
    supabase
      .from("campus_memberships")
      .select("id, campus_id, role, is_active, campuses(id, slug, name)")
      .eq("user_id", user.id)
      .eq("is_active", true),
    supabase.from("user_preferences").select("active_campus_id").eq("user_id", user.id).maybeSingle(),
  ]);

  if (memErr) {
    return NextResponse.json(
      { error: memErr.message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const list = (memberships ?? []).map((m) => {
    const c = m.campuses as unknown as { id: string; slug: string; name: string } | null;
    return {
      id: m.id as string,
      campusId: m.campus_id as string,
      campusSlug: c?.slug ?? "",
      campusName: c?.name ?? "Ramaiah Institute of Technology (MSRIT Prototype)",
      role: m.role as string,
    };
  });

  // Match getSessionContext() active-campus resolution (MSRIT-first)
  const resolvedCampusId =
    (prefs?.active_campus_id && list.some((m) => m.campusId === prefs.active_campus_id)
      ? prefs.active_campus_id
      : undefined) ??
    list.find((m) => m.campusSlug === "msrit-bengaluru")?.campusId ??
    list[0]?.campusId ??
    null;

  return NextResponse.json(
    {
      activeCampusId: resolvedCampusId,
      memberships: list,
    },
    { headers: NO_STORE_HEADERS }
  );
}
