import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { duplicateCheckSchema } from "@/lib/validators/issues";
import { normalizeIssueText } from "@/lib/security/sanitize";

export async function POST(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = duplicateCheckSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ duplicates: [] });
  }

  const normalized = normalizeIssueText(`${parsed.data.title} ${parsed.data.description}`);
  const { data, error } = await supabase.rpc("find_duplicate_issues", {
    p_campus_id: ctx.campus.id,
    p_building_id: parsed.data.buildingId,
    p_location_id: parsed.data.locationId ?? null,
    p_asset_id: parsed.data.assetId ?? null,
    p_category_id: parsed.data.categoryId,
    p_normalized_text: normalized,
  });

  if (error) {
    return NextResponse.json({ duplicates: [], warning: error.message });
  }

  return NextResponse.json({ duplicates: data ?? [] });
}
