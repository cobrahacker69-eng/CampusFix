import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  computeCampusHealthReport,
  DEFAULT_HEALTH_CONFIG,
  type IntelligenceIssueRow,
} from "@/lib/intelligence/campus-health";
import {
  IntelligenceClient,
  type BuildingHotspot,
  type DepartmentWorkloadRow,
} from "@/components/intelligence/intelligence-client";
import type {
  PreventiveLogRow,
  PreventiveScheduleRow,
} from "@/components/intelligence/preventive-maintenance-panel";
import { Skeleton } from "@/components/ui/primitives";
import type { IssuePriority, IssueStatus } from "@/types/domain";

async function IntelligenceContent() {
  const session = await requireSessionContext([
    "STUDENT",
    "FACULTY",
    "TECHNICIAN",
    "ADMINISTRATOR",
  ]);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <p className="text-sm text-muted-foreground">Supabase not configured.</p>;

  const [
    { data: rules },
    { data: buildings },
    { count: locationCount },
    { data: issueRows },
    { data: departments },
    { data: workOrders },
    { data: preventiveSchedules },
    { data: preventiveLogs },
    { data: assets },
    { data: locations },
    { data: techMembers },
  ] = await Promise.all([
    supabase.from("maintenance_rules").select("*").eq("campus_id", session.campus.id).maybeSingle(),
    supabase
      .from("buildings")
      .select("id, code, name, building_type, map_x, map_y")
      .eq("campus_id", session.campus.id)
      .eq("is_active", true),
    supabase
      .from("locations")
      .select("id", { count: "exact", head: true })
      .eq("campus_id", session.campus.id)
      .eq("is_active", true),
    supabase
      .from("issues")
      .select(
        "id, reference_code, title, status, priority, building_id, location_id, asset_id, sla_due_at, resolved_at, closed_at, closure_type, created_at, buildings(name, code), locations(room_code, name), assets(asset_tag, name), issue_categories(slug, name)"
      )
      .eq("campus_id", session.campus.id)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase.from("departments").select("id, name, kind").eq("campus_id", session.campus.id),
    supabase
      .from("work_orders")
      .select("id, department_id, status, created_at, completed_at, issues(sla_due_at)")
      .eq("campus_id", session.campus.id),
    supabase
      .from("preventive_schedules")
      .select(
        "*, assets(id, asset_tag, name), locations(id, room_code, name), profiles:assigned_technician_id(id, full_name)"
      )
      .eq("campus_id", session.campus.id)
      .order("next_due_date", { ascending: true }),
    supabase
      .from("preventive_service_logs")
      .select("*, assets(asset_tag, name), profiles:performed_by(full_name)")
      .eq("campus_id", session.campus.id)
      .order("performed_at", { ascending: false })
      .limit(30),
    supabase
      .from("assets")
      .select("id, asset_tag, name")
      .eq("campus_id", session.campus.id)
      .neq("status", "DECOMMISSIONED")
      .order("asset_tag"),
    supabase
      .from("locations")
      .select("id, room_code, name")
      .eq("campus_id", session.campus.id)
      .eq("is_active", true)
      .order("room_code"),
    supabase
      .from("campus_memberships")
      .select("profiles:user_id!inner(id, full_name)")
      .eq("campus_id", session.campus.id)
      .eq("is_active", true)
      .eq("role", "TECHNICIAN"),
  ]);

  const mappedIssues: IntelligenceIssueRow[] = (issueRows ?? []).map((raw) => {
    const r = raw as unknown as {
      id: string;
      reference_code: string;
      title: string;
      status: IssueStatus;
      priority: IssuePriority;
      building_id: string;
      location_id: string | null;
      asset_id: string | null;
      sla_due_at: string | null;
      resolved_at: string | null;
      closed_at: string | null;
      closure_type: string | null;
      created_at: string;
      buildings?: { name: string; code: string } | null;
      locations?: { room_code: string; name: string } | null;
      assets?: { asset_tag: string; name: string } | null;
      issue_categories?: { slug: string; name: string } | null;
    };
    return {
      id: r.id,
      reference_code: r.reference_code,
      title: r.title,
      status: r.status,
      priority: r.priority,
      building_id: r.building_id,
      building_name: r.buildings?.name ?? "Building",
      building_code: r.buildings?.code ?? "BLD",
      location_id: r.location_id,
      location_label: r.locations ? `${r.locations.room_code} · ${r.locations.name}` : "Common Area",
      asset_id: r.asset_id,
      asset_tag: r.assets?.asset_tag ?? null,
      asset_name: r.assets?.name ?? null,
      category_slug: r.issue_categories?.slug ?? "general-infrastructure",
      category_name: r.issue_categories?.name ?? "General",
      sla_due_at: r.sla_due_at,
      resolved_at: r.resolved_at,
      closed_at: r.closed_at,
      closure_type: r.closure_type,
      created_at: r.created_at,
    };
  });

  const config = rules
    ? {
        minIssuesForScore: rules.min_issues_for_score,
        recurrenceWindowDays: rules.recurrence_window_days,
        recurrenceThreshold: rules.recurrence_threshold,
        weightUnresolved: Number(rules.health_weight_unresolved),
        weightSla: Number(rules.health_weight_sla),
        weightVerified: Number(rules.health_weight_verified),
        weightRecurrence: Number(rules.health_weight_recurrence),
      }
    : DEFAULT_HEALTH_CONFIG;

  const report = computeCampusHealthReport(mappedIssues, locationCount ?? 0, config);

  const isClosedLike = (s: IssueStatus) => s === "CLOSED" || s === "REJECTED" || s === "DUPLICATE";
  const hotspots: BuildingHotspot[] = (buildings ?? []).map((b) => {
    const bIssues = mappedIssues.filter((i) => i.building_id === b.id);
    const open = bIssues.filter((i) => !isClosedLike(i.status));
    const critHigh = open.filter((i) => i.priority === "CRITICAL" || i.priority === "HIGH");
    return {
      id: b.id,
      code: b.code,
      name: b.name,
      building_type: b.building_type,
      map_x: Number(b.map_x),
      map_y: Number(b.map_y),
      totalIssues: bIssues.length,
      openIssues: open.length,
      criticalOrHighOpen: critHigh.length,
    };
  });

  const now = new Date();
  const workloads: DepartmentWorkloadRow[] = (departments ?? [])
    .filter((d) => d.kind !== "ACADEMIC")
    .map((dept) => {
      const deptWos = (workOrders ?? []).filter((w) => w.department_id === dept.id);
      const active = deptWos.filter((w) =>
        ["PENDING_ACCEPTANCE", "ACCEPTED", "IN_PROGRESS"].includes(w.status)
      );
      const overdue = active.filter((w) => {
        const iss = (w as unknown as { issues?: { sla_due_at?: string | null } }).issues;
        return iss?.sla_due_at && new Date(iss.sla_due_at) < now;
      });
      const completed = deptWos.filter((w) => w.status === "COMPLETED" && w.completed_at);
      const durations = completed.map(
        (w) =>
          (new Date(w.completed_at!).getTime() - new Date(w.created_at).getTime()) /
          (1000 * 60 * 60)
      );
      const avgCompletionHours =
        durations.length > 0
          ? Number((durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(1))
          : null;

      return {
        departmentName: dept.name,
        kind: dept.kind,
        activeWorkOrders: active.length,
        overdueWorkOrders: overdue.length,
        completedWorkOrders: completed.length,
        avgCompletionHours,
      };
    });

  const todayIst = new Intl.DateTimeFormat("en-CA", {
    timeZone: session.campus.timezone || "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const technicians = (techMembers ?? [])
    .map((m) => (m as unknown as { profiles?: { id: string; full_name: string } | null }).profiles)
    .filter((p): p is { id: string; full_name: string } => Boolean(p));

  return (
    <IntelligenceClient
      role={session.role}
      report={report}
      hotspots={hotspots}
      workloads={workloads}
      preventiveSchedules={(preventiveSchedules ?? []) as unknown as PreventiveScheduleRow[]}
      preventiveLogs={(preventiveLogs ?? []) as unknown as PreventiveLogRow[]}
      assets={(assets ?? []) as Array<{ id: string; asset_tag: string; name: string }>}
      locations={(locations ?? []) as Array<{ id: string; room_code: string; name: string }>}
      technicians={session.role === "ADMINISTRATOR" ? technicians : []}
      todayIst={todayIst}
    />
  );
}

export default function IntelligencePage() {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] w-full" />}>
      <IntelligenceContent />
    </Suspense>
  );
}
