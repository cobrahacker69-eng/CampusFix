import { Suspense } from "react";
import { requireSessionContext } from "@/lib/auth/session";
import { AppShell } from "@/components/shell/app-shell";

async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const session = await requireSessionContext();
  return (
    <AppShell
      key={`${session.user.id}:${session.campus.id}:${session.role}`}
      session={session}
    >
      {children}
    </AppShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <div className="space-y-3 text-center">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
            <p className="text-xs text-muted-foreground">Loading CampusFix workspace…</p>
          </div>
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
