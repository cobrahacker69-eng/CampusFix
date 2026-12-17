import { Suspense } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FilePlus2,
  Megaphone,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { requireSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/primitives";
import { ISSUE_STATUS_META, PRIORITY_META } from "@/lib/issues/constants";
import type { IssuePriority, IssueStatus } from "@/types/domain";

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accentClass = "text-emerald-500",
}: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass?: string;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground">{title}</CardTitle>
        <Icon className={`h-4 w-4 ${accentClass}`} />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold tracking-tight">{value}</div>
        <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
      </CardContent>
    </Card>
  );
}

async function DashboardContent() {
  const session = await requireSessionContext();
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Database Connection Not Configured</CardTitle>
          <CardDescription>
            Configure Supabase environment variables to load campus records.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const now = new Date();
  const [{ data: announcements }, { data: allIssues }] = await Promise.all([
    supabase
      .from("announcements")
      .select("id, title, body, severity, published_at")
      .eq("campus_id", session.campus.id)
      .eq("is_published", true)
      .order("published_at", { ascending: false })
      .limit(3),
    supabase
      .from("issues")
      .select(
        "id, reference_code, title, status, priority, reporter_id, asset_id, building_id, sla_due_at, created_at, resolved_at, closed_at, closure_type, buildings(name)"
      )
      .eq("campus_id", session.campus.id)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const issues = (allIssues ?? []) as unknown as Array<{
    id: string;
    reference_code: string;
    title: string;
    status: IssueStatus;
    priority: IssuePriority;
    reporter_id: string;
    asset_id: string | null;
    building_id: string;
    sla_due_at: string | null;
    created_at: string;
    resolved_at: string | null;
    closed_at: string | null;
    closure_type: string | null;
    buildings?: { name: string } | null;
  }>;

  const isClosedLike = (s: IssueStatus) => s === "CLOSED" || s === "REJECTED" || s === "DUPLICATE";

  // Technician-specific dataset
  let workOrders: Array<{
    id: string;
    status: string;
    issue_id: string;
    created_at: string;
    issues?: {
      id: string;
      reference_code: string;
      title: string;
      priority: IssuePriority;
      status: IssueStatus;
      sla_due_at: string | null;
    } | null;
  }> = [];

  if (session.role === "TECHNICIAN" || session.role === "ADMINISTRATOR") {
    const { data: woRows } = await supabase
      .from("work_orders")
      .select("id, status, issue_id, created_at, issues(id, reference_code, title, priority, status, sla_due_at)")
      .eq("campus_id", session.campus.id)
      .eq("technician_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    workOrders = (woRows ?? []) as unknown as typeof workOrders;
  }

  // Personal metrics for Student / Faculty
  const myIssues = issues.filter((i) => i.reporter_id === session.user.id);
  const myActive = myIssues.filter((i) => !isClosedLike(i.status));
  const myAwaitingVerification = myIssues.filter(
    (i) => i.status === "RESOLVED_AWAITING_VERIFICATION"
  );
  const myResolved = myIssues.filter((i) => i.status === "CLOSED");

  // Campus-wide metrics for Admin
  const openCampus = issues.filter((i) => !isClosedLike(i.status));
  const criticalOpen = openCampus.filter((i) => i.priority === "CRITICAL");
  const unassignedCampus = openCampus.filter(
    (i) => i.status === "SUBMITTED" || i.status === "UNDER_REVIEW" || i.status === "REOPENED"
  );
  const overdueCampus = openCampus.filter(
    (i) => i.sla_due_at && new Date(i.sla_due_at) < now
  );
  const closedWithOutcome = issues.filter((i) => i.status === "CLOSED");
  const verifiedClosures = closedWithOutcome.filter(
    (i) => i.closure_type === "VERIFIED_BY_REPORTER"
  );
  const verifiedRate =
    closedWithOutcome.length > 0
      ? `${Math.round((verifiedClosures.length / closedWithOutcome.length) * 100)}%`
      : "No closed data";

  const resolutionDurationsHrs = issues
    .filter((i) => i.resolved_at)
    .map(
      (i) =>
        (new Date(i.resolved_at!).getTime() - new Date(i.created_at).getTime()) /
        (1000 * 60 * 60)
    );
  const avgResolution =
    resolutionDurationsHrs.length > 0
      ? `${(
          resolutionDurationsHrs.reduce((a, b) => a + b, 0) / resolutionDurationsHrs.length
        ).toFixed(1)}h`
      : "N/A";

  // Recurring asset failures count (>= 3 reports)
  const assetCounts = new Map<string, number>();
  for (const i of issues) {
    if (i.asset_id) assetCounts.set(i.asset_id, (assetCounts.get(i.asset_id) ?? 0) + 1);
  }
  const recurringAssetsCount = Array.from(assetCounts.values()).filter((c) => c >= 3).length;

  // Technician metrics
  const techPending = workOrders.filter((w) => w.status === "PENDING_ACCEPTANCE").length;
  const techInProgress = workOrders.filter(
    (w) => w.status === "ACCEPTED" || w.status === "IN_PROGRESS"
  ).length;
  const techCompleted = workOrders.filter((w) => w.status === "COMPLETED").length;
  const techOverdue = workOrders.filter(
    (w) =>
      w.status !== "COMPLETED" &&
      w.status !== "REASSIGNED" &&
      w.issues?.sla_due_at &&
      new Date(w.issues.sla_due_at) < now
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome back, {session.profile.full_name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {session.campus.name} ·{" "}
            <span className="font-medium text-foreground">{session.role}</span> workspace
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/issues/new"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-emerald-500 transition-colors"
          >
            <FilePlus2 className="h-4 w-4" />
            Report New Issue
          </Link>
          {session.role === "TECHNICIAN" && (
            <Link
              href="/work-orders"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-secondary"
            >
              <Wrench className="h-4 w-4" />
              My Work Orders
            </Link>
          )}
          {session.role === "ADMINISTRATOR" && (
            <Link
              href="/admin/issues"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-secondary"
            >
              <ShieldAlert className="h-4 w-4" />
              Triage Queue
            </Link>
          )}
        </div>
      </div>

      {/* Role-specific KPI grids */}
      {(session.role === "STUDENT" || session.role === "FACULTY") && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Total Personal Reports"
            value={myIssues.length}
            subtitle="All issues submitted by you"
            icon={ClipboardCheck}
          />
          <StatCard
            title="Active Issues"
            value={myActive.length}
            subtitle="Currently open or in repair"
            icon={Clock}
            accentClass="text-amber-500"
          />
          <StatCard
            title="Awaiting Your Verification"
            value={myAwaitingVerification.length}
            subtitle="Confirm repair or reopen"
            icon={AlertTriangle}
            accentClass="text-sky-500"
          />
          <StatCard
            title="Verified Resolved"
            value={myResolved.length}
            subtitle="Closed maintenance reports"
            icon={CheckCircle2}
          />
        </div>
      )}

      {session.role === "TECHNICIAN" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            title="Assigned Work Orders"
            value={workOrders.filter((w) => w.status !== "REASSIGNED").length}
            subtitle="Total assigned to you"
            icon={Wrench}
          />
          <StatCard
            title="Pending Acceptance"
            value={techPending}
            subtitle="Awaiting technician acknowledgement"
            icon={Clock}
            accentClass="text-amber-500"
          />
          <StatCard
            title="In Progress"
            value={techInProgress}
            subtitle="Accepted or active repairs"
            icon={ClipboardCheck}
            accentClass="text-sky-500"
          />
          <StatCard
            title="Overdue Tasks"
            value={techOverdue}
            subtitle="Past SLA deadline"
            icon={AlertTriangle}
            accentClass="text-red-500"
          />
          <StatCard
            title="Completed Work"
            value={techCompleted}
            subtitle="Submitted for verification"
            icon={CheckCircle2}
          />
        </div>
      )}

      {session.role === "ADMINISTRATOR" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Total Campus Reports"
            value={issues.length}
            subtitle={`${openCampus.length} open · ${criticalOpen.length} critical`}
            icon={Building2}
          />
          <StatCard
            title="Unassigned & Overdue"
            value={`${unassignedCampus.length} / ${overdueCampus.length}`}
            subtitle="Unassigned queue / Past SLA"
            icon={AlertTriangle}
            accentClass="text-amber-500"
          />
          <StatCard
            title="Avg Resolution / Verified"
            value={`${avgResolution} · ${verifiedRate}`}
            subtitle="Measured turnaround & sign-off"
            icon={CheckCircle2}
          />
          <StatCard
            title="Recurring Asset Alerts"
            value={recurringAssetsCount}
            subtitle="Assets with >= 3 logged issues"
            icon={ShieldAlert}
            accentClass="text-red-500"
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recent Activity */}
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>
                {session.role === "TECHNICIAN"
                  ? "Assigned Repair Queue"
                  : session.role === "ADMINISTRATOR"
                    ? "Recent Campus Reports"
                    : "Your Recent Reports"}
              </CardTitle>
              <CardDescription>
                Live database records scoped to your role and campus
              </CardDescription>
            </div>
            <Link
              href={session.role === "TECHNICIAN" ? "/work-orders" : "/issues"}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500 hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {session.role === "TECHNICIAN" ? (
              workOrders.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No work orders assigned yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {workOrders.slice(0, 6).map((wo) => (
                    <Link
                      key={wo.id}
                      href={wo.issues ? `/issues/${wo.issues.id}` : "/work-orders"}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 hover:bg-secondary/50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-emerald-500">
                            {wo.issues?.reference_code ?? "WO"}
                          </span>
                          <span className="truncate text-sm font-medium">
                            {wo.issues?.title ?? "Work Order"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Work order status: {wo.status.replace(/_/g, " ")}
                        </p>
                      </div>
                      {wo.issues && (
                        <Badge variant={PRIORITY_META[wo.issues.priority].variant}>
                          {PRIORITY_META[wo.issues.priority].label}
                        </Badge>
                      )}
                    </Link>
                  ))}
                </div>
              )
            ) : (session.role === "ADMINISTRATOR" ? issues : myIssues).length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-muted-foreground">
                  No maintenance issues submitted yet.
                </p>
                <Link
                  href="/issues/new"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-500 hover:underline"
                >
                  Submit your first report <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(session.role === "ADMINISTRATOR" ? issues : myIssues)
                  .slice(0, 6)
                  .map((issue) => (
                    <Link
                      key={issue.id}
                      href={`/issues/${issue.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 hover:bg-secondary/50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-emerald-500">
                            {issue.reference_code}
                          </span>
                          <span className="truncate text-sm font-medium">{issue.title}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {issue.buildings?.name ?? "Campus"} ·{" "}
                          {new Date(issue.created_at).toLocaleDateString()}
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
                  ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Campus Announcements */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-emerald-500" />
              Campus Announcements
            </CardTitle>
            <CardDescription>Official facilities &amp; maintenance notices</CardDescription>
          </CardHeader>
          <CardContent>
            {!announcements || announcements.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No active campus announcements.
              </p>
            ) : (
              <div className="space-y-3">
                {announcements.map((a) => (
                  <div key={a.id} className="rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{a.title}</span>
                      <Badge
                        variant={
                          a.severity === "URGENT"
                            ? "danger"
                            : a.severity === "ADVISORY"
                              ? "warning"
                              : "info"
                        }
                      >
                        {a.severity}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {a.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
          <Skeleton className="h-72" />
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
