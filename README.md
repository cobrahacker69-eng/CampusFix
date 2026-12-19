# CampusFix — Smart Campus Management & Maintenance Intelligence Platform

[![CI](https://github.com/cobrahacker69-eng/CampusFix/actions/workflows/ci.yml/badge.svg)](https://github.com/cobrahacker69-eng/CampusFix/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16.5.3-black)](https://nextjs.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%2B%20RLS-3ECF8E)](https://supabase.com/)

**Live Production Demo:** https://campus-fix-pied.vercel.app  
**GitHub Repository:** https://github.com/cobrahacker69-eng/CampusFix

**CampusFix** is a full-stack Smart Campus Management & Maintenance Intelligence Platform built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS**, **PostgreSQL / Supabase**, **Leaflet / OpenStreetMap**, and **Recharts**. It unifies maintenance reporting, technician work-order execution, Administrator verification, preventive scheduling, QR asset tagging, and geospatial campus analytics inside a multi-campus, Row-Level Security (RLS) architecture.

> [!NOTE]
> **Academic Prototype Disclaimer:** CampusFix includes a grounded institutional prototype dataset for **Ramaiah Institute of Technology (MSRIT), Bengaluru** (`15` buildings, `4` OSM-verified building footprints, `18` rooms/facilities, `10` documented capacities, `14` departments, and `4` term-specific room allocations) alongside an isolated **Northbridge Polytechnic University** demo campus. CampusFix is an independent academic prototype and is **not** officially operated, endorsed, or connected to MSRIT authorities.

---

## 1. Problem Statement & Proposed Solution

### Real-World Problem
Campus facility maintenance in large universities is often fragmented across emails, paper registers, and informal chat groups—leading to:
- **Duplicate complaints** for the same classroom projector, elevator, or electrical trip.
- **Zero lifecycle accountability** when repairs stall or get marked "done" without evidence.
- **Data leakage** when internal technician dispatch keys or private hostel locations appear in shared channels.
- **No recurring risk intelligence** across buildings, rooms, and equipment assets.

### Proposed Solution
CampusFix replaces ad-hoc ticketing with a **centralized, single-Administrator maintenance lifecycle**:
1. **Students & Faculty** report faults via a guided 3-step wizard, interactive GIS map, or printed room/asset QR codes, with trigram duplicate detection and rule-based priority recommendations.
2. **The sole Campus Administrator** triages incoming reports, dispatches eligible Technicians (ranked by specialization, availability, and active workload), verifies uploaded repair evidence, and controls final closure or rework (`REOPENED`).
3. **Technicians** see only their assigned work orders, accept/decline assignments, log progress, and upload private completion photos.
4. **PostgreSQL RLS & `SECURITY DEFINER` RPCs** enforce campus isolation, single-Administrator ownership, and strict separation of internal staff notes from reporter-facing timelines.

---

## 2. Application Screenshots

### Landing Portal & Interactive MSRIT GIS Map
| Public Welcome & 4-Role Portal | Interactive MSRIT Campus GIS Map |
| :---: | :---: |
| ![Landing Portal](docs/screenshots/welcome.png) | ![MSRIT Campus Map](docs/screenshots/campus-map-msrit.png) |

### Four Role-Separated Workspaces
| Administrator Dashboard (MSRIT) | Student Workspace |
| :---: | :---: |
| ![Administrator Dashboard](docs/screenshots/dashboard-msrit.png) | ![Student Dashboard](docs/screenshots/student-dashboard.png) |

| Faculty Workspace | Technician Work Orders |
| :---: | :---: |
| ![Faculty Dashboard](docs/screenshots/faculty-dashboard.png) | ![Technician Work Orders](docs/screenshots/work-orders.png) |

### Centralized Lifecycle, Verification & Mobile Experience
| Technician Assignment Modal | Administrator Repair Verification |
| :---: | :---: |
| ![Technician Assignment](docs/screenshots/technician-assignment.png) | ![Repair Verification](docs/screenshots/repair-verification.png) |

| Reporter Lifecycle & Privacy Isolation | Mobile Responsive Interface |
| :---: | :---: |
| ![Complaint Lifecycle](docs/screenshots/complaint-lifecycle.png) | ![Mobile Interface](docs/screenshots/mobile-dashboard.png) |

---

## 3. Key Differentiating Features

- **Centralized Single-Administrator Lifecycle:** Enforces `SUBMITTED → UNDER_REVIEW → ASSIGNED → IN_PROGRESS → RESOLVED_AWAITING_VERIFICATION → CLOSED → ARCHIVED` with a rejection/rework loop (`REOPENED → IN_PROGRESS → RESOLVED_AWAITING_VERIFICATION`).
- **Four Role-Separated Workspaces:** Dedicated navigation, dashboards, and server guards for **Student**, **Faculty**, **Technician**, and **Administrator**.
- **5-Layer Interactive Campus GIS Map:** Campus Directory, Maintenance Activity, Facilities, Equipment, and Severity Hotspots powered by Leaflet + OpenStreetMap with verified GeoJSON building polygons and mobile drawer support.
- **Trigram Duplicate Detection & Explainable Priority:** PostgreSQL `pg_trgm` matching + transparent rule-based SLA urgency scoring and safety alerts.
- **QR Asset & Room Reporting + Bulk Labels:** Generate printable multi-label QR sheets routing directly to prefilled location/asset forms.
- **Cross-Tab Session Synchronization:** Keyed App Router shell (`userId:campusId:role`), `BroadcastChannel` + `storage` sync, `/api/auth/session-check`, local-scope logout, and `private, no-store` cache headers.
- **Instant Local Theme Switching:** Zero-flash light/dark/system theme updates via `useCampusTheme` with asynchronous database persistence.

---

## 4. Four-Role Permission Matrix

| Capability | `STUDENT` | `FACULTY` | `TECHNICIAN` | `ADMINISTRATOR` |
| :--- | :---: | :---: | :---: | :---: |
| **Account Provisioning** | Public signup + email verification | Dedicated form + Admin approval | Dedicated form + Admin approval | Sole owner sign-in only (`1` account) |
| **Report Maintenance Issues** | Own campus | Own campus (classroom/lab focus) | Removed from workspace | Own campus |
| **View Reporter-Safe Progress** | Own reports (`Maintenance Progress`) | Own reports (`Maintenance Progress`) | Assigned work orders | All campus issues |
| **View Internal Dispatch / Repair Notes** | Blocked (API + RLS) | Blocked (API + RLS) | Assigned work orders only | Yes |
| **Accept / Start / Complete Work Orders** | Blocked (`403`) | Blocked (`403`) | Assigned only | Full oversight |
| **Assign / Reassign / Priority Override** | Blocked (`403`) | Blocked (`403`) | Blocked (`403`) | Sole authority |
| **Verify Repair, Close, Reopen & Archive** | Blocked (`403`) | Blocked (`403`) | Blocked (`403`) | Sole authority |
| **Staff, Infrastructure, PM & Allocations** | Blocked (`403`) | Blocked (`403`) | Blocked (`403`) | Sole authority |

---

## 5. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Framework & UI** | Next.js 16.5.3 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS, Lucide Icons |
| **Backend & Database** | Supabase PostgreSQL (13 migrations `0001`–`0013`), Row-Level Security (RLS), `SECURITY DEFINER` RPCs, Zod |
| **Auth & Email** | Supabase Auth (`@supabase/ssr`, `getClaims()`), Custom Brevo SMTP, `BroadcastChannel` session sync |
| **Storage & Realtime** | Supabase Private Storage (`issue-attachments`, `repair-evidence`, `profile-avatars`) with signed URLs, Realtime `postgres_changes` |
| **GIS & Analytics** | Leaflet, OpenStreetMap tiles & verified GeoJSON footprints, Recharts, Formula-safe CSV & Print-to-PDF |
| **Testing & CI/CD** | Vitest (12 files, 46 tests), Playwright (8 E2E tests), GitHub Actions, Vercel |

---

## 6. System Architecture

```mermaid
flowchart LR
  User["Browser (4 Role Workspaces)"] --> Proxy["Next.js Proxy (getClaims JWT + no-store)"]
  Proxy --> AppRouter["Next.js 16 App Router (SSR + API Routes)"]
  AppRouter --> Auth["Supabase Auth + Brevo SMTP"]
  AppRouter --> Postgres["PostgreSQL + RLS + SECURITY DEFINER RPCs"]
  AppRouter --> Storage["Private Storage Buckets (Signed URLs)"]
  Postgres --> Realtime["Supabase Realtime Notifications"]
  Realtime --> User
```

---

## 7. Database Schema (ER Diagram)

```mermaid
erDiagram
  campuses ||--o{ campus_memberships : scopes
  profiles ||--o{ campus_memberships : holds
  profiles ||--o| platform_owner_config : restricts_single_admin
  campuses ||--o{ buildings : contains
  buildings ||--o{ locations : contains
  locations ||--o{ assets : houses
  locations ||--o{ room_allocations : schedules
  campuses ||--o{ issues : tracks
  buildings ||--o{ issues : locates
  locations ||--o{ issues : pinpoints
  issue_categories ||--o{ issues : classifies
  issues ||--o{ work_orders : dispatches
  issues ||--o{ issue_status_history : audits
  issues ||--o{ repair_evidence : verifies
  issues ||--o{ issue_attachments : attaches
  issues ||--o{ issue_comments : discusses
  campuses ||--o{ role_access_requests : queues
  campuses ||--o{ notifications : delivers
  campuses ||--o{ audit_logs : records
```

---

## 8. Maintenance Lifecycle (With Rejection & Rework)

```mermaid
stateDiagram-v2
  [*] --> SUBMITTED: Student / Faculty submits
  SUBMITTED --> UNDER_REVIEW: Admin reviews
  SUBMITTED --> ASSIGNED: Admin dispatches Technician
  UNDER_REVIEW --> ASSIGNED: Admin dispatches Technician
  UNDER_REVIEW --> REJECTED: Admin rejects
  UNDER_REVIEW --> DUPLICATE: Admin marks duplicate
  ASSIGNED --> IN_PROGRESS: Technician accepts & starts
  IN_PROGRESS --> RESOLVED_AWAITING_VERIFICATION: Technician uploads evidence & completes
  RESOLVED_AWAITING_VERIFICATION --> CLOSED: Admin approves & closes (notifies reporter)
  RESOLVED_AWAITING_VERIFICATION --> REOPENED: Admin rejects & returns to Technician
  REOPENED --> IN_PROGRESS: Technician resumes rework
  CLOSED --> ARCHIVED: Admin archives (audit preserved)
```

---

## 9. Authentication, Approval & Security Architecture

- **Environment-Aware Redirects (`src/lib/auth/origin.ts`):** Validates client origins and `x-forwarded-host` against `EXPLICIT_TRUSTED_HOSTS` (`localhost`, `127.0.0.1`, `campus-fix-pied.vercel.app`, `NEXT_PUBLIC_APP_URL`)—preventing open redirects and wildcard `*.vercel.app` spoofing.
- **Role-Gated Staff Registration:** Student accounts self-register with email verification. Technician and Faculty applicants use dedicated registration forms (`#reg-role-spec` / `#reg-role-desig`), auto-creating a `PENDING` `role_access_requests` record on verification (`/auth/callback`) and enforcing a server-side `/auth/pending-approval` guard in `requireSessionContext()`.
- **Single-Administrator Lock (`0012`):** `platform_owner_config` (RLS `USING (FALSE)`) + `enforce_single_administrator()` trigger block creating or promoting any second `ADMINISTRATOR`.
- **Database RLS Hardening (`0013`):**
  - `work_orders_select`: Restricted to campus `ADMINISTRATOR` or currently active assigned `TECHNICIAN`.
  - `evidence_select`: Restricted to `ADMINISTRATOR`, uploading assigned `TECHNICIAN`, or reporter only when `issue.status = 'CLOSED'`.
  - `history_select` + `get_sanitized_issue_history(UUID)`: Direct `issue_status_history` `SELECT` is staff-only; reporters receive standardized milestones via `SECURITY DEFINER` RPC (`SET search_path = ''`, `REVOKE ALL FROM PUBLIC, anon`).

---

## 10. Automated Testing & Verification Results

| Check | Command | Verified Result |
| :--- | :--- | :--- |
| **Lint** | `npm run lint` | Passed (`0` errors) |
| **TypeScript** | `npm run typecheck` | Passed (`next typegen && tsc --noEmit`, `0` errors) |
| **Unit & Security Tests** | `npm run test:run` | **12 files, 46 tests passed** (Vitest) |
| **Production Build** | `npm run build` | Compiled **47 route entries** (`Next.js 16.5.3` Turbopack) |
| **Browser E2E Tests** | `npm run test:e2e` | **8 tests passed** (`chromium` + `mobile-chrome`, Playwright) |
| **Live Production & RLS Gate** | `verify-phase21-security.mjs` & `verify-phase21-prod.mjs` | **Passed** against `https://campus-fix-pied.vercel.app` and Supabase `nbluaeeyhpdcskyiuwps` |

---

## 11. Installation & Deployment

### Local Setup
```bash
git clone https://github.com/cobrahacker69-eng/CampusFix.git
cd CampusFix
npm ci
cp .env.example .env.local
# Populate NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
# SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET, and NEXT_PUBLIC_APP_URL
npx supabase db push --linked
npm run dev
```

### Production Deployment (Vercel + Supabase + Brevo SMTP)
1. Apply migrations `0001`–`0013` on your Supabase project.
2. In **Supabase → Authentication → URL Configuration**, set **Site URL** to `https://campus-fix-pied.vercel.app` and allow `https://campus-fix-pied.vercel.app/**` (plus `http://localhost:3000/**` for local development).
3. Configure custom SMTP (e.g., Brevo) in **Supabase → Authentication → SMTP Settings** and paste the branded templates from `supabase/templates/`.
4. Set `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `CRON_SECRET` in Vercel Environment Variables and deploy from `main`.

---

## 12. Known Limitations & Future Scope

- **MSRIT Prototype Coverage:** Only `4` of `15` MSRIT buildings have OSM-verified coordinates/footprints (`11` remain `Directory Only` pending coordinate verification); unknown room capacities are never fabricated.
- **Email Quota Isolation in Automated Tests:** Automated browser suites verify auth/lifecycle with disposable `@campusfix.test` fixtures (`email_confirm: true`) to preserve production Brevo SMTP quotas; genuine Brevo email delivery was verified manually.
- **Future Scope (v2.0):** 3D architectural building models for MSRIT, automated SLA escalation email alerts via Brevo, and multi-campus super-admin delegation.

---

## 13. License

This project is licensed under the **MIT License** — see [LICENSE](LICENSE) for details. Copyright (c) 2026 Khushal Soni.
