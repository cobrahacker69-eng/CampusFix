import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";

export async function GET(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const raw = searchParams.get("q")?.trim() ?? "";
  if (raw.length < 2) {
    return NextResponse.json({
      issues: [],
      buildings: [],
      locations: [],
      assets: [],
      workOrders: [],
    });
  }

  const safeQ = raw.replace(/[%_,()]/g, " ").trim();
  if (!safeQ) {
    return NextResponse.json({
      issues: [],
      buildings: [],
      locations: [],
      assets: [],
      workOrders: [],
    });
  }

  const isStaff = ctx.role === "ADMINISTRATOR" || ctx.role === "TECHNICIAN";

  const workOrderPromise = isStaff
    ? (() => {
        let q = supabase
          .from("work_orders")
          .select("id, status, repair_notes, issues!inner(id, reference_code, title)")
          .eq("campus_id", ctx.campus.id)
          .order("created_at", { ascending: false })
          .limit(12);
        if (ctx.role === "TECHNICIAN") {
          q = q.eq("technician_id", ctx.user.id);
        }
        return q;
      })()
    : Promise.resolve({ data: [] });

  const [{ data: issues }, { data: buildings }, { data: locations }, { data: assets }, { data: wos }] =
    await Promise.all([
      supabase
        .from("issues")
        .select("id, reference_code, title, status, priority, is_privacy_restricted, reporter_id")
        .eq("campus_id", ctx.campus.id)
        .or(`reference_code.ilike.%${safeQ}%,title.ilike.%${safeQ}%,description.ilike.%${safeQ}%`)
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("buildings")
        .select("id, code, name, building_type")
        .eq("campus_id", ctx.campus.id)
        .eq("is_active", true)
        .or(`code.ilike.%${safeQ}%,name.ilike.%${safeQ}%`)
        .limit(4),
      supabase
        .from("locations")
        .select("id, room_code, name, floor_label, is_private_residential")
        .eq("campus_id", ctx.campus.id)
        .eq("is_active", true)
        .or(`room_code.ilike.%${safeQ}%,name.ilike.%${safeQ}%`)
        .limit(4),
      supabase
        .from("assets")
        .select("id, asset_tag, name, status")
        .eq("campus_id", ctx.campus.id)
        .neq("status", "DECOMMISSIONED")
        .or(`asset_tag.ilike.%${safeQ}%,name.ilike.%${safeQ}%`)
        .limit(4),
      workOrderPromise,
    ]);

  // Privacy-safe filtering: hide private residential room names from unrelated peers
  const safeLocations = (locations ?? []).filter(
    (loc) => !loc.is_private_residential || isStaff
  );

  const lowerQ = safeQ.toLowerCase();
  const matchedWorkOrders = (wos ?? [])
    .map((rawWo) => {
      const w = rawWo as unknown as {
        id: string;
        status: string;
        repair_notes: string | null;
        issues?: { id: string; reference_code: string; title: string } | null;
      };
      return {
        id: w.id,
        status: w.status,
        reference_code: w.issues?.reference_code ?? "WO",
        title: w.issues?.title ?? "Work Order",
        repair_notes: w.repair_notes,
      };
    })
    .filter((w) =>
      `${w.reference_code} ${w.title} ${w.repair_notes ?? ""} ${w.status}`
        .toLowerCase()
        .includes(lowerQ)
    )
    .slice(0, 4);

  return NextResponse.json({
    issues: (issues ?? []).map((i) => ({
      id: i.id,
      reference_code: i.reference_code,
      title: i.title,
      status: i.status,
      priority: i.priority,
    })),
    buildings: buildings ?? [],
    locations: safeLocations,
    assets: assets ?? [],
    workOrders: matchedWorkOrders,
  });
}
