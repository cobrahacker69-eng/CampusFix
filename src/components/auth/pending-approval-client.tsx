"use client";

import * as React from "react";
import { CheckCircle2, Clock, LogOut, RefreshCw, ShieldAlert, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CampusFixLogo } from "@/components/brand/campusfix-logo";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { broadcastAuthChange } from "@/lib/auth/session-sync";

export interface PendingRequestSummary {
  id: string;
  campus_id: string;
  requested_role: "TECHNICIAN" | "FACULTY";
  identifier: string;
  department: string | null;
  designation: string | null;
  specialization: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  review_notes: string | null;
  created_at: string;
  campuses?: { name: string; slug: string } | null;
}

export function PendingApprovalClient({
  fullName,
  email,
  initialRequests,
  approvedRoles,
}: {
  fullName: string;
  email: string;
  initialRequests: PendingRequestSummary[];
  approvedRoles: Array<{ campusId: string; role: string }>;
}) {
  const [requests, setRequests] = React.useState(initialRequests);
  const [refreshing, setRefreshing] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const latest = requests[0] ?? null;
  const isApproved =
    latest?.status === "APPROVED" ||
    approvedRoles.some((m) => m.role === "TECHNICIAN" || m.role === "FACULTY");

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/auth/access-requests", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as { requests?: PendingRequestSummary[] };
        if (json.requests) {
          setRequests(json.requests);
          if (json.requests.some((r) => r.status === "APPROVED")) {
            window.location.reload();
          }
        }
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleEnterApproved = async () => {
    const approvedMem = approvedRoles.find((m) => m.role === "TECHNICIAN" || m.role === "FACULTY");
    if (approvedMem) {
      await fetch("/api/campus/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campusId: approvedMem.campusId }),
      });
    }
    window.location.replace("/dashboard");
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      }
      await fetch("/api/auth/logout", { method: "POST" });
      broadcastAuthChange("SIGNED_OUT", null);
      window.location.replace("/login");
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 py-10 text-slate-100">
      <div className="mb-6">
        <CampusFixLogo size="md" />
      </div>

      <Card className="w-full max-w-xl border-slate-800 bg-slate-900/90 text-slate-100 shadow-2xl">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-lg text-white">
              {isApproved ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  Access Approved
                </>
              ) : latest?.status === "REJECTED" ? (
                <>
                  <XCircle className="h-5 w-5 text-red-400" />
                  Access Request Not Approved
                </>
              ) : (
                <>
                  <Clock className="h-5 w-5 text-amber-400" />
                  Awaiting Administrator Approval
                </>
              )}
            </CardTitle>
            {latest && (
              <Badge
                variant={
                  isApproved
                    ? "default"
                    : latest.status === "REJECTED"
                      ? "danger"
                      : "warning"
                }
              >
                {isApproved ? "APPROVED" : latest.status}
              </Badge>
            )}
          </div>
          <CardDescription className="text-slate-300">
            Signed in as <strong className="text-white">{fullName}</strong> ({email})
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {isApproved ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-100">
              Your requested campus role has been approved by the Campus Administrator. You can now
              enter your dedicated workspace.
            </div>
          ) : latest?.status === "REJECTED" ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
              <p className="font-semibold">This access request was declined by the Administrator.</p>
              {latest.review_notes && <p className="mt-1 text-xs">{latest.review_notes}</p>}
            </div>
          ) : (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
              <p className="font-semibold">Verification complete — pending Administrator review</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-200/90">
                Your email is verified and your{" "}
                <strong>{latest?.requested_role ?? "Staff"}</strong> access request is queued for
                review by the sole Campus Administrator. Privileged permissions are not granted
                until approved. You will receive an in-app notification once a decision is made.
              </p>
            </div>
          )}

          {latest && (
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs sm:grid-cols-2">
              <div>
                <p className="text-slate-400">Requested Role</p>
                <p className="font-semibold text-white">{latest.requested_role}</p>
              </div>
              <div>
                <p className="text-slate-400">Campus</p>
                <p className="font-semibold text-white">{latest.campuses?.name ?? "CampusFix"}</p>
              </div>
              <div>
                <p className="text-slate-400">Employee ID</p>
                <p className="font-mono text-white">{latest.identifier}</p>
              </div>
              {latest.department && (
                <div>
                  <p className="text-slate-400">Department</p>
                  <p className="text-white">{latest.department}</p>
                </div>
              )}
              {latest.specialization && (
                <div className="sm:col-span-2">
                  <p className="text-slate-400">Maintenance Specialization</p>
                  <p className="text-white">{latest.specialization}</p>
                </div>
              )}
              {latest.designation && (
                <div className="sm:col-span-2">
                  <p className="text-slate-400">Designation</p>
                  <p className="text-white">{latest.designation}</p>
                </div>
              )}
            </div>
          )}

          {!latest && (
            <div className="flex items-start gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                No pending access request was found. Return to the sign-in portal to submit a
                Technician or Faculty access request.
              </span>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-2">
            {isApproved ? (
              <Button
                type="button"
                onClick={handleEnterApproved}
                className="bg-emerald-600 text-white hover:bg-emerald-500"
              >
                Enter Approved Workspace
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="bg-emerald-600 text-white hover:bg-emerald-500"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                {refreshing ? "Checking…" : "Refresh Approval Status"}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => window.location.assign("/login")}
              className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
            >
              Back to Sign In
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={signingOut}
              onClick={handleSignOut}
              className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              {signingOut ? "Signing Out…" : "Sign Out"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
