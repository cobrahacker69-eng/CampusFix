/**
 * Security & sanitization utilities shared across server and client boundaries.
 */

const FORMULA_PREFIXES = ["=", "+", "-", "@", "\t", "\r"];

/**
 * Validates and normalizes redirect targets to prevent open-redirect vulnerabilities.
 * Only permits relative paths starting with a single `/`.
 */
export function sanitizeNextPath(rawPath: string | null | undefined, fallback = "/dashboard"): string {
  if (!rawPath || typeof rawPath !== "string") {
    return fallback;
  }
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  // Reject control characters or scheme injection tricks
  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel DDE & formula execution)
 * and properly quotes RFC 4180 CSV cells.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  let text = String(value);
  if (text.length > 0 && FORMULA_PREFIXES.some((prefix) => text.startsWith(prefix))) {
    text = `'${text}`;
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Normalizes free text for duplicate similarity comparisons.
 */
export function normalizeIssueText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Sanitizes uploaded filenames so storage keys never include path traversal or unsafe characters.
 */
export function sanitizeFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? "upload";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  return cleaned || "upload";
}
