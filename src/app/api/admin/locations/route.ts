import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";

const createBuildingSchema = z.object({
  kind: z.literal("building"),
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(120),
  buildingType: z.enum(["ACADEMIC", "LABORATORY", "HOSTEL", "ADMIN", "UTILITY", "COMMON"]),
  floorCount: z.number().int().min(1).max(100),
});

const createLocationSchema = z.object({
  kind: z.literal("location"),
  buildingId: z.string().uuid(),
  floorLabel: z.string().trim().min(1).max(40),
  roomCode: z.string().trim().min(1).max(30),
  name: z.string().trim().min(2).max(120),
  locationType: z.string().trim().min(2).max(40),
  isPrivateResidential: z.boolean().default(false),
  criticality: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
});

const createAssetSchema = z.object({
  kind: z.literal("asset"),
  locationId: z.string().uuid(),
  categoryId: z.string().uuid().optional().nullable(),
  assetTag: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(120),
  modelInfo: z.string().trim().max(120).optional().nullable(),
  criticality: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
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

  if (body?.kind === "building") {
    const parsed = createBuildingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid building input" }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("buildings")
      .insert({
        campus_id: ctx.campus.id,
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        building_type: parsed.data.buildingType,
        floor_count: parsed.data.floorCount,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ building: data }, { status: 201 });
  }

  if (body?.kind === "location") {
    const parsed = createLocationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid location input" }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("locations")
      .insert({
        campus_id: ctx.campus.id,
        building_id: parsed.data.buildingId,
        floor_label: parsed.data.floorLabel,
        room_code: parsed.data.roomCode.toUpperCase(),
        name: parsed.data.name,
        location_type: parsed.data.locationType,
        is_private_residential: parsed.data.isPrivateResidential,
        criticality: parsed.data.criticality,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ location: data }, { status: 201 });
  }

  if (body?.kind === "asset") {
    const parsed = createAssetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid asset input" }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("assets")
      .insert({
        campus_id: ctx.campus.id,
        location_id: parsed.data.locationId,
        category_id: parsed.data.categoryId || null,
        asset_tag: parsed.data.assetTag.toUpperCase(),
        name: parsed.data.name,
        model_info: parsed.data.modelInfo || null,
        criticality: parsed.data.criticality,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ asset: data }, { status: 201 });
  }

  return NextResponse.json({ error: "Unsupported resource kind" }, { status: 400 });
}
