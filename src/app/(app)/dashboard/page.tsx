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
  MapPin,
  Megaphone,
  ShieldAlert,
  Users,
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
  href,
  icon: Icon,
  accentClass = "text-emerald-500",
}: {
  title: string;
  value: string | number;
  subtitle: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass?: string;
}) {
  const card = (
    <Card className={href ? "transition-colors hover:border-emerald-500/50" : undefined}>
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

  return href ? <Link href={href}>{card}</Link> : card;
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
  const isAdmin = session.role === "ADMINISTRATOR";
  const isTech = session.role === "TECHNICIAN";

  const [
    { data: announcements },
    { data: allIssues },
    buildingsRes,
    techWoRes,
    preventiveRes,
    deptRes,
    pendingAccessRes,
  ] = await Promise.all([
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
        "id, reference_code, title, status, priority, reporter_id, asset_id, building_id, sla_due_at, created_at, resolved_at, closed_at, closure_type, buildings(id, code, name)"
      )
      .eq("campus_id", session.campus.id)
      .order("created_at", { ascending: false })
      .limit(250),
    isAdmin
      ? supabase
          .from("buildings")
          .select("id, code, name")
          .eq("campus_id", session.campus.id)
          .eq("is_active", true)
          .order("code")
      : Promise.resolve({ data: [] }),
    isTech || isAdmin
      ? (() => {
          let q = supabase
            .from("work_orders")
            .select("id, status, department_id, issue_id, created_at, issues(id, reference_code, title, priority, status, sla_due_at)")
            .eq("campus_id", session.campus.id)
            .order("created_at", { ascending: false })
            .limit(100);
          if (isTech) {
            q = q.eq("technician_id", session.user.id);
          }
          return q;
        })()
      : Promise.resolve({ data: [] }),
    isAdmin
      ? supabase
          .from("preventive_schedules")
          .select("id, title, next_due_date")
          .eq("campus_id", session.campus.id)
          .eq("is_active", true)
          .order("next_due_date", { ascending: true })
          .limit(4)
      : Promise.resolve({ data: [] }),
    isAdmin
      ? supabase
          .from("departments")
          .select("id, code, name, kind")
          .eq("campus_id", session.campus.id)
          .neq("kind", "ACADEMIC")
          .order("name")
      : Promise.resolve({ data: [] }),
    isAdmin
      ? supabase
          .from("role_access_requests")
          .select("id", { count: "exact", head: true })
          .eq("campus_id", session.campus.id)
          .eq("status", "PENDING")
      : Promise.resolve({ count: 0 }),
  ]);
  const pendingAccessCount = (pendingAccessRes as { count?: number | null }).count ?? 0;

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
    buildings?: { id: string; code: string; name: string } | null;
  }>;

  const workOrders = (techWoRes.data ?? []) as unknown as Array<{
    id: string;
    status: string;
    department_id?: string | null;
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
  }>;

  const upcomingPreventive = (preventiveRes.data ?? []) as Array<{
    id: string;
    title: string;
    next_due_date: string;
  }>;
  const opsDepartments = (deptRes.data ?? []) as Array<{
    id: string;
    code: string;
    name: string;
    kind: string;
  }>;

  const isClosedLike = (s: IssueStatus) => s === "CLOSED" || s === "REJECTED" || s === "DUPLICATE";

  // Personal metrics (Student / Faculty)
  const myIssues = issues.filter((i) => i.reporter_id === session.user.id);
  const myActive = myIssues.filter((i) => !isClosedLike(i.status));
  const myAwaitingVerification = myIssues.filter(
    (i) => i.status === "RESOLVED_AWAITING_VERIFICATION"
  );
  const myResolved = myIssues.filter((i) => i.status === "CLOSED");

  // Campus-wide metrics (Admin)
  const openCampus = issues.filter((i) => !isClosedLike(i.status));
  const criticalOpen = openCampus.filter((i) => i.priority === "CRITICAL");
  const unassignedCampus = openCampus.filter(
    (i) => i.status === "SUBMITTED" || i.status === "UNDER_REVIEW" || i.status === "REOPENED"
  );
  const inProgressCampus = openCampus.filter(
    (i) => i.status === "ASSIGNED" || i.status === "IN_PROGRESS"
  );
  const awaitingVerifyCampus = openCampus.filter(
    (i) => i.status === "RESOLVED_AWAITING_VERIFICATION"
  );
  const overdueCampus = openCampus.filter(
    (i) => i.sla_due_at && new Date(i.sla_due_at) < now
  );
  const verifiedClosures = issues.filter((i) => i.status === "CLOSED");

  // Building health summary for Admin
  const buildingHealth = ((buildingsRes.data ?? []) as Array<{ id: string; code: string; name: string }>).map(
    (b) => {
      const bOpen = openCampus.filter((i) => i.building_id === b.id);
      const bCrit = bOpen.filter((i) => i.priority === "CRITICAL" || i.priority === "HIGH");
      return { ...b, openCount: bOpen.length, highCritCount: bCrit.length };
    }
  );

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
          {!isTech && (
            <Link
              href="/issues/new"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-emerald-500 transition-colors"
            >
              <FilePlus2 className="h-4 w-4" />
              Report an Issue
            </Link>
          )}
          <Link
            href="/map"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-secondary"
          >
            <MapPin className="h-4 w-4 text-emerald-500" />
            Campus Map
          </Link>
          {isTech && (
            <Link
              href="/work-orders"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-secondary"
            >
              <Wrench className="h-4 w-4" />
              My Work Orders
            </Link>
          )}
          {isAdmin && (
            <>
              <Link
                href="/admin/issues"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-secondary"
              >
                <ShieldAlert className="h-4 w-4" />
                Triage &amp; Dispatch
              </Link>
              <Link
                href="/admin/staff"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-secondary"
              >
                <Users className="h-4 w-4" />
                Staff &amp; Roles
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Role-specific KPI grids (clickable -> filtered views) */}
      {(session.role === "STUDENT" || session.role === "FACULTY") && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="My Active Reports"
            value={myActive.length}
            subtitle="Open or currently under repair"
            href="/issues?scope=mine"
            icon={Clock}
            accentClass="text-amber-500"
          />
          <StatCard
            title="Awaiting Admin Verification"
            value={myAwaitingVerification.length}
            subtitle="Repaired and awaiting administrator sign-off"
            href="/issues?scope=mine&status=RESOLVED_AWAITING_VERIFICATION"
            icon={AlertTriangle}
            accentClass="text-sky-500"
          />
          <StatCard
            title="Recently Resolved"
            value={myResolved.length}
            subtitle="Verified and closed reports"
            href="/issues?scope=mine&status=CLOSED"
            icon={CheckCircle2}
          />
          <StatCard
            title="Total Submitted"
            value={myIssues.length}
            subtitle="All reports you have logged"
            href="/issues?scope=mine"
            icon={ClipboardCheck}
          />
        </div>
      )}

      {isTech && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            title="Assigned Work Orders"
            value={workOrders.filter((w) => w.status !== "REASSIGNED").length}
            subtitle="Total active & historical tasks"
            href="/work-orders"
            icon={Wrench}
          />
          <StatCard
            title="Awaiting Acceptance"
            value={techPending}
            subtitle="Review and accept new tasks"
            href="/work-orders"
            icon={Clock}
            accentClass="text-amber-500"
          />
          <StatCard
            title="Current Repairs"
            value={techInProgress}
            subtitle="Accepted or in-progress work"
            href="/work-orders"
            icon={ClipboardCheck}
            accentClass="text-sky-500"
          />
          <StatCard
            title="Overdue Tasks"
            value={techOverdue}
            subtitle="Past target service deadline"
            href="/work-orders"
            icon={AlertTriangle}
            accentClass="text-red-500"
          />
          <StatCard
            title="Completed Repairs"
            value={techCompleted}
            subtitle="Submitted for administrator verification"
            href="/work-orders"
            icon={CheckCircle2}
          />
        </div>
      )}

      {isAdmin && (
        <>
          {(unassignedCampus.length > 0 ||
            awaitingVerifyCampus.length > 0 ||
            pendingAccessCount > 0 ||
            overdueCampus.length > 0) && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-xs">
              <span className="font-semibold text-foreground">Pending Admin Actions:</span>
              {unassignedCampus.length > 0 && (
                <Link
                  href="/admin/issues"
                  className="rounded-md bg-card px-2.5 py-1 font-medium border border-border hover:border-emerald-500/50"
                >
                  {unassignedCampus.length} awaiting triage/dispatch →
                </Link>
              )}
              {awaitingVerifyCampus.length > 0 && (
                <Link
                  href="/admin/issues?status=RESOLVED_AWAITING_VERIFICATION"
                  className="rounded-md bg-card px-2.5 py-1 font-medium border border-border hover:border-emerald-500/50"
                >
                  {awaitingVerifyCampus.length} repair(s) awaiting verification →
                </Link>
              )}
              {pendingAccessCount > 0 && (
                <Link
                  href="/admin/staff"
                  className="rounded-md bg-card px-2.5 py-1 font-medium border border-border hover:border-emerald-500/50"
                >
                  {pendingAccessCount} staff access request(s) →
                </Link>
              )}
              {overdueCampus.length > 0 && (
                <Link
                  href="/admin/issues"
                  className="rounded-md bg-red-500/10 px-2.5 py-1 font-medium text-red-500 border border-red-500/30 hover:bg-red-500/20"
                >
                  {overdueCampus.length} overdue SLA →
                </Link>
              )}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Open Campus Issues"
            value={openCampus.length}
            subtitle={`${criticalOpen.length} critical priority open`}
            href={criticalOpen.length > 0 ? "/issues?priority=CRITICAL" : "/issues"}
            icon={Building2}
          />
          <StatCard
            title="Unassigned Reports"
            value={unassignedCampus.length}
            subtitle="Awaiting triage or technician dispatch"
            href="/admin/issues"
            icon={ShieldAlert}
            accentClass="text-amber-500"
          />
          <StatCard
            title="In Progress / Overdue"
            value={`${inProgressCampus.length} / ${overdueCampus.length}`}
            subtitle="Active repairs / past target SLA"
            href="/admin/issues"
            icon={AlertTriangle}
            accentClass="text-red-500"
          />
          <StatCard
            title="Verified Resolutions"
            value={verifiedClosures.length}
            subtitle={`${awaitingVerifyCampus.length} awaiting admin verification`}
            href="/admin/issues?status=RESOLVED_AWAITING_VERIFICATION"
            icon={CheckCircle2}
          />
        </div>
        </>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left Column: Actionable Queue + Operational Next Actions */}
        <div className="space-y-6 lg:col-span-8">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>
                {isTech
                  ? "Assigned Repair Queue"
                  : isAdmin
                    ? "Actionable Campus Queue"
                    : "Your Recent Reports"}
              </CardTitle>
              <CardDescription>
                Live records from {session.campus.name}
              </CardDescription>
            </div>
            <Link
              href={isTech ? "/work-orders" : "/issues"}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500 hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {isTech ? (
              workOrders.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No work orders assigned yet. New tasks from campus administrators appear here.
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
            ) : (isAdmin ? issues : myIssues).length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-muted-foreground">
                  No maintenance issues have been logged yet.
                </p>
                <Link
                  href="/issues/new"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-500 hover:underline"
                >
                  Report an issue <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(isAdmin ? issues : myIssues).slice(0, 6).map((issue) => (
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
                        {new Date(issue.created_at).toLocaleDateString("en-IN", {
                          timeZone: session.campus.timezone || "Asia/Kolkata",
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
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

        {/* Operational Next Actions & Workload Summary */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              {isAdmin
                ? "Maintenance Operations & Quick Actions"
                : isTech
                  ? "Technician Quick Actions"
                  : "Quick Actions & Tracking"}
            </CardTitle>
            <CardDescription>
              {isAdmin
                ? `Active campus work orders: ${workOrders.filter((w) => w.status !== "COMPLETED" && w.status !== "REASSIGNED").length} open · ${workOrders.filter((w) => w.status === "COMPLETED").length} completed`
                : "Jump directly to key campus maintenance workflows."}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Link
              href="/map"
              className="flex items-center justify-between rounded-lg border border-border p-3 text-xs hover:border-emerald-500/40 hover:bg-secondary/40 transition-colors"
            >
              <div>
                <p className="font-semibold text-foreground">Interactive Campus Map</p>
                <p className="text-muted-foreground">Browse buildings, capacities &amp; open hotspots</p>
              </div>
              <ArrowRight className="h-4 w-4 text-emerald-500 shrink-0" />
            </Link>
            {!isTech && (
              <Link
                href="/issues/new"
                className="flex items-center justify-between rounded-lg border border-border p-3 text-xs hover:border-emerald-500/40 hover:bg-secondary/40 transition-colors"
              >
                <div>
                  <p className="font-semibold text-foreground">Submit Maintenance Report</p>
                  <p className="text-muted-foreground">Guided 3-step location &amp; issue reporting</p>
                </div>
                <ArrowRight className="h-4 w-4 text-emerald-500 shrink-0" />
              </Link>
            )}
            {isTech && (
              <>
                <Link
                  href="/work-orders"
                  className="flex items-center justify-between rounded-lg border border-border p-3 text-xs hover:border-emerald-500/40 hover:bg-secondary/40 transition-colors"
                >
                  <div>
                    <p className="font-semibold text-foreground">My Work Orders</p>
                    <p className="text-muted-foreground">Accept, start, and upload repair evidence</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-emerald-500 shrink-0" />
                </Link>
                <Link
                  href="/settings"
                  className="flex items-center justify-between rounded-lg border border-border p-3 text-xs hover:border-emerald-500/40 hover:bg-secondary/40 transition-colors"
                >
                  <div>
                    <p className="font-semibold text-foreground">Availability &amp; Profile</p>
                    <p className="text-muted-foreground">Update maintenance availability and specialization</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-emerald-500 shrink-0" />
                </Link>
              </>
            )}
            {isAdmin && (
              <>
                <Link
                  href="/admin/locations"
                  className="flex items-center justify-between rounded-lg border border-border p-3 text-xs hover:border-emerald-500/40 hover:bg-secondary/40 transition-colors"
                >
                  <div>
                    <p className="font-semibold text-foreground">Infrastructure &amp; QR Tags</p>
                    <p className="text-muted-foreground">Manage buildings, rooms, assets &amp; printable QR</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-emerald-500 shrink-0" />
                </Link>
                <Link
                  href="/work-orders"
                  className="flex items-center justify-between rounded-lg border border-border p-3 text-xs hover:border-emerald-500/40 hover:bg-secondary/40 transition-colors"
                >
                  <div>
                    <p className="font-semibold text-foreground">Campus Work Orders</p>
                    <p className="text-muted-foreground">Monitor technician workload &amp; deadlines</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-emerald-500 shrink-0" />
                </Link>
              </>
            )}
          </CardContent>
        </Card>
        </div>

        {/* Right Column: Building Health (Admin) + Announcements */}
        <div className="space-y-6 lg:col-span-4">
          {isAdmin && buildingHealth.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Building2 className="h-4 w-4 text-emerald-500" />
                  Building Maintenance Summary
                </CardTitle>
                <CardDescription>Open issue counts per building (click to filter)</CardDescription>
              </CardHeader>
              <CardContent className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {[...buildingHealth]
                  .sort((a, b) => b.openCount - a.openCount || a.code.localeCompare(b.code))
                  .map((b) => (
                  <Link
                    key={b.id}
                    href={`/issues?buildingId=${b.id}`}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs hover:bg-secondary/50"
                  >
                    <span className="truncate font-medium">
                      <span className="font-mono text-emerald-500">{b.code}</span> · {b.name}
                    </span>
                    <Badge
                      variant={
                        b.highCritCount > 0 ? "danger" : b.openCount > 0 ? "warning" : "default"
                      }
                    >
                      {b.openCount} open
                    </Badge>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}

          {isAdmin && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center justify-between text-base">
                  <span>Preventive &amp; Ops Workload</span>
                  <Link href="/intelligence" className="text-xs font-medium text-emerald-500 hover:underline">
                    Intelligence →
                  </Link>
                </CardTitle>
                <CardDescription>
                  Scheduled inspections &amp; maintenance department load
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Upcoming Preventive ({upcomingPreventive.length})
                  </p>
                  {upcomingPreventive.length === 0 ? (
                    <p className="text-muted-foreground">
                      No preventive schedules configured yet.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {upcomingPreventive.map((pm) => (
                        <Link
                          key={pm.id}
                          href="/intelligence"
                          className="flex items-center justify-between rounded-md border border-border px-2.5 py-1.5 hover:bg-secondary/50"
                        >
                          <span className="truncate font-medium">{pm.title}</span>
                          <Badge variant="secondary">{pm.next_due_date}</Badge>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
                {opsDepartments.length > 0 && (
                  <div className="border-t border-border pt-2.5">
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Operations Departments
                    </p>
                    <div className="space-y-1">
                      {opsDepartments.map((d) => {
                        const activeCnt = workOrders.filter(
                          (w) =>
                            w.department_id === d.id &&
                            ["PENDING_ACCEPTANCE", "ACCEPTED", "IN_PROGRESS"].includes(w.status)
                        ).length;
                        return (
                          <div key={d.id} className="flex items-center justify-between text-[11px]">
                            <span className="truncate">{d.name}</span>
                            <span className="font-mono font-semibold text-emerald-500">
                              {activeCnt} active
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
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
