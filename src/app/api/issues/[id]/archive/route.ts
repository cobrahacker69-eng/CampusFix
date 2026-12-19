import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";

const archiveSchema = z.object({
  archived: z.boolean(),
  reason: z.string().trim().max(500).optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (ctx.role !== "ADMINISTRATOR") {
    return NextResponse.json(
      { error: "Forbidden: only the campus administrator can archive or restore complaints." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = archiveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid archive payload." }, { status: 400 });
  }

  if (parsed.data.archived && (!parsed.data.reason || parsed.data.reason.trim().length < 5)) {
    return NextResponse.json(
      { error: "Provide a brief archive reason (at least 5 characters)." },
      { status: 400 }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  const { data: issue } = await supabase
    .from("issues")
    .select("id, campus_id, status, reference_code")
    .eq("id", id)
    .eq("campus_id", ctx.campus.id)
    .maybeSingle();

  if (!issue) return NextResponse.json({ error: "Issue not found" }, { status: 404 });

  const { data: updated, error } = await supabase
    .from("issues")
    .update({
      is_archived: parsed.data.archived,
      archived_at: parsed.data.archived ? new Date().toISOString() : null,
      archived_reason: parsed.data.archived ? parsed.data.reason?.trim() ?? null : null,
    })
    .eq("id", id)
    .eq("campus_id", ctx.campus.id)
    .select("id, reference_code, is_archived, archived_at, archived_reason")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await supabase.from("audit_logs").insert({
    campus_id: ctx.campus.id,
    actor_id: ctx.user.id,
    action: parsed.data.archived ? "ISSUE_ARCHIVED" : "ISSUE_RESTORED",
    target_table: "issues",
    target_id: id,
    metadata: {
      reference_code: issue.reference_code,
      reason: parsed.data.reason?.trim() ?? null,
    },
  });

  return NextResponse.json({ issue: updated });
}
