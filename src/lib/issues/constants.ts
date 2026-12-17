import type { IssuePriority, IssueStatus, WorkOrderStatus } from "@/types/domain";

export const ISSUE_STATUS_META: Record<
  IssueStatus,
  { label: string; variant: "default" | "secondary" | "info" | "warning" | "danger" }
> = {
  SUBMITTED: { label: "Submitted", variant: "info" },
  UNDER_REVIEW: { label: "Under Review", variant: "info" },
  ASSIGNED: { label: "Assigned", variant: "warning" },
  IN_PROGRESS: { label: "In Progress", variant: "warning" },
  RESOLVED_AWAITING_VERIFICATION: { label: "Awaiting Verification", variant: "default" },
  CLOSED: { label: "Closed", variant: "secondary" },
  REOPENED: { label: "Reopened", variant: "danger" },
  REJECTED: { label: "Rejected", variant: "secondary" },
  DUPLICATE: { label: "Duplicate", variant: "secondary" },
};

export const PRIORITY_META: Record<
  IssuePriority,
  { label: string; variant: "default" | "secondary" | "info" | "warning" | "danger" }
> = {
  LOW: { label: "Low", variant: "secondary" },
  MEDIUM: { label: "Medium", variant: "info" },
  HIGH: { label: "High", variant: "warning" },
  CRITICAL: { label: "Critical", variant: "danger" },
};

export const WORK_ORDER_STATUS_META: Record<
  WorkOrderStatus,
  { label: string; variant: "default" | "secondary" | "info" | "warning" | "danger" }
> = {
  PENDING_ACCEPTANCE: { label: "Pending Acceptance", variant: "warning" },
  ACCEPTED: { label: "Accepted", variant: "info" },
  IN_PROGRESS: { label: "In Progress", variant: "warning" },
  COMPLETED: { label: "Completed", variant: "default" },
  REASSIGNED: { label: "Reassigned", variant: "secondary" },
  DECLINED: { label: "Declined", variant: "danger" },
};
