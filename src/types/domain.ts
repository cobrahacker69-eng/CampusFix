export type UserRole = "STUDENT" | "FACULTY" | "TECHNICIAN" | "ADMINISTRATOR";

export type IssueStatus =
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "RESOLVED_AWAITING_VERIFICATION"
  | "CLOSED"
  | "REOPENED"
  | "REJECTED"
  | "DUPLICATE";

export type IssuePriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type WorkOrderStatus =
  | "PENDING_ACCEPTANCE"
  | "ACCEPTED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "REASSIGNED"
  | "DECLINED";

export type ClosureType = "VERIFIED_BY_REPORTER" | "ADMIN_CLOSED";

export type TechnicianAvailability = "UNSPECIFIED" | "AVAILABLE" | "BUSY" | "ON_LEAVE" | "OFF_DUTY";

export interface Campus {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  emergency_phone: string;
  emergency_note: string;
  latitude?: number | null;
  longitude?: number | null;
  boundary_geojson?: { type: "Polygon"; coordinates: number[][][] } | null;
  is_prototype?: boolean;
  prototype_notice?: string | null;
}

export interface Department {
  id: string;
  campus_id: string;
  code: string;
  name: string;
  kind: "ACADEMIC" | "MAINTENANCE" | "IT" | "HOSTEL";
}

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  institution: string;
  enrollment_or_employee_id: string | null;
  academic_department: string | null;
  academic_year: string | null;
  contact_number: string | null;
  avatar_path: string | null;
  created_at: string;
  updated_at: string;
}

export interface CampusMembership {
  id: string;
  campus_id: string;
  user_id: string;
  role: UserRole;
  department_id: string | null;
  is_active: boolean;
  specialization?: string | null;
  availability_status?: TechnicianAvailability;
  campus_identifier?: string | null;
  campus_department?: string | null;
  campus_academic_year?: string | null;
  campus?: Campus;
}

export interface UserPreferences {
  user_id: string;
  theme: "light" | "dark" | "system";
  active_campus_id?: string | null;
  notify_status_changes: boolean;
  notify_comments: boolean;
  notify_assignments: boolean;
  notify_announcements: boolean;
  notify_overdue: boolean;
}

export interface NotificationSummary {
  id: string;
  type: string;
  title: string;
  body: string;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
}

export interface SessionContext {
  user: {
    id: string;
    email: string;
    emailConfirmedAt: string | null;
  };
  profile: Profile;
  membership: CampusMembership;
  memberships: Array<CampusMembership & { campus: Campus }>;
  campus: Campus;
  role: UserRole;
  preferences: UserPreferences;
  avatarUrl: string | null;
  initialNotifications: NotificationSummary[];
  initialUnreadCount: number;
}

export type VerificationStatus =
  | "VERIFIED_OFFICIAL"
  | "HISTORICAL_PUBLISHED"
  | "PUBLIC_MAP_DATA"
  | "ADMIN_VERIFIED"
  | "PENDING_VERIFICATION";

export interface Building {
  id: string;
  campus_id: string;
  code: string;
  name: string;
  building_type: "ACADEMIC" | "LABORATORY" | "HOSTEL" | "ADMIN" | "UTILITY" | "COMMON";
  floor_count: number;
  map_x: number;
  map_y: number;
  latitude?: number | null;
  longitude?: number | null;
  osm_way_id?: number | null;
  source_url?: string | null;
  verification_status?: VerificationStatus;
  notes?: string | null;
  is_active: boolean;
}

export interface CampusLocation {
  id: string;
  campus_id: string;
  building_id: string;
  floor_label: string;
  room_code: string;
  name: string;
  location_type: string;
  capacity?: number | null;
  is_private_residential: boolean;
  criticality: IssuePriority;
  qr_token: string;
  source_url?: string | null;
  source_date?: string | null;
  verification_status?: VerificationStatus;
  notes?: string | null;
  is_active: boolean;
}

export interface IssueCategory {
  id: string;
  campus_id: string;
  slug: string;
  name: string;
  subcategory: string;
  default_sla_hours: number;
  base_safety_risk: number;
  is_safety_sensitive: boolean;
  safety_guidance: string | null;
}

export interface Asset {
  id: string;
  campus_id: string;
  location_id: string;
  category_id: string | null;
  asset_tag: string;
  name: string;
  model_info: string | null;
  serial_number: string | null;
  criticality: IssuePriority;
  status: "OPERATIONAL" | "NEEDS_REPAIR" | "UNDER_MAINTENANCE" | "DECOMMISSIONED";
  qr_token: string;
  installed_at: string | null;
}

export interface IssueRecord {
  id: string;
  reference_code: string;
  campus_id: string;
  reporter_id: string;
  category_id: string;
  building_id: string;
  location_id: string | null;
  asset_id: string | null;
  floor_label: string;
  custom_location_note: string | null;
  title: string;
  description: string;
  user_urgency: IssuePriority;
  recommended_priority: IssuePriority;
  priority: IssuePriority;
  priority_reasons: string[];
  priority_overridden_by: string | null;
  priority_override_reason: string | null;
  safety_flagged: boolean;
  safety_guidance: string | null;
  status: IssueStatus;
  is_privacy_restricted: boolean;
  confirmation_count: number;
  duplicate_of_issue_id: string | null;
  sla_due_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  closure_type: ClosureType | null;
  closure_explanation: string | null;
  created_at: string;
  updated_at: string;
}
