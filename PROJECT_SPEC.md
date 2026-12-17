# CampusFix — Project Specification

**Product Name:** CampusFix — Smart Campus Management & Maintenance Intelligence Platform  
**Tagline:** Report. Track. Resolve. Improve.  
**Scope:** Campus infrastructure, facilities, and IT maintenance for colleges and universities. Explicitly excludes sensitive personal grievances, academic disputes, and medical complaint handling.

---

## 1. System Vision & Lifecycle

CampusFix centralizes maintenance reporting, eliminates duplicate tickets, enforces technician accountability, verifies completed repairs with the original reporter, and delivers deterministic maintenance intelligence.

**End-to-End Lifecycle:**
`Reporting → Categorization → Prioritization → Assignment → Repair → Verification → Closure → Historical Analysis → Preventive Recommendations`

**Validated Issue Status State Machine:**
- `SUBMITTED` → `UNDER_REVIEW` | `ASSIGNED` | `DUPLICATE` | `REJECTED`
- `UNDER_REVIEW` → `ASSIGNED` | `DUPLICATE` | `REJECTED`
- `ASSIGNED` → `IN_PROGRESS` | `UNDER_REVIEW` | `REJECTED`
- `IN_PROGRESS` → `RESOLVED_AWAITING_VERIFICATION` | `ASSIGNED`
- `RESOLVED_AWAITING_VERIFICATION` → `CLOSED` (reporter verification or documented admin closure) | `REOPENED` (reporter rejection with reason)
- `REOPENED` → `ASSIGNED` | `IN_PROGRESS` | `UNDER_REVIEW` | `REJECTED`
- `CLOSED` → `REOPENED` (permitted within policy window by reporter/admin with reason)
- `REJECTED` / `DUPLICATE` → terminal (unless reopened by Admin with audit reason)

Every transition creates an immutable row in `issue_status_history` recording `previous_status`, `new_status`, `actor_id`, `changed_at`, `reason`, and `closure_type` (`VERIFIED_BY_REPORTER` vs `ADMIN_CLOSED` when closed).

---

## 2. User Roles & Authorization Model

Authorization is enforced at three layers:
1. **Next.js Middleware & Server Actions / Route Handlers** (session check + role/campus check + Zod validation).
2. **PostgreSQL Row Level Security (RLS)** on all exposed tables and storage buckets.
3. **Database Triggers / RPCs** preventing self-elevation of roles, direct privileged column tampering, and invalid status transitions.

| Role | Capabilities |
| :--- | :--- |
| `STUDENT` | Submit reports, track own reports, browse privacy-safe shared campus issues (excluding private hostel/reporter PII), confirm existing issues (1/user/issue), add permitted comments, receive notifications, verify or reopen completed repairs, manage personal profile & settings. |
| `FACULTY` | All student reporting capabilities plus classroom/lab reporting and viewing permitted departmental reports within their campus/department. |
| `TECHNICIAN` | View assigned work orders, accept/decline work orders, update repair progress (`IN_PROGRESS`), add repair notes, upload completion evidence to private storage, submit completed work for verification (`RESOLVED_AWAITING_VERIFICATION`), view personal workload and repair history. Cannot modify unassigned work orders. |
| `ADMINISTRATOR` | Campus-scoped full visibility; manage buildings, floors, rooms/locations, assets, categories, announcements, maintenance rules/SLAs; review & prioritize issues (with audit-logged overrides); assign/reassign technicians; perform documented admin closures; manage staff roles securely; inspect analytics, audit logs, and campus intelligence. |

**Role Provisioning Rules:**
- Public registration strictly assigns `STUDENT` role only.
- `FACULTY`, `TECHNICIAN`, and `ADMINISTRATOR` roles require an authorized administrator action or documented first-admin bootstrap script (`scripts/bootstrap-admin.ts`) using `SUPABASE_SERVICE_ROLE_KEY` in a secure server-only environment.

---

## 3. Database Architecture (PostgreSQL / Supabase)

All tables use UUID primary keys (or integer sequence + UUID where appropriate), explicit foreign keys, check constraints, timestamps (`created_at`, `updated_at`), and campus isolation via `campus_id`.

**Core Tables:**
1. `campuses` — Campus institutions, emergency contacts, active config.
2. `departments` — Academic & operational/maintenance departments per campus.
3. `profiles` — User profile linked 1:1 to `auth.users(id)` (full_name, email, enrollment_or_employee_id, academic_year, phone, avatar_path). Zero password columns.
4. `campus_memberships` — `(campus_id, user_id, role, department_id, is_active, provisioned_by)` with `UNIQUE(campus_id, user_id)`. Protected against self-role-escalation.
5. `buildings` — Campus buildings with code, type (academic, hostel, admin, utility, lab), floor_count, coordinates for schematic hotspot map.
6. `locations` — Rooms, labs, corridors, hostels (`building_id`, `floor`, `room_code`, `name`, `is_private_residential`, `qr_token`).
7. `assets` — Tracked equipment (`location_id`, `asset_tag`, `name`, `category_id`, `criticality`, `qr_token`, `installed_at`).
8. `issue_categories` — Infrastructure/facilities/IT categories + subcategories + default SLA target hours + safety guidance flags.
9. `issues` — Core maintenance tickets with human-readable `reference_code` (e.g., `CF-2026-0001`), `campus_id`, `reporter_id`, `category_id`, `building_id`, `location_id`, `asset_id`, `title`, `description`, `normalized_text`, `user_urgency`, `recommended_priority`, `priority`, `priority_reason`, `safety_warning`, `status`, `is_privacy_restricted`, `confirmation_count`, `duplicate_of_issue_id`, `sla_due_at`, `resolved_at`, `closed_at`, `closure_type`, `idempotency_key`.
10. `issue_attachments` — Private storage object metadata for initial report photos (`storage_path`, `mime_type`, `size_bytes`, `sha256`).
11. `issue_confirmations` — `UNIQUE(issue_id, user_id)` community confirmation records.
12. `issue_comments` — Thread comments with `is_internal` flag (visible only to staff/admin when true).
13. `work_orders` — Technician assignment records (`issue_id`, `technician_id`, `assigned_by`, `status`: `PENDING_ACCEPTANCE` | `ACCEPTED` | `IN_PROGRESS` | `COMPLETED` | `REASSIGNED`, `accepted_at`, `completed_at`, `notes`).
14. `issue_status_history` — Immutable audit trail of all lifecycle transitions.
15. `repair_evidence` — Private storage metadata for technician completion photos/notes.
16. `resolution_feedback` — Reporter verification/reopen outcomes (`outcome`: `VERIFIED` | `REOPENED`, `rating`, `comment`).
17. `notifications` — Persistent user notifications (`type`, `title`, `body`, `link_url`, `is_read`, `related_issue_id`).
18. `user_preferences` — Theme (`light` | `dark` | `system`), in-app notification toggles.
19. `announcements` — Campus-wide maintenance notices (`published_at`, `expires_at`, `severity`).
20. `maintenance_rules` — Configurable SLA targets, recurrence thresholds, health score weights per campus.
21. `audit_logs` — Security & administrative audit trail (`actor_id`, `action`, `target_table`, `target_id`, `metadata`, `created_at`).

**Private Storage Buckets:**
- `issue-attachments` (private, signed URLs only, MIME/magic-byte & size validated)
- `repair-evidence` (private, signed URLs only)
- `profile-avatars` (private, signed URLs only)

---

## 4. Intelligence & Algorithmic Specifications

### 4.1 Smart Duplicate Detection
- Matches active issues (`status NOT IN ('CLOSED', 'REJECTED', 'DUPLICATE')`) within the same `campus_id` and configurable window (default 30 days).
- Scores similarity using: exact asset match (+0.45), exact location match (+0.30), same building + category (+0.20), and PostgreSQL `pg_trgm` / token Jaccard + trigram similarity on `normalized_text` (up to +0.40).
- Returns privacy-safe summaries (redacting reporter identity and private hostel room numbers for non-reporters/non-staff).
- Users can either confirm the existing issue (incrementing `confirmation_count` atomically via unique constraint) or proceed with a new submission.

### 4.2 Smart Priority & Escalation Engine
- Deterministic rule-based scoring returning `LOW` | `MEDIUM` | `HIGH` | `CRITICAL` with an array of human-readable reasons.
- Factors: category base safety risk (e.g., electrical spark/exposed wire, gas/water leak, accessibility barrier), keyword safety triggers, location/asset criticality, service disruption scope, user-reported urgency, unresolved duration vs SLA target, and distinct affected user count (`confirmation_count`).
- **Safety Invariant:** Community confirmations can elevate operational priority within non-safety bounds or trigger review, but **never** downgrade or override safety severity; safety-flagged issues display immediate campus emergency guidance and explicitly state CampusFix is not an emergency dispatch service.
- Overdue detection compares `NOW()` against `sla_due_at` for unresolved tickets and triggers in-app escalation notifications.

### 4.3 Campus Health Score (0–100)
Transparent weighted formula over configurable period (default 30 days):
1. **Unresolved Severity Load (35%)**: Weighted open issues normalized per 100 active locations/assets so larger buildings aren't unfairly penalized.
2. **SLA & Overdue Compliance (25%)**: Share of active & recently closed work orders meeting `sla_due_at`.
3. **Verified Resolution Performance (25%)**: Ratio of `VERIFIED` closures to total `VERIFIED + REOPENED + ADMIN_CLOSED` outcomes.
4. **Recurrence Stability (15%)**: Inverse rate of assets/locations experiencing ≥3 failures in the window.
- Distinguishes `INSUFFICIENT_DATA` (e.g., < 5 historical issues or 0 tracked locations) from a genuine `100` score.

### 4.4 Recurring Issue Detection & Deterministic Recommendations
- Groups issues by `asset_id` and `location_id` + `category_id` within a configurable window (default 90 days).
- Flags recurrence when count ≥ configured threshold (default 3).
- Generates deterministic, explicitly rule-labeled recommendations (no fake AI probability claims).

---

## 5. Security & Privacy Requirements

- Zero `SUPABASE_SERVICE_ROLE_KEY` exposure to client bundles.
- Strict Zod schemas on all API routes & server actions.
- Magic-byte verification for uploaded images (PNG, JPEG, WEBP) + strict 5 MB limit + sanitized filenames.
- CSV export sanitization neutralizing `=`, `+`, `-`, `@`, `\t`, `\r` formula prefixes.
- Safe redirect validation (`next` param must be relative path starting with `/` and not `//`).
- Security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP-ready headers).
- In-memory/DB-backed rate limiting on auth & submission endpoints.
- Privacy-safe shared issue views: `is_privacy_restricted` (e.g. hostel rooms) hides exact room number and reporter identity from unrelated students.
