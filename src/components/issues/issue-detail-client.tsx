"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileImage,
  History,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  ThumbsUp,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { ISSUE_STATUS_META, PRIORITY_META } from "@/lib/issues/constants";
import type { IssuePriority, IssueStatus, UserRole } from "@/types/domain";

interface IssueDetailPayload {
  issue: {
    id: string;
    reference_code: string;
    title: string;
    description: string;
    status: IssueStatus;
    priority: IssuePriority;
    recommended_priority: IssuePriority;
    priority_reasons: string[];
    priority_override_reason: string | null;
    safety_flagged: boolean;
    safety_guidance: string | null;
    floor_label: string;
    custom_location_note: string | null;
    is_privacy_restricted: boolean;
    confirmation_count: number;
    sla_due_at: string | null;
    resolved_at: string | null;
    closed_at: string | null;
    closure_type: string | null;
    closure_explanation: string | null;
    created_at: string;
    buildings?: { id: string; name: string; code: string } | null;
    locations?: { id: string; room_code: string; name: string; is_private_residential: boolean } | null;
    assets?: { id: string; asset_tag: string; name: string; status: string } | null;
    issue_categories?: { name: string; subcategory: string } | null;
  };
  workOrders: Array<{
    id: string;
    technician_id: string;
    status: string;
    repair_notes: string | null;
    created_at: string;
    profiles?: { id: string; full_name: string; email: string } | null;
  }>;
  reporterRepairSummary?: string | null;
  history: Array<{
    id: string;
    previous_status: string | null;
    new_status: string;
    reason: string | null;
    closure_type: string | null;
    created_at: string;
    profiles?: { full_name: string } | null;
  }>;
  comments: Array<{
    id: string;
    body: string;
    is_internal: boolean;
    created_at: string;
    profiles?: { full_name: string } | null;
  }>;
  attachments: Array<{
    id: string;
    file_name: string;
    signedUrl: string | null;
  }>;
  evidence: Array<{
    id: string;
    file_name: string;
    notes: string | null;
    signedUrl: string | null;
  }>;
  hasConfirmed: boolean;
  permissions: {
    isOwner: boolean;
    isAdmin: boolean;
    isAssignedTech: boolean;
    canViewPrivateFiles: boolean;
  };
}

export interface AssignableTechnician {
  id: string;
  full_name: string;
  email: string;
  specialization: string | null;
  availability_status: string;
  department_name: string | null;
  active_count: number;
  overdue_count: number;
}

export function IssueDetailClient({
  issueId,
  justCreated,
  role,
  emergencyPhone,
  technicians,
}: {
  issueId: string;
  justCreated: boolean;
  role: UserRole;
  emergencyPhone: string;
  technicians: AssignableTechnician[];
}) {
  const router = useRouter();
  const [data, setData] = React.useState<IssueDetailPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [commentBody, setCommentBody] = React.useState("");
  const [isInternalComment, setIsInternalComment] = React.useState(false);
  const [postingComment, setPostingComment] = React.useState(false);

  // Modals
  const [assignModal, setAssignModal] = React.useState(false);
  const [techSearch, setTechSearch] = React.useState("");
  const [selectedTechId, setSelectedTechId] = React.useState(technicians[0]?.id ?? "");
  const [assignNote, setAssignNote] = React.useState("");

  const [overrideModal, setOverrideModal] = React.useState(false);
  const [overridePriority, setOverridePriority] = React.useState<IssuePriority>("HIGH");
  const [overrideReason, setOverrideReason] = React.useState("");

  const [verifyModal, setVerifyModal] = React.useState<"verify" | "reopen" | "admin_close" | null>(
    null
  );
  const [transitionReason, setTransitionReason] = React.useState("");
  const [rating, setRating] = React.useState<number>(5);
  const [submittingAction, setSubmittingAction] = React.useState(false);
  const [showCreatedBanner, setShowCreatedBanner] = React.useState(justCreated);

  React.useEffect(() => {
    if (justCreated && typeof window !== "undefined" && window.location.search.includes("created=1")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [justCreated]);

  const loadDetail = React.useCallback(async () => {
    const res = await fetch(`/api/issues/${issueId}`, { cache: "no-store" });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setError(err.error ?? "Unable to load issue.");
      setLoading(false);
      return;
    }
    const payload = (await res.json()) as IssueDetailPayload;
    setData(payload);
    setOverridePriority(payload.issue.priority);
    setLoading(false);
  }, [issueId]);

  React.useEffect(() => {
    let active = true;
    fetch(`/api/issues/${issueId}`, { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          setError(err.error ?? "Unable to load issue.");
          setLoading(false);
          return;
        }
        const payload = (await res.json()) as IssueDetailPayload;
        if (!active) return;
        setData(payload);
        setOverridePriority(payload.issue.priority);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError("Unable to load issue.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [issueId]);

  const handleConfirm = async () => {
    const res = await fetch(`/api/issues/${issueId}/confirm`, { method: "POST" });
    const body = await res.json();
    if (!res.ok) {
      toast.error(body.error ?? "Could not confirm issue.");
      return;
    }
    toast.success("Confirmed shared impact for this issue.");
    await loadDetail();
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    setPostingComment(true);
    try {
      const res = await fetch(`/api/issues/${issueId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: commentBody, isInternal: isInternalComment }),
      });
      const resData = await res.json();
      if (!res.ok) {
        toast.error(resData.error ?? "Failed to post comment.");
        return;
      }
      setCommentBody("");
      setIsInternalComment(false);
      toast.success("Comment posted");
      await loadDetail();
    } finally {
      setPostingComment(false);
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTechId) {
      toast.error("Select a technician first.");
      return;
    }
    setSubmittingAction(true);
    try {
      const res = await fetch(`/api/issues/${issueId}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ technicianId: selectedTechId, note: assignNote || null }),
      });
      const body = await res.json();
      if (!res.ok) {
        toast.error(body.error ?? "Assignment failed.");
        return;
      }
      toast.success("Technician assigned and work order created.");
      setAssignModal(false);
      setAssignNote("");
      await loadDetail();
    } finally {
      setSubmittingAction(false);
    }
  };

  const handlePriorityOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingAction(true);
    try {
      const res = await fetch(`/api/issues/${issueId}/priority`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priority: overridePriority, reason: overrideReason }),
      });
      const body = await res.json();
      if (!res.ok) {
        toast.error(body.error ?? "Priority override failed.");
        return;
      }
      toast.success("Priority updated and recorded in audit log.");
      setOverrideModal(false);
      setOverrideReason("");
      await loadDetail();
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleTransition = async (
    newStatus: IssueStatus,
    extra?: { reason?: string; closureType?: "VERIFIED_BY_REPORTER" | "ADMIN_CLOSED"; rating?: number }
  ) => {
    setSubmittingAction(true);
    try {
      const res = await fetch(`/api/issues/${issueId}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newStatus,
          reason: extra?.reason ?? null,
          closureType: extra?.closureType ?? null,
          rating: extra?.rating ?? null,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        toast.error(body.error ?? "Status update failed.");
        return;
      }
      toast.success(`Status updated to ${newStatus.replace(/_/g, " ")}`);
      setVerifyModal(null);
      setTransitionReason("");
      await loadDetail();
      router.refresh();
    } finally {
      setSubmittingAction(false);
    }
  };

  if (loading) {
    return <div className="h-96 animate-pulse rounded-xl border border-border bg-card" />;
  }

  if (error || !data) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="text-sm text-red-500">{error ?? "Issue not found."}</p>
          <Link href="/issues" className="mt-3 inline-block text-xs text-emerald-500 hover:underline">
            ← Back to Issues
          </Link>
        </CardContent>
      </Card>
    );
  }

  const {
    issue,
    workOrders,
    reporterRepairSummary,
    history,
    comments,
    attachments,
    evidence,
    hasConfirmed,
    permissions,
  } = data;
  const isStaff = role === "ADMINISTRATOR" || role === "TECHNICIAN";
  const isOverdue =
    issue.sla_due_at &&
    new Date(issue.sla_due_at) < new Date() &&
    !["CLOSED", "REJECTED", "DUPLICATE"].includes(issue.status);

  const locationDisplay =
    issue.is_privacy_restricted && !permissions.canViewPrivateFiles
      ? `${issue.buildings?.name ?? "Campus"} · ${issue.floor_label} (Private Residential Area)`
      : issue.locations
        ? `${issue.buildings?.name ?? ""} · ${issue.locations.room_code} (${issue.locations.name})`
        : `${issue.buildings?.name ?? ""} · ${issue.floor_label}`;

  return (
    <div className="space-y-6">
      {showCreatedBanner && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-200"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
            <div>
              <p className="font-semibold">
                Report {issue.reference_code} recorded successfully
              </p>
              <p className="mt-0.5 text-xs opacity-90">
                Current status: {ISSUE_STATUS_META[issue.status].label}. Track status updates and
                administrator review progress on this page.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowCreatedBanner(false)}
            className="text-xs font-medium opacity-75 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss confirmation"
          >
            Dismiss
          </button>
        </div>
      )}

      {issue.safety_flagged && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-200"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
          <div>
            <p className="font-semibold">Safety Alert — Immediate Precaution Required</p>
            <p className="mt-1 text-xs leading-relaxed">{issue.safety_guidance}</p>
            <p className="mt-1 font-mono text-xs font-semibold">{emergencyPhone}</p>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-emerald-500">
              {issue.reference_code}
            </span>
            <Badge variant={ISSUE_STATUS_META[issue.status].variant}>
              {ISSUE_STATUS_META[issue.status].label}
            </Badge>
            <Badge variant={PRIORITY_META[issue.priority].variant}>
              {PRIORITY_META[issue.priority].label} Priority
            </Badge>
            {isOverdue && (
              <Badge variant="danger">
                <Clock className="h-3 w-3" />
                Overdue SLA
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{issue.title}</h1>
          <p className="text-xs text-muted-foreground">
            {issue.issue_categories?.name} ({issue.issue_categories?.subcategory}) · {locationDisplay}
            {issue.assets && (
              <>
                {" · Asset: "}
                <Link
                  href={`/assets/${issue.assets.id}`}
                  className="font-medium text-emerald-500 hover:underline"
                >
                  {issue.assets.asset_tag} ({issue.assets.name})
                </Link>
              </>
            )}
          </p>
        </div>

        {/* Action Toolbar (grouped primary vs administrative controls) */}
        <div className="flex flex-col items-start gap-2 lg:items-end">
          <div className="flex flex-wrap items-center gap-2">
            {!["CLOSED", "REJECTED", "DUPLICATE"].includes(issue.status) && (
              <Button
                variant="outline"
                size="sm"
                disabled={hasConfirmed}
                onClick={handleConfirm}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                {hasConfirmed
                  ? `Confirmed (${issue.confirmation_count})`
                  : `Confirm Issue (${issue.confirmation_count})`}
              </Button>
            )}

            {permissions.isAdmin && issue.status === "RESOLVED_AWAITING_VERIFICATION" && (
              <>
                <Button size="sm" onClick={() => setVerifyModal("admin_close")}>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approve Repair &amp; Close
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setVerifyModal("reopen")}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reject &amp; Return to Technician
                </Button>
              </>
            )}

            {permissions.isAdmin && issue.status === "SUBMITTED" && (
              <Button
                size="sm"
                variant="outline"
                disabled={submittingAction}
                onClick={async () => {
                  setSubmittingAction(true);
                  try {
                    const r = await fetch(`/api/issues/${issueId}/transition`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        newStatus: "UNDER_REVIEW",
                        reason: "Complaint reviewed by administrator.",
                      }),
                    });
                    if (r.ok) {
                      toast.success("Marked Under Review.");
                      await loadDetail();
                      router.refresh();
                    } else {
                      const j = await r.json().catch(() => ({}));
                      toast.error(j.error ?? "Status update failed.");
                    }
                  } finally {
                    setSubmittingAction(false);
                  }
                }}
              >
                Mark Under Review
              </Button>
            )}

            {permissions.isAdmin && !["CLOSED", "REJECTED", "DUPLICATE"].includes(issue.status) && (
              <Button size="sm" onClick={() => setAssignModal(true)}>
                <UserCheck className="h-3.5 w-3.5" />
                {workOrders.length > 0 ? "Reassign Technician" : "Assign Technician"}
              </Button>
            )}

            {permissions.isAssignedTech && (
              <Link
                href="/work-orders"
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-500"
              >
                Manage in Work Orders
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {permissions.isAdmin && (
              <>
                <Button size="sm" variant="outline" onClick={() => setOverrideModal(true)}>
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Override Priority
                </Button>
                {["SUBMITTED", "UNDER_REVIEW", "REOPENED"].includes(issue.status) && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={submittingAction}
                      onClick={async () => {
                        const reason = window.prompt(
                          "Reason for rejecting complaint (at least 5 characters):",
                          "Insufficient or invalid maintenance request"
                        );
                        if (!reason || reason.trim().length < 5) return;
                        if (!window.confirm("Confirm rejecting this complaint?")) return;
                        setSubmittingAction(true);
                        try {
                          const r = await fetch(`/api/issues/${issueId}/transition`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ newStatus: "REJECTED", reason }),
                          });
                          if (r.ok) {
                            toast.success("Complaint rejected.");
                            await loadDetail();
                            router.refresh();
                          } else {
                            const j = await r.json().catch(() => ({}));
                            toast.error(j.error ?? "Reject failed.");
                          }
                        } finally {
                          setSubmittingAction(false);
                        }
                      }}
                    >
                      Reject Complaint
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={submittingAction}
                      onClick={async () => {
                        const reason = window.prompt(
                          "Reference existing duplicate complaint (at least 5 characters):",
                          "Duplicate of existing active campus report"
                        );
                        if (!reason || reason.trim().length < 5) return;
                        if (!window.confirm("Mark this complaint as a duplicate?")) return;
                        setSubmittingAction(true);
                        try {
                          const r = await fetch(`/api/issues/${issueId}/transition`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ newStatus: "DUPLICATE", reason }),
                          });
                          if (r.ok) {
                            toast.success("Marked as duplicate.");
                            await loadDetail();
                            router.refresh();
                          } else {
                            const j = await r.json().catch(() => ({}));
                            toast.error(j.error ?? "Update failed.");
                          }
                        } finally {
                          setSubmittingAction(false);
                        }
                      }}
                    >
                      Mark Duplicate
                    </Button>
                  </>
                )}
                {issue.status !== "CLOSED" && issue.status !== "RESOLVED_AWAITING_VERIFICATION" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setVerifyModal("admin_close")}
                  >
                    Admin Close
                  </Button>
                )}
                {["CLOSED", "REJECTED", "DUPLICATE"].includes(issue.status) && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={submittingAction}
                    onClick={async () => {
                      const archived = !(issue as unknown as { is_archived?: boolean }).is_archived;
                      const reason = archived
                        ? window.prompt("Archive reason (recorded in audit_logs):", "Completed and verified")
                        : "Restored to active history";
                      if (archived && (!reason || reason.trim().length < 5)) return;
                      if (archived && !window.confirm("Archive this complaint from active directories?")) return;
                      setSubmittingAction(true);
                      try {
                        const r = await fetch(`/api/issues/${issueId}/archive`, {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ archived, reason }),
                        });
                        if (r.ok) {
                          toast.success(archived ? "Complaint archived." : "Complaint restored.");
                          await loadDetail();
                          router.refresh();
                        } else {
                          const j = await r.json().catch(() => ({}));
                          toast.error(j.error ?? "Archive action failed.");
                        }
                      } finally {
                        setSubmittingAction(false);
                      }
                    }}
                  >
                    {(issue as unknown as { is_archived?: boolean }).is_archived
                      ? "Restore from Archive"
                      : "Archive Report"}
                  </Button>
                )}
              </>
            )}
            <Button
              size="sm"
              variant="outline"
              className="no-print"
              onClick={() => window.print()}
            >
              Print Summary
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Main Column */}
        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Issue Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="whitespace-pre-wrap text-sm leading-relaxed">{issue.description}</p>

              {issue.custom_location_note && permissions.canViewPrivateFiles && (
                <p className="rounded-lg bg-secondary/60 px-3 py-2 text-xs text-muted-foreground">
                  <strong>Location note:</strong> {issue.custom_location_note}
                </p>
              )}

              {issue.closure_type && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
                  <span className="font-semibold">
                    {issue.closure_type === "VERIFIED_BY_REPORTER"
                      ? "Verified closure by reporter"
                      : "Documented administrative closure"}
                  </span>
                  {issue.closure_explanation && (
                    <p className="mt-1 text-muted-foreground">{issue.closure_explanation}</p>
                  )}
                </div>
              )}

              {/* Private Attachments */}
              {permissions.canViewPrivateFiles && attachments.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Submitted Attachments (Private Signed URLs)
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {attachments.map((att) => (
                      <a
                        key={att.id}
                        href={att.signedUrl ?? "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group overflow-hidden rounded-lg border border-border bg-secondary/40"
                      >
                        {att.signedUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={att.signedUrl}
                            alt={att.file_name}
                            className="h-32 w-full object-cover transition-transform group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-32 items-center justify-center text-xs text-muted-foreground">
                            <FileImage className="h-5 w-5" />
                          </div>
                        )}
                        <p className="truncate px-2 py-1 text-[11px] text-muted-foreground">
                          {att.file_name}
                        </p>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Repair Evidence */}
              {permissions.canViewPrivateFiles && evidence.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-500">
                    Technician Repair Evidence
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {evidence.map((ev) => (
                      <a
                        key={ev.id}
                        href={ev.signedUrl ?? "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="overflow-hidden rounded-lg border border-emerald-500/30 bg-emerald-500/5"
                      >
                        {ev.signedUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={ev.signedUrl}
                            alt={ev.file_name}
                            className="h-32 w-full object-cover"
                          />
                        )}
                        <div className="p-2 text-[11px]">
                          <p className="truncate font-medium">{ev.file_name}</p>
                          {ev.notes && <p className="text-muted-foreground">{ev.notes}</p>}
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Comments Thread */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageSquare className="h-4 w-4 text-emerald-500" />
                Discussion &amp; Updates ({comments.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {comments.length === 0 ? (
                <p className="text-xs text-muted-foreground">No comments posted yet.</p>
              ) : (
                <div className="space-y-3">
                  {comments.map((c) => (
                    <div
                      key={c.id}
                      className={`rounded-lg border p-3 text-sm ${
                        c.is_internal
                          ? "border-amber-500/30 bg-amber-500/5"
                          : "border-border bg-secondary/30"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold">
                          {c.profiles?.full_name ?? "Campus Member"}
                        </span>
                        <div className="flex items-center gap-2">
                          {c.is_internal && <Badge variant="warning">Internal Staff Note</Badge>}
                          <span className="text-muted-foreground">
                            {new Date(c.created_at).toLocaleString()}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm">{c.body}</p>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handlePostComment} className="space-y-3 border-t border-border pt-4">
                <Textarea
                  rows={3}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Add a clarification, status update, or diagnostic comment…"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {isStaff ? (
                    <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={isInternalComment}
                        onChange={(e) => setIsInternalComment(e.target.checked)}
                      />
                      Internal staff note (hidden from students)
                    </label>
                  ) : (
                    <span />
                  )}
                  <Button type="submit" size="sm" disabled={postingComment || !commentBody.trim()}>
                    {postingComment ? "Posting…" : "Post Comment"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Priority, Work Orders, Timeline */}
        <div className="space-y-5 lg:col-span-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Priority Explanation</CardTitle>
              <CardDescription className="text-xs">
                Recommended: {issue.recommended_priority} · Active: {issue.priority}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <ul className="space-y-1.5 text-muted-foreground">
                {(issue.priority_reasons ?? []).map((reason) => (
                  <li key={reason} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
              {issue.priority_override_reason && (
                <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-amber-700 dark:text-amber-300">
                  <strong>Admin Override:</strong> {issue.priority_override_reason}
                </div>
              )}
              {issue.sla_due_at && (
                <p className="pt-1 text-muted-foreground">
                  Service target: {new Date(issue.sla_due_at).toLocaleString()}
                </p>
              )}
            </CardContent>
          </Card>

          {!isStaff && reporterRepairSummary && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Maintenance Progress</CardTitle>
              </CardHeader>
              <CardContent className="text-xs leading-relaxed text-muted-foreground">
                {reporterRepairSummary}
              </CardContent>
            </Card>
          )}

          {isStaff && workOrders.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Work Orders</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {workOrders.map((wo) => (
                  <div key={wo.id} className="rounded-lg border border-border p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {wo.profiles?.full_name ?? "Assigned Technician"}
                      </span>
                      <Badge variant="secondary">{wo.status.replace(/_/g, " ")}</Badge>
                    </div>
                    {wo.repair_notes && (
                      <p className="mt-1 text-muted-foreground">{wo.repair_notes}</p>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <History className="h-4 w-4 text-emerald-500" />
                Lifecycle History
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {history.map((h) => (
                <div key={h.id} className="border-l-2 border-emerald-500/40 pl-3 text-xs">
                  <p className="font-semibold">
                    {h.previous_status ? `${h.previous_status} → ` : ""}
                    {h.new_status}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {h.profiles?.full_name ?? "System"} · {new Date(h.created_at).toLocaleString()}
                  </p>
                  {h.reason && <p className="mt-0.5 text-muted-foreground">{h.reason}</p>}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Assign Technician Modal */}
      <Dialog
        open={assignModal}
        onOpenChange={setAssignModal}
        title="Assign / Reassign Technician"
        description="Only active technicians in this campus are eligible. Ranked by availability, specialization match, and active workload."
      >
        <form onSubmit={handleAssign} className="space-y-4">
          {technicians.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground space-y-2">
              <p>No active technicians are provisioned in this campus yet.</p>
              <Link href="/admin/staff" className="text-emerald-500 font-medium hover:underline">
                Provision technician in Staff &amp; Roles →
              </Link>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="tech-search">Filter Technicians</Label>
                <Input
                  id="tech-search"
                  value={techSearch}
                  onChange={(e) => setTechSearch(e.target.value)}
                  placeholder="Search by name, specialization, or department…"
                />
              </div>
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {[...technicians]
                  .filter((t) => {
                    const q = techSearch.trim().toLowerCase();
                    if (!q) return true;
                    return `${t.full_name} ${t.email} ${t.specialization ?? ""} ${t.department_name ?? ""}`
                      .toLowerCase()
                      .includes(q);
                  })
                  .sort((a, b) => {
                    const availRank = (s: string) =>
                      s === "AVAILABLE" ? 0 : s === "UNSPECIFIED" ? 1 : s === "BUSY" ? 2 : 3;
                    const cat = (issue.issue_categories?.name ?? "").toLowerCase();
                    const aMatch =
                      a.specialization && cat && cat.includes(a.specialization.toLowerCase().split(" ")[0])
                        ? 0
                        : 1;
                    const bMatch =
                      b.specialization && cat && cat.includes(b.specialization.toLowerCase().split(" ")[0])
                        ? 0
                        : 1;
                    return (
                      availRank(a.availability_status) - availRank(b.availability_status) ||
                      aMatch - bMatch ||
                      a.overdue_count - b.overdue_count ||
                      a.active_count - b.active_count
                    );
                  })
                  .map((t, idx) => {
                    const isSelected = selectedTechId === t.id;
                    const isRecommended =
                      idx === 0 &&
                      t.availability_status !== "ON_LEAVE" &&
                      t.availability_status !== "OFF_DUTY";
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTechId(t.id)}
                        className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? "border-emerald-500 bg-emerald-500/10"
                            : "border-border hover:bg-secondary/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">{t.full_name}</span>
                          <div className="flex items-center gap-1">
                            {isRecommended && (
                              <Badge variant="default" className="text-[10px]">
                                Recommended
                              </Badge>
                            )}
                            <Badge
                              variant={
                                t.availability_status === "AVAILABLE"
                                  ? "default"
                                  : t.availability_status === "BUSY"
                                    ? "warning"
                                    : "secondary"
                              }
                              className="text-[10px]"
                            >
                              {t.availability_status === "UNSPECIFIED"
                                ? "Availability not set"
                                : t.availability_status.replace(/_/g, " ")}
                            </Badge>
                          </div>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {t.specialization ?? "General specialization"} ·{" "}
                          {t.department_name ?? "No dept"} · {t.active_count} active
                          {t.overdue_count > 0 ? ` (${t.overdue_count} overdue)` : ""}
                        </p>
                      </button>
                    );
                  })}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="assign-tech">Selected Technician</Label>
                <Select
                  id="assign-tech"
                  value={selectedTechId}
                  onChange={(e) => setSelectedTechId(e.target.value)}
                >
                  {technicians.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name} ({t.email})
                    </option>
                  ))}
                </Select>
              </div>
            </>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="assign-note">Dispatch Instructions (Optional)</Label>
            <Textarea
              id="assign-note"
              rows={3}
              value={assignNote}
              onChange={(e) => setAssignNote(e.target.value)}
              placeholder="Access keys, safety notes, or priority context…"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAssignModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submittingAction || !selectedTechId}>
              {submittingAction ? "Assigning…" : "Assign Work Order"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Priority Override Modal */}
      <Dialog
        open={overrideModal}
        onOpenChange={setOverrideModal}
        title="Override Issue Priority"
        description="All priority overrides require an audit-logged justification."
      >
        <form onSubmit={handlePriorityOverride} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="override-prio">New Priority</Label>
            <Select
              id="override-prio"
              value={overridePriority}
              onChange={(e) => setOverridePriority(e.target.value as IssuePriority)}
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="override-reason">Audit Explanation *</Label>
            <Textarea
              id="override-reason"
              rows={3}
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Explain why the automated recommendation is being adjusted…"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOverrideModal(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submittingAction || overrideReason.trim().length < 5}
            >
              Save Override
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Verify / Reopen / Admin Close Modal */}
      <Dialog
        open={verifyModal !== null}
        onOpenChange={(o) => !o && setVerifyModal(null)}
        title={
          verifyModal === "verify"
            ? "Verify Repair & Close Issue"
            : verifyModal === "reopen"
              ? "Reopen Issue"
              : "Documented Administrative Closure"
        }
      >
        <div className="space-y-4">
          {verifyModal === "verify" && (
            <div className="space-y-1.5">
              <Label htmlFor="verify-rating">Repair Satisfaction Rating</Label>
              <Select
                id="verify-rating"
                value={String(rating)}
                onChange={(e) => setRating(Number(e.target.value))}
              >
                <option value="5">5 — Completely resolved</option>
                <option value="4">4 — Good resolution</option>
                <option value="3">3 — Acceptable</option>
                <option value="2">2 — Minor remaining concern</option>
                <option value="1">1 — Barely acceptable</option>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="transition-reason">
              {verifyModal === "verify" ? "Verification Note (Optional)" : "Required Explanation *"}
            </Label>
            <Textarea
              id="transition-reason"
              rows={3}
              value={transitionReason}
              onChange={(e) => setTransitionReason(e.target.value)}
              placeholder={
                verifyModal === "reopen"
                  ? "Explain why the issue remains unresolved…"
                  : verifyModal === "admin_close"
                    ? "Document why an administrator closure is necessary…"
                    : "Optional confirmation note…"
              }
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setVerifyModal(null)}>
              Cancel
            </Button>
            <Button
              variant={verifyModal === "reopen" ? "destructive" : "default"}
              disabled={
                submittingAction ||
                ((verifyModal === "reopen" || verifyModal === "admin_close") &&
                  transitionReason.trim().length < 5)
              }
              onClick={() => {
                if (verifyModal === "verify") {
                  void handleTransition("CLOSED", {
                    reason: transitionReason || "Verified as fixed by reporter",
                    closureType: "VERIFIED_BY_REPORTER",
                    rating,
                  });
                } else if (verifyModal === "reopen") {
                  void handleTransition("REOPENED", { reason: transitionReason });
                } else if (verifyModal === "admin_close") {
                  void handleTransition("CLOSED", {
                    reason: transitionReason,
                    closureType: "ADMIN_CLOSED",
                  });
                }
              }}
            >
              {submittingAction ? "Saving…" : "Confirm"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
