import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { commentSchema } from "@/lib/validators/issues";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rate = checkRateLimit(`comment:${ctx.user.id}`, 30, 5 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Try again in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = commentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const isStaff = ctx.role === "ADMINISTRATOR" || ctx.role === "TECHNICIAN";
  if (parsed.data.isInternal && !isStaff) {
    return NextResponse.json(
      { error: "Only technicians or administrators can post internal notes." },
      { status: 403 }
    );
  }

  const { data: issue } = await supabase
    .from("issues")
    .select("id, campus_id, reporter_id, reference_code, title")
    .eq("id", id)
    .eq("campus_id", ctx.campus.id)
    .maybeSingle();

  if (!issue) {
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }

  const { data: comment, error } = await supabase
    .from("issue_comments")
    .insert({
      campus_id: ctx.campus.id,
      issue_id: id,
      author_id: ctx.user.id,
      body: parsed.data.body,
      is_internal: parsed.data.isInternal,
    })
    .select("*")
    .single();

  if (error || !comment) {
    return NextResponse.json({ error: error?.message ?? "Failed to post comment" }, { status: 400 });
  }

  // Notify issue reporter on public comments from others
  if (!parsed.data.isInternal && issue.reporter_id !== ctx.user.id) {
    await supabase.from("notifications").insert({
      campus_id: ctx.campus.id,
      user_id: issue.reporter_id,
      type: "NEW_COMMENT",
      title: `New comment on ${issue.reference_code}`,
      body: parsed.data.body.slice(0, 140),
      link_url: `/issues/${id}`,
      related_issue_id: id,
    });
  }

  return NextResponse.json({ comment }, { status: 201 });
}
