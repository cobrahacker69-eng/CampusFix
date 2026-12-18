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

  const [{ data: buildings }, { data: locations }, { data: openIssues }] = await Promise.all([
    supabase
      .from("buildings")
      .select("*")
      .eq("campus_id", session.campus.id)
      .eq("is_active", true)
      .order("code"),
    supabase
      .from("locations")
      .select("id, building_id, room_code, name, floor_label, capacity, is_private_residential")
      .eq("campus_id", session.campus.id)
      .eq("is_active", true)
      .order("room_code"),
    supabase
      .from("issues")
      .select("id, building_id, status")
      .eq("campus_id", session.campus.id)
      .not("status", "in", "(CLOSED,REJECTED,DUPLICATE)"),
  ]);

  const locs = (locations ?? []) as Array<{
    id: string;
    building_id: string;
    room_code: string;
    name: string;
    floor_label: string;
    capacity: number | null;
    is_private_residential: boolean;
  }>;
  const issues = (openIssues ?? []) as Array<{ id: string; building_id: string }>;

  const enriched: MapBuildingItem[] = ((buildings ?? []) as Building[]).map((b) => {
    const bLocs = locs.filter((l) => l.building_id === b.id);
    const knownCaps = bLocs.map((l) => l.capacity).filter((c): c is number => c !== null);
    return {
      ...b,
      registeredRooms: bLocs.length,
      rooms: bLocs
        .filter((l) => !l.is_private_residential)
        .map((l) => ({
          id: l.id,
          room_code: l.room_code,
          name: l.name,
          floor_label: l.floor_label,
          capacity: l.capacity,
        })),
      documentedCapacityTotal:
        knownCaps.length > 0 ? knownCaps.reduce((sum, c) => sum + c, 0) : null,
      openIssues: issues.filter((i) => i.building_id === b.id).length,
    };
  });

  return (
    <CampusMapClient
      campusName={session.campus.name}
      centerLat={Number(session.campus.latitude ?? 13.030912)}
      centerLon={Number(session.campus.longitude ?? 77.565058)}
      boundaryGeojson={session.campus.boundary_geojson ?? null}
      buildings={enriched}
      totalRegisteredRooms={locs.length}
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
