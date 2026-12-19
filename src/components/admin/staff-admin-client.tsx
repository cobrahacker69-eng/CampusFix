"use client";

import * as React from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import type { TechnicianAvailability, UserRole } from "@/types/domain";

export interface MemberRow {
  id: string;
  user_id: string;
  role: UserRole;
  is_active: boolean;
  department_id?: string | null;
  specialization?: string | null;
  availability_status?: TechnicianAvailability;
  profiles: {
    full_name: string;
    email: string;
    enrollment_or_employee_id: string | null;
    academic_department: string | null;
  } | null;
}

export interface AccessRequestRow {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  requested_role: "ADMINISTRATOR" | "TECHNICIAN" | "FACULTY";
  identifier: string;
  department: string | null;
  designation: string | null;
  specialization: string | null;
  justification: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  created_at: string;
  reviewer?: { full_name: string } | null;
}

export function StaffAdminClient({
  initialMembers,
  initialAccessRequests = [],
  departments = [],
  currentUserId,
}: {
  initialMembers: MemberRow[];
  initialAccessRequests?: AccessRequestRow[];
  departments?: Array<{ id: string; code: string; name: string; kind: string }>;
  currentUserId: string;
}) {
  const [members, setMembers] = React.useState(initialMembers);
  const [requests, setRequests] = React.useState<AccessRequestRow[]>(initialAccessRequests);
  const [reqFilter, setReqFilter] = React.useState<"PENDING" | "APPROVED" | "REJECTED">("PENDING");
  const [reviewingId, setReviewingId] = React.useState<string | null>(null);
  const [reviewNotesMap, setReviewNotesMap] = React.useState<Record<string, string>>({});
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [roleFilter, setRoleFilter] = React.useState<string>("ALL");
  const [deptFilter, setDeptFilter] = React.useState<string>("");
  const [search, setSearch] = React.useState("");
  const [assignEmail, setAssignEmail] = React.useState("");
  const [assignRole, setAssignRole] = React.useState<UserRole>("STUDENT");
  const [assigning, setAssigning] = React.useState(false);

  const filteredMembers = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter === "INACTIVE" && m.is_active) return false;
      if (
        roleFilter !== "ALL" &&
        roleFilter !== "INACTIVE" &&
        (m.role !== roleFilter || !m.is_active)
      ) {
        return false;
      }
      if (deptFilter && m.department_id !== deptFilter) return false;
      if (q) {
        const hay = `${m.profiles?.full_name ?? ""} ${m.profiles?.email ?? ""} ${m.profiles?.enrollment_or_employee_id ?? ""} ${m.profiles?.academic_department ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [members, roleFilter, deptFilter, search]);

  const updateMembership = async (
    id: string,
    role: UserRole,
    isActive: boolean,
    extra?: {
      specialization?: string | null;
      availabilityStatus?: TechnicianAvailability;
      departmentId?: string | null;
    }
  ) => {
    setSavingId(id);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          membershipId: id,
          role,
          isActive,
          ...extra,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed updating member.");
        return;
      }
      setMembers((prev) =>
        prev.map((m) =>
          m.id === id
            ? {
                ...m,
                role,
                is_active: isActive,
                ...(extra?.specialization !== undefined
                  ? { specialization: extra.specialization }
                  : {}),
                ...(extra?.availabilityStatus !== undefined
                  ? { availability_status: extra.availabilityStatus }
                  : {}),
                ...(extra?.departmentId !== undefined
                  ? { department_id: extra.departmentId }
                  : {}),
              }
            : m
        )
      );
      toast.success("Member permissions updated and logged.");
    } finally {
      setSavingId(null);
    }
  };

  const handleProvisionMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignEmail.trim()) return;
    setAssigning(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: assignEmail.trim(),
          role: assignRole,
          setAsActiveCampus: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to assign campus membership.");
        return;
      }
      setMembers((prev) => {
        const exists = prev.some((m) => m.id === data.membership.id);
        return exists
          ? prev.map((m) => (m.id === data.membership.id ? data.membership : m))
          : [...prev, data.membership];
      });
      setAssignEmail("");
      toast.success("Campus membership provisioned and active campus updated.");
    } finally {
      setAssigning(false);
    }
  };

  const handleReviewRequest = async (
    requestId: string,
    decision: "APPROVED" | "REJECTED"
  ) => {
    setReviewingId(requestId);
    try {
      const notes = reviewNotesMap[requestId]?.trim() || null;
      const res = await fetch("/api/auth/access-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, decision, reviewNotes: notes }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Could not review request.");
        return;
      }
      setRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: decision,
                reviewed_by: currentUserId,
                reviewed_at: new Date().toISOString(),
                review_notes: notes,
              }
            : r
        )
      );
      toast.success(
        decision === "APPROVED"
          ? "Access request approved and membership provisioned."
          : "Access request rejected."
      );
      if (decision === "APPROVED") {
        window.location.reload();
      }
    } finally {
      setReviewingId(null);
    }
  };

  const pendingCount = requests.filter((r) => r.status === "PENDING").length;
  const filteredRequests = requests.filter((r) => r.status === reqFilter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Campus Staff &amp; Role Provisioning</h1>
        <p className="text-sm text-muted-foreground">
          Public registration assigns Student role only. Administrators review privileged access
          requests and manage campus roles here.
        </p>
      </div>

      {/* Role Access Requests Review */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                Privileged Access Requests ({pendingCount} pending)
              </CardTitle>
              <CardDescription>
                Server-enforced approval with audit logging and self-approval protection.
              </CardDescription>
            </div>
            <div className="flex gap-1.5">
              {(["PENDING", "APPROVED", "REJECTED"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setReqFilter(tab)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    reqFilter === tab
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
                      : "border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab} ({requests.filter((r) => r.status === tab).length})
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {filteredRequests.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No {reqFilter.toLowerCase()} role access requests.
            </p>
          ) : (
            filteredRequests.map((req) => {
              const isSelf = req.user_id === currentUserId;
              return (
                <div
                  key={req.id}
                  className="rounded-xl border border-border bg-secondary/20 p-3.5 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">{req.full_name}</span>
                      <span className="text-muted-foreground">{req.email}</span>
                      <Badge variant="info">{req.requested_role}</Badge>
                      <Badge
                        variant={
                          req.status === "APPROVED"
                            ? "default"
                            : req.status === "REJECTED"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {req.status}
                      </Badge>
                    </div>
                    <span className="text-muted-foreground">
                      {new Date(req.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-muted-foreground">
                    <span>ID: {req.identifier}</span>
                    {req.department && <span>Dept: {req.department}</span>}
                    {req.designation && <span>Designation: {req.designation}</span>}
                    {req.specialization && <span>Specialization: {req.specialization}</span>}
                  </div>
                  <p className="text-foreground/90">{req.justification}</p>

                  {req.status === "PENDING" ? (
                    <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                      <Input
                        value={reviewNotesMap[req.id] ?? ""}
                        onChange={(e) =>
                          setReviewNotesMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="Optional review note or rejection reason…"
                        className="h-8 flex-1 text-xs"
                        disabled={isSelf}
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={isSelf || reviewingId === req.id}
                          onClick={() => void handleReviewRequest(req.id, "APPROVED")}
                        >
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isSelf || reviewingId === req.id}
                          onClick={() => void handleReviewRequest(req.id, "REJECTED")}
                        >
                          Reject
                        </Button>
                      </div>
                      {isSelf && (
                        <span className="text-[11px] text-amber-500">
                          Self-approval is blocked.
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] text-muted-foreground">
                      Reviewed {req.reviewed_at ? new Date(req.reviewed_at).toLocaleString() : ""}
                      {req.reviewer?.full_name ? ` by ${req.reviewer.full_name}` : ""}
                      {req.review_notes ? ` · Note: ${req.review_notes}` : ""}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Provision or Correct Campus Membership</CardTitle>
          <CardDescription>
            Add an existing registered account to this campus (or correct a misassigned signup)
            and assign their authorized role without affecting historical issue ownership.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleProvisionMember} className="flex flex-col gap-2.5 sm:flex-row">
            <Input
              type="email"
              value={assignEmail}
              onChange={(e) => setAssignEmail(e.target.value)}
              placeholder="Registered user email (e.g., student@msrit.edu)"
              className="flex-1"
              required
            />
            <Select
              value={assignRole}
              onChange={(e) => setAssignRole(e.target.value as UserRole)}
              aria-label="Role for provisioned member"
              className="sm:w-44"
            >
              <option value="STUDENT">Student</option>
              <option value="FACULTY">Faculty</option>
              <option value="TECHNICIAN">Technician</option>
              <option value="ADMINISTRATOR">Administrator</option>
            </Select>
            <Button type="submit" disabled={assigning}>
              {assigning ? "Provisioning…" : "Assign to Campus"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">
                Campus Members ({filteredMembers.length} of {members.length})
              </CardTitle>
              <CardDescription>All role changes are recorded in audit_logs.</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                aria-label="Filter members by department"
                className="sm:w-48 text-xs"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} · {d.name}
                  </option>
                ))}
              </Select>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, ID, or department…"
                className="sm:w-64"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-2">
            {(["ALL", "ADMINISTRATOR", "TECHNICIAN", "FACULTY", "STUDENT", "INACTIVE"] as const).map(
              (tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setRoleFilter(tab)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    roleFilter === tab
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
                      : "border-border text-muted-foreground hover:bg-secondary"
                  }`}
                >
                  {tab === "ALL" ? "All Active & Inactive" : tab}
                </button>
              )
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {filteredMembers.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No campus members match the selected filter.
            </p>
          ) : (
            filteredMembers.map((m) => {
              const isTestFixture = Boolean(m.profiles?.email?.endsWith("@campusfix.test"));
              return (
                <div
                  key={m.id}
                  className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">
                        {m.profiles?.full_name || "Profile unavailable"}
                      </span>
                      <Badge variant={m.is_active ? "default" : "danger"}>
                        {m.is_active ? "Active" : "Suspended"}
                      </Badge>
                      {(!m.profiles?.full_name || !m.profiles?.enrollment_or_employee_id) && (
                        <Badge variant="secondary">Incomplete Profile</Badge>
                      )}
                      {isTestFixture && <Badge variant="warning">Test Fixture</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {m.profiles?.email ?? "Email unavailable"} ·{" "}
                      {m.profiles?.enrollment_or_employee_id ?? "No ID"} ·{" "}
                      {m.profiles?.academic_department ?? "No Dept"}
                    </p>
                  </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={m.role}
                  disabled={savingId === m.id}
                  onChange={(e) =>
                    void updateMembership(m.id, e.target.value as UserRole, m.is_active)
                  }
                  className="h-9 w-40 text-xs"
                  aria-label={`Role for ${m.profiles?.full_name}`}
                >
                  <option value="STUDENT">STUDENT</option>
                  <option value="FACULTY">FACULTY</option>
                  <option value="TECHNICIAN">TECHNICIAN</option>
                  <option value="ADMINISTRATOR">ADMINISTRATOR</option>
                </Select>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={savingId === m.id || m.user_id === currentUserId}
                      onClick={() => void updateMembership(m.id, m.role, !m.is_active)}
                    >
                      {m.is_active ? "Deactivate" : "Reactivate"}
                    </Button>
                  </div>
                  {m.role === "TECHNICIAN" && (
                    <div className="mt-2 flex w-full flex-wrap items-center gap-2 border-t border-border pt-2 sm:justify-end">
                      <Input
                        defaultValue={m.specialization ?? ""}
                        placeholder="Specialization (e.g., Electrical, AV/IT)"
                        className="h-8 w-52 text-xs"
                        onBlur={(e) => {
                          const next = e.target.value.trim() || null;
                          if (next !== (m.specialization ?? null)) {
                            void updateMembership(m.id, m.role, m.is_active, {
                              specialization: next,
                            });
                          }
                        }}
                      />
                      <Select
                        value={m.availability_status ?? "UNSPECIFIED"}
                        disabled={savingId === m.id}
                        onChange={(e) =>
                          void updateMembership(m.id, m.role, m.is_active, {
                            availabilityStatus: e.target.value as TechnicianAvailability,
                          })
                        }
                        className="h-8 w-40 text-xs"
                        aria-label={`Availability for ${m.profiles?.full_name}`}
                      >
                        <option value="UNSPECIFIED">Availability: Not set</option>
                        <option value="AVAILABLE">Available</option>
                        <option value="BUSY">Busy</option>
                        <option value="ON_LEAVE">On Leave</option>
                        <option value="OFF_DUTY">Off Duty</option>
                      </Select>
                      <Select
                        value={m.department_id ?? ""}
                        disabled={savingId === m.id}
                        onChange={(e) =>
                          void updateMembership(m.id, m.role, m.is_active, {
                            departmentId: e.target.value || null,
                          })
                        }
                        className="h-8 w-44 text-xs"
                        aria-label={`Department for ${m.profiles?.full_name}`}
                      >
                        <option value="">No assigned dept</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.code} · {d.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
