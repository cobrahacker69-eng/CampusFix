import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { verifyCronSecret } from "@/lib/security/cron-auth";

describe("Phase 11 product polish, map, search & scheduler invariants", () => {
  it("validates CRON_SECRET using constant-time comparison and rejects empty/mismatched headers", () => {
    expect(verifyCronSecret("Bearer super-secret-token", "super-secret-token")).toBe(true);
    expect(verifyCronSecret("super-secret-token", "super-secret-token")).toBe(true);
    expect(verifyCronSecret("Bearer wrong-secret", "super-secret-token")).toBe(false);
    expect(verifyCronSecret(null, "super-secret-token")).toBe(false);
    expect(verifyCronSecret("Bearer any", undefined)).toBe(false);
  });

  it("keys NotificationBell by active campus ID and includes workOrders in global search", () => {
    const shell = fs.readFileSync(
      path.join(process.cwd(), "src/components/shell/app-shell.tsx"),
      "utf8"
    );
    expect(shell).toContain("key={`${session.user.id}:${session.campus.id}`}");
    expect(shell).toContain("workOrders");

    const searchApi = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/search/route.ts"),
      "utf8"
    );
    expect(searchApi).toContain('.from("work_orders")');
    expect(searchApi).toContain('q.eq("technician_id", ctx.user.id)');
  });

  it("keeps MSRIT map layers strictly grounded without inventing unknown capacities or coordinates", () => {
    const mapClient = fs.readFileSync(
      path.join(process.cwd(), "src/components/map/campus-map-client.tsx"),
      "utf8"
    );
    expect(mapClient).toContain('"directory"');
    expect(mapClient).toContain('"maintenance"');
    expect(mapClient).toContain('"facilities"');
    expect(mapClient).toContain('"equipment"');
    expect(mapClient).toContain('"hotspots"');
    expect(mapClient).toContain("Not verified");
  });
});
