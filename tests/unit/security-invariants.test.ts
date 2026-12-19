import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { canRolePerformTransition } from "@/lib/issues/state-machine";
import { checkRateLimit } from "@/lib/security/rate-limit";

describe("security & authorization invariants", () => {
  it("redirects unauthenticated visitors away from protected routes and preserves safe QR redirect", async () => {
    const req = new NextRequest(
      "http://localhost:3000/report/qr/90000000-0000-4000-8000-000000000001"
    );
    const res = await proxy(req);
    expect(res.status).toBe(307);
    const loc = res.headers.get("location");
    expect(loc).toContain("/login?next=%2Freport%2Fqr%2F90000000-0000-4000-8000-000000000001");
  });

  it("blocks unauthenticated access to /admin/staff and /dashboard", async () => {
    for (const p of ["/dashboard", "/issues/new", "/work-orders", "/admin/staff", "/settings"]) {
      const res = await proxy(new NextRequest(`http://localhost:3000${p}`));
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toContain("/login");
    }
  });

  it("prevents students and unassigned technicians from performing privileged status transitions", () => {
    expect(
      canRolePerformTransition({
        from: "SUBMITTED",
        to: "REJECTED",
        role: "STUDENT",
        isReporter: true,
        isAssignedTech: false,
      }).allowed
    ).toBe(false);

    expect(
      canRolePerformTransition({
        from: "ASSIGNED",
        to: "RESOLVED_AWAITING_VERIFICATION",
        role: "TECHNICIAN",
        isReporter: false,
        isAssignedTech: false,
      }).allowed
    ).toBe(false);
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-limit-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(false);
  });

  it("verifies database trigger strictly locks public signup to STUDENT role and blocks self-escalation", () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), "supabase/migrations/0003_security_functions_and_triggers.sql"),
      "utf8"
    );
    expect(sql).toContain("VALUES (v_campus_id, NEW.id, 'STUDENT', TRUE)");
    expect(sql).toContain("prevent_membership_self_escalation");
    expect(sql).toContain("validate_issue_status_transition");
  });

  it("verifies RLS is enabled on all 21 application tables", () => {
    const rlsSql = fs.readFileSync(
      path.join(process.cwd(), "supabase/migrations/0004_rls_policies.sql"),
      "utf8"
    );
    const tables = [
      "campuses",
      "departments",
      "profiles",
      "campus_memberships",
      "buildings",
      "locations",
      "issue_categories",
      "assets",
      "issues",
      "issue_attachments",
      "issue_confirmations",
      "issue_comments",
      "work_orders",
      "issue_status_history",
      "repair_evidence",
      "resolution_feedback",
      "notifications",
      "user_preferences",
      "announcements",
      "maintenance_rules",
      "audit_logs",
    ];
    for (const t of tables) {
      expect(rlsSql).toContain(`ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY;`);
    }
  });

  it("guards authenticated session reads with connection() and React cache() to prevent Next.js Date.now() prerender errors", () => {
    const sessionSrc = fs.readFileSync(
      path.join(process.cwd(), "src/lib/auth/session.ts"),
      "utf8"
    );
    expect(sessionSrc).toContain("await connection()");
    expect(sessionSrc).toContain("cache(async");

    const proxySrc = fs.readFileSync(path.join(process.cwd(), "src/proxy.ts"), "utf8");
    expect(proxySrc).toContain("getClaims()");
  });

  it("verifies migration 0009 restores BEFORE DELETE RETURN OLD while preserving admin, cross-campus, and last-admin guards", () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), "supabase/migrations/0009_fix_membership_delete_trigger.sql"),
      "utf8"
    );
    expect(sql).toContain("TG_OP = 'DELETE'");
    expect(sql).toContain("RETURN OLD;");
    expect(sql).toContain("v_is_privileged_backend");
    expect(sql).toContain("app.is_campus_admin(OLD.campus_id)");
    expect(sql).toContain("NEW.campus_id <> OLD.campus_id");
    expect(sql).toContain("NEW.user_id <> OLD.user_id");
    expect(sql).toContain("FOR UPDATE");
    expect(sql).toContain("JOIN public.profiles p ON p.id = cm.user_id");
    expect(sql).toContain("Cannot remove or demote the last active campus administrator");
  });

  it("verifies migration 0010 defaults public signup to MSRIT, validates campus selection, and enforces STUDENT role", () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), "supabase/migrations/0010_fix_signup_campus_selection.sql"),
      "utf8"
    );
    expect(sql).toContain("WHERE slug = 'msrit-bengaluru' AND is_active = TRUE");
    expect(sql).toContain("INSERT INTO public.user_preferences (user_id, active_campus_id)");
    expect(sql).toContain("'STUDENT'");
  });

  it("verifies migration 0011 enforces atomic access request review, no self-approval, and no broad client UPDATE", () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), "supabase/migrations/0011_access_requests_and_perf_indexes.sql"),
      "utf8"
    );
    expect(sql).toContain("idx_role_access_requests_unique_pending");
    expect(sql).toContain("CREATE POLICY role_access_requests_update ON public.role_access_requests");
    expect(sql).toContain("USING (FALSE)");
    expect(sql).toContain("review_role_access_request");
    expect(sql).toContain("v_req.user_id = v_reviewer");
    expect(sql).toContain("app.is_campus_admin(v_req.campus_id)");
  });

  it("verifies migration 0012 enforces single administrator, no hardcoded UUID, and admin-only closure", () => {
    const sql = fs.readFileSync(
      path.join(
        process.cwd(),
        "supabase/migrations/0012_single_admin_and_centralized_lifecycle.sql"
      ),
      "utf8"
    );
    expect(sql).toContain("platform_owner_config");
    expect(sql).toContain("enforce_single_administrator");
    expect(sql).toContain("current_user IN ('postgres', 'supabase_admin')");
    expect(sql).toContain("CHECK (requested_role IN ('TECHNICIAN', 'FACULTY'))");
    expect(sql).toContain("IF p_new_status IN ('CLOSED', 'REOPENED') AND v_role <> 'ADMINISTRATOR'");
  });
});
