"use client";

import * as React from "react";
import { Eye, Megaphone, Play, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

type AnnCategory =
  | "SCHEDULED_MAINTENANCE"
  | "SERVICE_INTERRUPTION"
  | "FACILITY_UPDATE"
  | "GENERAL_NOTICE"
  | "SAFETY_ADVISORY";
type AnnStatus = "DRAFT" | "SCHEDULED" | "PUBLISHED" | "ARCHIVED";

interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  severity: "INFO" | "ADVISORY" | "URGENT";
  category?: AnnCategory;
  status?: AnnStatus;
  is_published: boolean;
  published_at: string | null;
  scheduled_for?: string | null;
  expires_at?: string | null;
  target_roles?: string[];
  target_department_ids?: string[];
  created_at: string;
}

const ALL_ROLES = ["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"] as const;

export function AnnouncementsAdminClient({
  campusName,
  initialRows,
  departments = [],
  activeMembers = [],
}: {
  campusName: string;
  initialRows: AnnouncementRow[];
  departments?: Array<{ id: string; code: string; name: string }>;
  activeMembers?: Array<{ role: string; department_id: string | null }>;
}) {
  const [rows, setRows] = React.useState(initialRows);
  const [editId, setEditId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [severity, setSeverity] = React.useState<"INFO" | "ADVISORY" | "URGENT">("INFO");
  const [category, setCategory] = React.useState<AnnCategory>("GENERAL_NOTICE");
  const [status, setStatus] = React.useState<AnnStatus>("PUBLISHED");
  const [scheduledFor, setScheduledFor] = React.useState("");
  const [expiresAt, setExpiresAt] = React.useState("");
  const [targetRoles, setTargetRoles] = React.useState<string[]>([...ALL_ROLES]);
  const [targetDeptId, setTargetDeptId] = React.useState("");
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const recipientEstimate = React.useMemo(() => {
    return activeMembers.filter((m) => {
      if (!targetRoles.includes(m.role)) return false;
      if (targetDeptId && m.department_id !== targetDeptId) return false;
      return true;
    }).length;
  }, [activeMembers, targetRoles, targetDeptId]);

  const resetForm = () => {
    setEditId(null);
    setTitle("");
    setBody("");
    setSeverity("INFO");
    setCategory("GENERAL_NOTICE");
    setStatus("PUBLISHED");
    setScheduledFor("");
    setExpiresAt("");
    setTargetRoles([...ALL_ROLES]);
    setTargetDeptId("");
  };

  const saveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editId ? { id: editId } : {}),
          title,
          body,
          severity,
          category,
          status,
          scheduledFor: scheduledFor ? `${scheduledFor}:00+05:30` : null,
          expiresAt: expiresAt ? `${expiresAt}:00+05:30` : null,
          targetRoles,
          targetDepartmentIds: targetDeptId ? [targetDeptId] : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error ?? "Failed saving announcement");
      if (editId) {
        setRows((prev) => prev.map((r) => (r.id === editId ? data.announcement : r)));
      } else {
        setRows((prev) => [data.announcement, ...prev]);
      }
      resetForm();
      toast.success(
        status === "PUBLISHED"
          ? `Published! Notified ${data.notifiedCount ?? 0} member(s).`
          : `Saved as ${status.toLowerCase()}.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const runScheduled = async () => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_scheduled" }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error ?? "Failed processing schedule");
      toast.success(
        `Processed schedule: ${data.publishedCount} published, ${data.archivedCount} expired/archived.`
      );
      window.location.reload();
    } finally {
      setSubmitting(false);
    }
  };

  const setRowStatus = async (id: string, nextStatus: AnnStatus) => {
    const res = await fetch("/api/admin/announcements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_status", id, status: nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error ?? "Failed updating announcement");
    setRows((prev) => prev.map((r) => (r.id === id ? data.announcement : r)));
    toast.success(`Announcement marked ${nextStatus.toLowerCase()}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Campus Notice Board</h1>
          <p className="text-sm text-muted-foreground">
            {campusName} · Prototype maintenance notices (not official institutional communications).
          </p>
        </div>
        <Button variant="outline" size="sm" disabled={submitting} onClick={() => void runScheduled()}>
          <Play className="h-3.5 w-3.5" />
          Process Scheduled &amp; Expiry
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="h-4 w-4 text-emerald-500" />
              {editId ? "Edit Notice" : "Create Campus Notice"}
            </CardTitle>
            <CardDescription>
              Estimated recipients in active campus: <strong>{recipientEstimate}</strong> member(s)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveAnnouncement} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="ann-title">Title *</Label>
                <Input
                  id="ann-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Scheduled transformer maintenance — Block A"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="ann-cat">Category</Label>
                  <Select
                    id="ann-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as AnnCategory)}
                  >
                    <option value="GENERAL_NOTICE">General Notice</option>
                    <option value="SCHEDULED_MAINTENANCE">Scheduled Maintenance</option>
                    <option value="SERVICE_INTERRUPTION">Service Interruption</option>
                    <option value="FACILITY_UPDATE">Facility Update</option>
                    <option value="SAFETY_ADVISORY">Safety Advisory</option>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ann-sev">Severity</Label>
                  <Select
                    id="ann-sev"
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as "INFO" | "ADVISORY" | "URGENT")}
                  >
                    <option value="INFO">Info</option>
                    <option value="ADVISORY">Advisory</option>
                    <option value="URGENT">Urgent</option>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="ann-status">Lifecycle Action</Label>
                  <Select
                    id="ann-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as AnnStatus)}
                  >
                    <option value="PUBLISHED">Publish Now</option>
                    <option value="DRAFT">Save as Draft</option>
                    <option value="SCHEDULED">Schedule (IST)</option>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ann-dept">Department Scope</Label>
                  <Select
                    id="ann-dept"
                    value={targetDeptId}
                    onChange={(e) => setTargetDeptId(e.target.value)}
                  >
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} · {d.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {status === "SCHEDULED" && (
                <div className="space-y-1">
                  <Label htmlFor="ann-sched">Publish At (IST)</Label>
                  <Input
                    id="ann-sched"
                    type="datetime-local"
                    value={scheduledFor}
                    onChange={(e) => setScheduledFor(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="space-y-1">
                <Label htmlFor="ann-exp">Expiry (IST, Optional)</Label>
                <Input
                  id="ann-exp"
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label>Target Roles</Label>
                <div className="flex flex-wrap gap-2 text-xs">
                  {ALL_ROLES.map((r) => (
                    <label key={r} className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={targetRoles.includes(r)}
                        onChange={(e) =>
                          setTargetRoles((prev) =>
                            e.target.checked ? [...prev, r] : prev.filter((x) => x !== r)
                          )
                        }
                      />
                      {r}
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="ann-body">Message *</Label>
                <Textarea
                  id="ann-body"
                  rows={4}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Include affected buildings, maintenance window, and contact instructions…"
                  required
                />
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewOpen(true)}
                  disabled={!title.trim()}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Preview
                </Button>
                <Button type="submit" disabled={submitting || targetRoles.length === 0} className="flex-1">
                  {submitting ? "Saving…" : editId ? "Update Notice" : "Save Notice"}
                </Button>
                {editId && (
                  <Button type="button" variant="ghost" onClick={resetForm}>
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone className="h-4 w-4 text-emerald-500" />
              Notice History ({rows.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {rows.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No notices created yet.
              </p>
            ) : (
              rows.map((a) => {
                const effStatus: AnnStatus =
                  a.status ?? (a.is_published ? "PUBLISHED" : "DRAFT");
                return (
                  <div key={a.id} className="rounded-xl border border-border p-4 text-sm space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{a.title}</span>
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
                        <Badge variant={effStatus === "PUBLISHED" ? "default" : "secondary"}>
                          {effStatus}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditId(a.id);
                            setTitle(a.title);
                            setBody(a.body);
                            setSeverity(a.severity);
                            setCategory(a.category ?? "GENERAL_NOTICE");
                            setStatus(effStatus === "ARCHIVED" ? "DRAFT" : effStatus);
                            setTargetRoles(a.target_roles ?? [...ALL_ROLES]);
                            setTargetDeptId(a.target_department_ids?.[0] ?? "");
                          }}
                        >
                          Edit
                        </Button>
                        {effStatus !== "PUBLISHED" && (
                          <Button size="sm" onClick={() => void setRowStatus(a.id, "PUBLISHED")}>
                            Publish
                          </Button>
                        )}
                        {effStatus !== "ARCHIVED" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void setRowStatus(a.id, "ARCHIVED")}
                          >
                            Archive
                          </Button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">{a.body}</p>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen} title="Notice Preview (Prototype)">
        <div className="space-y-3 text-xs">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">CampusFix Prototype Notice</Badge>
            <Badge variant="info">{category.replace(/_/g, " ")}</Badge>
          </div>
          <h3 className="text-base font-bold">{title || "Untitled Notice"}</h3>
          <p className="whitespace-pre-wrap text-muted-foreground">{body}</p>
          <p className="border-t border-border pt-2 text-[11px] text-muted-foreground">
            Recipients: {recipientEstimate} active member(s) ({targetRoles.join(", ")})
          </p>
        </div>
      </Dialog>
    </div>
  );
}
