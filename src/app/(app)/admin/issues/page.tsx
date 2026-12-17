import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, Clock, ShieldAlert } from "lucide-react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ISSUE_STATUS_META, PRIORITY_META } from "@/lib/issues/constants";
import { Skeleton } from "@/components/ui/primitives";
import type { IssuePriority, IssueStatus } from "@/types/domain";

async function AdminIssuesContent() {
  const session = await requireSessionContext(["ADMINISTRATOR"]);
  const supabase = await createSupabaseServerClient();
  if (!supabase) return <p className="text-sm text-muted-foreground">Supabase not configured.</p>;

  const now = new Date();
  const [{ data: issues }, { data: auditLogs }] = await Promise.all([
    supabase
      .from("issues")
      .select(
        "id, reference_code, title, status, priority, sla_due_at, created_at, confirmation_count, buildings(name), issue_categories(name)"
      )
      .eq("campus_id", session.campus.id)
      .not("status", "in", "(CLOSED,REJECTED,DUPLICATE)")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("audit_logs")
      .select("id, action, target_table, metadata, created_at, profiles:actor_id(full_name)")
      .eq("campus_id", session.campus.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const rows = (issues ?? []) as unknown as Array<{
    id: string;
    reference_code: string;
    title: string;
    status: IssueStatus;
    priority: IssuePriority;
    sla_due_at: string | null;
    created_at: string;
    confirmation_count: number;
    buildings?: { name: string } | null;
    issue_categories?: { name: string } | null;
  }>;

  const unassigned = rows.filter(
    (r) => r.status === "SUBMITTED" || r.status === "UNDER_REVIEW" || r.status === "REOPENED"
  );
  const overdue = rows.filter((r) => r.sla_due_at && new Date(r.sla_due_at) < now);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Admin Triage &amp; Dispatch Console</h1>
        <p className="text-sm text-muted-foreground">
          Review incoming reports, monitor overdue SLA deadlines, and inspect security audit logs.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-emerald-500" />
              Needs Assignment / Review ({unassigned.length})
            </CardTitle>
            <CardDescription>Open an issue to assign a technician or override priority.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {unassigned.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                All active issues are assigned or in progress.
              </p>
            ) : (
              unassigned.map((issue) => (
                <Link
                  key={issue.id}
                  href={`/issues/${issue.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 hover:bg-secondary/40"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-emerald-500">
                        {issue.reference_code}
                      </span>
                      <span className="truncate text-sm font-semibold">{issue.title}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {issue.buildings?.name} · {issue.issue_categories?.name} ·{" "}
                      {issue.confirmation_count} confirmation(s)
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge variant={PRIORITY_META[issue.priority].variant}>
                      {PRIORITY_META[issue.priority].label}
                    </Badge>
                    <Badge variant={ISSUE_STATUS_META[issue.status].variant}>
                      {ISSUE_STATUS_META[issue.status].label}
                    </Badge>
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-4 w-4 text-red-500" />
              Overdue SLA Queue ({overdue.length})
            </CardTitle>
            <CardDescription>Active tickets past their configured category SLA target</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {overdue.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No overdue tickets right now.
              </p>
            ) : (
              overdue.map((issue) => (
                <Link
                  key={issue.id}
                  href={`/issues/${issue.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/5 p-3"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-xs text-red-500">{issue.reference_code}</span>
                    <p className="truncate text-sm font-medium">{issue.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Due {issue.sla_due_at ? new Date(issue.sla_due_at).toLocaleString() : ""}
                    </p>
                  </div>
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-500" />
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Security &amp; Operations Audit Logs</CardTitle>
          <CardDescription>Immutable append-only activity records</CardDescription>
        </CardHeader>
        <CardContent>
          {!auditLogs || auditLogs.length === 0 ? (
            <p className="py-4 text-xs text-muted-foreground">No audit events recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-4">Timestamp</th>
                    <th className="py-2 pr-4">Actor</th>
                    <th className="py-2 pr-4">Action</th>
                    <th className="py-2 pr-4">Table</th>
                    <th className="py-2">Metadata</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => {
                    const row = log as unknown as {
                      id: string;
                      action: string;
                      target_table: string;
                      metadata: Record<string, unknown>;
                      created_at: string;
                      profiles?: { full_name: string } | null;
                    };
                    return (
                      <tr key={row.id} className="border-b border-border/50">
                        <td className="py-2 pr-4 whitespace-nowrap text-muted-foreground">
                          {new Date(row.created_at).toLocaleString()}
                        </td>
                        <td className="py-2 pr-4 font-medium">
                          {row.profiles?.full_name ?? "System"}
                        </td>
                        <td className="py-2 pr-4 font-mono text-emerald-500">{row.action}</td>
                        <td className="py-2 pr-4">{row.target_table}</td>
                        <td className="py-2 font-mono text-[11px] text-muted-foreground">
                          {JSON.stringify(row.metadata)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function AdminIssuesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[460px] w-full" />}>
      <AdminIssuesContent />
    </Suspense>
  );
}
