"use client";

import * as React from "react";
import { Megaphone, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  severity: "INFO" | "ADVISORY" | "URGENT";
  is_published: boolean;
  published_at: string | null;
  created_at: string;
}

export function AnnouncementsAdminClient({
  initialRows,
}: {
  initialRows: AnnouncementRow[];
}) {
  const [rows, setRows] = React.useState(initialRows);
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [severity, setSeverity] = React.useState<"INFO" | "ADVISORY" | "URGENT">("INFO");
  const [submitting, setSubmitting] = React.useState(false);

  const createAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body, severity, isPublished: true }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error ?? "Failed creating announcement");
      setRows((prev) => [data.announcement, ...prev]);
      setTitle("");
      setBody("");
      toast.success("Announcement published and campus members notified.");
    } finally {
      setSubmitting(false);
    }
  };

  const togglePublish = async (id: string, isPublished: boolean) => {
    const res = await fetch("/api/admin/announcements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isPublished }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error ?? "Failed updating announcement");
    setRows((prev) => prev.map((r) => (r.id === id ? data.announcement : r)));
    toast.success(isPublished ? "Published" : "Unpublished");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Campus Announcements</h1>
        <p className="text-sm text-muted-foreground">
          Publish scheduled maintenance advisories, water/power shutoff notices, and emergency
          updates.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="h-4 w-4 text-emerald-500" />
              Publish Announcement
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createAnnouncement} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="ann-title">Title</Label>
                <Input
                  id="ann-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Scheduled transformer maintenance — Block A"
                  required
                />
              </div>
              <div className="space-y-1.5">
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
              <div className="space-y-1.5">
                <Label htmlFor="ann-body">Message</Label>
                <Textarea
                  id="ann-body"
                  rows={4}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Include affected buildings, maintenance window, and contact instructions…"
                  required
                />
              </div>
              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? "Publishing…" : "Publish & Notify Campus"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Megaphone className="h-4 w-4 text-emerald-500" />
              All Announcements ({rows.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {rows.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No announcements created yet.
              </p>
            ) : (
              rows.map((a) => (
                <div key={a.id} className="rounded-xl border border-border p-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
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
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void togglePublish(a.id, !a.is_published)}
                    >
                      {a.is_published ? "Unpublish" : "Publish"}
                    </Button>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">{a.body}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
