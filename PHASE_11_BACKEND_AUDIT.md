# CampusFix — Phase 11 Complete Backend Data-Source Audit

**Audit Date:** 2026-12-19 (`Asia/Kolkata`)  
**Supabase Project:** `CampusFix` (`nbluaeeyhpdcskyiuwps`, migrations `0001`–`0008` applied)

---

## 1. Data Classification Taxonomy
- **Verified Institutional Metadata:** Official MSRIT publications & OSM public geographic data (`campuses`, `buildings`, `locations`, `departments`, `room_allocations`, `issue_categories` for `msrit-bengaluru`).
- **Live Application Records:** User-submitted `issues`, `work_orders`, `issue_attachments`, `repair_evidence`, `issue_comments`, `issue_confirmations`, `notifications`, `announcements`, `assets`, `preventive_schedules`, `preventive_service_logs`.
- **Authorized Configuration:** `maintenance_rules`, `campus_memberships` (role/department/specialization/availability/campus_identifier), `user_preferences`.
- **Demonstration Fixture:** `northbridge-polytechnic` campus (strictly isolated from MSRIT via `campus_id` + RLS).
- **Hardcoded Placeholder Check:** **0** fabricated operational counts, **0** fake employees, **0** invented room numbers/capacities/coordinates in production routes.

---

## 2. Route-by-Route Backend Source & Authorization Matrix

| Module / Route | Source Tables / APIs | Auth & Campus Scope | Cache / Realtime / States | Gaps Found in 11.1 |
|---|---|---|---|---|
| **AppShell & Search** (`/api/search`) | `issues`, `buildings`, `locations`, `assets`, `profiles`, `campus_memberships`, `notifications` | `getSessionContext()` (`connection()` + `cache()`), RLS + `.eq("campus_id", ctx.campus.id)` | Debounced search, `NotificationBell` Realtime + 60s fallback | Add `work_orders` search for staff; key `NotificationBell` by `session.campus.id` so campus switch resets bell state; keyboard arrow navigation |
| **Dashboard** (`/dashboard`) | `issues`, `buildings`, `announcements`, `work_orders`, `preventive_schedules` | `requireSessionContext()`, RLS + `campus_id` | Request-time SSR + `Skeleton` fallback | Add upcoming preventive maintenance & department workload summary on Admin dashboard |
| **Campus Map** (`/map`) | `buildings`, `locations`, `issues`, `assets`, `room_allocations` | `requireSessionContext()`, RLS + `campus_id`, private residential rooms filtered | Lazy `dynamic(..., { ssr: false })` Leaflet | Add 5 information layers, room search, tile layer switcher, allocation/asset/floor details in explorer |
| **Campus Infrastructure** (`/admin/locations`, `/api/admin/locations`, `/api/admin/allocations`, `/api/qr`) | `buildings`, `locations`, `assets`, `issue_categories`, `room_allocations`, `departments`, `issues` | `ADMINISTRATOR` only, `campus_id` verified | Client state + optimistic refresh | Add CSV client-side preview summary before commit; link assets to preventive schedules |
| **Report Issue** (`/issues/new`, `/api/issues`, `/api/issues/duplicates`, `/api/issues/[id]/attachments`) | `buildings`, `locations`, `assets`, `issue_categories`, `issues`, `issue_attachments` | Authenticated campus member, `campus_id`, private storage bucket | User+campus scoped `localStorage` draft | Add searchable building/room filter & drag-and-drop photo zone |
| **Campus Issues & Details** (`/issues`, `/issues/[id]`, `/api/issues/[id]/*`) | `issues`, `work_orders`, `issue_status_history`, `issue_comments`, `issue_attachments`, `repair_evidence`, `issue_confirmations` | Campus-scoped RLS, private residential redaction, internal comment isolation, `TECHNICIAN`-only assignment | Pagination + signed URLs (1h TTL) | Add date-range filter & sort selector in Issue Directory |
| **Triage & Work Orders** (`/admin/issues`, `/work-orders`, `/api/work-orders/[id]`) | `issues`, `work_orders`, `audit_logs`, `profiles` | `ADMINISTRATOR` / `TECHNICIAN` scoped to `campus_id` | `router.refresh()` after transitions | Add Admin Work Orders filter/search bar |
| **Staff & Roles** (`/admin/staff`, `/api/admin/staff`) | `campus_memberships`, `profiles`, `departments`, `audit_logs` | `ADMINISTRATOR`, last-admin protection, self-escalation trigger | Immediate state update + audit log | Add department filter dropdown & profile completeness badge |
| **Campus Intelligence** (`/intelligence`, `/api/admin/preventive`) | `maintenance_rules`, `buildings`, `locations`, `issues`, `departments`, `work_orders`, `preventive_schedules`, `preventive_service_logs` | `FACULTY`/`TECHNICIAN`/`ADMINISTRATOR`, `campus_id` | Deterministic rules (`computeCampusHealthReport`) | Link hotspots directly to `/map` & add automated `/api/cron/process-schedules` backend |
| **Analytics & Exports** (`/analytics`, `/api/analytics/export`) | `issues`, `buildings`, `issue_categories` | `ADMINISTRATOR`/`FACULTY`, `campus_id`, CSV formula escaping | Dynamic Recharts (`ssr: false`), IST grouping | Add priority/status breakdown & formatted multi-section print layout |
| **Notifications & Notices** (`/notifications`, `/api/notifications`, `/admin/announcements`, `/api/admin/announcements`) | `notifications`, `announcements`, `campus_memberships`, `departments` | User + `campus_id` scoped | Realtime `INSERT` + mark read sync | Add Today/Earlier date grouping in `/notifications` |
| **Settings & Exports** (`/settings`, `/api/profile`, `/api/profile/avatar`, `/api/profile/export`) | `profiles`, `campus_memberships`, `user_preferences`, `issues`, `issue_confirmations` | Authenticated user only (`id = auth.uid()`), signed avatar URLs | Instant `useCampusTheme` + async DB sync | Verify campus switch & password reauthentication |
