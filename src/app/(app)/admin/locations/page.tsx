import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { LocationsAdminClient } from "@/components/admin/locations-admin-client";
import { Skeleton } from "@/components/ui/primitives";
import type { Asset, Building, CampusLocation, IssueCategory } from "@/types/domain";

async function LocationsAdminContent() {
  const session = await requireSessionContext(["ADMINISTRATOR"]);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <p className="text-sm text-muted-foreground">Supabase not configured.</p>;

  const [
    { data: buildings },
    { data: locations },
    { data: assets },
    { data: categories },
    { data: pendingRooms },
    { data: allocations },
    { data: departments },
  ] = await Promise.all([
    supabase.from("buildings").select("*").eq("campus_id", session.campus.id).order("code"),
    supabase.from("locations").select("*").eq("campus_id", session.campus.id).order("room_code"),
    supabase.from("assets").select("*").eq("campus_id", session.campus.id).order("asset_tag"),
    supabase.from("issue_categories").select("*").eq("campus_id", session.campus.id).order("name"),
    supabase
      .from("issues")
      .select("id, reference_code, title, building_id, floor_label, unregistered_room_code")
      .eq("campus_id", session.campus.id)
      .eq("room_verification_status", "PENDING_ADMIN_VERIFICATION")
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("room_allocations")
      .select(
        "id, location_id, department_id, academic_term, section_label, starts_on, ends_on, time_slot, source_url, notes, is_active, locations(room_code, name), departments(code, name)"
      )
      .eq("campus_id", session.campus.id)
      .order("academic_term", { ascending: false })
      .limit(50),
    supabase
      .from("departments")
      .select("id, code, name")
      .eq("campus_id", session.campus.id)
      .order("name"),
  ]);

  return (
    <LocationsAdminClient
      initialBuildings={(buildings ?? []) as Building[]}
      initialLocations={(locations ?? []) as CampusLocation[]}
      initialAssets={(assets ?? []) as Asset[]}
      categories={(categories ?? []) as IssueCategory[]}
      departments={(departments ?? []) as Array<{ id: string; code: string; name: string }>}
      initialPendingRooms={(pendingRooms ?? []) as Array<{
        id: string;
        reference_code: string;
        title: string;
        building_id: string;
        floor_label: string;
        unregistered_room_code: string;
      }>}
      allocations={(allocations ?? []) as unknown as Array<{
        id: string;
        location_id: string;
        department_id: string | null;
        academic_term: string;
        section_label: string;
        starts_on: string | null;
        ends_on: string | null;
        time_slot: string | null;
        source_url: string | null;
        notes: string | null;
        is_active: boolean;
        locations?: { room_code: string; name: string } | null;
        departments?: { code: string; name: string } | null;
      }>}
    />
  );
}

export default function AdminLocationsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] w-full" />}>
      <LocationsAdminContent />
    </Suspense>
  );
}
