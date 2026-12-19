import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Phase 19 authentication & workspace separation invariants", () => {
  it("keys AppShell by userId, campusId, and role in AppLayout", () => {
    const layout = fs.readFileSync(
      path.join(process.cwd(), "src/app/(app)/layout.tsx"),
      "utf8"
    );
    expect(layout).toContain("key={`${session.user.id}:${session.campus.id}:${session.role}`}");
  });

  it("synchronizes cross-tab auth and excludes TECHNICIAN from Report Issue in AppShell", () => {
    const shell = fs.readFileSync(
      path.join(process.cwd(), "src/components/shell/app-shell.tsx"),
      "utf8"
    );
    expect(shell).toContain("subscribeAuthSync");
    expect(shell).toContain("/api/auth/session-check");
    expect(shell).toContain("Synchronizing workspace identity");
    expect(shell).toContain('roles: ["STUDENT", "FACULTY", "ADMINISTRATOR"]');
  });

  it("performs local-scope logout and prevents protected route caching", () => {
    const logout = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/auth/logout/route.ts"),
      "utf8"
    );
    const proxy = fs.readFileSync(path.join(process.cwd(), "src/proxy.ts"), "utf8");
    expect(logout).toContain('signOut({ scope: "local" })');
    expect(proxy).toContain("private, no-store, max-age=0, must-revalidate");
  });

  it("provides dedicated Technician/Faculty registration and Administrator verification copy", () => {
    const authPanel = fs.readFileSync(
      path.join(process.cwd(), "src/components/auth/auth-panel.tsx"),
      "utf8"
    );
    const callback = fs.readFileSync(
      path.join(process.cwd(), "src/app/auth/callback/route.ts"),
      "utf8"
    );
    const landing = fs.readFileSync(
      path.join(process.cwd(), "src/components/landing/welcome-experience.tsx"),
      "utf8"
    );
    expect(authPanel).toContain("handleRoleRegisterAndRequest");
    expect(authPanel).toContain("over_email_send_rate_limit");
    expect(authPanel).toContain("cooldownSeconds");
    expect(authPanel).toContain("getSession()");
    expect(authPanel).not.toContain("Create &amp; Verify Account First");
    expect(callback).toContain("ensurePendingAccessRequestFromMetadata");
    expect(callback).toContain("token_hash");
    expect(callback).toContain("getTrustedServerOrigin");
    expect(landing).toContain("Administrator verification");
    expect(landing).not.toContain("student/reporter sign-off");

    const sessionFile = fs.readFileSync(
      path.join(process.cwd(), "src/lib/auth/session.ts"),
      "utf8"
    );
    expect(sessionFile).toContain("/auth/pending-approval");
  });
});
