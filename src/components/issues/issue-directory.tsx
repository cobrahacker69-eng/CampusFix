"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FilePlus2,
  Filter,
  Search,
  ShieldAlert,
  ThumbsUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { ISSUE_STATUS_META, PRIORITY_META } from "@/lib/issues/constants";
import type { Building, IssueCategory, IssuePriority, IssueStatus, UserRole } from "@/types/domain";

interface DirectoryIssueRow {
  id: string;
  reference_code: string;
  title: string;
  status: IssueStatus;
  priority: IssuePriority;
  confirmation_count: number;
  safety_flagged: boolean;
  is_privacy_restricted: boolean;
  floor_label: string;
  created_at: string;
  buildings?: { name: string; code: string } | null;
  issue_categories?: { name: string; subcategory: string } | null;
  locations?: { room_code: string; name: string; is_private_residential: boolean } | null;
}

export function IssueDirectory({
  initialQuery,
  initialStatus = "",
  initialPriority = "",
  initialBuildingId = "",
  initialScope = "all",
  initialArchived = false,
  userRole = "STUDENT",
  buildings,
  categories,
}: {
  initialQuery: string;
  initialStatus?: string;
  initialPriority?: string;
  initialBuildingId?: string;
  initialScope?: "all" | "mine";
  initialArchived?: boolean;
  userRole?: UserRole;
  buildings: Building[];
  categories: IssueCategory[];
}) {
  const router = useRouter();
  const [issues, setIssues] = React.useState<DirectoryIssueRow[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);

  const [q, setQ] = React.useState(initialQuery);
  const [scope, setScope] = React.useState<"all" | "mine">(initialScope);
  const [archived, setArchived] = React.useState(initialArchived && userRole === "ADMINISTRATOR");
  const [status, setStatus] = React.useState(initialStatus);
  const [priority, setPriority] = React.useState(initialPriority);
  const [buildingId, setBuildingId] = React.useState(initialBuildingId);
  const [categoryId, setCategoryId] = React.useState("");
  const [days, setDays] = React.useState("");
  const [sort, setSort] = React.useState("newest");

  const queryKey = React.useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: "12", scope, sort });
    if (q.trim()) params.set("q", q.trim());
    if (status) params.set("status", status);
    if (priority) params.set("priority", priority);
    if (buildingId) params.set("buildingId", buildingId);
    if (categoryId) params.set("categoryId", categoryId);
    if (days) params.set("days", days);
    if (archived && userRole === "ADMINISTRATOR") params.set("archived", "true");
    return params.toString();
  }, [page, scope, q, status, priority, buildingId, categoryId, days, sort, archived, userRole]);

  React.useEffect(() => {
    let active = true;
    fetch(`/api/issues?${queryKey}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setIssues(data.issues ?? []);
        setTotal(data.total ?? 0);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [queryKey]);

  const totalPages = Math.max(1, Math.ceil(total / 12));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {archived ? "Archived Complaints" : "Campus Maintenance Issues"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {archived
              ? "Closed and archived maintenance records retained for audit and reference."
              : "Track personal reports and confirm shared campus infrastructure issues."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {userRole === "ADMINISTRATOR" && (
            <Button
              type="button"
              variant={archived ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setArchived((v) => !v);
                setPage(1);
              }}
            >
              {archived ? "Viewing Archived" : "Show Archived"}
            </Button>
          )}
          {userRole !== "TECHNICIAN" && (
            <Link
              href="/issues/new"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500"
            >
              <FilePlus2 className="h-4 w-4" />
              Report Issue
            </Link>
          )}
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => {
                  setPage(1);
                  setQ(e.target.value);
                }}
                placeholder="Search title or CF-2026-..."
                className="pl-9"
              />
            </div>

            <Select
              value={scope}
              onChange={(e) => {
                setPage(1);
                setScope(e.target.value as "all" | "mine");
              }}
              aria-label="Issue scope"
            >
              <option value="all">Shared Campus Issues</option>
              <option value="mine">My Reports Only</option>
            </Select>

            <Select
              value={status}
              onChange={(e) => {
                setPage(1);
                setStatus(e.target.value);
              }}
              aria-label="Filter by status"
            >
              <option value="">All Statuses</option>
              {Object.entries(ISSUE_STATUS_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </Select>

            <Select
              value={priority}
              onChange={(e) => {
                setPage(1);
                setPriority(e.target.value);
              }}
              aria-label="Filter by priority"
            >
              <option value="">All Priorities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </Select>

            <Select
              value={buildingId}
              onChange={(e) => {
                setPage(1);
                setBuildingId(e.target.value);
              }}
              aria-label="Filter by building"
            >
              <option value="">All Buildings</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-2">
              <Filter className="h-3.5 w-3.5" />
              <Select
                value={categoryId}
                onChange={(e) => {
                  setPage(1);
                  setCategoryId(e.target.value);
                }}
                className="h-8 w-52 text-xs"
                aria-label="Filter by category"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.subcategory}
                  </option>
                ))}
              </Select>
              <Select
                value={days}
                onChange={(e) => {
                  setPage(1);
                  setDays(e.target.value);
                }}
                className="h-8 w-36 text-xs"
                aria-label="Filter by date range"
              >
                <option value="">Any Date</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
              </Select>
              <Select
                value={sort}
                onChange={(e) => {
                  setPage(1);
                  setSort(e.target.value);
                }}
                className="h-8 w-40 text-xs"
                aria-label="Sort issues"
              >
                <option value="newest">Sort: Newest</option>
                <option value="oldest">Sort: Oldest</option>
                <option value="confirmations">Sort: Most Confirmed</option>
              </Select>
              {(q || status || priority || buildingId || categoryId || days || sort !== "newest") && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPage(1);
                    setQ("");
                    setStatus("");
                    setPriority("");
                    setBuildingId("");
                    setCategoryId("");
                    setDays("");
                    setSort("newest");
                  }}
                >
                  Reset Filters
                </Button>
              )}
            </div>
            <span>
              Showing {issues.length} of {total} permitted issue(s)
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Results Table / Cards */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-20 animate-pulse rounded-xl border border-border bg-card" />
          ))}
        </div>
      ) : issues.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm text-muted-foreground">
              No maintenance issues match the current filters.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => {
                setQ("");
                setStatus("");
                setPriority("");
                setBuildingId("");
                setCategoryId("");
                setScope("all");
                router.replace("/issues");
              }}
            >
              Reset Filters
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {issues.map((issue) => (
            <Link
              key={issue.id}
              href={`/issues/${issue.id}`}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 hover:border-emerald-500/40 transition-colors sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-emerald-500">
                    {issue.reference_code}
                  </span>
                  {issue.safety_flagged && (
                    <Badge variant="danger">
                      <ShieldAlert className="h-3 w-3" />
                      Safety
                    </Badge>
                  )}
                  <span className="truncate text-sm font-semibold">{issue.title}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {issue.issue_categories?.name ?? "Category"} ·{" "}
                  {issue.buildings?.name ?? "Building"} ·{" "}
                  {issue.locations
                    ? `${issue.locations.room_code} (${issue.locations.name})`
                    : issue.floor_label}{" "}
                  · {new Date(issue.created_at).toLocaleDateString()}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground">
                  <ThumbsUp className="h-3 w-3" />
                  {issue.confirmation_count}
                </span>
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

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-xs text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
