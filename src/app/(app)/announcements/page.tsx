import { Suspense } from "react";
import Link from "next/link";
import { Megaphone } from "lucide-react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/primitives";

async function CampusAnnouncementsContent() {
  const session = await requireSessionContext();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <p className="text-sm text-muted-foreground">Supabase not configured.</p>;

  const nowIso = new Date().toISOString();
  const { data: rows } = await supabase
    .from("announcements")
    .select("*")
    .eq("campus_id", session.campus.id)
    .eq("status", "PUBLISHED")
    .order("published_at", { ascending: false })
    .limit(50);

  const visible = (rows ?? []).filter((a) => {
    if (a.expires_at && a.expires_at <= nowIso) return false;
    const roles = (a.target_roles as string[] | null) ?? [];
    if (roles.length > 0 && !roles.includes(session.role)) return false;
    const depts = (a.target_department_ids as string[] | null) ?? [];
    if (
      depts.length > 0 &&
      (!session.membership.department_id || !depts.includes(session.membership.department_id))
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Campus Notices &amp; Announcements</h1>
          <p className="text-sm text-muted-foreground">
            Maintenance advisories, scheduled inspections, and service updates for{" "}
            {session.campus.name}.
          </p>
        </div>
        {session.role === "ADMINISTRATOR" && (
          <Link
            href="/admin/announcements"
            className="text-xs font-medium text-emerald-500 hover:underline"
          >
            Manage Announcements →
          </Link>
        )}
      </div>

      {visible.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            <Megaphone className="mx-auto mb-2 h-6 w-6 text-emerald-500/70" />
            No active campus announcements for your role right now.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {visible.map((a) => (
            <Card key={a.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        a.severity === "CRITICAL"
                          ? "danger"
                          : a.severity === "WARNING"
                            ? "warning"
                            : "info"
                      }
                    >
                      {a.severity}
                    </Badge>
                    <Badge variant="outline">{a.category ?? "GENERAL"}</Badge>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {new Intl.DateTimeFormat("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: session.campus.timezone || "Asia/Kolkata",
                    }).format(new Date(a.published_at ?? a.created_at))}
                  </span>
                </div>
                <CardTitle className="mt-2 text-base">{a.title}</CardTitle>
                <CardDescription>
                  CampusFix Prototype Notice · {session.campus.name}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {a.body}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CampusAnnouncementsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
      <CampusAnnouncementsContent />
    </Suspense>
  );
}
