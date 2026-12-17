import { describe, expect, it } from "vitest";
import {
  escapeCsvCell,
  normalizeIssueText,
  sanitizeFilename,
  sanitizeNextPath,
} from "@/lib/security/sanitize";

describe("security sanitization helpers", () => {
  it("allows safe relative next paths and rejects open redirects", () => {
    expect(sanitizeNextPath("/dashboard")).toBe("/dashboard");
    expect(sanitizeNextPath("/report/qr/loc-101?src=qr")).toBe("/report/qr/loc-101?src=qr");
    expect(sanitizeNextPath("https://evil.example/phish")).toBe("/dashboard");
    expect(sanitizeNextPath("//evil.example")).toBe("/dashboard");
    expect(sanitizeNextPath("/\\evil.example")).toBe("/dashboard");
    expect(sanitizeNextPath(null)).toBe("/dashboard");
  });

  it("neutralizes spreadsheet formula injection in CSV exports", () => {
    expect(escapeCsvCell("=CMD('calc')")).toBe("'=CMD('calc')");
    expect(escapeCsvCell("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    expect(escapeCsvCell("-1+1")).toBe("'-1+1");
    expect(escapeCsvCell("@import")).toBe("'@import");
    expect(escapeCsvCell('Room "101", Block A')).toBe('"Room ""101"", Block A"');
    expect(escapeCsvCell(null)).toBe("");
  });

  it("normalizes issue text for duplicate matching", () => {
    expect(normalizeIssueText("  Broken! Projector in Room-204? ")).toBe(
      "broken projector in room 204"
    );
  });

  it("sanitizes filenames against path traversal", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFilename("photo 1 (final).png")).toBe("photo_1__final_.png");
  });
});
