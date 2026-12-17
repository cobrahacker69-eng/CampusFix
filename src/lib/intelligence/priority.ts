import type { IssuePriority } from "@/types/domain";

const PRIORITY_RANK: Record<IssuePriority, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
};

const RANK_TO_PRIORITY: Record<number, IssuePriority> = {
  1: "LOW",
  2: "MEDIUM",
  3: "HIGH",
  4: "CRITICAL",
};

const CRITICAL_SAFETY_TERMS = [
  "spark",
  "sparks",
  "smoke",
  "burning",
  "exposed wire",
  "live wire",
  "electric shock",
  "short circuit",
  "gas leak",
  "chemical spill",
  "fume hood",
  "fire",
  "trapped",
  "elevator stuck",
  "collapse",
];

const HIGH_DISRUPTION_TERMS = [
  "flood",
  "flooding",
  "burst pipe",
  "no water",
  "power outage",
  "blackout",
  "sewage",
  "overflow",
  "broken lock",
  "ramp blocked",
  "network down",
];

export interface PriorityEvaluationInput {
  title: string;
  description: string;
  categoryName: string;
  baseSafetyRisk: number; // 1..5
  isSafetySensitive: boolean;
  categorySafetyGuidance?: string | null;
  locationCriticality: IssuePriority;
  assetCriticality?: IssuePriority | null;
  userUrgency: IssuePriority;
  confirmationCount: number;
  hoursUnresolved?: number;
  slaTargetHours?: number;
}

export interface PriorityEvaluationResult {
  recommendedPriority: IssuePriority;
  reasons: string[];
  safetyFlagged: boolean;
  safetyGuidance: string | null;
  isOverdue: boolean;
}

export function evaluateIssuePriority(input: PriorityEvaluationInput): PriorityEvaluationResult {
  const combined = `${input.title} ${input.description}`.toLowerCase();
  const reasons: string[] = [];

  let safetyScore = input.baseSafetyRisk >= 4 || input.isSafetySensitive ? 3 : 1;
  let safetyFlagged = input.isSafetySensitive || input.baseSafetyRisk >= 4;

  const matchedCritical = CRITICAL_SAFETY_TERMS.filter((term) => combined.includes(term));
  if (matchedCritical.length > 0) {
    safetyScore = 4;
    safetyFlagged = true;
    reasons.push(`Safety hazard indicator detected (${matchedCritical.slice(0, 2).join(", ")}).`);
  }

  const matchedHigh = HIGH_DISRUPTION_TERMS.filter((term) => combined.includes(term));
  let operationalRank = PRIORITY_RANK[input.userUrgency];

  if (matchedHigh.length > 0) {
    operationalRank = Math.max(operationalRank, 3);
    reasons.push(`High service disruption keyword (${matchedHigh[0]}).`);
  }

  if (input.locationCriticality === "CRITICAL" || input.assetCriticality === "CRITICAL") {
    operationalRank = Math.max(operationalRank, 3);
    reasons.push("Located in or linked to a critical campus facility or asset.");
  } else if (input.locationCriticality === "HIGH" || input.assetCriticality === "HIGH") {
    operationalRank = Math.max(operationalRank, 2);
    reasons.push("Affects a high-utilization academic, lab, or utility space.");
  }

  if (input.baseSafetyRisk >= 5) {
    operationalRank = Math.max(operationalRank, 4);
    reasons.push(`Category "${input.categoryName}" carries elevated safety risk.`);
  } else if (input.baseSafetyRisk >= 3) {
    operationalRank = Math.max(operationalRank, 2);
    reasons.push(`Category "${input.categoryName}" impacts essential campus utilities.`);
  }

  // Community confirmations escalate non-safety operational priority, never downgrade safety
  if (input.confirmationCount >= 10) {
    operationalRank = Math.max(operationalRank, 4);
    reasons.push(`${input.confirmationCount} distinct campus users confirmed this issue.`);
  } else if (input.confirmationCount >= 4) {
    operationalRank = Math.max(operationalRank, 3);
    reasons.push(`${input.confirmationCount} campus users confirmed shared impact.`);
  } else if (input.confirmationCount >= 2) {
    operationalRank = Math.max(operationalRank, 2);
    reasons.push(`${input.confirmationCount} users reported/confirmed this disruption.`);
  }

  const slaHours = input.slaTargetHours ?? 48;
  const hoursOpen = input.hoursUnresolved ?? 0;
  const isOverdue = hoursOpen > slaHours;

  if (isOverdue) {
    operationalRank = Math.min(4, Math.max(operationalRank, 3) + (hoursOpen > slaHours * 2 ? 1 : 0));
    reasons.push(`Unresolved beyond ${slaHours}h service target (${Math.round(hoursOpen)}h open).`);
  }

  // Safety severity strictly acts as a floor and cannot be lowered by low user urgency or confirmations
  const finalRank = Math.min(4, Math.max(operationalRank, safetyScore));
  const recommendedPriority = RANK_TO_PRIORITY[finalRank] ?? "MEDIUM";

  if (reasons.length === 0) {
    reasons.push(`Baseline priority derived from ${input.categoryName} (${input.userUrgency} user urgency).`);
  }

  const safetyGuidance = safetyFlagged
    ? [
        input.categorySafetyGuidance,
        "CampusFix is NOT a continuously monitored emergency response service. If there is immediate danger to life, fire, sparking equipment, or chemical release, evacuate and call Campus Security immediately.",
      ]
        .filter(Boolean)
        .join(" ")
    : null;

  return {
    recommendedPriority,
    reasons,
    safetyFlagged,
    safetyGuidance,
    isOverdue,
  };
}
