"use client";

import * as React from "react";
import { CalendarClock, CheckCircle2, Play, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

export interface PreventiveScheduleRow {
  id: string;
  title: string;
  asset_id: string | null;
  location_id: string | null;
  frequency_days: number;
  next_due_date: string;
  last_completed_at: string | null;
  assigned_technician_id: string | null;
  notes: string | null;
  is_active: boolean;
  assets?: { id: string; asset_tag: string; name: string } | null;
  locations?: { id: string; room_code: string; name: string } | null;
  profiles?: { id: string; full_name: string } | null;
}

export interface PreventiveLogRow {
  id: string;
  schedule_id: string;
  performed_at: string;
  summary: string;
  assets?: { asset_tag: string; name: string } | null;
  profiles?: { full_name: string } | null;
}

export function PreventiveMaintenancePanel({
  role,
  initialSchedules,
  initialLogs,
  assets,
  locations,
  technicians,
  todayIst,
}: {
  role: string;
  initialSchedules: PreventiveScheduleRow[];
  initialLogs: PreventiveLogRow[];
  assets: Array<{ id: string; asset_tag: string; name: string }>;
  locations: Array<{ id: string; room_code: string; name: string }>;
  technicians: Array<{ id: string; full_name: string }>;
  todayIst: string;
}) {
  const [schedules, setSchedules] = React.useState(initialSchedules);
  const [logs, setLogs] = React.useState(initialLogs);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [completeTarget, setCompleteTarget] = React.useState<PreventiveScheduleRow | null>(null);
  const [completeSummary, setCompleteSummary] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const [title, setTitle] = React.useState("");
  const [assetId, setAssetId] = React.useState("");
  const [locationId, setLocationId] = React.useState("");
  const [frequencyDays, setFrequencyDays] = React.useState("30");
  const [nextDueDate, setNextDueDate] = React.useState(todayIst);
  const [techId, setTechId] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const isAdmin = role === "ADMINISTRATOR";
  const isStaff = role === "ADMINISTRATOR" || role === "TECHNICIAN";

  const refresh = async () => {
    const res = await fetch("/api/admin/preventive", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setSchedules(data.schedules ?? []);
      setLogs(data.logs ?? []);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/preventive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          title,
          assetId: assetId || null,
          locationId: locationId || null,
          frequencyDays: Number(frequencyDays),
          nextDueDate,
          assignedTechnicianId: techId || null,
          notes: notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed creating preventive schedule");
        return;
      }
      toast.success("Preventive inspection schedule created");
      setTitle("");
      setNotes("");
      setCreateOpen(false);
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleRunDue = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/preventive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_due" }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed checking due schedules");
        return;
      }
      toast.success(
        data.triggeredCount > 0
          ? `Dispatched ${data.triggeredCount} due preventive reminder(s).`
          : "No new due schedules to dispatch (duplicate reminders prevented)."
      );
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/preventive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete",
          scheduleId: completeTarget.id,
          summary: completeSummary,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed logging service");
        return;
      }
      toast.success("Service logged and next due date advanced");
      setCompleteTarget(null);
      setCompleteSummary("");
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleArchive = async (scheduleId: string) => {
    const res = await fetch("/api/admin/preventive", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "archive", scheduleId }),
    });
    if (res.ok) {
      toast.success("Schedule archived");
      await refresh();
    }
  };

  const activeSchedules = schedules.filter((s) => s.is_active);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="h-4 w-4 text-emerald-500" />
            Preventive Maintenance Schedules ({activeSchedules.length})
          </CardTitle>
          <CardDescription>
            Admin-configured recurring inspections, idempotent due reminders, and service logs.
          </CardDescription>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleRunDue()}>
              <Play className="h-3.5 w-3.5" />
              Run Due Reminders
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add Schedule
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {activeSchedules.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            No preventive inspection schedules configured for this campus yet. Administrators can
            add recurring equipment or room inspection schedules above.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {activeSchedules.map((s) => {
              const isOverdue = s.next_due_date < todayIst;
              const isDueToday = s.next_due_date === todayIst;
              return (
                <div
                  key={s.id}
                  className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                    isOverdue
                      ? "border-red-500/40 bg-red-500/5"
                      : isDueToday
                        ? "border-amber-500/40 bg-amber-500/5"
                        : "border-border"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm">{s.title}</span>
                    <Badge variant={isOverdue ? "danger" : isDueToday ? "warning" : "default"}>
                      {isOverdue ? "Overdue" : isDueToday ? "Due Today" : `Due ${s.next_due_date}`}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">
                    Every {s.frequency_days} day(s)
                    {s.assets ? ` · Asset: ${s.assets.asset_tag}` : ""}
                    {s.locations ? ` · Room: ${s.locations.room_code}` : ""}
                    {s.profiles ? ` · Tech: ${s.profiles.full_name}` : ""}
                  </p>
                  {isStaff && (
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setCompleteTarget(s)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Log Service
                      </Button>
                      {isAdmin && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleArchive(s.id)}
                          aria-label={`Archive ${s.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {logs.length > 0 && (
          <div className="border-t border-border pt-3">
            <p className="mb-2 text-xs font-semibold text-foreground">
              Recent Completed Preventive Services ({logs.length})
            </p>
            <div className="space-y-1.5">
              {logs.slice(0, 5).map((l) => (
                <div
                  key={l.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-[11px]"
                >
                  <div>
                    <span className="font-medium">{l.summary}</span>
                    {l.assets && (
                      <span className="ml-2 font-mono text-emerald-500">{l.assets.asset_tag}</span>
                    )}
                  </div>
                  <span className="text-muted-foreground">
                    {l.profiles?.full_name ?? "Staff"} ·{" "}
                    {new Date(l.performed_at).toLocaleDateString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>

      {/* Create Schedule Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen} title="New Preventive Schedule">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="pm-title">Inspection Title *</Label>
            <Input
              id="pm-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Quarterly Projector Filter Cleaning"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="pm-freq">Frequency (Days) *</Label>
              <Input
                id="pm-freq"
                type="number"
                min={1}
                max={730}
                value={frequencyDays}
                onChange={(e) => setFrequencyDays(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="pm-due">Next Due Date *</Label>
              <Input
                id="pm-due"
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Select value={assetId} onChange={(e) => setAssetId(e.target.value)}>
              <option value="">Optional asset…</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.asset_tag} · {a.name}
                </option>
              ))}
            </Select>
            <Select value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              <option value="">Optional room…</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.room_code} · {l.name}
                </option>
              ))}
            </Select>
          </div>
          <Select value={techId} onChange={(e) => setTechId(e.target.value)}>
            <option value="">Assign technician (optional)…</option>
            {technicians.map((t) => (
              <option key={t.id} value={t.id}>
                {t.full_name}
              </option>
            ))}
          </Select>
          <Textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Checklist or safety notes…"
          />
          <Button type="submit" size="sm" className="w-full" disabled={busy}>
            Save Preventive Schedule
          </Button>
        </form>
      </Dialog>

      {/* Complete Service Dialog */}
      <Dialog
        open={completeTarget !== null}
        onOpenChange={(o) => !o && setCompleteTarget(null)}
        title={`Log Service: ${completeTarget?.title ?? ""}`}
      >
        <form onSubmit={handleComplete} className="space-y-3">
          <Label htmlFor="pm-summary">Service Summary *</Label>
          <Textarea
            id="pm-summary"
            rows={3}
            value={completeSummary}
            onChange={(e) => setCompleteSummary(e.target.value)}
            placeholder="Describe inspection findings and maintenance performed…"
            required
          />
          <Button type="submit" size="sm" className="w-full" disabled={busy}>
            Complete &amp; Advance Next Due Date
          </Button>
        </form>
      </Dialog>
    </Card>
  );
}
