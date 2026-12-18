import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { IssueReportForm } from "@/components/issues/issue-report-form";
import { Skeleton } from "@/components/ui/primitives";
import type { Asset, Building, CampusLocation, IssueCategory } from "@/types/domain";

interface NewIssuePageProps {
  searchParams: Promise<{ locationId?: string; assetId?: string; buildingId?: string }>;
}

async function NewIssueContent({ searchParams }: NewIssuePageProps) {
  const session = await requireSessionContext();
  const supabase = await createSupabaseServerClient();
  const params = await searchParams;

  if (!supabase) {
    return <p className="text-sm text-muted-foreground">Supabase is not configured.</p>;
  }

  const [{ data: buildings }, { data: locations }, { data: assets }, { data: categories }] =
    await Promise.all([
      supabase
        .from("buildings")
        .select("*")
        .eq("campus_id", session.campus.id)
        .eq("is_active", true)
        .order("code"),
      supabase
        .from("locations")
        .select("*")
        .eq("campus_id", session.campus.id)
        .eq("is_active", true)
        .order("room_code"),
      supabase
        .from("assets")
        .select("*")
        .eq("campus_id", session.campus.id)
        .neq("status", "DECOMMISSIONED")
        .order("asset_tag"),
      supabase
        .from("issue_categories")
        .select("*")
        .eq("campus_id", session.campus.id)
        .eq("is_active", true)
        .order("name"),
    ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Report Campus Maintenance Issue</h1>
        <p className="text-sm text-muted-foreground">
          {session.campus.name} · Infrastructure, facilities &amp; IT reporting
        </p>
      </div>
      <IssueReportForm
        userId={session.user.id}
        campusId={session.campus.id}
        campusName={session.campus.name}
        buildings={(buildings ?? []) as Building[]}
        locations={(locations ?? []) as CampusLocation[]}
        assets={(assets ?? []) as Asset[]}
        categories={(categories ?? []) as IssueCategory[]}
        emergencyPhone={session.campus.emergency_phone}
        emergencyNote={session.campus.emergency_note}
        prefillLocationId={params.locationId ?? null}
        prefillAssetId={params.assetId ?? null}
        prefillBuildingId={params.buildingId ?? null}
      />
    </div>
  );
}

export default function NewIssuePage(props: NewIssuePageProps) {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] w-full" />}>
      <NewIssueContent searchParams={props.searchParams} />
    </Suspense>
  );
}
