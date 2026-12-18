import crypto from "node:crypto";

export function verifyCronSecret(providedHeader: string | null, expectedSecret: string | undefined): boolean {
  if (!expectedSecret || !providedHeader) return false;
  const cleaned = providedHeader.startsWith("Bearer ")
    ? providedHeader.slice(7).trim()
    : providedHeader.trim();
  const a = Buffer.from(cleaned, "utf8");
  const b = Buffer.from(expectedSecret, "utf8");
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}
