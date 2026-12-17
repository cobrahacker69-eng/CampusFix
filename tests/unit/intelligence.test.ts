import { describe, expect, it } from "vitest";
import { evaluateIssuePriority } from "@/lib/intelligence/priority";
import { scoreDuplicateCandidate } from "@/lib/intelligence/duplicates";

describe("smart priority & safety engine", () => {
  it("flags safety hazards as CRITICAL even if user urgency is LOW and confirmations=1", () => {
    const res = evaluateIssuePriority({
      title: "Exposed wire with sparks in distribution panel",
      description: "Sparking observed near corridor switchboard.",
      categoryName: "Electrical",
      baseSafetyRisk: 5,
      isSafetySensitive: true,
      categorySafetyGuidance: "Stay clear of exposed wiring.",
      locationCriticality: "MEDIUM",
      userUrgency: "LOW",
      confirmationCount: 1,
    });

    expect(res.recommendedPriority).toBe("CRITICAL");
    expect(res.safetyFlagged).toBe(true);
    expect(res.safetyGuidance).toContain("NOT a continuously monitored emergency response service");
  });

  it("escalates operational priority when multiple users confirm an issue", () => {
    const res = evaluateIssuePriority({
      title: "Classroom projector lamp dim",
      description: "Hard to read slides in room 204.",
      categoryName: "Classroom Equipment",
      baseSafetyRisk: 1,
      isSafetySensitive: false,
      locationCriticality: "MEDIUM",
      userUrgency: "LOW",
      confirmationCount: 6,
    });

    expect(res.recommendedPriority).toBe("HIGH");
    expect(res.safetyFlagged).toBe(false);
  });
});

describe("duplicate scoring engine", () => {
  it("scores exact asset + location + similar text highly", () => {
    const score = scoreDuplicateCandidate(
      {
        buildingId: "b1",
        locationId: "l1",
        assetId: "a1",
        categoryId: "c1",
        text: "projector lamp flickering lecture hall 204",
      },
      {
        id: "i1",
        reference_code: "CF-2026-1001",
        title: "Projector flickering in Lecture Hall 204",
        building_id: "b1",
        location_id: "l1",
        asset_id: "a1",
        category_id: "c1",
        normalized_text: "projector flickering lecture hall 204 no signal",
        status: "SUBMITTED",
        priority: "MEDIUM",
        confirmation_count: 2,
        is_privacy_restricted: false,
        created_at: new Date().toISOString(),
      }
    );

    expect(score).toBeGreaterThan(0.9);
  });
});
