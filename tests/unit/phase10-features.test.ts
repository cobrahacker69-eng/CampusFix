import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { institutionalUpdateSchema } from "@/lib/validators/profile";

describe("Phase 10 operational & security invariants", () => {
  it("validates campus-specific institutional profile updates", () => {
    const ok = institutionalUpdateSchema.safeParse({
      campusIdentifier: "1MS23AI001",
      campusDepartment: "AI & Data Science",
      campusAcademicYear: "2026-27",
    });
    expect(ok.success).toBe(true);

    const tooLong = institutionalUpdateSchema.safeParse({
      campusIdentifier: "X".repeat(60),
    });
    expect(tooLong.success).toBe(false);
  });

  it("enforces TECHNICIAN-only assignment in both API and migration 0008 RPC", () => {
    const assignRoute = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/issues/[id]/assign/route.ts"),
      "utf8"
    );
    expect(assignRoute).toContain('.eq("role", "TECHNICIAN")');

    const migration0008 = fs.readFileSync(
      path.join(process.cwd(), "supabase/migrations/0008_phase10_operational_features.sql"),
      "utf8"
    );
    expect(migration0008).toContain("IF v_tech_role IS DISTINCT FROM 'TECHNICIAN'");
    expect(migration0008).toContain("DEFAULT 'UNSPECIFIED'");
    expect(migration0008).toContain("ENABLE ROW LEVEL SECURITY");
  });

  it("enforces atomic duplicate-execution guards for preventive reminders and announcements", () => {
    const preventiveRoute = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/admin/preventive/route.ts"),
      "utf8"
    );
    expect(preventiveRoute).toContain("last_triggered_for_due_date");

    const annRoute = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/admin/announcements/route.ts"),
      "utf8"
    );
    expect(annRoute).toContain('.is("notifications_dispatched_at", null)');
  });
});
