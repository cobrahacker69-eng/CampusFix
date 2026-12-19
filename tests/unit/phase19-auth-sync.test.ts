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
});
