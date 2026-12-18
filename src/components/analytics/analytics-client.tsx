"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/primitives";
import { computeMedian } from "@/lib/intelligence/campus-health";
import type { Building, IssueCategory, IssueStatus } from "@/types/domain";

const AnalyticsCharts = dynamic(
  () => import("@/components/analytics/analytics-charts").then((m) => m.AnalyticsCharts),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-80" />
        <Skeleton className="h-80" />
      </div>
    ),
  }
);

export interface AnalyticsIssueRow {
  id: string;
  status: IssueStatus;
  priority: string;
  building_id: string;
  category_id: string;
  sla_due_at: string | null;
  resolved_at: string | null;
  closure_type: string | null;
  created_at: string;
  buildingName: string;
  categoryName: string;
}

export function AnalyticsClient({
  issues,
  buildings,
  categories,
  generatedAtIso,
}: {
  issues: AnalyticsIssueRow[];
  buildings: Building[];
  categories: IssueCategory[];
  generatedAtIso: string;
}) {
  const [days, setDays] = React.useState<string>("30");
  const [buildingId, setBuildingId] = React.useState<string>("");
  const [categoryId, setCategoryId] = React.useState<string>("");
  const nowMs = React.useMemo(() => new Date(generatedAtIso).getTime(), [generatedAtIso]);

  const filtered = React.useMemo(() => {
    const daysNum = Number(days);
    return issues.filter((i) => {
      if (days !== "all" && daysNum > 0) {
        if (nowMs - new Date(i.created_at).getTime() > daysNum * 24 * 60 * 60 * 1000) return false;
      }
      if (buildingId && i.building_id !== buildingId) return false;
      if (categoryId && i.category_id !== categoryId) return false;
      return true;
    });
  }, [issues, days, buildingId, categoryId, nowMs]);

  const byCategory = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const i of filtered) map.set(i.categoryName, (map.get(i.categoryName) ?? 0) + 1);
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [filtered]);

  const byBuilding = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const i of filtered) map.set(i.buildingName, (map.get(i.buildingName) ?? 0) + 1);
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [filtered]);

  const byStatus = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const i of filtered) {
      const label = i.status.replace(/_/g, " ");
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [filtered]);

  const dailyTrend = React.useMemo(() => {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const map = new Map<string, number>();
    for (const i of filtered) {
      const day = fmt.format(new Date(i.created_at));
      map.set(day, (map.get(day) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, reports]) => ({ date, reports }));
  }, [filtered]);

  const resolutionDurations = filtered
    .filter((i) => i.resolved_at)
    .map(
      (i) =>
        (new Date(i.resolved_at!).getTime() - new Date(i.created_at).getTime()) /
        (1000 * 60 * 60)
    )
    .filter((h) => h >= 0);

  const avgRes =
    resolutionDurations.length > 0
      ? (resolutionDurations.reduce((a, b) => a + b, 0) / resolutionDurations.length).toFixed(1)
      : null;
  const medianRes = computeMedian(resolutionDurations);

  const closedIssues = filtered.filter((i) => i.status === "CLOSED");
  const verifiedClosures = closedIssues.filter((i) => i.closure_type === "VERIFIED_BY_REPORTER");
  const verifiedRate =
    closedIssues.length > 0
      ? Math.round((verifiedClosures.length / closedIssues.length) * 100)
      : null;

  const overdueOpen = filtered.filter(
    (i) =>
      !["CLOSED", "REJECTED", "DUPLICATE"].includes(i.status) &&
      i.sla_due_at &&
      new Date(i.sla_due_at).getTime() < nowMs
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Analytics &amp; Operational Reports</h1>
          <p className="text-sm text-muted-foreground">
            Real database-derived charts, metric definitions, formula-safe CSV export, and printable
            summaries.
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <a
            href={`/api/analytics/export?days=${days === "all" ? 0 : days}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium hover:bg-secondary"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print Report
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="no-print">
        <CardContent className="grid grid-cols-1 gap-3 pt-5 sm:grid-cols-3">
          <Select value={days} onChange={(e) => setDays(e.target.value)} aria-label="Date range">
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="all">All recorded history</option>
          </Select>
          <Select
            value={buildingId}
            onChange={(e) => setBuildingId(e.target.value)}
            aria-label="Filter building"
          >
            <option value="">All Buildings</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.name}
              </option>
            ))}
          </Select>
          <Select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            aria-label="Filter category"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — {c.subcategory}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {/* Documented Metric Definitions */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Filtered Issue Volume</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{filtered.length}</div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Denominator: all permitted issues in selected window
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Avg / Median Resolution Time
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {avgRes !== null ? `${avgRes}h / ${medianRes}h` : "N/A"}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Calculated over {resolutionDurations.length} resolved ticket(s) (created → resolved)
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Verified Resolution Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {verifiedRate !== null ? `${verifiedRate}%` : "N/A"}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {verifiedClosures.length} reporter-verified / {closedIssues.length} closed issues
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">Overdue Open Issues</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-500">{overdueOpen}</div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Active tickets where current time exceeds category SLA target
            </p>
          </CardContent>
        </Card>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center text-sm text-muted-foreground">
            Insufficient data for the selected filters. Submit maintenance reports or broaden the
            date range to populate charts.
          </CardContent>
        </Card>
      ) : (
        <AnalyticsCharts
          byCategory={byCategory}
          byBuilding={byBuilding}
          byStatus={byStatus}
          dailyTrend={dailyTrend}
        />
      )}
    </div>
  );
}
