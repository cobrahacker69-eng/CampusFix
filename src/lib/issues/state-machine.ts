import type { IssueStatus, UserRole } from "@/types/domain";

export const ISSUE_TRANSITIONS: Record<IssueStatus, IssueStatus[]> = {
  SUBMITTED: ["UNDER_REVIEW", "ASSIGNED", "DUPLICATE", "REJECTED"],
  UNDER_REVIEW: ["ASSIGNED", "DUPLICATE", "REJECTED"],
  ASSIGNED: ["IN_PROGRESS", "UNDER_REVIEW", "REJECTED", "DUPLICATE"],
  IN_PROGRESS: ["RESOLVED_AWAITING_VERIFICATION", "ASSIGNED"],
  RESOLVED_AWAITING_VERIFICATION: ["CLOSED", "REOPENED"],
  REOPENED: ["ASSIGNED", "IN_PROGRESS", "UNDER_REVIEW", "REJECTED"],
  CLOSED: ["REOPENED"],
  REJECTED: ["REOPENED"],
  DUPLICATE: ["REOPENED"],
};

export function isValidStatusTransition(from: IssueStatus, to: IssueStatus): boolean {
  if (from === to) return false;
  return ISSUE_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canRolePerformTransition({
  from,
  to,
  role,
  isReporter: _isReporter,
  isAssignedTech,
}: {
  from: IssueStatus;
  to: IssueStatus;
  role: UserRole;
  isReporter: boolean;
  isAssignedTech: boolean;
}): { allowed: boolean; reason?: string } {
  void _isReporter;
  if (!isValidStatusTransition(from, to)) {
    return { allowed: false, reason: `Transition from ${from} to ${to} is not permitted.` };
  }

  if (to === "UNDER_REVIEW" || to === "ASSIGNED" || to === "REJECTED" || to === "DUPLICATE") {
    return role === "ADMINISTRATOR"
      ? { allowed: true }
      : { allowed: false, reason: "Only campus administrators can perform triage or rejection." };
  }

  if (to === "IN_PROGRESS" || to === "RESOLVED_AWAITING_VERIFICATION") {
    return role === "ADMINISTRATOR" || isAssignedTech
      ? { allowed: true }
      : {
          allowed: false,
          reason: "Only the assigned technician or an administrator can update repair progress.",
        };
  }

  if (to === "CLOSED") {
    return role === "ADMINISTRATOR"
      ? { allowed: true }
      : { allowed: false, reason: "Only the campus administrator can approve and close completed repairs." };
  }

  if (to === "REOPENED") {
    return role === "ADMINISTRATOR"
      ? { allowed: true }
      : { allowed: false, reason: "Only the campus administrator can return or reopen a complaint." };
  }

  return { allowed: false, reason: "Unauthorized transition." };
}

export function isTerminalOrInactiveStatus(status: IssueStatus): boolean {
  return status === "CLOSED" || status === "REJECTED" || status === "DUPLICATE";
}
