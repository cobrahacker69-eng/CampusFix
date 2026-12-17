import { describe, expect, it } from "vitest";
import {
  computeCampusHealthReport,
  computeMedian,
  type IntelligenceIssueRow,
} from "@/lib/intelligence/campus-health";

function makeIssue(overrides: Partial<IntelligenceIssueRow>): IntelligenceIssueRow {
  return {
    id: crypto.randomUUID(),
    reference_code: "CF-2026-1001",
    title: "Test issue",
    status: "SUBMITTED",
    priority: "MEDIUM",
    building_id: "b1",
    building_name: "Engineering Block",
    building_code: "ENG-A",
    location_id: "l1",
    location_label: "ENG-204",
    asset_id: null,
    asset_tag: null,
    asset_name: null,
    category_slug: "electrical",
    category_name: "Electrical",
    sla_due_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    resolved_at: null,
    closed_at: null,
    closure_type: null,
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

describe("campus health & recurrence intelligence engine", () => {
  it("reports INSUFFICIENT_DATA rather than fabricating a 100 score when data is sparse", () => {
    const report = computeCampusHealthReport([makeIssue({})], 8);
    expect(report.status).toBe("INSUFFICIENT_DATA");
    expect(report.overallScore).toBeNull();
  });

  it("computes transparent score, recurring clusters, and rule-based recommendations", () => {
    const issues = [
      makeIssue({ asset_id: "a1", asset_tag: "AST-1", asset_name: "Projector", category_slug: "classroom-equipment" }),
      makeIssue({ asset_id: "a1", asset_tag: "AST-1", asset_name: "Projector", category_slug: "classroom-equipment" }),
      makeIssue({ asset_id: "a1", asset_tag: "AST-1", asset_name: "Projector", category_slug: "classroom-equipment" }),
      makeIssue({
        status: "CLOSED",
        closure_type: "VERIFIED_BY_REPORTER",
        resolved_at: new Date(Date.now() + 3600 * 1000).toISOString(),
      }),
      makeIssue({
        status: "CLOSED",
        closure_type: "VERIFIED_BY_REPORTER",
        resolved_at: new Date(Date.now() + 7200 * 1000).toISOString(),
      }),
    ];

    const report = computeCampusHealthReport(issues, 10);
    expect(report.status).toBe("COMPUTED");
    expect(report.overallScore).toBeGreaterThanOrEqual(0);
    expect(report.overallScore).toBeLessThanOrEqual(100);
    expect(report.recurringClusters.length).toBeGreaterThanOrEqual(1);
    expect(report.recommendations.some((r) => r.ruleName.includes("Asset Failure"))).toBe(true);
  });

  it("computes accurate medians", () => {
    expect(computeMedian([])).toBeNull();
    expect(computeMedian([2, 10, 4])).toBe(4);
    expect(computeMedian([2, 4, 6, 8])).toBe(5);
  });
});
