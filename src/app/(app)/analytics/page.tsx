import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AnalyticsClient, type AnalyticsIssueRow } from "@/components/analytics/analytics-client";
import { Skeleton } from "@/components/ui/primitives";
import type { Building, IssueCategory, IssueStatus } from "@/types/domain";

async function AnalyticsContent() {
  const session = await requireSessionContext([
    "STUDENT",
    "FACULTY",
    "TECHNICIAN",
    "ADMINISTRATOR",
  ]);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <p className="text-sm text-muted-foreground">Supabase not configured.</p>;

  const [{ data: buildings }, { data: categories }, { data: rawIssues }] = await Promise.all([
    supabase
      .from("buildings")
      .select("*")
      .eq("campus_id", session.campus.id)
      .eq("is_active", true)
      .order("code"),
    supabase
      .from("issue_categories")
      .select("*")
      .eq("campus_id", session.campus.id)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("issues")
      .select(
        "id, reporter_id, status, priority, building_id, category_id, sla_due_at, resolved_at, closure_type, created_at, buildings(name), issue_categories(name)"
      )
      .eq("campus_id", session.campus.id)
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);

  const mapped: AnalyticsIssueRow[] = (rawIssues ?? []).map((raw) => {
    const r = raw as unknown as {
      id: string;
      status: IssueStatus;
      priority: string;
      building_id: string;
      category_id: string;
      sla_due_at: string | null;
      resolved_at: string | null;
      closure_type: string | null;
      created_at: string;
      buildings?: { name: string } | null;
      issue_categories?: { name: string } | null;
    };
    return {
      id: r.id,
      status: r.status,
      priority: r.priority,
      building_id: r.building_id,
      category_id: r.category_id,
      sla_due_at: r.sla_due_at,
      resolved_at: r.resolved_at,
      closure_type: r.closure_type,
      created_at: r.created_at,
      buildingName: r.buildings?.name ?? "Building",
      categoryName: r.issue_categories?.name ?? "Category",
    };
  });

  const myRows = (rawIssues ?? []).filter(
    (r) => (r as unknown as { reporter_id?: string }).reporter_id === session.user.id
  );
  const myResolved = myRows.filter((r) =>
    ["RESOLVED_AWAITING_VERIFICATION", "CLOSED"].includes(String(r.status))
  ).length;

  return (
    <div className="space-y-4">
      {session.role !== "ADMINISTRATOR" && (
        <div className="rounded-xl border border-border bg-card px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
          <span className="text-muted-foreground">
            <strong className="text-foreground">Your Personal Reporting Summary:</strong>{" "}
            {myRows.length} submitted report(s) · {myResolved} resolved/verified · Charts below
            reflect privacy-safe authorized campus aggregates.
          </span>
          <span className="font-mono text-emerald-500">{session.campus.name}</span>
        </div>
      )}
      <AnalyticsClient
        campusName={session.campus.name}
        issues={mapped}
        buildings={(buildings ?? []) as Building[]}
        categories={(categories ?? []) as IssueCategory[]}
        generatedAtIso={new Date().toISOString()}
      />
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] w-full" />}>
      <AnalyticsContent />
    </Suspense>
  );
}
