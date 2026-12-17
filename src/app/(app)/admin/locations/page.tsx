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

  const [{ data: buildings }, { data: locations }, { data: assets }, { data: categories }] =
    await Promise.all([
      supabase.from("buildings").select("*").eq("campus_id", session.campus.id).order("code"),
      supabase.from("locations").select("*").eq("campus_id", session.campus.id).order("room_code"),
      supabase.from("assets").select("*").eq("campus_id", session.campus.id).order("asset_tag"),
      supabase.from("issue_categories").select("*").eq("campus_id", session.campus.id).order("name"),
    ]);

  return (
    <LocationsAdminClient
      initialBuildings={(buildings ?? []) as Building[]}
      initialLocations={(locations ?? []) as CampusLocation[]}
      initialAssets={(assets ?? []) as Asset[]}
      categories={(categories ?? []) as IssueCategory[]}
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
