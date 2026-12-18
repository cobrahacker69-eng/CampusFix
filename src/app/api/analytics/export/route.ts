import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { escapeCsvCell } from "@/lib/security/sanitize";

export async function GET(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (ctx.role !== "ADMINISTRATOR" && ctx.role !== "FACULTY") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });

  const { searchParams } = new URL(request.url);
  const days = Number(searchParams.get("days") ?? 30);
  const buildingId = searchParams.get("buildingId")?.trim() || "";
  const categoryId = searchParams.get("categoryId")?.trim() || "";
  const priority = searchParams.get("priority")?.trim() || "";
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  let query = supabase
    .from("issues")
    .select(
      "reference_code, title, status, priority, recommended_priority, confirmation_count, is_privacy_restricted, floor_label, created_at, resolved_at, closed_at, closure_type, buildings(code, name), issue_categories(name, subcategory)"
    )
    .eq("campus_id", ctx.campus.id)
    .order("created_at", { ascending: false })
    .limit(1000);

  if (Number.isFinite(days) && days > 0) {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    query = query.gte("created_at", cutoff);
  }
  if (UUID_RE.test(buildingId)) {
    query = query.eq("building_id", buildingId);
  }
  if (UUID_RE.test(categoryId)) {
    query = query.eq("category_id", categoryId);
  }
  if (["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(priority)) {
    query = query.eq("priority", priority);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const headers = [
    "Reference",
    "Title",
    "Category",
    "Subcategory",
    "Building",
    "Floor",
    "Status",
    "Priority",
    "Recommended Priority",
    "Confirmations",
    "Created At",
    "Resolved At",
    "Closed At",
    "Closure Type",
  ];

  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const raw of data ?? []) {
    const row = raw as unknown as {
      reference_code: string;
      title: string;
      status: string;
      priority: string;
      recommended_priority: string;
      confirmation_count: number;
      is_privacy_restricted: boolean;
      floor_label: string;
      created_at: string;
      resolved_at: string | null;
      closed_at: string | null;
      closure_type: string | null;
      buildings?: { code: string; name: string } | null;
      issue_categories?: { name: string; subcategory: string } | null;
    };
    lines.push(
      [
        row.reference_code,
        row.title,
        row.issue_categories?.name ?? "",
        row.issue_categories?.subcategory ?? "",
        row.buildings ? `${row.buildings.code} - ${row.buildings.name}` : "",
        row.is_privacy_restricted && ctx.role !== "ADMINISTRATOR" ? "Private Zone" : row.floor_label,
        row.status,
        row.priority,
        row.recommended_priority,
        row.confirmation_count,
        row.created_at,
        row.resolved_at ?? "",
        row.closed_at ?? "",
        row.closure_type ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  return new NextResponse(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="campusfix-report-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
