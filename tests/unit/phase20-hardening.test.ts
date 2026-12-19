import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getTrustedServerOrigin } from "@/lib/auth/origin";

describe("Phase 20 hardening & isolation invariants", () => {
  it("rejects arbitrary wildcard *.vercel.app forwarded hosts and allows explicit trusted hosts", () => {
    const evilReq = new Request("http://localhost:3000/auth/callback", {
      headers: { "x-forwarded-host": "evil-attacker.vercel.app", "x-forwarded-proto": "https" },
    });
    expect(getTrustedServerOrigin(evilReq)).toBe("http://localhost:3000");

    const prodReq = new Request("http://localhost:3000/auth/callback", {
      headers: { "x-forwarded-host": "campus-fix-pied.vercel.app", "x-forwarded-proto": "https" },
    });
    expect(getTrustedServerOrigin(prodReq)).toBe("https://campus-fix-pied.vercel.app");
  });

  it("strips raw workOrders and internal comments from reporter responses in GET /api/issues/[id]", () => {
    const route = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/issues/[id]/route.ts"),
      "utf8"
    );
    expect(route).toContain("workOrders: isStaff ? (workOrders ?? []) : []");
    expect(route).toContain("reporterRepairSummary");
    expect(route).toContain("!c.is_internal");
    expect(route).toContain('isOwner && issue.status === "CLOSED"');
  });

  it("uses Administrator verification wording and avoids fabricated rate-limit countdowns", () => {
    const woClient = fs.readFileSync(
      path.join(process.cwd(), "src/components/work-orders/work-orders-client.tsx"),
      "utf8"
    );
    const authPanel = fs.readFileSync(
      path.join(process.cwd(), "src/components/auth/auth-panel.tsx"),
      "utf8"
    );
    expect(woClient).not.toContain("before notifying the reporter");
    expect(woClient).toContain("Administrator verification");
    expect(authPanel).not.toContain("2 emails/hour");
    expect(authPanel).not.toContain("Retry available in");
  });
});
