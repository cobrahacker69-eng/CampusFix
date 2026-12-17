import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";

const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().min(10).max(2000),
  severity: z.enum(["INFO", "ADVISORY", "URGENT"]),
  isPublished: z.boolean().default(true),
});

export async function POST(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (ctx.role !== "ADMINISTRATOR") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = createAnnouncementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("announcements")
    .insert({
      campus_id: ctx.campus.id,
      author_id: ctx.user.id,
      title: parsed.data.title,
      body: parsed.data.body,
      severity: parsed.data.severity,
      is_published: parsed.data.isPublished,
      published_at: parsed.data.isPublished ? new Date().toISOString() : null,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  if (parsed.data.isPublished) {
    const { data: members } = await supabase
      .from("campus_memberships")
      .select("user_id")
      .eq("campus_id", ctx.campus.id)
      .eq("is_active", true);

    if (members && members.length > 0) {
      await supabase.from("notifications").insert(
        members.map((m) => ({
          campus_id: ctx.campus.id,
          user_id: m.user_id,
          type: "ANNOUNCEMENT",
          title: `Campus Notice: ${parsed.data.title}`,
          body: parsed.data.body.slice(0, 160),
          link_url: "/dashboard",
        }))
      );
    }
  }

  return NextResponse.json({ announcement: data }, { status: 201 });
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
  if (typeof body?.id !== "string" || typeof body?.isPublished !== "boolean") {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("announcements")
    .update({
      is_published: body.isPublished,
      published_at: body.isPublished ? new Date().toISOString() : null,
    })
    .eq("id", body.id)
    .eq("campus_id", ctx.campus.id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ announcement: data });
}
