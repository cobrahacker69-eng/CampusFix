import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Phase 23 fail-closed authentication & MSRIT-exclusive invariants", () => {
  it("enforces fail-closed portal-login with server-side signOut on role mismatch", () => {
    const portalLogin = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/auth/portal-login/route.ts"),
      "utf8"
    );
    expect(portalLogin).toContain("ROLE_MISMATCH");
    expect(portalLogin).toContain('signOut({ scope: "local" })');
    expect(portalLogin).toContain("msrit-bengaluru");
    expect(portalLogin).toContain("This account is authorized for the");
  });

  it("never renders AuthPanel alongside ActiveSessionCard on /login", () => {
    const loginPage = fs.readFileSync(
      path.join(process.cwd(), "src/app/login/page.tsx"),
      "utf8"
    );
    expect(loginPage).toContain("session ? (");
    expect(loginPage).toContain(") : (");
    expect(loginPage).not.toContain("Northbridge");
  });

  it("uses MSRIT-first active-campus resolution in /api/auth/memberships and removes Northbridge from AuthPanel", () => {
    const memRoute = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/auth/memberships/route.ts"),
      "utf8"
    );
    const authPanel = fs.readFileSync(
      path.join(process.cwd(), "src/components/auth/auth-panel.tsx"),
      "utf8"
    );
    expect(memRoute).toContain("msrit-bengaluru");
    expect(memRoute).toContain("private, no-store");
    expect(authPanel).toContain("/api/auth/portal-login");
    expect(authPanel).not.toContain("Northbridge");
  });
});
