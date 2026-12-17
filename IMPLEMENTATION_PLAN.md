# CampusFix — Implementation Plan

This plan defines all 6 execution phases, deliverables, and verification gates.

---

## Phase 1: Architecture, Foundation, Design System & Public Welcome Page
**Deliverables:**
- Initialize Next.js (App Router, TypeScript strict, Tailwind CSS, ESLint, Prettier).
- Install core UI, validation, charting, icon, animation, and testing dependencies (`lucide-react`, `motion`, `zod`, `react-hook-form`, `@hookform/resolvers`, `recharts`, `qrcode`, `vitest`, `@playwright/test`, `clsx`, `tailwind-merge`).
- Configure shadcn/ui primitives (Button, Input, Label, Card, Badge, Select, Dialog, DropdownMenu, Tabs, Table, Textarea, Toast/Sonner, Skeleton, Switch, Separator).
- Design system tokens: Deep navy/charcoal slate surfaces + crisp emerald/teal accents, light/dark/system theme support via `next-themes`.
- Custom CampusFix SVG logo & brand identity.
- Public Welcome & Authentication page (`/`):
  - Above-the-fold split layout with immediate Sign-In / Create Account panel (no scrolling required).
  - Problem statement, lifecycle workflow, feature showcase, role benefits (Student/Faculty/Tech/Admin), security & privacy posture, FAQ, Privacy Policy (`/privacy`) and Terms (`/terms`) pages reflecting actual implementation.
  - Zero fabricated testimonials, user counts, or partner logos.
- Protected route middleware & app shell scaffold.
**Verification:** Typecheck, lint, unit tests for design/validation utilities, production build, local browser inspection of `/` across desktop and mobile.

---

## Phase 2: Supabase Schema, Authentication, Authorization & Profile Persistence
**Deliverables:**
- Version-controlled SQL migrations in `supabase/migrations/`:
  - Extensions (`pgcrypto`, `pg_trgm`)
  - All 21 normalized tables with constraints & indexes
  - RLS policies (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) enforcing campus isolation and RBAC
  - Triggers preventing self-role-escalation, immutable audit/history protection, and automatic `profiles` + `user_preferences` creation on signup
  - Private storage buckets (`issue-attachments`, `repair-evidence`, `profile-avatars`) with strict RLS policies
- Idempotent development seed (`supabase/seed.sql`) clearly labeled with fictional campus data ("Northbridge Polytechnic University — Demo Campus") + zero privileged prod defaults.
- Secure first-admin bootstrap script (`scripts/bootstrap-admin.ts`) + documentation.
- Supabase SSR client (`@supabase/ssr`), browser client, server client, and admin service client (server-only).
- Complete Auth flows: Sign Up (Student only), Sign In, Email Verification callback (`/auth/callback`), Forgot Password, Reset Password (`/auth/reset-password`), Logout, Expired Session handling, Protected Route redirects with safe `next` validation.
- Profile & Account Persistence: Read/update `profiles`, avatar upload/removal via signed URLs, role & campus membership loading.
**Verification:** Auth unit/integration tests, RLS policy verification tests (if Supabase local is available, else documented static + local DB tests), typecheck, build, browser walkthrough of auth & profile persistence.

---

## Phase 3: Issue Reporting, Work Orders, Assignments, Attachments & Verification
**Deliverables:**
- Issue submission workflow (`/issues/new`) with category, subcategory, campus, building, floor, location/room, asset, urgency, idempotency key, and multi-photo upload (client + server MIME & magic-byte validation).
- Unique human-readable reference codes (`CF-YYYY-NNNN`).
- Confirmation screen (`/issues/[id]?created=1`) and rich Issue Detail page (`/issues/[id]`).
- Validated server-side & DB-enforced state machine (`SUBMITTED` → `UNDER_REVIEW` → `ASSIGNED` → `IN_PROGRESS` → `RESOLVED_AWAITING_VERIFICATION` → `CLOSED`, plus `REOPENED`, `REJECTED`, `DUPLICATE`).
- Searchable, filterable, paginated Issue Directory (`/issues`) with privacy-safe sanitization for shared views.
- Work Order management for Technicians (`/work-orders`): accept work order, update progress, add repair notes, upload completion evidence, submit for verification.
- Admin Triage & Assignment Console (`/admin/issues`, `/admin/locations`, `/admin/staff`): assign/reassign technicians, override priority with required reason, manage buildings/locations/assets/categories/staff roles.
- Student/Reporter Verification & Reopening flow on `RESOLVED_AWAITING_VERIFICATION` issues.
- Comments thread (public + staff-internal notes) and immutable `issue_status_history` timeline.
**Verification:** Unit tests for state machine transitions, permission guards, magic-byte file validator; integration tests; browser end-to-end journey across Student → Admin → Technician → Student.

---

## Phase 4: Smart Duplicate Detection, Priority Engine, QR Reporting & Notifications
**Deliverables:**
- Smart Duplicate Detection engine (`src/lib/intelligence/duplicates.ts` + SQL RPC/query): matching campus, asset, location, category, normalized text similarity, active status window.
- Pre-submission duplicate suggestion modal/panel allowing 1-click "Confirm Existing Issue" (atomic `UNIQUE(issue_id, user_id)` constraint) or "Submit as New Issue".
- Explainable Smart Priority & Escalation Engine (`src/lib/intelligence/priority.ts`): calculates `LOW`–`CRITICAL` with explicit reasons, safety warning banner + emergency contacts (explicitly noting non-emergency-dispatch), and overdue escalation detector.
- QR Code Generation & Scanning entrypoints:
  - Admin QR generator/download (PNG/SVG printable cards) for Buildings, Locations, and Assets.
  - `/report/qr/[token]` route preserving auth redirect (`next=/report/qr/[token]`) and prefilling location/asset without embedding secrets or PII.
  - Public/authenticated Asset Maintenance History page (`/assets/[id]`).
- Persistent Database Notification Center (`/notifications` + header bell popover):
  - Triggers/server emissions on submission, assignment, status change, comment, completion, verification request, reopening, overdue alerts, announcements.
  - Supabase Realtime subscription with manual/polling refresh fallback.
  - Admin Announcement publisher (`/admin/announcements`).
**Verification:** Unit tests for duplicate scoring, priority & safety invariants, QR token resolution; E2E verification of duplicate confirmation uniqueness and QR prefill flow.

---

## Phase 5: Campus Intelligence, Analytics, Reports & Settings Completion
**Deliverables:**
- Campus Intelligence Module (`/intelligence`):
  - Transparent Campus Health Score (0–100) with component breakdown, normalization, and `INSUFFICIENT_DATA` handling.
  - Recurring Issue Detection (assets & locations exceeding configured failure threshold).
  - Deterministic Rule-Based Maintenance Recommendations (explicitly labeled as rule-based heuristics).
  - Department Workload summary (active, overdue, completed, median/avg resolution time).
  - Maintenance Hotspots schematic building & floor visualization backed by real issue counts & severity.
- Analytics & Reports Module (`/analytics`):
  - Recharts visualizations: issues by category, building, status, time-series trends, resolution time metrics, verified resolution rate, overdue work orders, recurring failures.
  - Date range, building, and category filters.
  - Formula-injection-safe CSV export + print-friendly report view.
  - Documented metric definitions & denominators directly in UI.
- Complete Profile & Settings (`/settings`):
  - Profile editing, avatar management, theme preference (`light`/`dark`/`system`) persisted to `user_preferences`, notification preferences, password change, personal data export (JSON), and logout.
**Verification:** Unit tests for Campus Health Score, recurrence detection, CSV formula neutralization, analytics aggregations; browser inspection of charts, dark/light themes, and CSV exports.

---

## Phase 6: Security Testing, Browser Verification, Performance & Deployment Prep
**Deliverables:**
- Comprehensive Vitest suite covering security invariants (role escalation rejection, unauthorized state transitions, cross-campus isolation, attachment access, duplicate confirmation manipulation, CSV injection, safe redirects).
- Playwright E2E test suite verifying responsive mobile/desktop layouts, console errors, auth redirects, and core workflows.
- `README.md`, `.env.example`, `.gitignore`, `.github/workflows/ci.yml` (lint, typecheck, unit tests, build).
- Final `PROGRESS.md` audit, documentation of any external-credential-dependent verifications, clean incremental git commits.
**Verification:** `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, Playwright E2E run, live browser visual audit + screenshots.
