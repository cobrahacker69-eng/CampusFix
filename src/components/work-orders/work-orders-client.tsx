"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Play,
  UploadCloud,
  Wrench,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { PRIORITY_META, WORK_ORDER_STATUS_META } from "@/lib/issues/constants";
import type { IssuePriority, UserRole, WorkOrderStatus } from "@/types/domain";

export interface WorkOrderRow {
  id: string;
  status: WorkOrderStatus;
  technician_id?: string;
  repair_notes: string | null;
  created_at: string;
  accepted_at: string | null;
  completed_at: string | null;
  profiles?: { full_name: string; email: string } | null;
  issues: {
    id: string;
    reference_code: string;
    title: string;
    priority: IssuePriority;
    status: string;
    sla_due_at: string | null;
    floor_label: string;
    buildings?: { name: string } | null;
    locations?: { room_code: string; name: string } | null;
  } | null;
}

export function WorkOrdersClient({
  initialOrders,
  role = "TECHNICIAN",
  initialStatus = "",
}: {
  initialOrders: WorkOrderRow[];
  role?: UserRole;
  initialStatus?: string;
}) {
  const router = useRouter();
  const [orders, setOrders] = React.useState(initialOrders);
  const [completeModal, setCompleteModal] = React.useState<WorkOrderRow | null>(null);
  const [notes, setNotes] = React.useState("");
  const [evidenceFile, setEvidenceFile] = React.useState<File | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState(initialStatus);

  const runAction = async (
    orderId: string,
    action: "ACCEPT" | "DECLINE" | "START" | "COMPLETE",
    repairNotes?: string
  ) => {
    setSubmitting(true);
    try {
      if (action === "COMPLETE" && evidenceFile) {
        const fd = new FormData();
        fd.append("file", evidenceFile);
        if (repairNotes) fd.append("notes", repairNotes);
        const evRes = await fetch(`/api/work-orders/${orderId}/evidence`, {
          method: "POST",
          body: fd,
        });
        if (!evRes.ok) {
          const evErr = await evRes.json().catch(() => ({}));
          toast.error(evErr.error ?? "Evidence upload failed.");
          return;
        }
      }

      const res = await fetch(`/api/work-orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, repairNotes: repairNotes || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Work order update failed.");
        return;
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? { ...o, status: data.workOrder.status, repair_notes: data.workOrder.repair_notes }
            : o
        )
      );
      toast.success(`Work order updated (${action})`);
      setCompleteModal(null);
      setNotes("");
      setEvidenceFile(null);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const now = new Date();
  const isAdmin = role === "ADMINISTRATOR";
  const filteredOrders = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter && o.status !== statusFilter) return false;
      if (q) {
        const hay = `${o.issues?.reference_code ?? ""} ${o.issues?.title ?? ""} ${o.issues?.buildings?.name ?? ""} ${o.profiles?.full_name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, search, statusFilter]);
  const activeOrders = filteredOrders.filter((o) => !["COMPLETED", "REASSIGNED", "DECLINED"].includes(o.status));
  const historyOrders = filteredOrders.filter((o) => ["COMPLETED", "REASSIGNED", "DECLINED"].includes(o.status));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isAdmin ? "Campus Work Orders Control" : "Technician Work Orders"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isAdmin
              ? "Monitor active technician assignments, unaccepted tasks, SLA deadlines, and completed repairs across the active campus."
              : "Accept assignments, track SLA deadlines, upload completion evidence, and submit repairs for verification."}
          </p>
        </div>
        {isAdmin && (
          <Link
            href="/admin/issues"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium hover:bg-secondary"
          >
            Open Triage &amp; Dispatch →
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search reference (CF-2026-), title, building, or technician…"
          className="sm:col-span-2"
        />
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter work orders by status"
        >
          <option value="">All Work Order Statuses</option>
          <option value="PENDING_ACCEPTANCE">Pending Acceptance</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
          <option value="REASSIGNED">Reassigned</option>
        </Select>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Wrench className="h-4 w-4 text-emerald-500" />
            Active Assignments ({activeOrders.length})
          </CardTitle>
          <CardDescription>
            {isAdmin
              ? "All active technician work orders across the selected campus."
              : "Only work orders assigned directly to you appear here."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {activeOrders.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No active work orders assigned right now.
            </p>
          ) : (
            activeOrders.map((wo) => {
              const isOverdue =
                wo.issues?.sla_due_at && new Date(wo.issues.sla_due_at) < now;
              return (
                <div
                  key={wo.id}
                  className="flex flex-col gap-3 rounded-xl border border-border p-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-emerald-500">
                        {wo.issues?.reference_code}
                      </span>
                      <Badge variant={WORK_ORDER_STATUS_META[wo.status].variant}>
                        {WORK_ORDER_STATUS_META[wo.status].label}
                      </Badge>
                      {wo.issues && (
                        <Badge variant={PRIORITY_META[wo.issues.priority].variant}>
                          {PRIORITY_META[wo.issues.priority].label}
                        </Badge>
                      )}
                      {isOverdue && (
                        <Badge variant="danger">
                          <Clock className="h-3 w-3" />
                          Overdue
                        </Badge>
                      )}
                    </div>
                    <Link
                      href={wo.issues ? `/issues/${wo.issues.id}` : "#"}
                      className="block text-sm font-semibold hover:text-emerald-500"
                    >
                      {wo.issues?.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {wo.issues?.buildings?.name}{" "}
                      {wo.issues?.locations
                        ? `· ${wo.issues.locations.room_code} (${wo.issues.locations.name})`
                        : `· ${wo.issues?.floor_label}`}
                      {wo.issues?.sla_due_at &&
                        ` · Due ${new Date(wo.issues.sla_due_at).toLocaleString()}`}
                    </p>
                    {wo.repair_notes && (
                      <p className="text-xs text-muted-foreground">Note: {wo.repair_notes}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {wo.status === "PENDING_ACCEPTANCE" && (
                      <>
                        <Button
                          size="sm"
                          disabled={submitting}
                          onClick={() => void runAction(wo.id, "ACCEPT")}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={submitting}
                          onClick={() => void runAction(wo.id, "DECLINE", "Requires reassignment")}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Decline
                        </Button>
                      </>
                    )}
                    {wo.status === "ACCEPTED" && (
                      <Button
                        size="sm"
                        disabled={submitting}
                        onClick={() => void runAction(wo.id, "START", "Repair work started")}
                      >
                        <Play className="h-3.5 w-3.5" />
                        Start Repair
                      </Button>
                    )}
                    {(wo.status === "ACCEPTED" || wo.status === "IN_PROGRESS") && (
                      <Button
                        size="sm"
                        variant="default"
                        onClick={() => {
                          setCompleteModal(wo);
                          setNotes(wo.repair_notes ?? "");
                        }}
                      >
                        <UploadCloud className="h-3.5 w-3.5" />
                        Submit Completion
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {historyOrders.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Repair History ({historyOrders.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {historyOrders.map((wo) => (
              <div
                key={wo.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-xs"
              >
                <div>
                  <Link
                    href={wo.issues ? `/issues/${wo.issues.id}` : "#"}
                    className="font-semibold hover:text-emerald-500"
                  >
                    {wo.issues?.reference_code} · {wo.issues?.title}
                  </Link>
                  {wo.repair_notes && (
                    <p className="mt-0.5 text-muted-foreground">{wo.repair_notes}</p>
                  )}
                </div>
                <Badge variant={WORK_ORDER_STATUS_META[wo.status].variant}>
                  {WORK_ORDER_STATUS_META[wo.status].label}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog
        open={completeModal !== null}
        onOpenChange={(o) => !o && setCompleteModal(null)}
        title="Submit Completed Repair for Verification"
        description="Provide concise repair notes and optional photographic evidence to submit for Administrator verification."
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="wo-complete-notes">Repair Notes *</Label>
            <Textarea
              id="wo-complete-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Replaced defective HDMI wall plate and tested signal with classroom display…"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="wo-evidence">Completion Photo Evidence (Optional, JPEG/PNG/WEBP ≤ 5 MB)</Label>
            <input
              id="wo-evidence"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-medium"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCompleteModal(null)}>
              Cancel
            </Button>
            <Button
              disabled={submitting || notes.trim().length < 5}
              onClick={() => completeModal && void runAction(completeModal.id, "COMPLETE", notes)}
            >
              {submitting ? "Submitting…" : "Submit for Admin Verification"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
