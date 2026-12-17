import type { IssuePriority, IssueStatus } from "@/types/domain";

export interface HealthScoreConfig {
  minIssuesForScore: number;
  recurrenceWindowDays: number;
  recurrenceThreshold: number;
  weightUnresolved: number;
  weightSla: number;
  weightVerified: number;
  weightRecurrence: number;
}

export const DEFAULT_HEALTH_CONFIG: HealthScoreConfig = {
  minIssuesForScore: 5,
  recurrenceWindowDays: 90,
  recurrenceThreshold: 3,
  weightUnresolved: 0.35,
  weightSla: 0.25,
  weightVerified: 0.25,
  weightRecurrence: 0.15,
};

export interface IntelligenceIssueRow {
  id: string;
  reference_code: string;
  title: string;
  status: IssueStatus;
  priority: IssuePriority;
  building_id: string;
  building_name: string;
  building_code: string;
  location_id: string | null;
  location_label: string;
  asset_id: string | null;
  asset_tag: string | null;
  asset_name: string | null;
  category_slug: string;
  category_name: string;
  sla_due_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  closure_type: string | null;
  created_at: string;
}

export interface RecurringCluster {
  key: string;
  kind: "ASSET" | "LOCATION_CATEGORY";
  label: string;
  sublabel: string;
  count: number;
  lastReportedAt: string;
  categorySlug: string;
  issues: Array<{ id: string; reference_code: string; title: string; status: IssueStatus }>;
}

export interface MaintenanceRecommendation {
  id: string;
  ruleName: string;
  severity: "INFO" | "ADVISORY" | "HIGH";
  target: string;
  recommendation: string;
  evidenceSummary: string;
}

export interface CampusHealthReport {
  status: "COMPUTED" | "INSUFFICIENT_DATA";
  overallScore: number | null;
  components: {
    unresolvedLoadScore: number;
    slaComplianceScore: number;
    verifiedResolutionScore: number;
    recurrenceStabilityScore: number;
  };
  metrics: {
    totalIssuesInWindow: number;
    openIssues: number;
    overdueOpenIssues: number;
    verifiedClosureRate: number | null;
    avgResolutionHours: number | null;
    medianResolutionHours: number | null;
    recurringClusterCount: number;
  };
  recurringClusters: RecurringCluster[];
  recommendations: MaintenanceRecommendation[];
  explanation: string;
}

const SEVERITY_WEIGHT: Record<IssuePriority, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 4,
  CRITICAL: 7,
};

export function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(1));
  }
  return Number(sorted[mid].toFixed(1));
}

export function computeCampusHealthReport(
  issues: IntelligenceIssueRow[],
  totalTrackedLocations: number,
  config: HealthScoreConfig = DEFAULT_HEALTH_CONFIG,
  now = new Date()
): CampusHealthReport {
  const isClosedLike = (s: IssueStatus) => s === "CLOSED" || s === "REJECTED" || s === "DUPLICATE";
  const openIssuesList = issues.filter((i) => !isClosedLike(i.status));
  const overdueOpenList = openIssuesList.filter(
    (i) => i.sla_due_at && new Date(i.sla_due_at) < now
  );

  // Resolution times
  const resolutionHours = issues
    .filter((i) => i.resolved_at)
    .map(
      (i) =>
        (new Date(i.resolved_at!).getTime() - new Date(i.created_at).getTime()) /
        (1000 * 60 * 60)
    )
    .filter((h) => h >= 0);

  const avgResolutionHours =
    resolutionHours.length > 0
      ? Number((resolutionHours.reduce((a, b) => a + b, 0) / resolutionHours.length).toFixed(1))
      : null;
  const medianResolutionHours = computeMedian(resolutionHours);

  // Verified resolution performance
  const closedIssues = issues.filter((i) => i.status === "CLOSED" || i.status === "REOPENED");
  const verifiedClosures = issues.filter(
    (i) => i.status === "CLOSED" && i.closure_type === "VERIFIED_BY_REPORTER"
  );
  const verifiedClosureRate =
    closedIssues.length > 0
      ? Math.round((verifiedClosures.length / closedIssues.length) * 100)
      : null;

  // Recurrence detection within recurrenceWindowDays
  const windowCutoff = new Date(
    now.getTime() - config.recurrenceWindowDays * 24 * 60 * 60 * 1000
  );
  const recentForRecurrence = issues.filter(
    (i) => i.status !== "DUPLICATE" && i.status !== "REJECTED" && new Date(i.created_at) >= windowCutoff
  );

  const assetGroups = new Map<string, IntelligenceIssueRow[]>();
  const locCatGroups = new Map<string, IntelligenceIssueRow[]>();

  for (const row of recentForRecurrence) {
    if (row.asset_id) {
      const list = assetGroups.get(row.asset_id) ?? [];
      list.push(row);
      assetGroups.set(row.asset_id, list);
    }
    if (row.location_id) {
      const key = `${row.location_id}::${row.category_slug}`;
      const list = locCatGroups.get(key) ?? [];
      list.push(row);
      locCatGroups.set(key, list);
    }
  }

  const recurringClusters: RecurringCluster[] = [];
  for (const [assetId, group] of assetGroups.entries()) {
    if (group.length >= config.recurrenceThreshold) {
      const sorted = [...group].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      recurringClusters.push({
        key: `asset:${assetId}`,
        kind: "ASSET",
        label: `${sorted[0].asset_tag ?? "Asset"} · ${sorted[0].asset_name ?? "Equipment"}`,
        sublabel: `${sorted[0].building_name} · ${sorted[0].location_label}`,
        count: sorted.length,
        lastReportedAt: sorted[0].created_at,
        categorySlug: sorted[0].category_slug,
        issues: sorted.map((s) => ({
          id: s.id,
          reference_code: s.reference_code,
          title: s.title,
          status: s.status,
        })),
      });
    }
  }

  for (const [key, group] of locCatGroups.entries()) {
    if (group.length >= config.recurrenceThreshold) {
      const sorted = [...group].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      recurringClusters.push({
        key: `loc:${key}`,
        kind: "LOCATION_CATEGORY",
        label: `${sorted[0].location_label} — ${sorted[0].category_name}`,
        sublabel: sorted[0].building_name,
        count: sorted.length,
        lastReportedAt: sorted[0].created_at,
        categorySlug: sorted[0].category_slug,
        issues: sorted.map((s) => ({
          id: s.id,
          reference_code: s.reference_code,
          title: s.title,
          status: s.status,
        })),
      });
    }
  }

  recurringClusters.sort((a, b) => b.count - a.count);

  // Deterministic Rule-Based Recommendations
  const recommendations: MaintenanceRecommendation[] = [];
  for (const cluster of recurringClusters) {
    if (cluster.kind === "ASSET") {
      recommendations.push({
        id: `rec-${cluster.key}`,
        ruleName: "Rule: Repeated Asset Failure Threshold",
        severity: cluster.count >= 5 ? "HIGH" : "ADVISORY",
        target: cluster.label,
        recommendation:
          "Evaluate full component refurbishment or capital replacement instead of repeated spot repairs.",
        evidenceSummary: `${cluster.count} logged issues in the last ${config.recurrenceWindowDays} days.`,
      });
    } else if (cluster.categorySlug === "electrical") {
      recommendations.push({
        id: `rec-${cluster.key}`,
        ruleName: "Rule: Repeated Electrical Fault Pattern",
        severity: "HIGH",
        target: cluster.label,
        recommendation:
          "Schedule a licensed electrical load & circuit integrity inspection for this zone.",
        evidenceSummary: `${cluster.count} electrical tickets at ${cluster.label}.`,
      });
    } else if (cluster.categorySlug === "plumbing" || cluster.categorySlug === "water-supply") {
      recommendations.push({
        id: `rec-${cluster.key}`,
        ruleName: "Rule: Repeated Plumbing / Water Disruption",
        severity: "ADVISORY",
        target: cluster.label,
        recommendation:
          "Investigate underlying riser pressure, valve seals, or drainage line obstruction.",
        evidenceSummary: `${cluster.count} plumbing/water complaints within ${config.recurrenceWindowDays} days.`,
      });
    } else {
      recommendations.push({
        id: `rec-${cluster.key}`,
        ruleName: "Rule: Recurring Zone Complaint",
        severity: "INFO",
        target: cluster.label,
        recommendation:
          "Conduct preventive inspection of room fixtures and standard operating checks.",
        evidenceSummary: `${cluster.count} related tickets recorded.`,
      });
    }
  }

  if (openIssuesList.length >= 4 && overdueOpenList.length / openIssuesList.length >= 0.25) {
    recommendations.push({
      id: "rec-overdue-workload",
      ruleName: "Rule: Elevated Overdue Backlog Ratio",
      severity: "HIGH",
      target: "Campus Maintenance Operations",
      recommendation:
        "Review technician capacity allocation and dispatch bottlenecks; >=25% of open tickets exceed target SLA.",
      evidenceSummary: `${overdueOpenList.length} of ${openIssuesList.length} open issues are past SLA due time.`,
    });
  }

  // Component scores (0-100)
  const normBase = Math.max(5, totalTrackedLocations);
  const weightedOpen = openIssuesList.reduce(
    (sum, i) => sum + SEVERITY_WEIGHT[i.priority],
    0
  );
  const openLoadPerLocation = weightedOpen / normBase;
  const unresolvedLoadScore = Math.max(0, Math.round(100 - openLoadPerLocation * 22));

  const slaEligible = issues.filter((i) => i.sla_due_at);
  const slaBreached = slaEligible.filter((i) => {
    const end = i.resolved_at ? new Date(i.resolved_at) : now;
    return !isClosedLike(i.status)
      ? new Date(i.sla_due_at!) < now
      : i.resolved_at !== null && end > new Date(i.sla_due_at!);
  });
  const slaComplianceScore =
    slaEligible.length > 0
      ? Math.max(0, Math.round(((slaEligible.length - slaBreached.length) / slaEligible.length) * 100))
      : 100;

  const verifiedResolutionScore = verifiedClosureRate ?? 100;
  const recurrencePenalty = recurringClusters.length * 14;
  const recurrenceStabilityScore = Math.max(0, Math.min(100, 100 - recurrencePenalty));

  const insufficient = issues.length < config.minIssuesForScore || totalTrackedLocations === 0;
  const overallScore = insufficient
    ? null
    : Math.round(
        unresolvedLoadScore * config.weightUnresolved +
          slaComplianceScore * config.weightSla +
          verifiedResolutionScore * config.weightVerified +
          recurrenceStabilityScore * config.weightRecurrence
      );

  return {
    status: insufficient ? "INSUFFICIENT_DATA" : "COMPUTED",
    overallScore,
    components: {
      unresolvedLoadScore,
      slaComplianceScore,
      verifiedResolutionScore,
      recurrenceStabilityScore,
    },
    metrics: {
      totalIssuesInWindow: issues.length,
      openIssues: openIssuesList.length,
      overdueOpenIssues: overdueOpenList.length,
      verifiedClosureRate,
      avgResolutionHours,
      medianResolutionHours,
      recurringClusterCount: recurringClusters.length,
    },
    recurringClusters,
    recommendations,
    explanation: insufficient
      ? `At least ${config.minIssuesForScore} historical issues and 1 tracked location are required before computing a reliable Campus Health Score (currently ${issues.length} issue(s)).`
      : `Weighted score: ${Math.round(config.weightUnresolved * 100)}% normalized unresolved severity load + ${Math.round(config.weightSla * 100)}% SLA compliance + ${Math.round(config.weightVerified * 100)}% verified resolution rate + ${Math.round(config.weightRecurrence * 100)}% recurrence stability.`,
  };
}
