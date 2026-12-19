import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";

const switchSchema = z.object({
  campusId: z.string().uuid(),
});

export async function POST(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = switchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid campus identifier" }, { status: 400 });
  }

  // Strictly enforce that the caller actually holds an active membership in target campus
  const targetMembership = ctx.memberships.find(
    (m) => m.campus_id === parsed.data.campusId && m.is_active
  );
  if (!targetMembership) {
    return NextResponse.json(
      { error: "Forbidden: you do not have active membership in the requested campus." },
      { status: 403 }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  const { error } = await supabase
    .from("user_preferences")
    .upsert(
      {
        user_id: ctx.user.id,
        active_campus_id: targetMembership.campus_id,
      },
      { onConflict: "user_id" }
    );

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, campusId: targetMembership.campus_id });
}
