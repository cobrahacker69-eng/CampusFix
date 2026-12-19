import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CampusMapClient } from "@/components/map/campus-map-client";
import type { MapBuildingItem } from "@/components/map/leaflet-map-inner";
import { Skeleton } from "@/components/ui/primitives";
import type { Building } from "@/types/domain";

async function CampusMapContent() {
  const session = await requireSessionContext();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <p className="text-sm text-muted-foreground">Supabase not configured.</p>;

  const isStaff = session.role === "ADMINISTRATOR" || session.role === "TECHNICIAN";

  const [
    { data: buildings },
    { data: locations },
    { data: openIssues },
    { data: assets },
    { data: allocations },
  ] = await Promise.all([
    supabase
      .from("buildings")
      .select("*")
      .eq("campus_id", session.campus.id)
      .eq("is_active", true)
      .order("code"),
    supabase
      .from("locations")
      .select(
        "id, building_id, room_code, name, floor_label, location_type, capacity, qr_token, is_private_residential, verification_status"
      )
      .eq("campus_id", session.campus.id)
      .eq("is_active", true)
      .order("room_code"),
    supabase
      .from("issues")
      .select("id, reference_code, title, building_id, location_id, status, priority, is_privacy_restricted")
      .eq("campus_id", session.campus.id)
      .not("status", "in", "(CLOSED,REJECTED,DUPLICATE)")
      .order("created_at", { ascending: false }),
    supabase
      .from("assets")
      .select("id, location_id, status")
      .eq("campus_id", session.campus.id)
      .neq("status", "DECOMMISSIONED"),
    supabase
      .from("room_allocations")
      .select("location_id, academic_term, section_label, time_slot, is_active, departments(name)")
      .eq("campus_id", session.campus.id)
      .eq("is_active", true),
  ]);

  const locs = (locations ?? []) as Array<{
    id: string;
    building_id: string;
    room_code: string;
    name: string;
    floor_label: string;
    location_type: string;
    capacity: number | null;
    qr_token?: string;
    is_private_residential: boolean;
    verification_status?: string;
  }>;
  const issues = (openIssues ?? []) as Array<{
    id: string;
    reference_code: string;
    title: string;
    building_id: string;
    location_id: string | null;
    status: string;
    priority: string;
    is_privacy_restricted: boolean;
  }>;
  const assetRows = (assets ?? []) as Array<{ id: string; location_id: string; status: string }>;
  const allocRows = (allocations ?? []) as unknown as Array<{
    location_id: string;
    academic_term: string;
    section_label: string;
    time_slot: string | null;
    departments?: { name: string } | null;
  }>;

  const enriched: MapBuildingItem[] = ((buildings ?? []) as Building[]).map((b) => {
    const bLocs = locs.filter((l) => l.building_id === b.id);
    const publicLocs = bLocs.filter((l) => !l.is_private_residential || isStaff);
    const bLocIds = new Set(bLocs.map((l) => l.id));
    const bAssets = assetRows.filter((a) => bLocIds.has(a.location_id));
    const bIssues = issues.filter((i) => i.building_id === b.id);
    const knownCaps = bLocs.map((l) => l.capacity).filter((c): c is number => c !== null);
    const floors = Array.from(
      new Set(
        publicLocs
          .map((l) => l.floor_label)
          .filter((f) => Boolean(f) && !/unknown/i.test(f))
      )
    );

    return {
      ...b,
      registeredRooms: bLocs.length,
      registeredFloors: floors,
      registeredAssetsCount: bAssets.length,
      assetsAttentionCount: bAssets.filter((a) => a.status !== "OPERATIONAL").length,
      rooms: publicLocs.map((l) => ({
        id: l.id,
        room_code: l.room_code,
        name: l.name,
        floor_label: l.floor_label,
        location_type: l.location_type,
        capacity: l.capacity,
        qr_token: l.qr_token,
        verification_status: l.verification_status,
        openIssues: bIssues.filter((i) => i.location_id === l.id).length,
        assetCount: bAssets.filter((a) => a.location_id === l.id).length,
        allocations: allocRows
          .filter((al) => al.location_id === l.id)
          .map((al) => ({
            academic_term: al.academic_term,
            section_label: al.section_label,
            time_slot: al.time_slot,
            department_name: al.departments?.name ?? null,
          })),
      })),
      documentedCapacityTotal:
        knownCaps.length > 0 ? knownCaps.reduce((sum, c) => sum + c, 0) : null,
      openIssues: bIssues.length,
      criticalHighIssues: bIssues.filter(
        (i) => i.priority === "CRITICAL" || i.priority === "HIGH"
      ).length,
      recentIssues: bIssues.slice(0, 4).map((i) => ({
        id: i.id,
        reference_code: i.reference_code,
        title:
          i.is_privacy_restricted && !isStaff
            ? "Private residential maintenance report"
            : i.title,
        priority: i.priority,
        status: i.status,
      })),
    };
  });

  return (
    <CampusMapClient
      campusName={session.campus.name}
      isFictionalCampus={session.campus.slug === "northbridge-polytechnic"}
      isAdmin={session.role === "ADMINISTRATOR"}
      centerLat={Number(session.campus.latitude ?? 13.030912)}
      centerLon={Number(session.campus.longitude ?? 77.565058)}
      boundaryGeojson={session.campus.boundary_geojson ?? null}
      buildings={enriched}
      totalRegisteredRooms={locs.length}
      totalVerifiedCapacities={locs.filter((l) => l.capacity !== null).length}
    />
  );
}

export default function CampusMapPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[540px] w-full" />}>
      <CampusMapContent />
    </Suspense>
  );
}
