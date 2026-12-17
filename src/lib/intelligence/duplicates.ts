import { normalizeIssueText } from "@/lib/security/sanitize";

export interface DuplicateCandidate {
  id: string;
  reference_code: string;
  title: string;
  building_id: string;
  location_id: string | null;
  asset_id: string | null;
  category_id: string;
  normalized_text: string;
  status: string;
  priority: string;
  confirmation_count: number;
  is_privacy_restricted: boolean;
  created_at: string;
}

export function tokenJaccardSimilarity(a: string, b: string): number {
  const tokensA = new Set(normalizeIssueText(a).split(" ").filter((t) => t.length >= 2));
  const tokensB = new Set(normalizeIssueText(b).split(" ").filter((t) => t.length >= 2));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function scoreDuplicateCandidate(
  query: {
    buildingId: string;
    locationId?: string | null;
    assetId?: string | null;
    categoryId: string;
    text: string;
  },
  candidate: DuplicateCandidate
): number {
  let score = 0;
  if (query.assetId && candidate.asset_id === query.assetId) score += 0.45;
  if (query.locationId && candidate.location_id === query.locationId) score += 0.3;
  if (candidate.building_id === query.buildingId && candidate.category_id === query.categoryId) {
    score += 0.2;
  }
  score += Math.min(0.45, tokenJaccardSimilarity(query.text, candidate.normalized_text) * 0.6);
  return Number(Math.min(1, score).toFixed(3));
}
