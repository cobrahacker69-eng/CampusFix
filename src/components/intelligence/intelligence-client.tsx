"use client";

import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Info,
  Repeat,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { CampusHealthReport } from "@/lib/intelligence/campus-health";
import { ISSUE_STATUS_META } from "@/lib/issues/constants";
import {
  PreventiveMaintenancePanel,
  type PreventiveLogRow,
  type PreventiveScheduleRow,
} from "@/components/intelligence/preventive-maintenance-panel";

export interface BuildingHotspot {
  id: string;
  code: string;
  name: string;
  building_type: string;
  map_x: number;
  map_y: number;
  totalIssues: number;
  openIssues: number;
  criticalOrHighOpen: number;
}

export interface DepartmentWorkloadRow {
  departmentName: string;
  kind: string;
  activeWorkOrders: number;
  overdueWorkOrders: number;
  completedWorkOrders: number;
  avgCompletionHours: number | null;
}

export function IntelligenceClient({
  role,
  report,
  hotspots,
  workloads,
  preventiveSchedules,
  preventiveLogs,
  assets,
  locations,
  technicians,
  todayIst,
}: {
  role: string;
  report: CampusHealthReport;
  hotspots: BuildingHotspot[];
  workloads: DepartmentWorkloadRow[];
  preventiveSchedules: PreventiveScheduleRow[];
  preventiveLogs: PreventiveLogRow[];
  assets: Array<{ id: string; asset_tag: string; name: string }>;
  locations: Array<{ id: string; room_code: string; name: string }>;
  technicians: Array<{ id: string; full_name: string }>;
  todayIst: string;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Campus Maintenance Intelligence</h1>
        <p className="text-sm text-muted-foreground">
          Transparent rule-based health scoring, recurring failure detection, department workload,
          and building hotspot mapping derived strictly from live database records.
        </p>
      </div>

      {/* A. Campus Health Score */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5 text-emerald-500" />
                Campus Health Score
              </CardTitle>
              <CardDescription>{report.explanation}</CardDescription>
            </div>
            <div className="flex items-center gap-3">
              {report.status === "INSUFFICIENT_DATA" ? (
                <Badge variant="warning">Insufficient Data</Badge>
              ) : (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-center">
                  <span className="text-2xl font-bold text-emerald-500">
                    {report.overallScore}
                  </span>
                  <span className="text-xs text-muted-foreground"> / 100</span>
                </div>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {report.status === "INSUFFICIENT_DATA" ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                CampusFix distinguishes insufficient reporting volume from healthy infrastructure.
                Current metrics below reflect available records ({report.metrics.totalIssuesInWindow}{" "}
                logged issues).
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  label: "Normalized Open Load (35%)",
                  score: report.components.unresolvedLoadScore,
                },
                {
                  label: "SLA Compliance (25%)",
                  score: report.components.slaComplianceScore,
                },
                {
                  label: "Verified Resolution Rate (25%)",
                  score: report.components.verifiedResolutionScore,
                },
                {
                  label: "Recurrence Stability (15%)",
                  score: report.components.recurrenceStabilityScore,
                },
              ].map((comp) => (
                <div key={comp.label} className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>{comp.label}</span>
                    <span className="font-mono font-bold text-emerald-500">{comp.score}/100</span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${comp.score}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* B. Recurring Issues */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Repeat className="h-4 w-4 text-amber-500" />
              Recurring Failure Detection ({report.recurringClusters.length})
            </CardTitle>
            <CardDescription>
              Assets or locations exceeding the configured recurrence threshold
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {report.recurringClusters.length === 0 ? (
              <div className="flex items-center gap-2 py-8 text-center text-sm text-muted-foreground justify-center">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                No recurring failure clusters detected in the active window.
              </div>
            ) : (
              report.recurringClusters.map((cluster) => (
                <div key={cluster.key} className="rounded-xl border border-border p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm">{cluster.label}</span>
                    <Badge variant="warning">{cluster.count} incidents</Badge>
                  </div>
                  <p className="mt-0.5 text-muted-foreground">
                    {cluster.sublabel} · Last reported{" "}
                    {new Date(cluster.lastReportedAt).toLocaleDateString()}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {cluster.issues.slice(0, 4).map((iss) => (
                      <Link
                        key={iss.id}
                        href={`/issues/${iss.id}`}
                        className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 font-mono text-[11px] hover:border-emerald-500"
                      >
                        {iss.reference_code} ({ISSUE_STATUS_META[iss.status].label})
                      </Link>
                    ))}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* C. Deterministic Recommendations */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-emerald-500" />
              Rule-Based Maintenance Recommendations ({report.recommendations.length})
            </CardTitle>
            <CardDescription>
              Deterministic operational rules—not trained AI predictions or probability claims
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {report.recommendations.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No rule triggers active based on current maintenance history.
              </p>
            ) : (
              report.recommendations.map((rec) => (
                <div key={rec.id} className="rounded-xl border border-border p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-emerald-500">{rec.ruleName}</span>
                    <Badge
                      variant={
                        rec.severity === "HIGH"
                          ? "danger"
                          : rec.severity === "ADVISORY"
                            ? "warning"
                            : "info"
                      }
                    >
                      {rec.severity}
                    </Badge>
                  </div>
                  <p className="mt-1 font-semibold text-sm">{rec.target}</p>
                  <p className="mt-1 text-muted-foreground">{rec.recommendation}</p>
                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                    Evidence: {rec.evidenceSummary}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* E. Maintenance Hotspots Schematic + D. Department Workload */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="h-4 w-4 text-emerald-500" />
                Campus Building Hotspots
              </CardTitle>
              <CardDescription>
                Live open-issue &amp; severity summary per building (sorted by active load)
              </CardDescription>
            </div>
            <Link
              href="/map"
              className="shrink-0 text-xs font-medium text-emerald-500 hover:underline"
            >
              Open Campus Map →
            </Link>
          </CardHeader>
          <CardContent>
            {hotspots.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No active buildings registered for this campus.
              </p>
            ) : (
              <div className="grid max-h-80 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {[...hotspots]
                  .sort(
                    (a, b) =>
                      b.criticalOrHighOpen - a.criticalOrHighOpen ||
                      b.openIssues - a.openIssues ||
                      a.code.localeCompare(b.code)
                  )
                  .map((b) => {
                    const severityColor =
                      b.criticalOrHighOpen >= 2
                        ? "border-red-500/60 bg-red-500/10"
                        : b.openIssues >= 1
                          ? "border-amber-500/60 bg-amber-500/10"
                          : "border-border bg-secondary/30";
                    return (
                      <Link
                        key={b.id}
                        href={`/issues?buildingId=${b.id}`}
                        className={`rounded-lg border p-3 text-xs transition-colors hover:border-emerald-500 ${severityColor}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-emerald-500">{b.code}</span>
                          <Badge
                            variant={
                              b.criticalOrHighOpen >= 2
                                ? "danger"
                                : b.openIssues >= 1
                                  ? "warning"
                                  : "secondary"
                            }
                          >
                            {b.openIssues} open
                          </Badge>
                        </div>
                        <p className="mt-1 truncate font-medium text-foreground">{b.name}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {b.criticalOrHighOpen} high/critical · {b.totalIssues} total
                        </p>
                      </Link>
                    );
                  })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wrench className="h-4 w-4 text-emerald-500" />
              Department Workload
            </CardTitle>
            <CardDescription>
              Measured work order distribution &amp; average completion time
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {workloads.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No department work orders recorded yet.
              </p>
            ) : (
              workloads.map((w) => (
                <div key={w.departmentName} className="rounded-lg border border-border p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">{w.departmentName}</span>
                    <Badge variant="secondary">{w.kind}</Badge>
                  </div>
                  <div className="mt-2 grid grid-cols-4 gap-2 text-center">
                    <div className="rounded bg-secondary/50 p-1.5">
                      <div className="font-bold">{w.activeWorkOrders}</div>
                      <div className="text-[10px] text-muted-foreground">Active</div>
                    </div>
                    <div className="rounded bg-secondary/50 p-1.5">
                      <div className="font-bold text-red-500">{w.overdueWorkOrders}</div>
                      <div className="text-[10px] text-muted-foreground">Overdue</div>
                    </div>
                    <div className="rounded bg-secondary/50 p-1.5">
                      <div className="font-bold text-emerald-500">{w.completedWorkOrders}</div>
                      <div className="text-[10px] text-muted-foreground">Done</div>
                    </div>
                    <div className="rounded bg-secondary/50 p-1.5">
                      <div className="font-bold">
                        {w.avgCompletionHours !== null ? `${w.avgCompletionHours}h` : "N/A"}
                      </div>
                      <div className="text-[10px] text-muted-foreground">Avg Time</div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <PreventiveMaintenancePanel
        role={role}
        initialSchedules={preventiveSchedules}
        initialLogs={preventiveLogs}
        assets={assets}
        locations={locations}
        technicians={technicians}
        todayIst={todayIst}
      />
    </div>
  );
}
